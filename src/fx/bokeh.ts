// Out-of-focus fairy lights, drawn the way a lens renders them: each light becomes a disc with a
// soft edge and a slightly brighter rim, near ones big and soft, far ones small and sharp.
import { fitCanvas, rafLoop, reducedMotion, tierScale } from '../lib/util';

export interface BokehOptions {
  count?: number;
  palette?: string[];
  /** 0..1, how much of the frame height the lights occupy, measured from the top */
  band?: [number, number];
  drift?: number;
  intensity?: number;
}

interface Light {
  x: number;
  y: number;
  r: number;
  depth: number;
  sprite: HTMLCanvasElement;
  phase: number;
  speed: number;
  a: number;
}

const SPRITE = 128;

function makeSprite(color: string, softness: number) {
  const c = document.createElement('canvas');
  c.width = c.height = SPRITE;
  const g = c.getContext('2d')!;
  const r = SPRITE / 2;
  const edge = 1 - softness;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, withAlpha(color, 0.5));
  grad.addColorStop(Math.max(0.05, edge * 0.8), withAlpha(color, 0.55));
  grad.addColorStop(Math.max(0.1, edge * 0.94), withAlpha(color, 0.68)); // the faint bright rim
  grad.addColorStop(Math.max(0.15, edge), withAlpha(color, 0.42));
  grad.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(r, r, r, 0, Math.PI * 2);
  g.fill();
  return c;
}

function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export class Bokeh {
  private lights: Light[] = [];
  private stopLoop: (() => void) | null = null;
  private ctx: CanvasRenderingContext2D;
  private sprites: HTMLCanvasElement[][];
  private opts: Required<BokehOptions>;
  private t = 0;

  constructor(private canvas: HTMLCanvasElement, opts: BokehOptions = {}) {
    this.opts = {
      count: Math.round((opts.count ?? 34) * (0.6 + 0.4 * tierScale)),
      palette: opts.palette ?? ['#ffc58a', '#ffb07a', '#ff9fb4', '#ffd9a0', '#fff0c8'],
      band: opts.band ?? [0, 1],
      drift: opts.drift ?? 1,
      intensity: opts.intensity ?? 1,
    };
    this.ctx = canvas.getContext('2d')!;
    // three focus levels per colour
    this.sprites = this.opts.palette.map((c) => [0.06, 0.18, 0.4].map((s) => makeSprite(c, s)));
    this.resize();
  }

  resize() {
    fitCanvas(this.canvas);
    const { width: w, height: h } = this.canvas;
    const scale = Math.min(w, h);
    const [b0, b1] = this.opts.band;
    this.lights = Array.from({ length: this.opts.count }, () => {
      const depth = Math.random();
      const pal = this.sprites[Math.floor(Math.random() * this.sprites.length)];
      const focus = depth > 0.66 ? 2 : depth > 0.33 ? 1 : 0;
      return {
        x: Math.random() * w,
        y: h * (b0 + Math.random() * (b1 - b0)),
        r: scale * (0.012 + depth * depth * 0.075),
        depth,
        sprite: pal[focus],
        phase: Math.random() * Math.PI * 2,
        speed: 0.25 + Math.random() * 0.5,
        a: (0.35 + Math.random() * 0.5) * (1.15 - depth * 0.45),
      };
    });
    if (!this.stopLoop) this.draw(0);
  }

  private draw(dt: number) {
    const { ctx } = this;
    const { width: w, height: h } = this.canvas;
    this.t += dt;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const drift = this.opts.drift * Math.min(w, h) * 0.006;
    for (const L of this.lights) {
      L.y -= dt * drift * (0.3 + L.depth) * L.speed;
      L.x += dt * drift * 0.35 * Math.sin(this.t * 0.1 + L.phase);
      if (L.y < -L.r * 2) {
        L.y = h * this.opts.band[1] + L.r * 2;
        L.x = Math.random() * w;
      }
      const tw = 0.82 + 0.18 * Math.sin(this.t * L.speed * 1.3 + L.phase);
      ctx.globalAlpha = Math.min(1, L.a * tw * this.opts.intensity);
      const d = L.r * 2;
      ctx.drawImage(L.sprite, L.x - L.r, L.y - L.r, d, d);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  start() {
    if (reducedMotion) {
      this.draw(0);
      return;
    }
    this.stopLoop = rafLoop((dt) => this.draw(dt));
  }

  stop() {
    this.stopLoop?.();
    this.stopLoop = null;
  }
}
