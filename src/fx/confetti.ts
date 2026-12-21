// Global overlay effects: paper confetti that flips and flutters like the real thing
// (each piece has a 3D flip; its two faces shade differently and metallic pieces glint),
// plus small four-point glints for magical moments. The loop sleeps when nothing is on screen.

import { gauss, pick, pixelRatio, rand, tierScale } from '../lib/util';

const COLORS = [
  ['#E8C062', '#B8902F', true], // gold foil
  ['#F4A9BC', '#D97F96', false], // blush
  ['#FFF8EC', '#E6DCC8', false], // jasmine
  ['#1F8F8A', '#136662', false], // peacock
  ['#D12C4A', '#9E1C34', false], // kumkum
  ['#C9A7EB', '#9E7CC4', false], // lilac
  ['#F1D9A4', '#C9AC6A', true], // champagne foil
] as const;

interface Piece {
  x: number; y: number; vx: number; vy: number;
  w: number; h: number; front: string; back: string; metal: boolean; round: boolean;
  rot: number; rotV: number; flip: number; flipV: number; wob: number; wobV: number; wobA: number;
  age: number; life: number; drag: number;
}
interface Glint { x: number; y: number; age: number; life: number; size: number; vx: number; vy: number; color: string }

class FxLayer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private pieces: Piece[] = [];
  private glints: Glint[] = [];
  private raf = 0;
  private last = 0;
  private dpr = 1;
  private W = 0;
  private H = 0;

  private ensure() {
    if (this.canvas) return;
    const c = document.createElement('canvas');
    c.className = 'fx-front';
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    this.canvas = c;
    this.ctx = c.getContext('2d');
    const onResize = () => {
      this.dpr = pixelRatio();
      this.W = window.innerWidth;
      this.H = window.innerHeight;
      c.width = Math.round(this.W * this.dpr);
      c.height = Math.round(this.H * this.dpr);
    };
    onResize();
    window.addEventListener('resize', onResize);
  }

  private wake() {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.tick(dt);
      if (this.pieces.length || this.glints.length) this.raf = requestAnimationFrame(loop);
      else {
        this.raf = 0;
        this.ctx?.clearRect(0, 0, this.canvas!.width, this.canvas!.height);
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  private addPiece(x: number, y: number, vx: number, vy: number) {
    const [front, back, metal] = pick(COLORS);
    const round = Math.random() < 0.18;
    const w = round ? rand(6, 9) : rand(6, 10);
    this.pieces.push({
      x, y, vx, vy, w, h: round ? w : rand(10, 17), front, back, metal, round,
      rot: rand(0, Math.PI * 2), rotV: rand(-6, 6), flip: rand(0, Math.PI * 2), flipV: rand(5, 13) * (Math.random() < 0.5 ? -1 : 1),
      wob: rand(0, 6), wobV: rand(2, 5), wobA: rand(20, 60), age: 0, life: rand(5, 8), drag: rand(1.6, 2.6),
    });
  }

  /** Radial burst (balloon pop). */
  burst(x: number, y: number, n = 60, speed = 520) {
    this.ensure();
    n = Math.round(n * Math.max(0.5, tierScale));
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = speed * Math.pow(Math.random(), 0.6);
      this.addPiece(x + rand(-6, 6), y + rand(-6, 6), Math.cos(a) * v, Math.sin(a) * v - speed * 0.25);
    }
    this.wake();
  }

  /** Confetti cannon from a point, aimed at angle (radians, 0 = right, -PI/2 = up). */
  cannon(x: number, y: number, angle: number, n = 140, speed = 1500) {
    this.ensure();
    n = Math.round(n * Math.max(0.5, tierScale));
    for (let i = 0; i < n; i++) {
      const a = angle + gauss() * 0.28;
      const v = speed * rand(0.45, 1);
      this.addPiece(x, y, Math.cos(a) * v, Math.sin(a) * v);
    }
    this.wake();
  }

  cannons() {
    this.ensure();
    const W = window.innerWidth;
    const H = window.innerHeight;
    const s = Math.max(1, H / 900);
    this.cannon(-10, H + 10, -Math.PI / 2 + 0.42, 150, 1700 * s);
    this.cannon(W + 10, H + 10, -Math.PI / 2 - 0.42, 150, 1700 * s);
  }

  /** Gentle confetti rain from the top. */
  rain(n = 120) {
    this.ensure();
    for (let i = 0; i < n * tierScale; i++) this.addPiece(rand(0, window.innerWidth), rand(-window.innerHeight * 0.6, -20), rand(-40, 40), rand(40, 160));
    this.wake();
  }

  glint(x: number, y: number, n = 12, color = '#FFE7A8', spread = 90) {
    this.ensure();
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(10, spread);
      this.glints.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: rand(0.5, 1.2), size: rand(5, 13), color });
    }
    this.wake();
  }

  clear() {
    this.pieces.length = 0;
    this.glints.length = 0;
  }

  private tick(dt: number) {
    const ctx = this.ctx!;
    const { dpr, H } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas!.width, this.canvas!.height);
    const g = 430;
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.age += dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + g * dt;
      p.wob += p.wobV * dt;
      p.rot += p.rotV * dt;
      p.flip += p.flipV * dt;
      p.x += (p.vx + Math.sin(p.wob) * p.wobA) * dt;
      p.y += p.vy * dt;
      if (p.y > H + 30 || p.age > p.life) {
        this.pieces.splice(i, 1);
        continue;
      }
      const sy = Math.cos(p.flip);
      const c = Math.cos(p.rot);
      const s = Math.sin(p.rot);
      ctx.setTransform(dpr * c, dpr * s, -dpr * s * sy, dpr * c * sy, dpr * p.x, dpr * p.y);
      let col: string = sy > 0 ? p.front : p.back;
      if (p.metal && Math.abs(sy) > 0.92) col = '#FFF6D8'; // foil catching the light
      ctx.fillStyle = col;
      ctx.globalAlpha = p.age > p.life - 0.6 ? Math.max(0, (p.life - p.age) / 0.6) : 1;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.glints.length - 1; i >= 0; i--) {
      const gl = this.glints[i];
      gl.age += dt;
      if (gl.age > gl.life) {
        this.glints.splice(i, 1);
        continue;
      }
      gl.x += gl.vx * dt;
      gl.y += gl.vy * dt;
      gl.vx *= 0.96;
      gl.vy *= 0.96;
      const k = Math.max(0, Math.sin((gl.age / gl.life) * Math.PI));
      const r = gl.size * k;
      ctx.setTransform(dpr, 0, 0, dpr, dpr * gl.x, dpr * gl.y);
      ctx.fillStyle = gl.color;
      ctx.globalAlpha = k;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.quadraticCurveTo(0, 0, 0, r);
      ctx.quadraticCurveTo(0, 0, -r, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r);
      ctx.fill();
      ctx.globalAlpha = k * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

export const fx = new FxLayer();
