// Photo pipeline: crops, resizes, strips ALL metadata (incl. GPS location), writes WebP + tiny blur placeholders.
// Usage: put originals in ./photos-raw, then `npm run photos`.
// Optional: if ffmpeg is installed, "live" photos (Motorola/Google motion photos) get their hidden clip extracted.
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url'; // (a plain URL pathname breaks on Windows: /C:/…)
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = path.join(root, 'photos-raw');
const outDir = path.join(root, 'public', 'photos');
const manifestPath = path.join(root, 'src', 'data', 'photos.generated.json');
const cfg = JSON.parse(await fs.readFile(path.join(root, 'photos.config.json'), 'utf8'));

await fs.mkdir(outDir, { recursive: true });
const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

// Photos whose originals aren't on this machine keep their existing processed files and entry, so
// adding one new photo (e.g. `npm run photos -- toy-heart`) never drops the others.
const previous = fss.existsSync(manifestPath) ? JSON.parse(await fs.readFile(manifestPath, 'utf8')) : {};
const only = process.argv.slice(2);
const manifest = {};
for (const p of cfg.photos) {
  let file = path.join(rawDir, p.src ?? p.clip);
  const keep = () => {
    if (previous[p.id] && fss.existsSync(path.join(outDir, `${p.id}.webp`))) manifest[p.id] = previous[p.id];
  };
  if (only.length && !only.includes(p.id)) { keep(); continue; }
  if (!fss.existsSync(file) || (p.clip && !hasFfmpeg)) {
    if (!p.optional) console.warn(`! missing ${p.src ?? p.clip} (kept the existing version)`);
    keep();
    continue;
  }
  // a short video (an Instagram story) instead of a photo: one frame becomes the photo, the clip plays in the polaroid
  const clipFile = p.clip ? file : null;
  if (clipFile) {
    file = path.join(outDir, `.${p.id}.poster.png`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(p.poster ?? 1), '-i', clipFile, '-frames:v', '1', file]);
  }
  const base = sharp(file, { failOn: 'none' }).rotate(); // auto-rotate from EXIF, then EXIF is dropped on output
  const meta = await sharp(file).rotate().toBuffer({ resolveWithObject: true }).then(r => r.info);
  const [l, t, r, b] = p.crop ?? [0, 0, 1, 1];
  const left = Math.round(l * meta.width), top = Math.round(t * meta.height);
  const width = Math.round((r - l) * meta.width), height = Math.round((b - t) * meta.height);
  // hide anything that must never ship (e.g. an AI-guessed face of a real person): pixelate it in the source
  let src = base;
  if (p.redact) {
    const flat = await base.toBuffer();
    const patches = [];
    for (const [x0, y0, x1, y1] of p.redact) {
      const rl = Math.round(x0 * meta.width), rt = Math.round(y0 * meta.height);
      const rw = Math.round((x1 - x0) * meta.width), rh = Math.round((y1 - y0) * meta.height);
      // two pipelines: sharp applies only one resize per pipeline
      const small = await sharp(flat).extract({ left: rl, top: rt, width: rw, height: rh })
        .resize(Math.max(2, Math.round(rw / 14)), Math.max(2, Math.round(rh / 14))).toBuffer();
      const mosaic = await sharp(small).resize(rw, rh, { kernel: 'nearest' }).png().toBuffer();
      patches.push({ input: mosaic, left: rl, top: rt });
    }
    src = sharp(await sharp(flat).composite(patches).toBuffer());
  }
  const cropped = await src.extract({ left, top, width, height }).toBuffer();

  // full resolution for big screens, a medium size for phones, a small one for thumbnails and 3D textures
  const big = await sharp(cropped).resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
    .modulate({ saturation: 1.04 }).sharpen({ sigma: 0.6 }).webp({ quality: 86, effort: 5, smartSubsample: true }).toBuffer({ resolveWithObject: true });
  await fs.writeFile(path.join(outDir, `${p.id}.webp`), big.data);
  const md = await sharp(cropped).resize({ width: 1080, height: 1080, fit: 'inside', withoutEnlargement: true })
    .modulate({ saturation: 1.04 }).sharpen({ sigma: 0.5 }).webp({ quality: 84, effort: 5, smartSubsample: true }).toBuffer();
  await fs.writeFile(path.join(outDir, `${p.id}-md.webp`), md);
  const sm = await sharp(cropped).resize({ width: 560, height: 560, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 76, effort: 5 }).toBuffer();
  await fs.writeFile(path.join(outDir, `${p.id}-sm.webp`), sm);
  const tiny = await sharp(cropped).resize({ width: 20, height: 20, fit: 'inside' }).webp({ quality: 40 }).toBuffer();

  const entry = {
    w: big.info.width, h: big.info.height,
    src: `photos/${p.id}.webp`, md: `photos/${p.id}-md.webp`, sm: `photos/${p.id}-sm.webp`,
    lqip: `data:image/webp;base64,${tiny.toString('base64')}`,
    focal: p.focal ?? [0.5, 0.32],
  };

  if (p.live && hasFfmpeg) {
    const buf = await fs.readFile(file);
    const at = buf.indexOf(Buffer.from('ftyp'));
    if (at > 4) {
      const tmp = path.join(outDir, `.${p.id}.src.mp4`);
      await fs.writeFile(tmp, buf.subarray(at - 4));
      const vf = `crop=iw*${(r - l).toFixed(4)}:ih*${(b - t).toFixed(4)}:iw*${l.toFixed(4)}:ih*${t.toFixed(4)},scale='min(560,iw)':-2,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,format=yuv420p`;
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-an', '-filter_complex', vf, '-c:v', 'libx264', '-profile:v', 'main', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', '-map_metadata', '-1', path.join(outDir, `${p.id}.mp4`)]);
      await fs.unlink(tmp);
      entry.live = `photos/${p.id}.mp4`;
    }
  }
  if (clipFile) {
    const tmp = path.join(outDir, `.${p.id}.tmp.mp4`);
    const cropVf = p.crop ? `crop=iw*${(r - l).toFixed(4)}:ih*${(b - t).toFixed(4)}:iw*${l.toFixed(4)}:ih*${t.toFixed(4)},` : '';
    // a busy clip (pebbles, leaves, a moving camera) can ask for a smaller size and a bitrate cap
    const cw = p.clipWidth ?? 720;
    const cap = p.clipMaxrate ? ['-maxrate', p.clipMaxrate, '-bufsize', `${parseInt(p.clipMaxrate, 10) * 2}k`] : [];
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', clipFile, '-an', '-vf', `${cropVf}scale='min(${cw},iw)':-2:flags=lanczos,format=yuv420p`,
      '-c:v', 'libx264', '-profile:v', 'main', '-crf', String(p.clipCrf ?? 24), ...cap, '-preset', 'slow', '-movflags', '+faststart', '-map_metadata', '-1', tmp]);
    await fs.rename(tmp, path.join(outDir, `${p.id}.mp4`));
    await fs.unlink(file);
    entry.live = `photos/${p.id}.mp4`;
    entry.clip = true;
  }
  manifest[p.id] = entry;
  console.log(`✓ ${p.id.padEnd(11)} ${entry.w}x${entry.h}${entry.live ? '  + live clip' : ''}`);
}
await fs.mkdir(path.dirname(manifestPath), { recursive: true });
await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 1));
console.log(`\n${Object.keys(manifest).length} photos → public/photos (metadata & GPS stripped)`);
