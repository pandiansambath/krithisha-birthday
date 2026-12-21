// A Tamil Nadu night horizon, drawn once per resize:
// a distant temple gopuram, low rooftops with a few warm windows, and coconut palms in the foreground.
// The fireworks' sky flashes happen behind this layer, so the silhouettes pop out with every burst.

import { rand } from '../lib/util';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function drawSkyline(canvas: HTMLCanvasElement, W: number, H: number, dpr: number, groundY: number) {
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const r = seeded(23122026);
  const horizon = groundY - Math.min(26, H * 0.03);

  // horizon glow (town lights)
  const hg = ctx.createLinearGradient(0, horizon - H * 0.18, 0, groundY);
  hg.addColorStop(0, 'rgba(255,150,110,0)');
  hg.addColorStop(1, 'rgba(255,140,110,0.10)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, horizon - H * 0.18, W, H * 0.18 + 30);

  // ── far: gopuram ─────────────────────────────────────────
  const gx = W * (W < 600 ? 0.58 : 0.64);
  const gh = Math.min(H * 0.2, 190);
  const gw = gh * 0.56;
  ctx.fillStyle = '#0d0818';
  ctx.beginPath();
  const tiers = 7;
  const base = horizon;
  let y = base;
  ctx.moveTo(gx - gw / 2, base + 2);
  const left: [number, number][] = [];
  for (let i = 0; i < tiers; i++) {
    const w0 = gw * (1 - (i / tiers) * 0.55);
    const w1 = gw * (1 - ((i + 1) / tiers) * 0.55);
    const th = (gh * 0.78) / tiers;
    left.push([gx - w0 / 2 - 2.5, y - th * 0.12], [gx - w0 / 2, y - th * 0.18], [gx - w1 / 2, y - th]);
    y -= th;
  }
  for (const [px, py] of left) ctx.lineTo(px, py);
  // crown (barrel vault) with kalasams
  const cw = gw * 0.44;
  const ch = gh * 0.12;
  ctx.lineTo(gx - cw / 2, y);
  ctx.quadraticCurveTo(gx - cw / 2, y - ch * 1.1, gx, y - ch * 1.15);
  ctx.quadraticCurveTo(gx + cw / 2, y - ch * 1.1, gx + cw / 2, y);
  for (let i = left.length - 1; i >= 0; i--) ctx.lineTo(gx + (gx - left[i][0]), left[i][1]);
  ctx.lineTo(gx + gw / 2, base + 2);
  ctx.closePath();
  ctx.fill();
  for (let k = -2; k <= 2; k++) {
    const kx = gx + k * cw * 0.2;
    const ky = y - ch * 1.05 + Math.abs(k) * ch * 0.18;
    ctx.beginPath();
    ctx.ellipse(kx, ky - 5, 2.2, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(kx - 0.6, ky - 14, 1.2, 6);
  }
  // temple lamp
  const lg = ctx.createRadialGradient(gx, base - gh * 0.25, 0, gx, base - gh * 0.25, 10);
  lg.addColorStop(0, 'rgba(255,200,120,0.7)');
  lg.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(gx - 10, base - gh * 0.25 - 10, 20, 20);

  // ── mid: rooftops with lit windows ──────────────────────
  let x = -10;
  while (x < W + 10) {
    const w = 22 + r() * 46;
    const h = 10 + r() * 30;
    const top = groundY - h;
    ctx.fillStyle = '#08050f';
    ctx.beginPath();
    if (r() < 0.45) {
      ctx.moveTo(x, groundY);
      ctx.lineTo(x, top + 6);
      ctx.lineTo(x + w / 2, top - 6);
      ctx.lineTo(x + w, top + 6);
      ctx.lineTo(x + w, groundY);
    } else {
      ctx.rect(x, top, w, h + 2);
      if (r() < 0.4) ctx.rect(x + w * 0.2, top - 5, w * 0.6, 5); // terrace wall
    }
    ctx.fill();
    const windows = Math.floor(r() * 3);
    for (let i = 0; i < windows; i++) {
      const wx = x + 4 + r() * (w - 10);
      const wy = top + 6 + r() * Math.max(2, h - 12);
      ctx.fillStyle = r() < 0.5 ? 'rgba(255,196,110,0.85)' : 'rgba(255,170,90,0.7)';
      ctx.fillRect(wx, wy, 3, 4);
      const g = ctx.createRadialGradient(wx + 1.5, wy + 2, 0, wx + 1.5, wy + 2, 9);
      g.addColorStop(0, 'rgba(255,190,110,0.25)');
      g.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = g;
      ctx.fillRect(wx - 8, wy - 7, 19, 19);
    }
    x += w + r() * 14;
  }
  // ground
  ctx.fillStyle = '#040208';
  ctx.fillRect(0, groundY - 1, W, H - groundY + 2);

  // ── near: coconut palms ─────────────────────────────────
  const small = W < 600;
  const palms: [number, number, number][] = small
    ? [
        [0.04, 0.42, -0.5],
        [0.2, 0.3, -0.25],
        [0.9, 0.38, 0.55],
      ]
    : [
        [0.03, 0.5, -0.45],
        [0.12, 0.36, -0.2],
        [0.85, 0.42, 0.3],
        [0.95, 0.54, 0.6],
      ];
  for (const [px, ph, lean] of palms) palm(ctx, px * W, groundY + 2, ph * H, lean, r);
}

function palm(ctx: CanvasRenderingContext2D, x: number, baseY: number, h: number, lean: number, r: () => number) {
  const cx = x + lean * h * 0.38;
  const cy = baseY - h;
  const qx = x + lean * h * 0.05;
  const qy = baseY - h * 0.5;
  const P = (t: number) => {
    const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
    return [a * x + b * qx + c * cx, a * baseY + b * qy + c * cy];
  };
  // trunk as a tapered polygon with slight ring bumps
  ctx.fillStyle = '#020104';
  ctx.beginPath();
  const N = 40;
  const side = (sgn: number) => {
    for (let i = 0; i <= N; i++) {
      const t = sgn > 0 ? i / N : 1 - i / N;
      const [px, py] = P(t);
      const [nx2, ny2] = P(Math.min(1, t + 0.01));
      const dx = nx2 - px, dy = ny2 - py;
      const len = Math.hypot(dx, dy) || 1;
      const w = h * (0.022 - t * 0.009) * (1 + 0.08 * Math.sin(t * 60));
      const ox = (-dy / len) * w * sgn, oy = (dx / len) * w * sgn;
      if (i === 0 && sgn > 0) ctx.moveTo(px + ox, py + oy);
      else ctx.lineTo(px + ox, py + oy);
    }
  };
  side(1);
  side(-1);
  ctx.closePath();
  ctx.fill();

  // fronds
  ctx.strokeStyle = '#020104';
  ctx.lineCap = 'round';
  const fronds = 13;
  for (let k = 0; k < fronds; k++) {
    const base = -Math.PI / 2 + (k / (fronds - 1) - 0.5) * Math.PI * 1.55 + rand(-0.08, 0.08);
    const L = h * (0.3 + r() * 0.12);
    const droop = 0.55 + r() * 0.5 + Math.abs(Math.cos(base)) * 0.6;
    const pts: [number, number][] = [];
    for (let s = 0; s <= 1.0001; s += 0.05) {
      pts.push([cx + Math.cos(base) * s * L, cy + Math.sin(base) * s * L + droop * s * s * L * 0.55]);
    }
    ctx.lineWidth = Math.max(1.4, h * 0.006);
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
    ctx.lineWidth = Math.max(1, h * 0.0042);
    ctx.beginPath();
    for (let i = 2; i < pts.length; i++) {
      const [px, py] = pts[i];
      const [qx2, qy2] = pts[i - 1];
      const ang = Math.atan2(py - qy2, px - qx2);
      const s = i / pts.length;
      const ll = L * 0.17 * (1 - s * 0.55);
      for (const sgn of [-1, 1]) {
        const a = ang + sgn * 1.05 + 0.35; // leaflets droop
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * ll, py + Math.sin(a) * ll + ll * 0.25);
      }
    }
    ctx.stroke();
  }
  // coconuts
  ctx.fillStyle = '#020104';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(cx + rand(-1, 1) * h * 0.02, cy + h * 0.02 + rand(0, 1) * h * 0.02, h * 0.013, 0, Math.PI * 2);
    ctx.fill();
  }
}
