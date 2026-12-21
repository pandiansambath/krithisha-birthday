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
  const small = W < 600;
  const horizon = groundY - Math.min(26, H * 0.03);

  // warm town light rising from behind the roofs
  const hg = ctx.createLinearGradient(0, horizon - H * 0.2, 0, groundY);
  hg.addColorStop(0, 'rgba(255,150,110,0)');
  hg.addColorStop(0.75, 'rgba(255,145,110,0.08)');
  hg.addColorStop(1, 'rgba(255,170,120,0.16)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, horizon - H * 0.2, W, H * 0.2 + 30);

  // ── far: a soft treeline and distant roofs, lost in haze (drawn small, scaled up = naturally blurred)
  const k = 3;
  const far = document.createElement('canvas');
  far.width = Math.ceil(W / k);
  far.height = Math.ceil(H / k);
  const fc = far.getContext('2d')!;
  fc.scale(1 / k, 1 / k);
  fc.fillStyle = 'rgba(24,17,36,0.86)';
  fc.beginPath();
  fc.moveTo(0, groundY);
  const farTop = horizon - H * 0.012;
  for (let x = 0; x <= W + 8; x += 5) {
    const n = Math.sin(x * 0.013) * 0.45 + Math.sin(x * 0.041 + 1.7) * 0.3 + Math.sin(x * 0.11 + 0.4) * 0.15 + (r() - 0.5) * 0.25;
    const roof = r() < 0.05 ? H * 0.012 : 0;
    fc.lineTo(x, farTop - H * 0.02 - n * H * 0.012 - roof);
  }
  fc.lineTo(W + 8, groundY);
  fc.closePath();
  fc.fill();
  // tree canopies rising out of the far line
  for (let x = r() * 30; x < W; x += 18 + r() * 40) {
    const rr = H * (0.008 + r() * 0.012);
    fc.beginPath();
    fc.arc(x, farTop - H * 0.022 - rr * 0.4, rr, 0, Math.PI * 2);
    fc.arc(x + rr * 0.9, farTop - H * 0.02 - rr * 0.2, rr * 0.8, 0, Math.PI * 2);
    fc.fill();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(far, 0, 0, W, H);
  // mist in front of the far layer
  const mist = ctx.createLinearGradient(0, horizon - H * 0.06, 0, groundY);
  mist.addColorStop(0, 'rgba(90,60,110,0)');
  mist.addColorStop(1, 'rgba(90,58,104,0.22)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, horizon - H * 0.06, W, groundY - horizon + H * 0.06);

  // ── mid: the gopuram, rooftops, water tanks, a few coconut crowns, poles and sagging wires
  const mid = document.createElement('canvas');
  mid.width = canvas.width;
  mid.height = canvas.height;
  const m = mid.getContext('2d')!;
  m.setTransform(dpr, 0, 0, dpr, 0, 0);
  m.fillStyle = '#0b0714';
  m.strokeStyle = '#0b0714';

  // gopuram
  const gx = W * (small ? 0.58 : 0.64);
  const gh = Math.min(H * 0.2, 190);
  const gw = gh * 0.56;
  const tiers = 7;
  const base = horizon;
  let y = base;
  m.beginPath();
  m.moveTo(gx - gw / 2, base + 2);
  const left: [number, number][] = [];
  const tierYs: [number, number][] = [];
  for (let i = 0; i < tiers; i++) {
    const w0 = gw * (1 - (i / tiers) * 0.55);
    const w1 = gw * (1 - ((i + 1) / tiers) * 0.55);
    const th = (gh * 0.78) / tiers;
    left.push([gx - w0 / 2 - 2.5, y - th * 0.12], [gx - w0 / 2, y - th * 0.18], [gx - w1 / 2, y - th]);
    tierYs.push([y - th * 0.15, w0]);
    y -= th;
  }
  for (const [px, py] of left) m.lineTo(px, py);
  const cw = gw * 0.44;
  const ch = gh * 0.12;
  m.lineTo(gx - cw / 2, y);
  m.quadraticCurveTo(gx - cw / 2, y - ch * 1.1, gx, y - ch * 1.15);
  m.quadraticCurveTo(gx + cw / 2, y - ch * 1.1, gx + cw / 2, y);
  for (let i = left.length - 1; i >= 0; i--) m.lineTo(gx + (gx - left[i][0]), left[i][1]);
  m.lineTo(gx + gw / 2, base + 2);
  m.closePath();
  m.fill();
  for (let kk = -2; kk <= 2; kk++) {
    const kx = gx + kk * cw * 0.2;
    const ky = y - ch * 1.05 + Math.abs(kk) * ch * 0.18;
    m.beginPath();
    m.ellipse(kx, ky - 5, 2.2, 5, 0, 0, Math.PI * 2);
    m.fill();
    m.fillRect(kx - 0.6, ky - 14, 1.2, 6);
  }

  // rooftops: flat terraces with parapets and tanks, tiled gables, a two-storey with a balcony
  const roofs: { x: number; w: number; top: number }[] = [];
  let x = -10;
  while (x < W + 10) {
    const w = 24 + r() * 52;
    const near = Math.abs(x + w / 2 - gx) < gw * 0.7;
    const h = (near ? 8 : 12) + r() * (near ? 16 : 34);
    const top = groundY - h;
    const kind = r();
    m.beginPath();
    if (kind < 0.3) {
      // tiled gable, a little overhang
      m.moveTo(x - 2, top + 7);
      m.lineTo(x + w / 2, top - 7 - r() * 4);
      m.lineTo(x + w + 2, top + 7);
      m.lineTo(x + w, top + 7);
      m.lineTo(x + w, groundY + 2);
      m.lineTo(x, groundY + 2);
      m.lineTo(x, top + 7);
    } else {
      m.rect(x, top, w, h + 2);
      m.rect(x - 1, top - 3, w + 2, 3); // parapet
      if (kind > 0.62) {
        // a water tank on legs, or a stair room
        const tw = 7 + r() * 8;
        const tx = x + 4 + r() * (w - tw - 8);
        if (r() < 0.6) {
          m.rect(tx, top - 3 - tw * 0.9 - 5, tw, tw * 0.9);
          m.rect(tx + 1, top - 8, 1.4, 5);
          m.rect(tx + tw - 2.4, top - 8, 1.4, 5);
        } else m.rect(tx, top - 3 - tw, tw * 1.4, tw);
      }
    }
    m.fill();
    // a thin antenna or a coconut crown peeking over some roofs
    if (r() < 0.18) m.fillRect(x + w * 0.7, top - 3 - 16, 1.1, 16);
    if (r() < 0.12) crown(m, x + w * (0.2 + r() * 0.6), top - 14 - r() * 10, 9 + r() * 6, r);
    roofs.push({ x, w, top });
    x += w + r() * 10;
  }
  // electricity poles with sagging wires: the most ordinary sight in any Tamil town
  const poles: [number, number][] = [];
  for (let px = W * (0.08 + r() * 0.06); px < W; px += W * (0.16 + r() * 0.1)) {
    if (Math.abs(px - gx) < gw * 0.8) continue;
    const ph = H * 0.075 + r() * H * 0.015;
    m.fillRect(px - 0.9, groundY - ph, 1.8, ph);
    m.fillRect(px - 7, groundY - ph + 4, 14, 1.4);
    poles.push([px, groundY - ph + 4.7]);
  }
  m.lineWidth = 0.8;
  for (let i = 1; i < poles.length; i++) {
    const [ax, ay] = poles[i - 1];
    const [bx, by] = poles[i];
    for (const off of [-5, 5]) {
      m.beginPath();
      m.moveTo(ax + off, ay);
      m.quadraticCurveTo((ax + bx) / 2 + off, (ay + by) / 2 + 9 + Math.abs(bx - ax) * 0.02, bx + off, by);
      m.stroke();
    }
  }

  // sky light catching the top edges: the silhouette minus itself shifted down a hair, tinted cool
  const rim = document.createElement('canvas');
  rim.width = mid.width;
  rim.height = mid.height;
  const rc = rim.getContext('2d')!;
  rc.drawImage(mid, 0, 0);
  rc.globalCompositeOperation = 'destination-out';
  rc.drawImage(mid, 0, Math.max(1.5, 1.6 * dpr));
  rc.globalCompositeOperation = 'source-in';
  rc.fillStyle = 'rgba(170,140,205,0.5)';
  rc.fillRect(0, 0, rim.width, rim.height);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(mid, 0, 0);
  ctx.globalAlpha = 0.6;
  ctx.drawImage(rim, 0, 0);
  ctx.globalAlpha = 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // the gopuram's tier lines and its lamp
  ctx.strokeStyle = 'rgba(120,90,150,0.18)';
  ctx.lineWidth = 0.8;
  for (const [ty, tw] of tierYs) {
    ctx.beginPath();
    ctx.moveTo(gx - tw / 2 + 2, ty);
    ctx.lineTo(gx + tw / 2 - 2, ty);
    ctx.stroke();
  }
  const lg = ctx.createRadialGradient(gx, base - gh * 0.25, 0, gx, base - gh * 0.25, 12);
  lg.addColorStop(0, 'rgba(255,200,120,0.75)');
  lg.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(gx - 12, base - gh * 0.25 - 12, 24, 24);

  // windows: warm bulbs and the odd cool tube light, never too many
  for (const rf of roofs) {
    const windows = Math.floor(r() * 2.6);
    for (let i = 0; i < windows; i++) {
      const wx = rf.x + 4 + r() * Math.max(2, rf.w - 10);
      const wy = rf.top + 6 + r() * Math.max(2, groundY - rf.top - 12);
      const cool = r() < 0.22;
      ctx.fillStyle = cool ? 'rgba(200,225,255,0.7)' : r() < 0.5 ? 'rgba(255,196,110,0.85)' : 'rgba(255,170,90,0.7)';
      ctx.fillRect(wx, wy, cool ? 4 : 3, cool ? 2 : 4);
      const g = ctx.createRadialGradient(wx + 1.5, wy + 2, 0, wx + 1.5, wy + 2, 10);
      g.addColorStop(0, cool ? 'rgba(190,215,255,0.18)' : 'rgba(255,190,110,0.24)');
      g.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = g;
      ctx.fillRect(wx - 9, wy - 8, 21, 21);
    }
  }

  // the street below the roofs falls into deep shadow (no hard band)
  const gr = ctx.createLinearGradient(0, groundY - 4, 0, H);
  gr.addColorStop(0, 'rgba(8,5,14,0.96)');
  gr.addColorStop(0.35, 'rgba(4,2,8,1)');
  gr.addColorStop(1, 'rgba(2,1,4,1)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, groundY - 4, W, H - groundY + 6);

  // ── near: coconut palms, the darkest of all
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

/** A small coconut crown seen over a roof. */
function crown(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, r: () => number) {
  ctx.save();
  ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + s * 1.6);
  ctx.quadraticCurveTo(x + s * 0.1, y + s * 0.7, x, y);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i / 7 - 0.5) * Math.PI * 1.6 + (r() - 0.5) * 0.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6 - s * 0.15, x + Math.cos(a) * s, y + Math.sin(a) * s + s * 0.35);
    ctx.stroke();
  }
  ctx.restore();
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
