import { FONTS } from '../lib/fonts';
// Realistic fireworks on Canvas 2D.
//  • Aerial shells: physics rockets → bursts with drag, gravity, glowing heads and fading trails.
//    Star directions are uniform on a 3D sphere projected to 2D, which is why real bursts look denser in the middle.
//  • Shell types: peony, chrysanthemum, willow, palm, crossette, ring, heart, strobe, multi, and TEXT
//    (stars fly from the burst and settle into letters, hold, then fall away as golden rain).
//  • Ground crackers: poo vaanam (flower pot fountain), chakkaram (ground spinner), kambi mathappu (sparkler).
//  • Sky flash lights up the whole sky for a moment; sound arrives after the light.

import { audio } from '../audio/engine';
import { clamp, gauss, pick, rand, tierScale, vibrate } from '../lib/util';

export const PALETTES = {
  gold: ['#FFD98A', '#FFC766', '#FFE9B8'],
  rose: ['#FF8FB3', '#FFB8CC', '#FF6F9E'],
  teal: ['#45E3D2', '#86F7EA', '#20BDB0'],
  kumkum: ['#FF3F5F', '#FF6177', '#FF8C9C'],
  violet: ['#B58FFF', '#D4BCFF', '#9270FF'],
  white: ['#FFFFFF', '#FFF5DE', '#EAF1FF'],
  green: ['#86FF8F', '#C1FFA6', '#5BEA78'],
  blue: ['#74ACFF', '#A3C8FF', '#5B8CFF'],
} as const;
export type PaletteName = keyof typeof PALETTES;
export type ShellKind = 'peony' | 'chrysanthemum' | 'willow' | 'palm' | 'crossette' | 'ring' | 'heart' | 'strobe' | 'multi';

interface Star {
  x: number; y: number; vx: number; vy: number;
  age: number; life: number; drag: number; grav: number; size: number;
  color: string; trail: number[]; trailMax: number;
  glitter: number; glitterAcc: number; strobe: number; phase: number;
  split: number; // crossette split time (0 = none)
  text: boolean; tx: number; ty: number; holdEnd: number; released: boolean;
  /** sky-writing that fades where it stands instead of falling as golden rain */
  fadeExit?: boolean;
  alpha: number;
}

interface Spark {
  x: number; y: number; vx: number; vy: number; age: number; life: number;
  drag: number; grav: number; ramp: number; w: number; branch: boolean; layer: 0 | 1;
}

interface Rocket {
  x: number; y: number; vx: number; vy: number; g: number; t: number; T: number;
  kind: ShellKind | 'text'; palette: PaletteName; size: number; text?: TextSpec; acc: number;
}

export interface TextSpec {
  lines: string[];
  palette: PaletteName | [string, string];
  hold: number;
  fontPx: number;
  font?: string;
  /** font weight for the letter shapes (bold reads far better as stars) */
  weight?: number;
  /** a soft light under the settled letters, so the word reads against busy fireworks */
  glow?: string;
  /** 'rain' (default): the letters fall away as golden rain; 'fade': they fade where they are */
  exit?: 'rain' | 'fade';
}

interface TextGlow {
  img: HTMLCanvasElement;
  x: number;
  y: number;
  age: number;
  settle: number;
  holdEnd: number;
  scale: number;
}

interface Emitter {
  kind: 'pot' | 'wheel' | 'sparkler';
  x: number; y: number; t: number; dur: number; angle: number; acc: number; seed: number;
  stopSound: () => void;
}

const RAMPS = [
  ['#FFFFFF', '#FFF3CF', '#FFD98A', '#FFB55A', '#FF8A3A'], // gold / poo vaanam
  ['#F4FFE8', '#C8FFB0', '#8CFF7A', '#5BE06A', '#3BAA55'], // green chakkaram
  ['#FFFFFF', '#F5F7FF', '#DFE7FF', '#C9D4FF', '#A9B8F0'], // silver sparkler
  ['#FFFFFF', '#FFE4EC', '#FFB3C8', '#FF7FA5', '#E0507A'], // pink
];
const RAMP_ALPHA = [1, 0.95, 0.85, 0.62, 0.36];

export class Fireworks {
  private sky: CanvasRenderingContext2D;
  private ground: CanvasRenderingContext2D;
  W = 1;
  H = 1;
  groundY = 1;
  private dpr = 1;
  private stars: Star[] = [];
  private sparks: Spark[] = [];
  private rockets: Rocket[] = [];
  private emitters: Emitter[] = [];
  private flashes: { x: number; y: number; color: string; k: number }[] = [];
  private smokes: { x: number; y: number; r: number; age: number; life: number; vx: number }[] = [];
  private sprites = new Map<string, HTMLCanvasElement>();
  private q = tierScale;
  private maxStars = Math.round(3400 * tierScale);
  private maxSparks = Math.round(4200 * tierScale);
  private frameAvg = 16;
  sparkler: { x: number; y: number } | null = null;
  private sparklerSound: (() => void) | null = null;
  /** Hook to paint extra sky elements (lanterns) under the fireworks. */
  underSky: ((ctx: CanvasRenderingContext2D, dt: number) => void) | null = null;
  private glows: TextGlow[] = [];
  onFlash: ((k: number) => void) | null = null;
  quiet = false;

  constructor(private skyCanvas: HTMLCanvasElement, private groundCanvas: HTMLCanvasElement) {
    this.sky = skyCanvas.getContext('2d')!;
    this.ground = groundCanvas.getContext('2d')!;
  }

  resize(w: number, h: number, dpr: number) {
    this.W = w;
    this.H = h;
    this.dpr = dpr;
    this.groundY = h * 0.94;
    for (const c of [this.skyCanvas, this.groundCanvas]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
  }

  get busy() {
    return this.stars.length + this.sparks.length + this.rockets.length + this.emitters.length > 0;
  }

  // ── public API ───────────────────────────────────────────
  launch(opts: { x: number; y: number; kind?: ShellKind; palette?: PaletteName; size?: number; whistle?: boolean; flight?: number }) {
    const kind = opts.kind ?? 'peony';
    this.addRocket(opts.x, opts.y, kind, opts.palette ?? 'gold', opts.size ?? 1, opts.whistle ?? Math.random() < 0.5, opts.flight);
  }

  launchText(x: number, y: number, text: TextSpec, flight = 1.25) {
    this.addRocket(x, y, 'text', 'gold', 1.25, true, flight, text);
  }

  /** Burst directly (no rocket) — for taps and barrages. */
  /** An instant burst (no rocket). `sound: false` when music already carries the beat. */
  burstAt(x: number, y: number, kind: ShellKind, palette: PaletteName, size = 1, sound = true) {
    const q = this.quiet;
    if (!sound) this.quiet = true;
    this.burst(x * this.W, y * this.H, kind, palette, size);
    this.quiet = q;
  }

  fountain(x01: number, dur = 7) {
    const pan = x01 * 2 - 1;
    this.emitters.push({ kind: 'pot', x: x01 * this.W, y: this.groundY, t: 0, dur, angle: 0, acc: 0, seed: Math.random() * 100, stopSound: audio.fountain(pan, dur, 'pot') });
  }

  chakkaram(x01: number, dur = 6.5) {
    const pan = x01 * 2 - 1;
    this.emitters.push({ kind: 'wheel', x: x01 * this.W, y: this.groundY - 3, t: 0, dur, angle: Math.random() * 6, acc: 0, seed: Math.random() * 100, stopSound: audio.fountain(pan, dur, 'wheel') });
  }

  setSparkler(p: { x: number; y: number } | null) {
    if (p && !this.sparkler) this.sparklerSound = audio.fountain(0, 600, 'wheel');
    if (!p && this.sparklerSound) {
      this.sparklerSound();
      this.sparklerSound = null;
    }
    this.sparkler = p;
  }

  /** Any sky-writing still standing fades where it is (the next words are on their way). */
  fadeText(over = 0.7) {
    for (const st of this.stars) {
      if (st.text && st.age < st.holdEnd) {
        st.holdEnd = st.age;
        st.life = st.age + over;
        st.fadeExit = true;
      }
    }
    for (const g of this.glows) if (g.age < g.holdEnd) g.holdEnd = g.age;
  }

  clearAll() {
    this.stars.length = 0;
    this.sparks.length = 0;
    this.rockets.length = 0;
    this.emitters.forEach((e) => e.stopSound());
    this.emitters.length = 0;
    this.glows.length = 0;
    this.setSparkler(null);
  }

  // ── internals ────────────────────────────────────────────
  private addRocket(x01: number, y01: number, kind: Rocket['kind'], palette: PaletteName, size: number, whistle: boolean, flight?: number, text?: TextSpec) {
    const x0 = x01 * this.W + rand(-18, 18);
    const y0 = this.groundY + 6;
    const ty = y01 * this.H;
    const d = Math.max(80, y0 - ty);
    const T = flight ?? clamp(0.95 + d / this.H * 0.55 + rand(-0.08, 0.08), 0.9, 1.6);
    const g = (2 * d) / (T * T);
    const vy = -(2 * d) / T;
    const tx = x01 * this.W + rand(-12, 12);
    this.rockets.push({ x: x0, y: y0, vx: (tx - x0) / T, vy, g, t: 0, T, kind, palette, size, text, acc: 0 });
    if (!this.quiet) audio.launch(x01 * 2 - 1, whistle);
  }

  private sprite(color: string): HTMLCanvasElement {
    let s = this.sprites.get(color);
    if (s) return s;
    s = document.createElement('canvas');
    s.width = s.height = 64;
    const c = s.getContext('2d')!;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.12, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.22, color);
    g.addColorStop(0.5, hexA(color, 0.28));
    g.addColorStop(1, hexA(color, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    this.sprites.set(color, s);
    return s;
  }

  private newStar(x: number, y: number, vx: number, vy: number, color: string, life: number, o: Partial<Star> = {}): Star | null {
    if (!o.text && this.stars.length >= this.maxStars) return null; // sky-writing always gets all its stars
    const s: Star = {
      x, y, vx, vy, age: 0, life, drag: 2.6, grav: 70, size: 2.1, color, trail: [], trailMax: 6,
      glitter: 0, glitterAcc: 0, strobe: 0, phase: Math.random() * 10, split: 0,
      text: false, tx: 0, ty: 0, holdEnd: 0, released: false, alpha: 1,
      ...o,
    };
    this.stars.push(s);
    return s;
  }

  private newSpark(x: number, y: number, vx: number, vy: number, life: number, ramp: number, o: Partial<Spark> = {}) {
    if (this.sparks.length >= this.maxSparks) return;
    this.sparks.push({ x, y, vx, vy, age: 0, life, drag: 1.6, grav: 380, ramp, w: 1.4, branch: false, layer: 0, ...o });
  }

  private burst(cx: number, cy: number, kind: ShellKind | 'text', palette: PaletteName, size: number, text?: TextSpec) {
    const S = Math.min(this.W, this.H);
    const q = this.q;
    const cols = PALETTES[palette];
    const pan = (cx / this.W) * 2 - 1;
    const flashColor = cols[0];
    this.flashes.push({ x: cx, y: cy, color: flashColor, k: kind === 'text' ? 0.9 : 0.75 * size });
    if (this.smokes.length < 40) this.smokes.push({ x: cx, y: cy, r: S * rand(0.12, 0.2) * size, age: 0, life: rand(7, 11), vx: rand(6, 16) });
    this.onFlash?.(size);
    if (!this.quiet) {
      audio.boom(pan, clamp(0.55 + size * 0.45, 0.5, 1.2), 0.25 + Math.random() * 0.35);
      vibrate(size > 1.1 ? [20, 30, 40] : 25);
    }

    const sphere = (n: number, R: number, o: Partial<Star>, pal: readonly string[] = cols, lifeRange: [number, number] = [1.3, 1.9]) => {
      const drag = o.drag ?? 2.6;
      for (let i = 0; i < n; i++) {
        const z = rand(-1, 1);
        const a = rand(0, Math.PI * 2);
        const r = Math.sqrt(1 - z * z);
        const sp = R * drag * rand(0.92, 1.04);
        this.newStar(cx, cy, Math.cos(a) * r * sp, Math.sin(a) * r * sp, pick(pal), rand(...lifeRange), o);
      }
    };

    const R = S * rand(0.17, 0.23) * size;
    switch (kind) {
      case 'peony':
        sphere(Math.round(95 * q * size), R, { trailMax: 5 });
        break;
      case 'chrysanthemum':
        sphere(Math.round(110 * q * size), R, { trailMax: 12, glitter: 26, size: 1.9 }, cols, [1.6, 2.2]);
        if (!this.quiet) audio.crackle(pan, 1.6, 30, 0.6);
        break;
      case 'willow':
        sphere(Math.round(120 * q * size), R * 1.05, { drag: 3.1, grav: 42, trailMax: 24, glitter: 18, size: 1.7 }, PALETTES.gold, [3.0, 4.0]);
        break;
      case 'palm': {
        const n = 16 + Math.round(4 * q);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rand(-0.08, 0.08);
          const sp = R * 1.9 * rand(0.92, 1.05);
          this.newStar(cx, cy, Math.cos(a) * sp, Math.sin(a) * sp - 30, PALETTES.gold[0], rand(2.0, 2.4), { drag: 1.75, grav: 62, trailMax: 28, size: 3.1, glitter: 34 });
        }
        sphere(Math.round(30 * q), R * 0.35, { trailMax: 3 }, PALETTES.white, [0.9, 1.2]);
        break;
      }
      case 'crossette': {
        const n = 22;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1);
          const sp = R * 2.0 * rand(0.95, 1.05);
          this.newStar(cx, cy, Math.cos(a) * sp, Math.sin(a) * sp, pick(cols), 0.75, { drag: 2.0, trailMax: 8, size: 2.4, split: rand(0.55, 0.7) });
        }
        break;
      }
      case 'ring': {
        const n = Math.round(70 * q) + 20;
        const tilt = rand(0.15, 1.2);
        const rot = rand(0, Math.PI);
        const sp = R * 2.6;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          let x = Math.cos(a);
          let y = Math.sin(a) * Math.cos(tilt);
          const xr = x * Math.cos(rot) - y * Math.sin(rot);
          const yr = x * Math.sin(rot) + y * Math.cos(rot);
          x = xr;
          y = yr;
          this.newStar(cx, cy, x * sp * rand(0.97, 1.02), y * sp * rand(0.97, 1.02), cols[i % cols.length], rand(1.5, 1.9), { trailMax: 6 });
        }
        sphere(Math.round(26 * q), R * 0.32, { trailMax: 3 }, PALETTES.white, [1, 1.3]);
        break;
      }
      case 'heart': {
        const n = Math.round(90 * q) + 30;
        const sp = R * 2.6 / 17;
        for (let i = 0; i < n; i++) {
          const t = (i / n) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
          this.newStar(cx, cy, hx * sp * rand(0.97, 1.03), -hy * sp * rand(0.97, 1.03), pick(cols), rand(1.6, 2.0), { trailMax: 5, grav: 40 });
        }
        break;
      }
      case 'strobe':
        sphere(Math.round(80 * q * size), R, { strobe: rand(8, 13), trailMax: 2, size: 2.3, grav: 55 }, PALETTES.white, [1.8, 2.4]);
        if (!this.quiet) audio.crackle(pan, 1.8, 60, 0.5);
        break;
      case 'multi':
        sphere(Math.round(80 * q * size), R, { trailMax: 6 });
        sphere(Math.round(45 * q * size), R * 0.5, { trailMax: 4, drag: 3.2 }, PALETTES[pick(['white', 'gold', 'teal', 'rose'] as PaletteName[])]);
        break;
      case 'text':
        if (text) this.textBurst(cx, cy, text);
        break;
    }
  }

  private textBurst(cx: number, cy: number, spec: TextSpec) {
    const maxW = Math.min(this.W * 0.9, 1100);
    const pts = sampleText(spec, maxW, Math.round(2300 * Math.max(0.6, this.q)));
    if (spec.glow) this.glows.push({ img: textGlow(spec, maxW), x: cx, y: cy, age: 0, settle: 0.55, holdEnd: spec.hold + 0.9, scale: 1 });
    const [c1, c2] = Array.isArray(spec.palette) ? spec.palette : [PALETTES[spec.palette][0], PALETTES[spec.palette][2]];
    const minX = Math.min(...pts.map((p) => p[0]));
    const maxX = Math.max(...pts.map((p) => p[0]));
    for (const [px, py] of pts) {
      const k = (px - minX) / Math.max(1, maxX - minX);
      const color = k < 0.5 ? (Math.random() < 0.5 + k ? c1 : c2) : Math.random() < 1.5 - k ? c1 : c2;
      const a = rand(0, Math.PI * 2);
      const sp = rand(120, 420);
      const fade = spec.exit === 'fade';
      this.newStar(cx + rand(-4, 4), cy + rand(-4, 4), Math.cos(a) * sp, Math.sin(a) * sp, color, spec.hold + (fade ? 1.6 : 3.2), {
        text: true, tx: cx + px, ty: cy + py, holdEnd: spec.hold + 0.9, size: rand(1.8, 2.5), trailMax: 4, drag: 4, fadeExit: fade,
        grav: 0, glitter: Math.random() < 0.15 ? 6 : 0,
      });
    }
  }

  // ── simulation ───────────────────────────────────────────
  update(dt: number) {
    this.frameAvg += (dt * 1000 - this.frameAvg) * 0.05;
    if (this.frameAvg > 26 && this.q > 0.45) this.q *= 0.995; // adaptive quality on slow phones
    const W = this.W;

    // rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t += dt;
      r.vy += r.g * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.acc += dt * 90;
      while (r.acc > 1) {
        r.acc -= 1;
        this.newSpark(r.x + rand(-1.5, 1.5), r.y, rand(-25, 25), rand(30, 90), rand(0.3, 0.65), 0, { w: 1.2, grav: 160, drag: 3 });
      }
      if (r.t >= r.T) {
        this.rockets.splice(i, 1);
        this.burst(r.x, r.y, r.kind, r.palette, r.size, r.text);
      }
    }

    // stars
    const stars = this.stars;
    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.age += dt;
      if (s.text) {
        if (s.age < 0.24) {
          const d = Math.exp(-s.drag * dt);
          s.vx *= d;
          s.vy *= d;
        } else if (s.age < s.holdEnd) {
          const w = 8.5;
          const ax = (s.tx - s.x) * w * w - 2 * w * s.vx;
          const ay = (s.ty - s.y) * w * w - 2 * w * s.vy;
          s.vx += ax * dt;
          s.vy += ay * dt;
        } else if (s.fadeExit) {
          // drift a breath upwards and fade where it stands
          s.vx *= Math.exp(-6 * dt);
          s.vy = s.vy * Math.exp(-6 * dt) - 6 * dt;
        } else {
          if (!s.released) {
            s.released = true;
            s.vx = rand(-18, 18);
            s.vy = rand(-10, 25);
            s.trailMax = 14;
            s.glitter = Math.random() < 0.4 ? 16 : 0;
            s.color = Math.random() < 0.6 ? PALETTES.gold[0] : s.color;
          }
          s.vy += 70 * dt;
          const d = Math.exp(-1.2 * dt);
          s.vx *= d;
          s.vy *= d;
        }
        s.alpha = s.age < s.holdEnd ? 0.8 + 0.2 * Math.sin(s.age * 16 + s.phase) : clamp(1 - (s.age - s.holdEnd) / (s.life - s.holdEnd), 0, 1);
      } else {
        const d = Math.exp(-s.drag * dt);
        s.vx *= d;
        s.vy = s.vy * d + s.grav * dt;
        const lf = s.age / s.life;
        s.alpha = lf < 0.6 ? 1 : clamp(1 - (lf - 0.6) / 0.4, 0, 1);
        if (lf > 0.75) s.alpha *= 0.75 + 0.25 * Math.sin(s.age * 40 + s.phase); // dying flicker
        if (s.strobe) s.alpha *= Math.sin(s.age * s.strobe * Math.PI * 2 + s.phase) > 0.2 ? 1 : 0.05;
        if (s.split && s.age >= s.split) {
          s.split = 0;
          const base = Math.atan2(s.vy, s.vx);
          for (let k = 0; k < 4; k++) {
            const a = base + Math.PI / 4 + (k * Math.PI) / 2;
            this.newStar(s.x, s.y, Math.cos(a) * 170, Math.sin(a) * 170, s.color, rand(0.8, 1.0), { drag: 2.8, trailMax: 6, size: 1.8 });
          }
          if (!this.quiet && Math.random() < 0.25) audio.crackle((s.x / W) * 2 - 1, 0.25, 40);
          s.age = s.life; // consumed
        }
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.trail.push(s.x, s.y);
      if (s.trail.length > s.trailMax * 2) s.trail.splice(0, s.trail.length - s.trailMax * 2);
      if (s.glitter) {
        s.glitterAcc += s.glitter * dt;
        while (s.glitterAcc > 1) {
          s.glitterAcc -= 1;
          this.newSpark(s.x, s.y, rand(-20, 20), rand(-10, 30), rand(0.25, 0.6), 0, { w: 1, grav: 90, drag: 2.5 });
        }
      }
      if (s.age >= s.life || s.y > this.H + 40) stars.splice(i, 1);
    }

    // emitters (ground crackers)
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i];
      e.t += dt;
      const k = Math.min(1, e.t / 0.5) * Math.min(1, Math.max(0, (e.dur - e.t) / 1.0));
      if (e.kind === 'pot') this.emitPot(e, dt, k);
      else this.emitWheel(e, dt, k);
      if (e.t >= e.dur) this.emitters.splice(i, 1);
    }
    if (this.sparkler) this.emitSparkler(dt);

    // sparks
    const sp = this.sparks;
    for (let i = sp.length - 1; i >= 0; i--) {
      const p = sp[i];
      p.age += dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.branch && p.age > p.life * 0.5) {
        p.branch = false;
        const base = Math.atan2(p.vy, p.vx);
        for (let k = 0; k < 3; k++) {
          const a = base + rand(-0.9, 0.9);
          const s2 = rand(50, 140);
          this.newSpark(p.x, p.y, Math.cos(a) * s2, Math.sin(a) * s2, rand(0.08, 0.22), p.ramp, { w: 0.9, grav: p.grav * 0.6, drag: 3, layer: p.layer });
        }
      }
      if (p.age >= p.life || p.y > this.groundY + 4 && p.grav > 200) sp.splice(i, 1);
    }

    // drifting smoke left behind by bursts
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const m = this.smokes[i];
      m.age += dt;
      m.x += m.vx * dt;
      m.y -= 3 * dt;
      m.r += 6 * dt;
      if (m.age > m.life) this.smokes.splice(i, 1);
    }
    // flashes
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].k *= Math.exp(-dt * 7);
      if (this.flashes[i].k < 0.01) this.flashes.splice(i, 1);
    }
  }

  private emitPot(e: Emitter, dt: number, k: number) {
    const rate = 480 * this.q * k;
    e.acc += rate * dt;
    const h = this.H * rand(0.3, 0.38);
    const vmax = Math.sqrt(2 * 520 * h);
    while (e.acc > 1) {
      e.acc -= 1;
      const a = -Math.PI / 2 + gauss() * 0.32;
      const v = vmax * rand(0.55, 1) * (0.85 + 0.15 * Math.sin(e.t * 9 + e.seed));
      this.newSpark(e.x + rand(-2, 2), e.y - 8, Math.cos(a) * v, Math.sin(a) * v, rand(0.7, 1.5), 0, {
        grav: 520, drag: 0.9, w: rand(1.1, 2.1), branch: Math.random() < 0.05, layer: 1,
      });
    }
  }

  private emitWheel(e: Emitter, dt: number, k: number) {
    const omega = 32 * (0.5 + 0.5 * k);
    const steps = Math.max(1, Math.round(dt * 240));
    e.x += Math.sin(e.t * 1.7 + e.seed) * 10 * dt;
    for (let s = 0; s < steps; s++) {
      e.angle += (omega * dt) / steps;
      const n = (420 * this.q * k * dt) / steps;
      e.acc += n;
      while (e.acc > 1) {
        e.acc -= 1;
        const a = e.angle + rand(-0.15, 0.15);
        const r = 7;
        const px = e.x + Math.cos(a) * r;
        const py = e.y + Math.sin(a) * r * 0.35;
        const v = rand(200, 380);
        const tx = -Math.sin(a);
        const ty = Math.cos(a) * 0.35;
        this.newSpark(px, py, tx * v + rand(-20, 20), ty * v - rand(15, 70), rand(0.25, 0.6), Math.random() < 0.35 ? 1 : 0, { grav: 520, drag: 2, w: rand(1, 1.8), layer: 1 });
      }
    }
  }

  private emitSparkler(dt: number) {
    const p = this.sparkler!;
    const count = Math.floor(1500 * Math.max(0.5, this.q) * dt + Math.random());
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(60, 280);
      this.newSpark(p.x, p.y, Math.cos(a) * v, Math.sin(a) * v, rand(0.06, 0.22), 2, { grav: 160, drag: 4, w: rand(0.8, 1.4), branch: Math.random() < 0.28, layer: 1 });
    }
  }

  // ── drawing ──────────────────────────────────────────────
  draw(dt: number) {
    const { sky, ground, dpr, W, H } = this;
    sky.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.globalCompositeOperation = 'source-over';
    sky.globalAlpha = 1;
    sky.clearRect(0, 0, W, H);
    sky.globalCompositeOperation = 'lighter';

    // smoke haze (lit up by the flashes drawn over it)
    sky.globalCompositeOperation = 'source-over';
    const flashSum = this.flashes.reduce((a, f) => a + f.k, 0);
    for (const m of this.smokes) {
      const k = Math.sin(Math.min(1, m.age / m.life) * Math.PI) * (0.05 + Math.min(0.12, flashSum * 0.08));
      const g = sky.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r);
      g.addColorStop(0, `rgba(150,140,170,${k.toFixed(3)})`);
      g.addColorStop(1, 'rgba(150,140,170,0)');
      sky.fillStyle = g;
      sky.fillRect(m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
    }
    sky.globalCompositeOperation = 'lighter';
    for (const f of this.flashes) {
      const g = sky.createRadialGradient(f.x, f.y, 0, f.x, f.y, Math.max(W, H) * 0.9);
      g.addColorStop(0, hexA(f.color, 0.22 * f.k));
      g.addColorStop(0.35, hexA(f.color, 0.07 * f.k));
      g.addColorStop(1, hexA(f.color, 0));
      sky.fillStyle = g;
      sky.fillRect(0, 0, W, H);
    }

    if (this.underSky) {
      sky.globalCompositeOperation = 'source-over';
      this.underSky(sky, dt);
      sky.globalCompositeOperation = 'lighter';
    }

    // the light under settled sky-writing
    for (let i = this.glows.length - 1; i >= 0; i--) {
      const g = this.glows[i];
      g.age += dt;
      const a = g.age < g.settle ? 0 : g.age < g.settle + 0.7 ? (g.age - g.settle) / 0.7 : g.age < g.holdEnd ? 1 : 1 - (g.age - g.holdEnd) / 0.9;
      if (a <= 0 && g.age > g.holdEnd) {
        this.glows.splice(i, 1);
        continue;
      }
      if (a <= 0) continue;
      const flick = 0.92 + 0.08 * Math.sin(g.age * 5.3);
      sky.globalAlpha = Math.min(1, a) * flick;
      const w = g.img.width / 2;
      const h = g.img.height / 2;
      sky.drawImage(g.img, g.x - w / 2, g.y - h / 2, w, h);
    }
    sky.globalAlpha = 1;

    // rockets: hot head
    for (const r of this.rockets) {
      sky.globalAlpha = 1;
      const spr = this.sprite('#FFE3A3');
      sky.drawImage(spr, r.x - 10, r.y - 10, 20, 20);
    }

    // star trails, batched by colour & alpha
    const groups = new Map<string, Star[]>();
    for (const s of this.stars) {
      if (s.trail.length < 4 || s.alpha < 0.02) continue;
      const key = `${s.color}|${Math.min(3, Math.floor(s.alpha * 4))}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = []));
      g.push(s);
    }
    sky.lineCap = 'round';
    sky.lineJoin = 'round';
    for (const [key, list] of groups) {
      const [color, a] = key.split('|');
      sky.strokeStyle = color;
      sky.globalAlpha = (Number(a) + 1) / 4 * 0.5;
      sky.lineWidth = list[0].size * 0.8;
      sky.beginPath();
      for (const s of list) {
        const t = s.trail;
        sky.moveTo(t[0], t[1]);
        for (let j = 2; j < t.length; j += 2) sky.lineTo(t[j], t[j + 1]);
      }
      sky.stroke();
    }
    // heads
    for (const s of this.stars) {
      if (s.alpha < 0.02) continue;
      sky.globalAlpha = s.alpha;
      const r = s.size * (s.text ? 4.2 : 5.2);
      sky.drawImage(this.sprite(s.color), s.x - r, s.y - r, r * 2, r * 2);
    }

    // sparks in the sky (rocket trails, glitter) and on the ground
    ground.setTransform(dpr, 0, 0, dpr, 0, 0);
    ground.globalCompositeOperation = 'source-over';
    ground.globalAlpha = 1;
    ground.clearRect(0, 0, W, H);

    // ground light pools + pot bodies
    for (const e of this.emitters) {
      const k = Math.min(1, e.t / 0.5) * Math.min(1, Math.max(0, (e.dur - e.t) / 1.0));
      const flick = 0.85 + 0.15 * Math.sin(e.t * 37 + e.seed) * Math.sin(e.t * 13);
      ground.globalCompositeOperation = 'lighter';
      const pool = ground.createRadialGradient(e.x, e.y, 0, e.x, e.y, 160);
      pool.addColorStop(0, `rgba(255,190,90,${0.28 * k * flick})`);
      pool.addColorStop(1, 'rgba(255,150,60,0)');
      ground.save();
      ground.translate(e.x, e.y);
      ground.scale(1, 0.28);
      ground.translate(-e.x, -e.y);
      ground.fillStyle = pool;
      ground.fillRect(e.x - 170, e.y - 170, 340, 340);
      ground.restore();
      const core = ground.createRadialGradient(e.x, e.y - 8, 0, e.x, e.y - 8, 34);
      core.addColorStop(0, `rgba(255,255,240,${0.95 * k})`);
      core.addColorStop(0.3, `rgba(255,210,120,${0.5 * k * flick})`);
      core.addColorStop(1, 'rgba(255,150,60,0)');
      ground.fillStyle = core;
      ground.fillRect(e.x - 40, e.y - 48, 80, 80);
      if (e.kind === 'pot') {
        ground.globalCompositeOperation = 'source-over';
        ground.fillStyle = '#140a0c';
        ground.beginPath();
        ground.moveTo(e.x - 9, e.y + 4);
        ground.lineTo(e.x - 4, e.y - 8);
        ground.lineTo(e.x + 4, e.y - 8);
        ground.lineTo(e.x + 9, e.y + 4);
        ground.closePath();
        ground.fill();
      }
    }
    if (this.sparkler) {
      const p = this.sparkler;
      ground.globalCompositeOperation = 'lighter';
      const g = ground.createRadialGradient(p.x, p.y, 0, p.x, p.y, 60);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.12, 'rgba(255,240,200,0.6)');
      g.addColorStop(1, 'rgba(255,200,120,0)');
      ground.fillStyle = g;
      ground.fillRect(p.x - 60, p.y - 60, 120, 120);
    }

    // sparks as motion-blurred streaks, batched by ramp stage (sky layer behind silhouettes, ground layer in front)
    this.drawSparks(sky, 0);
    this.drawSparks(ground, 1);
    sky.globalAlpha = 1;
    sky.globalCompositeOperation = 'source-over';
    ground.globalAlpha = 1;
    ground.globalCompositeOperation = 'source-over';
  }

  private drawSparks(ctx: CanvasRenderingContext2D, layer: 0 | 1) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const buckets: Spark[][] = Array.from({ length: RAMPS.length * 5 }, () => []);
    for (const p of this.sparks) {
      if (p.layer !== layer) continue;
      const stage = Math.min(4, Math.floor((p.age / p.life) * 5));
      buckets[p.ramp * 5 + stage].push(p);
    }
    const blur = 0.022;
    for (let b = 0; b < buckets.length; b++) {
      const list = buckets[b];
      if (!list.length) continue;
      const ramp = Math.floor(b / 5);
      const stage = b % 5;
      ctx.strokeStyle = RAMPS[ramp][stage];
      ctx.globalAlpha = RAMP_ALPHA[stage];
      ctx.lineWidth = stage < 2 ? 1.7 : 1.25;
      ctx.beginPath();
      for (const p of list) {
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * blur, p.y - p.vy * blur);
      }
      ctx.stroke();
    }
  }

  step(dt: number) {
    this.update(dt);
    this.draw(dt);
  }
}

// ── helpers ────────────────────────────────────────────────
function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}

const textCache = new Map<string, [number, number][]>();
/** Rasterise text and sample points from it, centred on (0, 0). */
/** The text laid out once: font size after fitting, canvas size, the font string. */
function textLayout(spec: TextSpec, maxWidth: number) {
  const fam = spec.font ?? FONTS.serif;
  const wt = spec.weight ?? 400;
  const m = document.createElement('canvas').getContext('2d')!;
  let px = spec.fontPx;
  m.font = `${wt} ${px}px ${fam}`;
  let widest = Math.max(...spec.lines.map((l) => m.measureText(l).width));
  if (widest > maxWidth) {
    px = Math.floor((px * maxWidth) / widest);
    m.font = `${wt} ${px}px ${fam}`;
    widest = Math.max(...spec.lines.map((l) => m.measureText(l).width));
  }
  const lh = px * 1.08;
  return { px, lh, font: `${wt} ${px}px ${fam}`, w: Math.ceil(widest + 20), h: Math.ceil(lh * spec.lines.length + px * 0.4) };
}

const glowCache = new Map<string, HTMLCanvasElement>();
/** A soft, warm light in the shape of the words (drawn at half size; shadow blur does the softening). */
export function textGlow(spec: TextSpec, maxWidth: number): HTMLCanvasElement {
  const key = `${spec.lines.join('/')}|${spec.fontPx}|${maxWidth}|${spec.font}|${spec.weight}|${spec.glow}`;
  const hit = glowCache.get(key);
  if (hit) return hit;
  const L = textLayout(spec, maxWidth);
  const pad = Math.round(L.px * 1.3); // room for the blur to fade out before the edge (no visible box)
  const c = document.createElement('canvas');
  // twice the layout size, drawn back at half: a crisp-enough glow without a big canvas on phones
  c.width = (L.w + pad * 2) * 2;
  c.height = (L.h + pad * 2) * 2;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.font = L.font;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  const col = spec.glow ?? '#ffd27a';
  // wide haze, then a tighter halo, then a faint fill so the letter shapes themselves glow
  ctx.shadowColor = col;
  ctx.fillStyle = hexA(col, 0.16);
  for (const [blur, a] of [[L.px * 0.36, 0.45], [L.px * 0.13, 0.7]] as [number, number][]) {
    ctx.shadowBlur = blur;
    ctx.globalAlpha = a;
    spec.lines.forEach((l, i) => ctx.fillText(l, (L.w + pad * 2) / 2, pad + L.px * 0.92 + i * L.lh));
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.fillStyle = hexA(col, 0.22);
  spec.lines.forEach((l, i) => ctx.fillText(l, (L.w + pad * 2) / 2, pad + L.px * 0.92 + i * L.lh));
  glowCache.set(key, c);
  return c;
}

export function sampleText(spec: TextSpec, maxWidth: number, maxPoints: number): [number, number][] {
  const key = `${spec.lines.join('/')}|${spec.fontPx}|${maxWidth}|${maxPoints}|${spec.font}|${spec.weight}`;
  const hit = textCache.get(key);
  if (hit) return hit;
  const L = textLayout(spec, maxWidth);
  const px = L.px;
  const lh = L.lh;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  c.width = L.w;
  c.height = L.h;
  ctx.font = L.font;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  spec.lines.forEach((l, i) => ctx.fillText(l, c.width / 2, px * 0.92 + i * lh));
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  let step = Math.max(3, Math.round(px / 26));
  let pts: [number, number][] = [];
  for (;;) {
    pts = [];
    for (let y = 0; y < c.height; y += step) {
      for (let x = (y / step) % 2 ? step / 2 : 0; x < c.width; x += step) {
        if (data[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 150) pts.push([x - c.width / 2 + rand(-0.6, 0.6), y - c.height / 2 + rand(-0.6, 0.6)]);
      }
    }
    if (pts.length <= maxPoints || step > 14) break;
    step += 1;
  }
  textCache.set(key, pts);
  return pts;
}
