// Builds the Pixabay backgrounds and the music from assets-raw/ (see assets.config.json).
//   npm run assets          everything
//   npm run assets -- bg    backgrounds only
//   npm run assets -- music music + finale song + beat map only
//   npm run assets -- videos   clips in assets-raw/videos → public/video (seamless loops + posters)
// Needs ffmpeg on PATH for the music part.

import sharp from 'sharp';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'assets.config.json'), 'utf8'));
const RAW = path.join(root, 'assets-raw');
const OUT_BG = path.join(root, 'public/bg');
const OUT_AU = path.join(root, 'public/audio/tracks');
const DATA = path.join(root, 'src/data');
const want = process.argv.slice(2);
const doBg = !want.length || want.includes('bg');
const doMusic = !want.length || want.includes('music');
const doVideo = !want.length || want.includes('videos');
const OUT_VID = path.join(root, 'public/video');

const stale = (src, dst) => !fs.existsSync(dst) || fs.statSync(dst).mtimeMs < fs.statSync(src).mtimeMs;

// ── backgrounds ─────────────────────────────────────────────
async function backgrounds() {
  fs.mkdirSync(OUT_BG, { recursive: true });
  const out = {};
  for (const b of cfg.backgrounds) {
    const src = path.join(RAW, b.src);
    if (!fs.existsSync(src)) {
      console.warn(`  missing ${b.src}, skipped`);
      continue;
    }
    const meta = await sharp(src).metadata();
    const w = Math.min(meta.width, 2560);
    const h = Math.round(meta.height * (w / meta.width));
    const dst = path.join(OUT_BG, `${b.id}.webp`);
    if (stale(src, dst)) {
      await sharp(src).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 88, effort: 5, smartSubsample: true }).toFile(dst);
    }
    const lq = await sharp(src).rotate().resize(28).webp({ quality: 45 }).toBuffer();
    out[b.id] = { src: `bg/${b.id}.webp`, w, h, focal: b.focal, lqip: `data:image/webp;base64,${lq.toString('base64')}`, credit: b.credit };
    // a 2x version for big and high-density screens: a larger original if there is one, else the AI upscale
    const up = path.join(RAW, 'pixabay-2x', `${b.id}.png`);
    const big = meta.width >= 3000 ? src : fs.existsSync(up) ? up : null;
    if (big) {
      const bm = await sharp(big).metadata();
      const w2 = Math.min(bm.width, 3840);
      const dst2 = path.join(OUT_BG, `${b.id}@2x.webp`);
      if (stale(big, dst2)) await sharp(big).rotate().resize({ width: w2, withoutEnlargement: true }).webp({ quality: 80, effort: 5, smartSubsample: true }).toFile(dst2);
      out[b.id].src2x = `bg/${b.id}@2x.webp`;
      out[b.id].w2x = w2;
      console.log(`  bg ${b.id.padEnd(14)} ${w}x${h} + 2x ${w2}  ${(fs.statSync(dst).size / 1024).toFixed(0)}+${(fs.statSync(dst2).size / 1024).toFixed(0)} KB`);
      continue;
    }
    console.log(`  bg ${b.id.padEnd(14)} ${w}x${h}  ${(fs.statSync(dst).size / 1024).toFixed(0)} KB`);
  }
  fs.writeFileSync(path.join(DATA, 'backgrounds.generated.json'), JSON.stringify(out, null, 1));
}

// ── music ───────────────────────────────────────────────────
function run(args, opts = {}) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...args], { maxBuffer: 1 << 30, ...opts });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr?.toString().slice(-800)}`);
  return r;
}

/** Two-pass EBU R128 loudness normalisation to a target, -1.5 dBTP, 44.1 kHz stereo 192k MP3. */
function normalise(src, dst, lufs, tp = -1.5) {
  const probe = run(['-i', src, '-af', `loudnorm=I=${lufs}:TP=${tp}:LRA=11:print_format=json`, '-f', 'null', '-']);
  const blocks = probe.stderr.toString().match(/\{[^{}]*"input_i"[^{}]*\}/g);
  const j = JSON.parse(blocks[blocks.length - 1]);
  const af = `loudnorm=I=${lufs}:TP=${tp}:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
  run(['-y', '-loglevel', 'error', '-i', src, '-af', af, '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '192k', dst]);
}

function duration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return parseFloat(r.stdout.toString());
}

/** Decode to mono float32 PCM. */
function pcm(file, sr) {
  const r = run(['-loglevel', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-']);
  const b = r.stdout;
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/** Onset envelope, tempo and beat grid (dynamic-programming beat tracker). */
function beats(file) {
  const SR = 22050;
  const N = 1024;
  const HOP = 256;
  const x = pcm(file, SR);
  const frames = Math.floor((x.length - N) / HOP);
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const bin = (f) => Math.round((f * N) / SR);
  const lo0 = bin(35), lo1 = bin(160), hi1 = bin(8000);
  let prev = new Float32Array(N / 2);
  const env = new Float32Array(frames);
  const low = new Float32Array(frames);
  const rms = new Float32Array(frames);
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = 0; i < N; i++) {
      const s = x[f * HOP + i];
      re[i] = s * win[i];
      im[i] = 0;
      e += s * s;
    }
    rms[f] = Math.sqrt(e / N);
    fft(re, im);
    const mag = new Float32Array(N / 2);
    let flux = 0;
    let lf = 0;
    for (let k = 1; k < hi1; k++) {
      mag[k] = Math.log1p(100 * Math.hypot(re[k], im[k]));
      const d = mag[k] - prev[k];
      if (d > 0) flux += k < lo1 ? d * 2.2 : d;
      if (k >= lo0 && k < lo1 && d > 0) lf += d;
    }
    env[f] = flux;
    low[f] = lf;
    prev = mag;
  }
  // normalise and remove slow trend
  const fps = SR / HOP;
  const smooth = (a, w) => {
    const o = new Float32Array(a.length);
    let s = 0;
    for (let i = 0; i < a.length; i++) {
      s += a[i];
      if (i >= w) s -= a[i - w];
      o[i] = s / Math.min(i + 1, w);
    }
    return o;
  };
  const trend = smooth(env, Math.round(fps * 0.5));
  const on = env.map((v, i) => Math.max(0, v - trend[i]));
  const mean = on.reduce((a, b) => a + b, 0) / on.length;
  const std = Math.sqrt(on.reduce((a, b) => a + (b - mean) ** 2, 0) / on.length) || 1;
  const o = on.map((v) => (v - mean) / std);
  // tempo by autocorrelation, weighted toward 120 BPM
  let best = 0;
  let bestLag = 0;
  for (let bpm = 70; bpm <= 190; bpm += 0.5) {
    const lag = (60 / bpm) * fps;
    const L = Math.round(lag);
    let s = 0;
    for (let i = L; i < o.length; i++) s += o[i] * o[i - L];
    s *= Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    if (s > best) {
      best = s;
      bestLag = lag;
    }
  }
  const period = bestLag;
  // DP beat tracking (Ellis 2007)
  const score = new Float32Array(o.length);
  const back = new Int32Array(o.length).fill(-1);
  const alpha = 100;
  for (let t = 0; t < o.length; t++) {
    let m = -Infinity;
    let arg = -1;
    for (let tau = Math.round(t - 2 * period); tau <= Math.round(t - period / 2); tau++) {
      if (tau < 0) continue;
      const v = score[tau] - alpha * Math.log((t - tau) / period) ** 2;
      if (v > m) {
        m = v;
        arg = tau;
      }
    }
    score[t] = o[t] + (arg >= 0 ? m : 0);
    back[t] = arg;
  }
  let t = 0;
  for (let i = o.length - Math.round(period); i < o.length; i++) if (score[i] > score[t]) t = i;
  const bt = [];
  while (t >= 0) {
    bt.unshift(t);
    t = back[t];
  }
  const times = bt.map((f) => +(f / fps + (N / 2) / SR).toFixed(3));
  // downbeat phase: the beat position (of 4) with the most low-end punch
  const lowAt = bt.map((f) => Math.max(low[f] ?? 0, low[f + 1] ?? 0));
  let phase = 0;
  let pbest = -1;
  for (let p = 0; p < 4; p++) {
    let s = 0;
    for (let i = p; i < lowAt.length; i += 4) s += lowAt[i];
    if (s > pbest) {
      pbest = s;
      phase = p;
    }
  }
  const sorted = [...lowAt].sort((a, b) => a - b);
  const strongCut = sorted[Math.floor(sorted.length * 0.6)];
  // the biggest jump in loudness after the first 40 s (the drop)
  const sec = Math.round(fps);
  const r1 = smooth(rms, sec);
  let drop = 0;
  let jump = 0;
  for (let i = Math.round(40 * fps); i + sec < r1.length; i++) {
    const d = r1[i + sec] - r1[i];
    if (d > jump) {
      jump = d;
      drop = (i + sec / 2) / fps;
    }
  }
  return {
    bpm: +((60 * fps) / period).toFixed(2),
    beats: times,
    downbeats: times.filter((_, i) => i % 4 === phase),
    strong: times.filter((_, i) => lowAt[i] >= strongCut),
    drop: +drop.toFixed(2),
  };
}

async function music() {
  fs.mkdirSync(OUT_AU, { recursive: true });
  const out = {};
  for (const m of cfg.music) {
    const src = path.join(RAW, m.src);
    const dst = path.join(OUT_AU, `${m.id}.mp3`);
    if (!fs.existsSync(src)) {
      console.warn(`  missing ${m.src}, skipped`);
      continue;
    }
    if (stale(src, dst)) normalise(src, dst, m.lufs);
    out[m.id] = { src: `audio/tracks/${m.id}.mp3`, duration: +duration(dst).toFixed(2), credit: m.credit };
    console.log(`  music ${m.id.padEnd(16)} ${out[m.id].duration.toFixed(1)}s  ${(fs.statSync(dst).size / 1024).toFixed(0)} KB`);
  }
  // the finale song (the firework page) and the film's soundtrack: parts joined with short crossfades, normalised
  for (const fs_ of [cfg.finaleSong, cfg.filmSong].filter(Boolean)) {
    const parts = fs_.parts.map((p) => path.join(RAW, p));
    if (parts.every((p) => fs.existsSync(p))) {
      const dst = fs_.out ? path.join(root, fs_.out) : path.join(OUT_AU, `${fs_.id}.mp3`);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      // `cuts` ([start, end|null] per part, seconds) and `x` (crossfade) line the parts up on the beat: each later part
      // gets x/2 of silence in front so the crossfade is centred on the join and its first beat lands where the cut says
      const X = fs_.x ?? 0.08;
      const cuts = fs_.cuts ?? null;
      const stampDir = path.join(RAW, 'music', 'songs', '.cut');
      fs.mkdirSync(stampDir, { recursive: true });
      const stamp = path.join(stampDir, `${fs_.id}.json`);
      const spec = JSON.stringify({ parts: fs_.parts, cuts, x: X, fadeIn: fs_.fadeIn, fadeOut: fs_.fadeOut, lufs: fs_.lufs });
      const specChanged = !fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== spec;
      if (specChanged || parts.some((p) => stale(p, dst))) {
        const tmp = path.join(OUT_AU, `${fs_.id}.tmp.wav`);
        const inputs = parts.flatMap((p) => ['-i', p]);
        let chain = '';
        const lens = parts.map((p, i) => {
          const [a, b] = cuts ? cuts[i] : [0, null];
          const end = b ?? duration(p);
          let f = `[${i}:a]atrim=start=${a.toFixed(3)}:end=${end.toFixed(3)},asetpts=PTS-STARTPTS`;
          if (cuts && i > 0) f += `,adelay=delays=${Math.round((X / 2) * 1000)}:all=1`;
          chain += `${f}[p${i}];`;
          return end - a + (cuts && i > 0 ? X / 2 : 0);
        });
        let last = '[p0]';
        const curve = cuts ? 'qsin' : 'tri';
        for (let i = 1; i < parts.length; i++) {
          const lab = i === parts.length - 1 ? '[out]' : `[j${i}]`;
          chain += `${last}[p${i}]acrossfade=d=${X}:c1=${curve}:c2=${curve}${lab};`;
          last = lab;
        }
        // soft edges baked in, so the song never starts or stops dead even without the player's own fades
        const len = lens.reduce((a, b) => a + b, 0) - X * (parts.length - 1);
        const fades = [fs_.fadeIn ? `afade=t=in:st=0:d=${fs_.fadeIn}` : '', fs_.fadeOut ? `afade=t=out:st=${(len - fs_.fadeOut).toFixed(2)}:d=${fs_.fadeOut}` : ''].filter(Boolean).join(',');
        if (parts.length > 1) chain = chain.replace(/\[out\];$/, fades ? `[pre];[pre]${fades}[out];` : '[out];');
        else chain = chain.replace(/\[p0\];$/, fades ? `,${fades}[out];` : '[out];');
        run(['-y', '-loglevel', 'error', ...inputs, '-filter_complex', chain.replace(/;$/, ''), '-map', '[out]', '-ar', '44100', '-ac', '2', tmp]);
        normalise(tmp, dst, fs_.lufs, -1.0);
        fs.rmSync(tmp);
        fs.writeFileSync(stamp, spec);
      }
      const grid = beats(dst);
      out[fs_.id] = { src: fs_.out ?? `audio/tracks/${fs_.id}.mp3`, duration: +duration(dst).toFixed(2), hit: fs_.hit, ...grid, ...(fs_.climax ? { drop: fs_.climax } : {}), ...(fs_.future ? { marks: { future: fs_.future } } : {}) };
      console.log(`  finale ${fs_.id}: ${out[fs_.id].duration}s, ${grid.bpm} BPM, ${grid.beats.length} beats, drop at ${grid.drop}s`);
    }
  }
  // Ravi's songs: cut into segments (bar-aligned joins), faded, levelled; marks are what the pages sync to
  for (const s of cfg.songs?.list ?? []) {
    const src = path.join(RAW, s.src);
    const dst = path.join(OUT_AU, `${s.id}.mp3`);
    if (!fs.existsSync(src)) {
      console.warn(`  missing ${s.src}, skipped`);
      continue;
    }
    // what each song was last cut with (kept beside the raw files, never in public/)
    const stampDir = path.join(RAW, 'music', 'songs', '.cut');
    fs.mkdirSync(stampDir, { recursive: true });
    const cfgStamp = path.join(stampDir, `${s.id}.json`);
    const spec = JSON.stringify({ segments: s.segments, fadeIn: s.fadeIn, fadeOut: s.fadeOut, lufs: s.lufs });
    const specChanged = !fs.existsSync(cfgStamp) || fs.readFileSync(cfgStamp, 'utf8') !== spec;
    if (stale(src, dst) || specChanged) {
      const X = 0.04; // crossfade at each join; half of it on each side keeps the bar grid where it was
      const segs = s.segments.map(([a, b], i) => [i > 0 ? a - X / 2 : a, i < s.segments.length - 1 ? b + X / 2 : b]);
      const srcLen = duration(src);
      // one input per segment (asplit + atrim drops audio when a later segment starts earlier in the file).
      // A join at the very start or end of the file has no audio for its half of the crossfade: pad it with
      // silence there, or every beat after the join would arrive early by the missing part.
      let chain = '';
      segs.forEach(([a, b], i) => {
        let f = `[${i}:a]atrim=start=${Math.max(0, a).toFixed(3)}:end=${Math.min(srcLen, b).toFixed(3)},asetpts=PTS-STARTPTS`;
        if (a < 0) f += `,adelay=delays=${Math.round(-a * 1000)}:all=1`;
        if (b > srcLen) f += `,apad=pad_dur=${(b - srcLen).toFixed(3)}`;
        chain += `${f}[t${i}];`;
      });
      let last = '[t0]';
      for (let i = 1; i < segs.length; i++) {
        chain += `${last}[t${i}]acrossfade=d=${X}:c1=qsin:c2=qsin[j${i}];`;
        last = `[j${i}]`;
      }
      const len = segs.reduce((a, [x, y]) => a + (y - x), 0) - X * (segs.length - 1);
      const fades = [s.fadeIn ? `afade=t=in:st=0:d=${s.fadeIn}:curve=qsin` : '', s.fadeOut ? `afade=t=out:st=${(len - s.fadeOut).toFixed(3)}:d=${s.fadeOut}:curve=qsin` : ''].filter(Boolean);
      chain += `${last}${fades.length ? fades.join(',') : 'anull'}[out]`;
      const tmp = path.join(OUT_AU, `${s.id}.tmp.wav`);
      run(['-y', '-loglevel', 'error', ...segs.flatMap(() => ['-i', src]), '-filter_complex', chain, '-map', '[out]', '-ar', '44100', '-ac', '2', tmp]);
      normalise(tmp, dst, s.lufs, -1.5);
      fs.rmSync(tmp);
      fs.writeFileSync(cfgStamp, spec);
    }
    const grid = beats(dst);
    out[s.id] = { src: `audio/tracks/${s.id}.mp3`, duration: +duration(dst).toFixed(2), kind: 'song', ...(s.credit ? { credit: s.credit } : {}), bpm: grid.bpm, beats: grid.beats, downbeats: grid.downbeats, ...(s.marks ? { marks: s.marks } : {}), ...(s.marks?.drop ? { drop: s.marks.drop } : {}) };
    console.log(`  song ${s.id.padEnd(12)} ${out[s.id].duration.toFixed(1)}s  ${grid.bpm} BPM  ${(fs.statSync(dst).size / 1024).toFixed(0)} KB`);
  }
  fs.writeFileSync(path.join(DATA, 'music.generated.json'), JSON.stringify(out, null, 1));
}

// ── videos ──────────────────────────────────────────────────
function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate:format=duration', '-of', 'json', file]);
  const j = JSON.parse(r.stdout.toString() || '{}');
  const v = (j.streams || []).find((s) => s.codec_type === 'video') || {};
  const [n, d] = String(v.r_frame_rate || '30/1').split('/').map(Number);
  return { w: v.width, h: v.height, fps: d ? n / d : 30, duration: parseFloat(j.format?.duration || '0'), audio: (j.streams || []).some((s) => s.codec_type === 'audio') };
}

/**
 * Background clips, all listed in assets.config.json → videos.clips (raw files under assets-raw/videos/).
 * Each clip becomes:
 *   public/video/<id>.mp4     landscape, ≤1920 wide (≤maxW), silent, seamless loop
 *   public/video/<id>-p.mp4   portrait 9:16 window around the clip's focal point, cut from the full-resolution
 *                             original (so phones get real pixels, not a zoomed-in landscape)
 *   public/video/<id>.webp / <id>-p.webp   posters
 * Options per clip: start/dur (seconds of the original), speed (<1 = slow motion, motion-interpolated),
 * loop ('xfade' end dissolves into start | 'pingpong' forward then back, for time-lapses | 'none'),
 * x (crossfade seconds), focal [x,y], portrait (false = landscape only), portraitPan { top, cx: [from, to] }
 * (phone window that starts `top` down and slides with a moving subject), maxW, crf, crfP, grade (ffmpeg
 * filters), denoise, sharpen, fadeOut, audio (keep the clip's own sound as a track).
 * Phone cut only: portraitH (its height, default ≤1280; 1920 = full-HD phones see real detail, not the browser's
 * stretch), denoiseP / sharpenP (ffmpeg filters, or false), maxrateP (its bitrate ceiling, Mbit/s).
 * skySmooth { y0, y1, r } (see clipFilter) and interp: 'blend' (slow motion by cross-blending frames).
 */
function clipFilter(c, info, portrait) {
  const f = [];
  // skySmooth {y0, y1, r}: melt a low-resolution clip's blocky stars out of its sky (fully above y0, fading out by
  // y1, as fractions of the height), keeping the Milky Way's glow and the clouds; the page draws crisp stars there
  if (c.skySmooth) {
    const k = c.skySmooth;
    const y0 = k.y0 ?? 0.5;
    const y1 = k.y1 ?? 0.585;
    // x1: leave a strip at the right alone (a tall tree reaching into the sky there)
    const e = `255*clip((${y1}-Y/H)/${(y1 - y0).toFixed(3)}\\,0\\,1)` + (k.x1 ? `*clip((${k.x1}-X/W)/0.035\\,0\\,1)` : '');
    // the melt keeps whichever is darker (smoothed or original) in brightness: a star (bright) melts away, while the
    // edge of a tree or a cloud (dark) stays exactly as it was
    f.push(
      `format=yuv444p,split=4[sa][sb][sc][sd];[sb]median=radius=${k.r ?? 3},gblur=sigma=1.6[s0];` +
        `[s0][sd]blend=c0_mode=darken:c1_mode=normal:c2_mode=normal[ss];` +
        `[sc]scale=128:72,geq=lum='${e}':cb='${e}':cr='${e}',scale=${info.w}:${info.h}:flags=bilinear[sm];[sa][ss][sm]maskedmerge`,
    );
  }
  const sp = c.speed || 1;
  if (sp !== 1) {
    f.push(`setpts=PTS/${sp}`);
    // interp 'blend': a soft cross-blend between frames (right for slow skies; motion interpolation smears stars)
    if (sp < 0.95)
      f.push(c.interp === 'blend' ? `framerate=fps=${c.fps || 30}:interp_start=0:interp_end=255:scene=100` : `minterpolate=fps=${c.fps || 30}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`);
  }
  const dn = portrait && c.denoiseP !== undefined ? c.denoiseP : c.denoise ? 'hqdn3d=1.5:1.5:5:5' : false;
  if (dn) f.push(dn === true ? 'hqdn3d=1.5:1.5:5:5' : dn);
  const PH = c.portraitH || 1280; // the phone cut's height
  const PW = Math.round((PH * 9) / 16 / 2) * 2;
  // 50/60 fps originals: 30 is plenty for a backdrop and halves the bits per second
  if ((info.fps || 30) > 31) f.push('fps=30');
  if (portrait && info.h > info.w) {
    // already a tall clip (made for phones): just size it
    f.push(`scale=-2:${Math.min(PH, info.h)}:flags=lanczos`);
  } else if (portrait && c.portraitPan) {
    // a subject that travels (the moon in a time-lapse) wider than a phone shows: the 9:16 window starts `top` down
    // the frame and its centre slides from cx[0] to cx[1] across the cut, so the subject stays in view. Cropped in
    // 4:4:4 at exact pixels so the slide moves one pixel at a time instead of stepping by two.
    const pp = c.portraitPan;
    const y0 = Math.round(((pp.top ?? 0) * info.h) / 2) * 2;
    const ch = Math.floor((info.h - y0) / 2) * 2;
    const cw = Math.floor((ch * 9) / 16 / 2) * 2;
    const clampX = (fx) => Math.max(0, Math.min(info.w - cw, fx * info.w - cw / 2));
    const xa = clampX(pp.cx[0]);
    const xb = clampX(pp.cx[1]);
    const len = (c.dur || 10) / (c.speed || 1);
    f.push('format=yuv444p', `crop=${cw}:${ch}:'${xa.toFixed(1)}+${(xb - xa).toFixed(1)}*clip(t/${len},0,1)':${y0}:exact=1`);
    f.push(`scale=${PW}:${PH}:flags=lanczos`);
  } else if (portrait) {
    const cw = Math.floor((info.h * 9) / 16 / 2) * 2;
    const fx = c.focal?.[0] ?? 0.5;
    const x = Math.max(0, Math.min(info.w - cw, Math.round(fx * info.w - cw / 2)));
    f.push(`crop=${cw}:${info.h}:${x}:0`, `scale=-2:${c.portraitH ? PH : Math.min(1280, info.h)}:flags=lanczos`);
  } else {
    f.push(`scale='min(${c.maxW || 1920},iw)':-2:flags=lanczos`);
  }
  if (c.grade) f.push(c.grade);
  if (portrait && c.sharpenP !== undefined) {
    if (c.sharpenP) f.push(c.sharpenP);
  } else if (c.sharpen ?? info.w < 1500) f.push('unsharp=5:5:0.45:5:5:0');
  f.push('setsar=1', 'format=yuv420p');
  return f.join(',');
}

function frames(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file]);
  return parseInt(r.stdout.toString(), 10);
}

function renderClip(c0, src0, info0, portrait, dst) {
  // a clip may bring its own tall original for phones (srcPortrait, with its own start/dur/x)
  const alt = portrait && c0.srcPortrait;
  const c = alt ? { ...c0, start: c0.portraitStart ?? 0, dur: c0.portraitDur, x: c0.portraitX ?? c0.x, speed: 1 } : c0;
  const src = alt ? path.join(RAW, 'videos', c0.srcPortrait) : src0;
  const info = alt ? probe(src) : info0;
  const tmp = dst.replace(/\.mp4$/, '.master.tmp.mp4');
  const out = dst.replace(/\.mp4$/, '.tmp.mp4');
  const pre = [];
  if (c.start) pre.push('-ss', String(c.start));
  if (c.dur) pre.push('-t', String(c.dur));
  // 1) the cut, graded and sized, near-lossless
  run(['-y', '-loglevel', 'error', ...pre, '-i', src, '-vf', clipFilter(c, info, portrait), '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', tmp]);
  const len = duration(tmp);
  const X = c.x || 1;
  const mode = c.loop || 'xfade';
  let fc;
  if (mode === 'xfade') {
    fc = `[0:v]split[a][b];[a]trim=start=${X},setpts=PTS-STARTPTS[m];[b]trim=0:${X},setpts=PTS-STARTPTS[h];[m][h]xfade=transition=fade:duration=${X}:offset=${(len - 2 * X).toFixed(3)},format=yuv420p[v]`;
  } else if (mode === 'pingpong') {
    const n = frames(tmp);
    fc = `[0:v]split[a][b];[b]reverse,trim=start_frame=1:end_frame=${n - 1},setpts=PTS-STARTPTS[r];[a][r]concat=n=2:v=1:a=0,format=yuv420p[v]`;
  } else {
    const fo = c.fadeOut ? `,fade=t=out:st=${(len - c.fadeOut).toFixed(3)}:d=${c.fadeOut}` : '';
    fc = `[0:v]null${fo},format=yuv420p[v]`;
  }
  // 2) the loop, encoded for the web
  const crf = String(portrait ? c.crfP || (c.crf || 24) + 1 : c.crf || 24);
  // a ceiling on the bitrate, so busy footage (palm fronds, sparkling sea) can't balloon the download
  const cap = (portrait && c.maxrateP) || c.maxrate || (portrait ? 1.6 : (c.maxW || 1920) <= 1280 ? 2.2 : 3);
  run(['-y', '-loglevel', 'error', '-i', tmp, '-filter_complex', fc, '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-maxrate', `${cap}M`, '-bufsize', `${cap * 2}M`, '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', '48', '-movflags', '+faststart', out]);
  fs.rmSync(tmp);
  fs.renameSync(out, dst);
  run(['-y', '-loglevel', 'error', '-ss', '0.04', '-i', dst, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', dst.replace(/\.mp4$/, '.webp')]);
}

async function videos() {
  const dir = path.join(RAW, 'videos');
  const cache = path.join(RAW, '.video-cache');
  const out = {};
  const clips = cfg.videos?.clips || [];
  fs.mkdirSync(OUT_VID, { recursive: true });
  fs.mkdirSync(cache, { recursive: true });
  const only = want.filter((w) => w.startsWith('clip=')).map((w) => w.slice(5));
  for (const c of clips) {
    const src = path.join(dir, c.src);
    const dst = path.join(OUT_VID, `${c.id}.mp4`);
    const dstP = path.join(OUT_VID, `${c.id}-p.mp4`);
    const portrait = c.portrait !== false;
    const key = JSON.stringify(c);
    const keyFile = path.join(cache, `${c.id}.json`);
    const have = fs.existsSync(dst) && (!portrait || fs.existsSync(dstP));
    if (!fs.existsSync(src)) {
      if (!have) {
        console.log(`  video ${c.id.padEnd(16)} skipped: ${c.src} not in assets-raw/videos`);
        continue;
      }
    } else {
      const changed = !have || stale(src, dst) || !fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8') !== key;
      if (changed && (!only.length || only.includes(c.id))) {
        const info = probe(src);
        renderClip(c, src, info, false, dst);
        if (portrait) renderClip(c, src, info, true, dstP);
        fs.writeFileSync(keyFile, key);
        if (c.audio && info.audio) {
          fs.mkdirSync(OUT_AU, { recursive: true });
          normalise(src, path.join(OUT_AU, `clip-${c.id}.mp3`), -18);
        }
      }
    }
    const vi = probe(dst);
    const e = { src: `video/${c.id}.mp4`, poster: `video/${c.id}.webp`, w: vi.w, h: vi.h, duration: +vi.duration.toFixed(2), focal: c.focal || [0.5, 0.5], credit: c.credit || 'Pixabay' };
    if (portrait && fs.existsSync(dstP)) {
      const vp = probe(dstP);
      Object.assign(e, { srcP: `video/${c.id}-p.mp4`, posterP: `video/${c.id}-p.webp`, wP: vp.w, hP: vp.h });
    }
    if (c.audio && fs.existsSync(path.join(OUT_AU, `clip-${c.id}.mp3`))) e.audio = `audio/tracks/clip-${c.id}.mp3`;
    out[c.id] = e;
    const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(1);
    console.log(`  video ${c.id.padEnd(16)} ${vi.w}x${vi.h} ${vi.duration.toFixed(1)}s ${mb(dst)} MB${e.srcP ? ` | phone ${e.wP}x${e.hP} ${mb(dstP)} MB` : ''}${e.audio ? ' + audio' : ''}`);
  }
  fs.writeFileSync(path.join(DATA, 'videos.generated.json'), JSON.stringify(out, null, 1));
}

if (doBg) await backgrounds();
if (doVideo) await videos();
if (doMusic) await music();
console.log('done');
