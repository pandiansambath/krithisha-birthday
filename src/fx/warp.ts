// A field of stars rushing toward the viewer. It idles slowly and surges (light-speed streaks) on demand:
// the date scene surges it on every riser, so each word arrives out of a burst of speed.
export class Warp {
  private ctx: CanvasRenderingContext2D;
  private stars: { x: number; y: number; z: number; pz: number; warm: boolean }[] = [];
  private speed = 0.06;
  private target = 0.06;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private raf = 0;
  private last = 0;

  constructor(private canvas: HTMLCanvasElement, count = 420) {
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i < count; i++) this.stars.push(this.spawn(Math.random()));
    this.resize();
  }

  private spawn(z = 1) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.04 + Math.pow(Math.random(), 0.6) * 1.1;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, z, pz: z, warm: Math.random() < 0.45 };
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = this.canvas.clientWidth || window.innerWidth;
    this.h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  /** Rush forward: speed climbs to `peak` over `ramp` seconds, then falls back to idle. */
  surge(peak = 2.4, ramp = 0.5) {
    this.target = peak;
    window.setTimeout(() => (this.target = 0.06), ramp * 1000);
  }

  start() {
    this.last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  private frame(dt: number) {
    // speed eases toward its target: up fast, down a little slower
    const k = this.target > this.speed ? 7 : 3.2;
    this.speed += (this.target - this.speed) * Math.min(1, dt * k);
    const { ctx, w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const f = Math.max(w, h) * 0.5;
    ctx.lineCap = 'round';
    for (const s of this.stars) {
      s.pz = s.z;
      s.z -= this.speed * dt;
      if (s.z <= 0.02) {
        Object.assign(s, this.spawn(1));
        continue;
      }
      const x = cx + (s.x / s.z) * f;
      const y = cy + (s.y / s.z) * f;
      const px = cx + (s.x / s.pz) * f;
      const py = cy + (s.y / s.pz) * f;
      if (x < -50 || x > w + 50 || y < -50 || y > h + 50) {
        Object.assign(s, this.spawn(1));
        continue;
      }
      const near = 1 - s.z;
      const a = Math.min(1, near * near * 1.4);
      ctx.strokeStyle = s.warm ? `rgba(255, 214, 150, ${a})` : `rgba(235, 240, 255, ${a})`;
      ctx.lineWidth = 0.6 + near * 2.2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      // at idle the streak is a dot; at speed it stretches into a line
      ctx.lineTo(x + (x - px) * 0.01, y + (y - py) * 0.01 + 0.01);
      ctx.stroke();
    }
  }
}
