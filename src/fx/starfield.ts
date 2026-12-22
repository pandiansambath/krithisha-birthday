// Night sky: twinkling stars with depth parallax and the occasional shooting star.
import { rand } from '../lib/util';

interface S { x: number; y: number; z: number; ph: number; sp: number; size: number; color: string }

export class Starfield {
  private ctx: CanvasRenderingContext2D;
  private stars: S[] = [];
  private W = 1;
  private H = 1;
  private dpr = 1;
  private px = 0;
  private py = 0;
  private tx = 0;
  private ty = 0;
  private shoot: { x: number; y: number; vx: number; vy: number; age: number; life: number } | null = null;
  private nextShoot = rand(4, 9);
  private glow: HTMLCanvasElement;
  intensity = 1;
  /** how many stars, relative to the usual (a page whose sky has no stars of its own wants more) */
  density = 1;
  /** a real night sky: many small sharp points that keep their light, only the brightest few with a soft halo */
  crisp = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.glow = document.createElement('canvas');
    this.glow.width = this.glow.height = 32;
    const g = this.glow.getContext('2d')!;
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.2, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  }

  resize(w: number, h: number, dpr: number) {
    this.W = w;
    this.H = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const n = Math.round(Math.min(420 * this.density, ((w * h) / 2600) * this.density));
    this.stars = Array.from({ length: n }, () => {
      const z = Math.pow(Math.random(), 2.2);
      const r = Math.random();
      return {
        x: rand(-20, w + 20), y: rand(-20, h + 20), z, ph: rand(0, 6.28), sp: rand(0.6, 2.4),
        size: 0.5 + z * 1.6, color: r < 0.12 ? '#FFE6BF' : r < 0.22 ? '#D4E2FF' : '#FFFFFF',
      };
    });
  }

  /** Change the density (re-seeds the stars). */
  setDensity(d: number) {
    if (d === this.density) return;
    this.density = d;
    this.resize(this.W, this.H, this.dpr);
  }

  parallax(nx: number, ny: number) {
    this.tx = nx;
    this.ty = ny;
  }

  draw(dt: number, t: number) {
    const { ctx, dpr, W, H } = this;
    this.px += (this.tx - this.px) * Math.min(1, dt * 2);
    this.py += (this.ty - this.py) * Math.min(1, dt * 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const crisp = this.crisp;
    for (const s of this.stars) {
      const tw = 0.55 + 0.45 * Math.sin(t * s.sp + s.ph);
      const a = crisp ? (0.42 + 0.58 * s.z) * (0.62 + 0.38 * tw) * this.intensity : (0.25 + 0.75 * s.z) * tw * tw * this.intensity;
      const x = s.x + this.px * s.z * 26;
      const y = s.y + this.py * s.z * 18;
      if (s.size > (crisp ? 1.85 : 1.5)) {
        ctx.globalAlpha = a * 0.9;
        const r = s.size * (crisp ? 2.1 : 3.2);
        ctx.drawImage(this.glow, x - r, y - r, r * 2, r * 2);
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = s.color;
        ctx.fillRect(x - s.size / 2, y - s.size / 2, s.size, s.size);
      }
    }
    // shooting star
    this.nextShoot -= dt;
    if (!this.shoot && this.nextShoot <= 0 && this.intensity > 0.5) {
      const left = Math.random() < 0.5;
      this.shoot = { x: left ? rand(0, W * 0.4) : rand(W * 0.6, W), y: rand(0, H * 0.35), vx: (left ? 1 : -1) * rand(700, 1000), vy: rand(220, 380), age: 0, life: rand(0.6, 0.95) };
      this.nextShoot = rand(7, 14);
    }
    if (this.shoot) {
      const s = this.shoot;
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const k = Math.sin((s.age / s.life) * Math.PI);
      const len = 0.16;
      const grad = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * len, s.y - s.vy * len);
      grad.addColorStop(0, `rgba(255,255,255,${0.9 * k})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * len, s.y - s.vy * len);
      ctx.stroke();
      if (s.age > s.life) this.shoot = null;
    }
    ctx.globalAlpha = 1;
  }
}
