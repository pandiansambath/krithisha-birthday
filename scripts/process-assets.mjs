// Builds the Pixabay backgrounds and the music from assets-raw/ (see assets.config.json).
//   npm run assets          everything
//   npm run assets -- bg    backgrounds only
//   npm run assets -- music music + finale song + beat map only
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
  // the finale song: parts joined with short crossfades, then normalised hotter
  const fs_ = cfg.finaleSong;
  if (fs_) {
    const parts = fs_.parts.map((p) => path.join(RAW, p));
    if (parts.every((p) => fs.existsSync(p))) {
      const dst = path.join(OUT_AU, `${fs_.id}.mp3`);
      if (parts.some((p) => stale(p, dst))) {
        const tmp = path.join(OUT_AU, `${fs_.id}.tmp.wav`);
        const inputs = parts.flatMap((p) => ['-i', p]);
        let chain = '';
        let last = '[0:a]';
        for (let i = 1; i < parts.length; i++) {
          const lab = i === parts.length - 1 ? '[out]' : `[j${i}]`;
          chain += `${last}[${i}:a]acrossfade=d=0.08:c1=tri:c2=tri${lab};`;
          last = lab;
        }
        run(['-y', '-loglevel', 'error', ...inputs, '-filter_complex', chain.replace(/;$/, ''), '-map', '[out]', '-ar', '44100', '-ac', '2', tmp]);
        normalise(tmp, dst, fs_.lufs, -1.0);
        fs.rmSync(tmp);
      }
      const grid = beats(dst);
      out[fs_.id] = { src: `audio/tracks/${fs_.id}.mp3`, duration: +duration(dst).toFixed(2), hit: fs_.hit, ...grid };
      console.log(`  finale ${fs_.id}: ${out[fs_.id].duration}s, ${grid.bpm} BPM, ${grid.beats.length} beats, drop at ${grid.drop}s`);
    }
  }
  fs.writeFileSync(path.join(DATA, 'music.generated.json'), JSON.stringify(out, null, 1));
}

if (doBg) await backgrounds();
if (doMusic) await music();
console.log('done');
