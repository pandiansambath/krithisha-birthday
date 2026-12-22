// The room around the cake: a wall of wooden bookcases behind the table, every photo of the story made into
// an album standing face-out on the shelves (in story order, left to right, top to bottom), books where the
// cake hides the wall, a few candles, and string lights along the shelves.
//
// Kept light for phones: no extra lamps. The pools of warm light are baked into the vertices, the covers all
// live in one texture (each photo cropped around its face), and the whole wall is a handful of draw calls.
// It is lit by the same candle glow as the cake, so it dims when the candles go out, while a faint glow and the
// string lights keep it from going black.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chapters, photos } from '../data/story';
import { assetUrl } from '../lib/assets';
import { canvasTexture, radialTexture } from './common';

const WALL_Z = -8.6;
const COLS = 12;
const COL_W = 2.6;
const X0 = -(COLS * COL_W) / 2;
const ROWS = [-0.3, 1.2, 2.7, 4.2, 5.7, 7.2, 8.7, 10.2];
const DEPTH = 0.78;
const BOARD = 0.09;

// the atlas: 12 x 10 cells of 160 x 200 px (portrait, like the albums)
const AT_W = 2048;
const CELL_W = 160;
const CELL_H = 200;
const AT_COLS = 12;

/** A seeded random, so the room is the same on every visit. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface AlbumRoom {
  /** t: seconds; glow: 0..1, how lit the candles are (the string lights twinkle on regardless) */
  update(t: number, glow: number): void;
  dispose(): void;
}

export function addAlbumRoom(scene: THREE.Scene, opts: { maxAnisotropy: number }): AlbumRoom {
  const R = rng(23122026);
  const disposables: { dispose(): void }[] = [];
  const group = new THREE.Group();
  group.name = 'album-room';
  scene.add(group);

  // ── the photos, in story order (each once), then the rest of the gallery ──
  const order: string[] = [];
  for (const c of chapters) for (const p of c.photos) if (photos[p.id] && !order.includes(p.id)) order.push(p.id);
  for (const id of Object.keys(photos)) if (!order.includes(id)) order.push(id);

  // ── one atlas for all the covers: blurred previews at once, the real photos as they decode ──
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = AT_W;
  atlasCanvas.height = AT_W;
  const actx = atlasCanvas.getContext('2d')!;
  actx.fillStyle = '#3a2a22';
  actx.fillRect(0, 0, AT_W, AT_W);
  const atlas = new THREE.CanvasTexture(atlasCanvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = Math.min(8, opts.maxAnisotropy);
  disposables.push(atlas);
  const cellOf = new Map<string, number>();
  order.slice(0, 120).forEach((id, i) => cellOf.set(id, i));
  const drawInto = (img: CanvasImageSource, iw: number, ih: number, i: number, focal: [number, number]) => {
    const cx = (i % AT_COLS) * CELL_W;
    const cy = Math.floor(i / AT_COLS) * CELL_H;
    // cover-crop to the cell around the photo's focal point (the faces)
    const ar = CELL_W / CELL_H;
    let sw = iw;
    let sh = iw / ar;
    if (sh > ih) {
      sh = ih;
      sw = ih * ar;
    }
    const sx = Math.max(0, Math.min(iw - sw, focal[0] * iw - sw / 2));
    const sy = Math.max(0, Math.min(ih - sh, focal[1] * ih - sh / 2));
    actx.drawImage(img, sx, sy, sw, sh, cx, cy, CELL_W, CELL_H);
  };
  let alive = true;
  const load = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  (async () => {
    // the tiny previews first, so no cover is ever blank
    await Promise.all(
      [...cellOf].map(async ([id, i]) => {
        const p = photos[id];
        const img = p.lqip ? await load(p.lqip) : null;
        if (img && alive) drawInto(img, img.naturalWidth, img.naturalHeight, i, (p.focal as [number, number]) ?? [0.5, 0.4]);
      }),
    );
    if (!alive) return;
    atlas.needsUpdate = true;
    // then the real (small) photos: the front page already downloaded them for the memory book
    const imgs = await Promise.all(
      [...cellOf].map(async ([id, i]) => {
        const p = photos[id];
        const img = await load(assetUrl(p.sm));
        try {
          await img?.decode();
        } catch {
          /* drawn as loaded */
        }
        return { img, i, p };
      }),
    );
    if (!alive) return;
    for (const { img, i, p } of imgs) if (img) drawInto(img, img.naturalWidth, img.naturalHeight, i, (p.focal as [number, number]) ?? [0.5, 0.4]);
    atlas.needsUpdate = true;
  })();

  // ── materials ──
  const grain = (base: string, dark: string, light: string, w = 512) =>
    canvasTexture(w, w, (ctx) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, w);
      for (let i = 0; i < 180; i++) {
        const y = R() * w;
        const a = 0.05 + R() * 0.12;
        ctx.strokeStyle = R() < 0.55 ? `rgba(${dark},${a})` : `rgba(${light},${a * 0.8})`;
        ctx.lineWidth = 1 + R() * 2.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.008 + i) * 4);
        ctx.stroke();
      }
    });
  const shelfTex = grain('#6a4129', '28,12,4', '170,112,70');
  shelfTex.wrapS = shelfTex.wrapT = THREE.RepeatWrapping;
  shelfTex.repeat.set(6, 1);
  // dark walnut panelling behind the shelves
  const wallTex = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#2b1810';
    ctx.fillRect(0, 0, 512, 512);
    for (let p = 0; p < 4; p++) {
      for (let i = 0; i < 40; i++) {
        const x = p * 128 + R() * 128;
        ctx.strokeStyle = `rgba(${R() < 0.5 ? '10,4,2' : '90,56,36'},${0.06 + R() * 0.1})`;
        ctx.lineWidth = 1 + R() * 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 0; y <= 512; y += 32) ctx.lineTo(x + Math.sin(y * 0.01 + i) * 3, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(8,3,1,0.7)';
      ctx.fillRect(p * 128, 0, 2, 512);
    }
  });
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  wallTex.repeat.set(9, 4);
  disposables.push(shelfTex, wallTex);

  // Unlit: the light is baked into the vertices (warm pools, dark up high) and scaled by the candles each frame,
  // so the room never competes with the cake for the lamps and costs phones almost nothing.
  const base = new Map<THREE.MeshBasicMaterial, THREE.Color>();
  const mat = (color: string, map?: THREE.Texture) => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, color, map: map ?? null, fog: true });
    base.set(m, new THREE.Color(color));
    disposables.push(m);
    return m;
  };
  const wallMat = mat('#ffffff', wallTex);
  const woodMat = mat('#ffffff', shelfTex);
  const photoMat = mat('#ffffff', atlas);
  const goldMat = mat('#e2bd74');
  const COVERS = ['#5b1f2b', '#1f2b46', '#20402f', '#8a6748', '#d6c6a8', '#a8706f', '#2a1d1a', '#6b4a6e'];
  const coverMats = COVERS.map((c) => mat(c));
  const BOOKS = ['#4a1a1f', '#1d2740', '#2c3a26', '#7a5536', '#b9a37f', '#3b2a3f', '#5e2f22', '#23302f', '#8c6a4a'];
  const bookMats = BOOKS.map((c) => mat(c));
  const waxMat = mat('#f6e7cf');

  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (mat: THREE.Material, g: THREE.BufferGeometry, m: THREE.Matrix4) => {
    let gg = g.clone().applyMatrix4(m);
    if (gg.index) gg = gg.toNonIndexed();
    for (const name of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(name)) gg.deleteAttribute(name);
    const list = parts.get(mat) ?? [];
    list.push(gg);
    parts.set(mat, list);
  };
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const E = new THREE.Euler();
  const S = new THREE.Vector3(1, 1, 1);
  const P = new THREE.Vector3();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const quad = new THREE.PlaneGeometry(1, 1);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
  disposables.push(box, quad, cyl);
  const at = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) => {
    E.set(rx, ry, rz);
    Q.setFromEuler(E);
    return M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)).clone();
  };

  // ── the wall and the bookcases ──
  const wallW = COLS * COL_W + 6;
  put(wallMat, quad, at(0, 6, WALL_Z - 0.01, wallW, 18, 1));
  const top = ROWS[ROWS.length - 1] + 1.5;
  for (const y of ROWS) put(woodMat, box, at(0, y - BOARD / 2, WALL_Z + DEPTH / 2, COLS * COL_W + 0.2, BOARD, DEPTH));
  put(woodMat, box, at(0, top, WALL_Z + DEPTH / 2, COLS * COL_W + 0.3, 0.16, DEPTH + 0.06)); // the crown
  for (let c = 0; c <= COLS; c++) {
    const x = X0 + c * COL_W;
    put(woodMat, box, at(x, (ROWS[0] - 2 + top) / 2, WALL_Z + DEPTH / 2, 0.1, top - ROWS[0] + 2, DEPTH + 0.02));
  }
  // a lip on each shelf, catching the light
  for (const y of ROWS) put(woodMat, box, at(0, y - 0.02, WALL_Z + DEPTH + 0.01, COLS * COL_W + 0.2, 0.05, 0.03));

  // ── albums, books and candles in every cell ──
  // the cake stands in front of these: books there, the photos where they can be seen
  const hidden = (x: number, y: number) => Math.abs(x) < 2.7 && y < 3.0;
  const slots: { x: number; y: number; cx: number }[] = [];
  for (let r = ROWS.length - 2; r >= 0; r--) {
    for (let c = 0; c < COLS; c++) {
      const cx = X0 + (c + 0.5) * COL_W;
      for (const dx of [-0.6, 0.6]) slots.push({ x: cx + dx + (R() - 0.5) * 0.12, y: ROWS[r], cx });
    }
  }
  // seen on a laptop: rows from the table's edge up to ~6.5, columns within ~12 of the middle
  const seen = (s: { x: number; y: number }) => !hidden(s.x, s.y) && s.y <= 5.8 && Math.abs(s.x) < 12.2;
  const front = slots.filter(seen);
  const rest = slots.filter((s) => !seen(s) && !hidden(s.x, s.y));
  const photoFor = new Map<(typeof slots)[number], string>();
  front.forEach((s, i) => photoFor.set(s, order[i % order.length]));
  rest.forEach((s, i) => photoFor.set(s, order[(front.length + i * 7) % order.length]));

  const candleSpots: THREE.Vector3[] = [];
  const books = (x0: number, x1: number, y: number) => {
    let x = x0;
    while (x < x1 - 0.1) {
      const t = 0.1 + R() * 0.1;
      const h = 0.72 + R() * 0.42;
      const d = 0.5 + R() * 0.12;
      const lean = R() < 0.12 ? (R() - 0.5) * 0.25 : 0;
      put(bookMats[Math.floor(R() * bookMats.length)], box, at(x + t / 2, y + h / 2, WALL_Z + 0.08 + d / 2, t, h, d, 0, 0, lean));
      if (R() < 0.5) put(goldMat, box, at(x + t / 2, y + h * (0.78 + R() * 0.1), WALL_Z + 0.09 + d, t * 1.02, 0.025, 0.004, 0, 0, lean));
      x += t + 0.008;
    }
  };
  for (const s of slots) {
    const id = photoFor.get(s);
    if (!id) {
      books(s.x - 0.55, s.x + 0.55, s.y);
      continue;
    }
    const w = 0.84 + R() * 0.12;
    const pw = w - 0.18;
    const ph = pw / (CELL_W / CELL_H);
    const h = ph + 0.27;
    const t = 0.14 + R() * 0.07;
    const lean = -0.07 - R() * 0.04; // resting back against the wall
    const yaw = (R() - 0.5) * 0.24;
    const roll = (R() - 0.5) * 0.05;
    // the album stands on the shelf and leans back: build it about its bottom-front edge
    const base = new THREE.Matrix4().compose(P.set(s.x, s.y, WALL_Z + 0.2 + t), Q.setFromEuler(E.set(lean, yaw, roll)), S.set(1, 1, 1));
    const local = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => base.clone().multiply(M.compose(P.set(x, y, z), Q.identity(), S.set(sx, sy, sz)));
    const cover = coverMats[Math.floor(R() * coverMats.length)];
    put(cover, box, local(0, h / 2, -t / 2, w, h, t));
    // the photo, mounted on the front cover
    const g = quad.clone();
    const i = cellOf.get(id) ?? 0;
    const u0 = ((i % AT_COLS) * CELL_W + 3) / AT_W;
    const u1 = ((i % AT_COLS) * CELL_W + CELL_W - 3) / AT_W;
    const v1 = 1 - (Math.floor(i / AT_COLS) * CELL_H + 3) / AT_W;
    const v0 = 1 - (Math.floor(i / AT_COLS) * CELL_H + CELL_H - 3) / AT_W;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) ? u1 : u0, uv.getY(k) ? v1 : v0);
    put(photoMat, g, local(0, h - 0.07 - ph / 2, 0.003, pw, ph, 1));
    g.dispose();
    // a little gold plate under it
    put(goldMat, box, local(0, 0.1, 0.002, w * 0.42, 0.05, 0.008));
    if (R() < 0.07 && Math.abs(s.x) > 3 && s.y < 6) candleSpots.push(new THREE.Vector3(s.x + (R() < 0.5 ? -0.6 : 0.6), s.y, WALL_Z + DEPTH - 0.2));
  }
  // a few candles burning on the shelves
  for (const c of candleSpots.slice(0, 7)) {
    const hh = 0.18 + R() * 0.16;
    put(waxMat, cyl, at(c.x, c.y + hh / 2, c.z, 0.07, hh, 0.07));
    c.y += hh + 0.07;
  }

  // ── merge by material, then bake pools of warm light into the vertices ──
  const pools = [
    [-11.7, 2.9, 0.9],
    [-6.5, 2.4, 1.1],
    [6.5, 2.4, 1.1],
    [11.7, 2.9, 0.9],
    [0, 5.2, 0.7],
  ];
  const lightAt = (x: number, y: number, z: number) => {
    let l = 0.2;
    for (const [px, py, k] of pools) l += k * 0.72 * Math.exp(-((x - px) ** 2 + ((y - py) * 1.25) ** 2) / (2 * 2.5 * 2.5));
    // darker up high (behind the heading) and down low, and on the faces deeper in the shelves
    l *= 0.42 + 0.58 * Math.exp(-((y - 2.6) ** 2) / (2 * 2.9 * 2.9));
    l *= 0.8 + 0.2 * Math.min(1, Math.max(0, (z - WALL_Z) / DEPTH));
    return Math.min(1.25, l);
  };
  for (const [mat, geos] of parts) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const pos = merged.getAttribute('position') as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k++) {
      const l = lightAt(pos.getX(k), pos.getY(k), pos.getZ(k));
      // warm: a little more red than blue in the light
      col[k * 3] = l;
      col[k * 3 + 1] = l * 0.93;
      col[k * 3 + 2] = l * 0.84;
    }
    merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
    disposables.push(merged);
    group.add(new THREE.Mesh(merged, mat));
  }

  // ── string lights along the shelves, and the candle flames: soft glows, in three twinkling sets ──
  const glowTex = radialTexture('rgba(255,214,150,1)', 'rgba(255,160,80,0)', 64);
  disposables.push(glowTex);
  const sets: THREE.PointsMaterial[] = [];
  const bulbs: number[][] = [[], [], []];
  for (const y of ROWS.slice(0, -1)) {
    for (let c = 0; c < COLS; c++) {
      const xa = X0 + c * COL_W + 0.08;
      const n = 6;
      for (let k = 0; k <= n; k++) {
        const f = k / n;
        const x = xa + f * (COL_W - 0.16);
        const sag = 0.14 * (1 - (2 * f - 1) ** 2);
        bulbs[(k + c) % 3].push(x, y + 1.36 - sag, WALL_Z + DEPTH + 0.03);
      }
    }
  }
  for (let k = 0; k < 3; k++) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bulbs[k], 3));
    const m = new THREE.PointsMaterial({ map: glowTex, size: 0.46, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffd8a0', toneMapped: false, fog: false });
    sets.push(m);
    disposables.push(g, m);
    group.add(new THREE.Points(g, m));
  }
  const flameGeo = new THREE.BufferGeometry();
  flameGeo.setAttribute('position', new THREE.Float32BufferAttribute(candleSpots.slice(0, 7).flatMap((c) => [c.x, c.y, c.z]), 3));
  const flameMat = new THREE.PointsMaterial({ map: glowTex, size: 0.55, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffb468', toneMapped: false });
  disposables.push(flameGeo, flameMat);
  group.add(new THREE.Points(flameGeo, flameMat));

  return {
    update(t: number, glow: number) {
      sets.forEach((m, k) => (m.opacity = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(t * (0.9 + k * 0.37) + k * 2.1))));
      flameMat.opacity = 0.75 + 0.25 * Math.sin(t * 9.3) * Math.sin(t * 5.1 + 1);
      // the room is lit by the candles (and breathes with their flicker); with them out, the string lights
      // and the shelf candles keep it softly visible
      const flick = 0.97 + 0.03 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 0.6);
      const k = (0.42 + 0.4 * glow) * flick;
      for (const [m, c] of base) m.color.copy(c).multiplyScalar(k);
    },
    dispose() {
      alive = false;
      scene.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}
