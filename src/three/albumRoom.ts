// The room around the cake: a round library, so she can turn all the way round (Ravi, 22 Dec: "a 360 room").
// Every wall is a bookcase, and every photo of the story stands face-out as an album, going round the room in story
// order, between books, stacks with candles, plants, roses and a globe. Four tall arched windows look out on the
// night, string lights run along every shelf, fairy lights hang from the ceiling, a HAPPY BIRTHDAY garland runs
// round the top and a few balloons float under it.
//
// Kept light for phones: no extra lamps. The pools of warm light are baked into the vertices, the covers all live in
// one texture (each photo cropped around its face), and the whole room is a handful of draw calls. It is lit by the
// candle glow like the cake, so it dims when the candles go out, while the string lights keep it from going black.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chapters, photos } from '../data/story';
import { assetUrl } from '../lib/assets';
import { canvasTexture, radialTexture } from './common';

/** the back of the bookcases, measured from the cake (the camera circles inside, 6 to 10 from it) */
export const ROOM_R = 14;
const N = 30; // bays round the room
const STEP = (Math.PI * 2) / N;
const BW = 2 * ROOM_R * Math.sin(Math.PI / N); // a bay's width (the walls are a 30-sided ring)
const DEPTH = 0.9;
const BOARD = 0.1;
const SHELVES = [-0.3, 1.8, 3.9, 6.0, 8.1]; // the boards things stand on
const CROWN = 10.2; // low enough that the garland and the balloons show at the top of the view
const CEIL = 11.6;
const FLOOR = -0.34;
const WINDOWS = [4, 11, 19, 26]; // tall windows in place of shelves (two of them frame the first view)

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
  /** one invisible plane over each photo on the shelves (userData.id = the photo), for tapping one open */
  pickables: THREE.Object3D[];
  /** the room itself (so a tap can tell the cake in front from the shelves behind) */
  group: THREE.Group;
  /** resolves once the real photos are drawn onto the album covers (the next frame uploads them) */
  photosLoaded: Promise<void>;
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
  let photosDone: () => void = () => {};
  const photosLoaded = new Promise<void>((resolve) => (photosDone = resolve));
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
    if (!alive) return photosDone();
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
    if (!alive) return photosDone();
    for (const { img, i, p } of imgs) if (img) drawInto(img, img.naturalWidth, img.naturalHeight, i, (p.focal as [number, number]) ?? [0.5, 0.4]);
    atlas.needsUpdate = true;
    photosDone();
  })().catch(() => photosDone());

  // ── textures ──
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
  shelfTex.repeat.set(1.2, 1);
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
  wallTex.repeat.set(1.5, 3);
  // the floor: long planks of dark oak
  const floorTex = canvasTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = '#3d2416';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let r = 0; r < 16; r++) {
      const y = r * 64;
      ctx.fillStyle = `rgba(${R() < 0.5 ? '20,9,4' : '96,60,38'},${0.08 + R() * 0.12})`;
      ctx.fillRect(0, y, 1024, 64);
      for (let i = 0; i < 9; i++) {
        const yy = y + R() * 64;
        ctx.strokeStyle = `rgba(${R() < 0.6 ? '18,8,3' : '120,78,50'},${0.05 + R() * 0.1})`;
        ctx.lineWidth = 1 + R() * 2;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        for (let x = 0; x <= 1024; x += 32) ctx.lineTo(x, yy + Math.sin(x * 0.01 + i + r) * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(8,3,1,0.85)';
      ctx.fillRect(0, y, 1024, 2);
      // the end joints, staggered
      const off = R() * 512;
      for (let x = off; x < 1024; x += 512) ctx.fillRect(x, y, 2, 64);
    }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(4, 4);
  // the ceiling: deep plaster, darker toward the walls
  const ceilTex = canvasTexture(512, 512, (ctx) => {
    const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    g.addColorStop(0, '#3a2620');
    g.addColorStop(1, '#140a07');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    // radiating beams
    ctx.strokeStyle = 'rgba(8,3,1,0.55)';
    ctx.lineWidth = 6;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 40, 256 + Math.sin(a) * 40);
      ctx.lineTo(256 + Math.cos(a) * 256, 256 + Math.sin(a) * 256);
      ctx.stroke();
    }
  });
  // curtains: deep wine velvet in soft vertical folds
  const drapeTex = canvasTexture(128, 512, (ctx) => {
    for (let x = 0; x < 128; x++) {
      const k = 0.55 + 0.45 * Math.sin((x / 128) * Math.PI * 6) ** 2;
      ctx.fillStyle = `rgb(${Math.round(96 * k)},${Math.round(18 * k)},${Math.round(36 * k)})`;
      ctx.fillRect(x, 0, 1, 512);
    }
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(0,0,0,0.25)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 512);
  });
  // the night outside the windows: a deep sky with its stars, an arch-shaped pane (the corners are cut away)
  const WW = 1.9;
  const WSTRAIGHT = 5.2;
  const WSILL = 2.0;
  const skyTex = (moon: boolean) =>
    canvasTexture(256, 128 + Math.round((WSTRAIGHT / WW) * 256), (ctx) => {
      const w = 256;
      const h = ctx.canvas.height;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#070a22');
      g.addColorStop(0.55, '#141338');
      g.addColorStop(1, '#3a1f3e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        const x = R() * w;
        const y = R() * h * 0.85;
        const b = R();
        ctx.fillStyle = `rgba(255,${235 + Math.round(R() * 20)},${215 + Math.round(R() * 40)},${0.35 + b * 0.6})`;
        const s = b > 0.93 ? 2.2 : b > 0.7 ? 1.4 : 0.9;
        ctx.fillRect(x, y, s, s);
      }
      if (moon) {
        const mx = w * 0.64;
        const my = h * 0.2;
        const halo = ctx.createRadialGradient(mx, my, 0, mx, my, 70);
        halo.addColorStop(0, 'rgba(255,244,214,0.55)');
        halo.addColorStop(1, 'rgba(255,244,214,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#fff4d6';
        ctx.beginPath();
        ctx.arc(mx, my, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#141338';
        ctx.beginPath();
        ctx.arc(mx + 10, my - 6, 19, 0, Math.PI * 2);
        ctx.fill();
      }
      // a distant treeline at the bottom of the pane
      ctx.fillStyle = '#05040c';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h - 26 - Math.abs(Math.sin(x * 0.09)) * 22 - R() * 10);
      ctx.lineTo(w, h);
      ctx.fill();
      // glazing bars
      ctx.fillStyle = 'rgba(20,10,6,0.95)';
      ctx.fillRect(w / 2 - 3, 0, 6, h);
      for (const f of [0.42, 0.7]) ctx.fillRect(0, h * f - 3, w, 6);
      // cut the top into an arch
      ctx.globalCompositeOperation = 'destination-in';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, 128);
      ctx.arc(128, 128, 128, Math.PI, 0);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    });
  const skyA = skyTex(true);
  const skyB = skyTex(false);
  // the garland's pennants: one cell per letter and colour
  const GL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ\u2665 ';
  const GC = ['#d9a54a', '#c2566e', '#f1e2c2', '#2f6f73'];
  const PW = 64;
  const PH = 80;
  const flagTex = canvasTexture(1024, 7 * PH, (ctx) => {
    let k = 0;
    for (let ci = 0; ci < GC.length; ci++) {
      for (let li = 0; li < GL.length; li++, k++) {
        const x = (k % 16) * PW;
        const y = Math.floor(k / 16) * PH;
        ctx.fillStyle = GC[ci];
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 2);
        ctx.lineTo(x + PW - 2, y + 2);
        ctx.lineTo(x + PW / 2, y + PH - 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
        const ch = GL[li];
        if (ch !== ' ') {
          ctx.fillStyle = ci === 2 ? '#7a2a3c' : '#fff6e6';
          ctx.font = `700 ${ch === '\u2665' ? 30 : 34}px "Bodoni Moda Variable", Georgia, serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ch, x + PW / 2, y + 26);
        }
      }
    }
  });
  disposables.push(shelfTex, wallTex, floorTex, ceilTex, drapeTex, skyA, skyB, flagTex);

  // Unlit: the light is baked into the vertices (warm pools, dark up high) and scaled by the candles each frame,
  // so the room never competes with the cake for the lamps and costs phones almost nothing.
  const base = new Map<THREE.MeshBasicMaterial, THREE.Color>();
  const mat = (color: string, map?: THREE.Texture, extra: Partial<THREE.MeshBasicMaterialParameters> = {}) => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, color, map: map ?? null, fog: true, ...extra });
    base.set(m, new THREE.Color(color));
    disposables.push(m);
    return m;
  };
  const wallMat = mat('#ffffff', wallTex);
  const woodMat = mat('#ffffff', shelfTex);
  const floorMat = mat('#ffffff', floorTex);
  const ceilMat = mat('#ffffff', ceilTex);
  const drapeMat = mat('#ffffff', drapeTex);
  const skyMatA = mat('#ffffff', skyA, { alphaTest: 0.5 });
  const skyMatB = mat('#ffffff', skyB, { alphaTest: 0.5 });
  const flagMat = mat('#ffffff', flagTex, { alphaTest: 0.5, side: THREE.DoubleSide });
  const photoMat = mat('#ffffff', atlas);
  const goldMat = mat('#e2bd74');
  const COVERS = ['#5b1f2b', '#1f2b46', '#20402f', '#8a6748', '#d6c6a8', '#a8706f', '#2a1d1a', '#6b4a6e'];
  const coverMats = COVERS.map((c) => mat(c));
  const BOOKS = ['#4a1a1f', '#1d2740', '#2c3a26', '#7a5536', '#b9a37f', '#3b2a3f', '#5e2f22', '#23302f', '#8c6a4a'];
  const bookMats = BOOKS.map((c) => mat(c));
  const waxMat = mat('#f6e7cf');
  const potMat = mat('#9c5a3c');
  const leafMat = mat('#3f6b3a');
  const roseMat = mat('#c23a55');
  const blushMat = mat('#f2a7b6');
  const glassMat = mat('#bfd8d2');
  const seaMat = mat('#2d5f86');
  const landMat = mat('#c9b47a');
  const stringMat = mat('#d9c9a4');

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
  const cone = new THREE.CylinderGeometry(0.62, 1, 1, 14); // a pot (wider at the top once flipped)
  const ball = new THREE.SphereGeometry(1, 12, 9);
  const disc = new THREE.CircleGeometry(1, 72);
  const arch = new THREE.TorusGeometry(1, 0.06, 6, 28, Math.PI);
  disposables.push(box, quad, cyl, cone, ball, disc, arch);
  const at = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) => {
    E.set(rx, ry, rz);
    Q.setFromEuler(E);
    return M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)).clone();
  };
  // a bay's frame: x along the wall, y up, z out of the wall toward the cake (0 = the back of the shelves)
  const bayM = (b: number) => new THREE.Matrix4().makeRotationY(-b * STEP).multiply(new THREE.Matrix4().makeTranslation(0, 0, -ROOM_R));
  const inBay = (bm: THREE.Matrix4, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) => bm.clone().multiply(at(x, y, z, sx, sy, sz, rx, ry, rz));
  const world = (bm: THREE.Matrix4, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(bm);

  // ── floor and ceiling ──
  put(floorMat, disc, at(0, FLOOR, 0, ROOM_R + DEPTH, ROOM_R + DEPTH, 1, -Math.PI / 2));
  put(ceilMat, disc, at(0, CEIL, 0, ROOM_R + DEPTH + 0.4, ROOM_R + DEPTH + 0.4, 1, Math.PI / 2));
  // a gilded medallion in the middle of the ceiling, where the fairy lights meet
  put(goldMat, cyl, at(0, CEIL - 0.06, 0, 0.9, 0.1, 0.9));
  put(goldMat, ball, at(0, CEIL - 0.25, 0, 0.22, 0.22, 0.22));

  // ── what fills a cell that has no album ──
  const candleSpots: THREE.Vector3[] = [];
  const books = (bm: THREE.Matrix4, x0: number, x1: number, y: number) => {
    let x = x0;
    while (x < x1 - 0.12) {
      const t = 0.12 + R() * 0.12;
      const h = 0.95 + R() * 0.55;
      const d = 0.6 + R() * 0.14;
      const lean = R() < 0.12 ? (R() - 0.5) * 0.25 : 0;
      put(bookMats[Math.floor(R() * bookMats.length)], box, inBay(bm, x + t / 2, y + h / 2, 0.08 + d / 2, t, h, d, 0, 0, lean));
      if (R() < 0.5) put(goldMat, box, inBay(bm, x + t / 2, y + h * (0.78 + R() * 0.1), 0.09 + d, t * 1.02, 0.03, 0.005, 0, 0, lean));
      x += t + 0.01;
    }
  };
  const candle = (bm: THREE.Matrix4, x: number, y: number) => {
    const hh = 0.22 + R() * 0.2;
    put(waxMat, cyl, inBay(bm, x, y + hh / 2, DEPTH - 0.3, 0.08, hh, 0.08));
    candleSpots.push(world(bm, x, y + hh + 0.08, DEPTH - 0.3));
  };
  const decor = (bm: THREE.Matrix4, cx: number, y: number, kind: number) => {
    const half = BW / 2 - 0.15;
    if (kind < 0.45) {
      books(bm, cx - half, cx + half, y);
    } else if (kind < 0.62) {
      // books lying in a stack, a candle on top, more books standing beside
      let yy = y;
      for (let i = 0; i < 2 + Math.floor(R() * 3); i++) {
        const th = 0.12 + R() * 0.06;
        put(bookMats[Math.floor(R() * bookMats.length)], box, inBay(bm, cx - 0.5 + (R() - 0.5) * 0.06, yy + th / 2, 0.45, 1.1 - i * 0.06, th, 0.7, 0, (R() - 0.5) * 0.2, 0));
        yy += th;
      }
      candle(bm, cx - 0.5, yy);
      books(bm, cx + 0.2, cx + half, y);
    } else if (kind < 0.76) {
      // a little plant in a clay pot
      put(potMat, cone, inBay(bm, cx - 0.35, y + 0.22, 0.48, 0.24, 0.44, 0.24, Math.PI));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + R();
        put(leafMat, ball, inBay(bm, cx - 0.35 + Math.cos(a) * 0.17, y + 0.62 + R() * 0.28, 0.48 + Math.sin(a) * 0.12, 0.11, 0.25, 0.06, (R() - 0.5) * 0.8, a, (R() - 0.5) * 0.9));
      }
      books(bm, cx + 0.15, cx + half, y);
    } else if (kind < 0.9) {
      // roses in a glass vase
      put(glassMat, cyl, inBay(bm, cx + 0.4, y + 0.3, 0.45, 0.14, 0.6, 0.14));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        put(i % 3 ? roseMat : blushMat, ball, inBay(bm, cx + 0.4 + Math.cos(a) * 0.12, y + 0.76 + R() * 0.12, 0.45 + Math.sin(a) * 0.08, 0.1, 0.09, 0.1));
        put(leafMat, ball, inBay(bm, cx + 0.4 + Math.cos(a + 0.5) * 0.16, y + 0.66, 0.45 + Math.sin(a + 0.5) * 0.1, 0.07, 0.03, 0.12, 0, a, 0));
      }
      books(bm, cx - half, cx + 0.05, y);
    } else {
      // an old globe on its stand
      put(goldMat, cyl, inBay(bm, cx, y + 0.04, 0.45, 0.22, 0.08, 0.22));
      put(goldMat, cyl, inBay(bm, cx, y + 0.22, 0.45, 0.03, 0.36, 0.03));
      put(seaMat, ball, inBay(bm, cx, y + 0.68, 0.45, 0.33, 0.33, 0.33, 0, R() * 6, 0.4));
      put(landMat, ball, inBay(bm, cx + 0.06, y + 0.74, 0.47, 0.25, 0.2, 0.28, 0, R() * 6, 0.4));
      put(goldMat, arch, inBay(bm, cx, y + 0.68, 0.45, 0.38, 0.38, 0.38, 0, Math.PI / 2, 0.4));
    }
  };

  // ── the cells: albums spread evenly round the room in story order, the rest decorated ──
  const shelfBays: number[] = [];
  for (let b = 0; b < N; b++) if (!WINDOWS.includes(b)) shelfBays.push(b);
  // reading order: from the bay behind the cake, round to the right; top shelf to bottom in each bay
  const cells: { b: number; r: number }[] = [];
  for (const b of shelfBays) for (let r = SHELVES.length - 1; r >= 0; r--) cells.push({ b, r });
  const nPhotos = Math.min(order.length, cells.length);
  const photoAt = new Map<number, string>();
  let pi = 0;
  cells.forEach((_, k) => {
    if (Math.floor(((k + 1) * nPhotos) / cells.length) > Math.floor((k * nPhotos) / cells.length)) photoAt.set(k, order[pi++]);
  });

  const pickables: THREE.Object3D[] = [];
  const pickMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  disposables.push(pickMat);
  const bulbs: number[][] = [[], [], []];

  cells.forEach((cell, k) => {
    const bm = bayM(cell.b);
    const y = SHELVES[cell.r];
    const id = photoAt.get(k);
    if (!id) {
      decor(bm, 0, y, R());
      return;
    }
    // the album, standing on the shelf and leaning back against the wall, with books beside it
    const side = R() < 0.5 ? -1 : 1;
    const ax = side * 0.42 + (R() - 0.5) * 0.1;
    const w = 1.22 + R() * 0.12;
    const pw = w - 0.24;
    const ph = pw / (CELL_W / CELL_H);
    const h = ph + 0.36;
    const t = 0.18 + R() * 0.07;
    const lean = -0.07 - R() * 0.04;
    const yaw = (R() - 0.5) * 0.22;
    const roll = (R() - 0.5) * 0.05;
    const base = bm.clone().multiply(new THREE.Matrix4().compose(P.set(ax, y, 0.22 + t), Q.setFromEuler(E.set(lean, yaw, roll)), S.set(1, 1, 1)));
    const local = (x: number, yy: number, z: number, sx: number, sy: number, sz: number) => base.clone().multiply(M.compose(P.set(x, yy, z), Q.identity(), S.set(sx, sy, sz)));
    put(coverMats[Math.floor(R() * coverMats.length)], box, local(0, h / 2, -t / 2, w, h, t));
    // the photo, mounted on the front cover
    const g = quad.clone();
    const i = cellOf.get(id) ?? 0;
    const u0 = ((i % AT_COLS) * CELL_W + 3) / AT_W;
    const u1 = ((i % AT_COLS) * CELL_W + CELL_W - 3) / AT_W;
    const v1 = 1 - (Math.floor(i / AT_COLS) * CELL_H + 3) / AT_W;
    const v0 = 1 - (Math.floor(i / AT_COLS) * CELL_H + CELL_H - 3) / AT_W;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) ? u1 : u0, uv.getY(q) ? v1 : v0);
    const where = local(0, h - 0.09 - ph / 2, 0.004, pw, ph, 1);
    put(photoMat, g, where);
    g.dispose();
    put(goldMat, box, local(0, 0.13, 0.003, w * 0.42, 0.06, 0.01));
    const hit = new THREE.Mesh(quad, pickMat);
    hit.matrixAutoUpdate = false;
    hit.matrix.copy(where);
    hit.visible = false;
    hit.userData.id = id;
    group.add(hit);
    pickables.push(hit);
    // the other side of the cell: books, sometimes a candle
    const half = BW / 2 - 0.15;
    if (side < 0) books(bm, ax + w / 2 + 0.12, half, y);
    else books(bm, -half, ax - w / 2 - 0.12, y);
    if (R() < 0.12) candle(bm, side < 0 ? half - 0.18 : -half + 0.18, y);
  });

  // ── the bookcases themselves ──
  for (const b of shelfBays) {
    const bm = bayM(b);
    put(wallMat, quad, inBay(bm, 0, (FLOOR + CROWN) / 2 + 0.3, -0.01, BW + 0.04, CROWN - FLOOR + 0.6, 1));
    for (const y of SHELVES) {
      put(woodMat, box, inBay(bm, 0, y - BOARD / 2, DEPTH / 2, BW + 0.02, BOARD, DEPTH));
      put(woodMat, box, inBay(bm, 0, y - 0.02, DEPTH + 0.01, BW + 0.02, 0.06, 0.03)); // the lip, catching the light
      // string lights along the shelf above
      const n = 7;
      for (let q = 0; q <= n; q++) {
        const f = q / n;
        const x = -BW / 2 + 0.08 + f * (BW - 0.16);
        const sag = 0.16 * (1 - (2 * f - 1) ** 2);
        const p = world(bm, x, y + 1.86 - sag, DEPTH + 0.04);
        bulbs[(q + b) % 3].push(p.x, p.y, p.z);
      }
    }
    put(woodMat, box, inBay(bm, 0, CROWN, DEPTH / 2, BW + 0.04, 0.2, DEPTH + 0.1)); // the crown
    put(woodMat, box, inBay(bm, 0, CROWN + 0.45, 0.04, BW + 0.04, 0.7, 0.08)); // a frieze above it
    put(woodMat, box, inBay(bm, -BW / 2, (FLOOR + CROWN) / 2, DEPTH / 2, 0.12, CROWN - FLOOR, DEPTH + 0.04)); // upright
  }

  // ── the windows ──
  WINDOWS.forEach((b, wi) => {
    const bm = bayM(b);
    put(wallMat, quad, inBay(bm, 0, (FLOOR + CROWN) / 2 + 0.3, -0.01, BW + 0.04, CROWN - FLOOR + 0.6, 1));
    const paneH = WSTRAIGHT + WW / 2;
    put(wi === 0 ? skyMatA : skyMatB, quad, inBay(bm, 0, WSILL + paneH / 2, 0.02, WW, paneH, 1));
    // the frame: sides, sill, the arch over it
    put(woodMat, box, inBay(bm, -WW / 2 - 0.07, WSILL + WSTRAIGHT / 2, 0.08, 0.14, WSTRAIGHT, 0.16));
    put(woodMat, box, inBay(bm, WW / 2 + 0.07, WSILL + WSTRAIGHT / 2, 0.08, 0.14, WSTRAIGHT, 0.16));
    put(woodMat, box, inBay(bm, 0, WSILL - 0.06, 0.25, WW + 0.5, 0.12, 0.5));
    put(woodMat, arch, inBay(bm, 0, WSILL + WSTRAIGHT, 0.08, WW / 2 + 0.07, WW / 2 + 0.07, 1.4));
    // a plant on the sill
    put(potMat, cone, inBay(bm, 0.55, WSILL + 0.17, 0.3, 0.17, 0.34, 0.17, Math.PI));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      put(leafMat, ball, inBay(bm, 0.55 + Math.cos(a) * 0.12, WSILL + 0.5 + R() * 0.2, 0.3 + Math.sin(a) * 0.08, 0.08, 0.2, 0.05, (R() - 0.5) * 0.8, a, (R() - 0.5) * 0.8));
    }
    // curtains drawn back on either side
    for (const sx of [-1, 1]) put(drapeMat, quad, inBay(bm, sx * (WW / 2 + 0.42), (FLOOR + CROWN) / 2 + 0.4, 0.42, 0.95, CROWN - FLOOR - 0.6, 1, 0, sx * -0.28, 0));
    // a curtain rail and the crown
    put(goldMat, cyl, inBay(bm, 0, CROWN - 0.25, 0.5, 0.035, BW - 0.1, 0.035, 0, 0, Math.PI / 2));
    put(woodMat, box, inBay(bm, 0, CROWN, DEPTH / 2, BW + 0.04, 0.2, DEPTH + 0.1));
    put(woodMat, box, inBay(bm, 0, CROWN + 0.45, 0.04, BW + 0.04, 0.7, 0.08));
    put(woodMat, box, inBay(bm, -BW / 2, (FLOOR + CROWN) / 2, DEPTH / 2, 0.12, CROWN - FLOOR, DEPTH + 0.04));
    // fairy lights round the arch
    for (let q = 0; q <= 14; q++) {
      const a = Math.PI * (q / 14);
      const p = world(bm, Math.cos(a) * (WW / 2 + 0.18), WSILL + WSTRAIGHT + Math.sin(a) * (WW / 2 + 0.18), 0.2);
      bulbs[q % 3].push(p.x, p.y, p.z);
    }
    for (const sx of [-1, 1])
      for (let q = 0; q <= 8; q++) {
        const p = world(bm, sx * (WW / 2 + 0.18), WSILL + (q / 8) * WSTRAIGHT, 0.2);
        bulbs[(q + 1) % 3].push(p.x, p.y, p.z);
      }
  });

  // ── the garland: HAPPY BIRTHDAY KRITHISHA, all the way round under the crown ──
  const words = 'HAPPY BIRTHDAY KRITHISHA \u2665 ';
  let li = 0;
  const PER = 5;
  for (let b = 0; b < N; b++) {
    const bm = bayM(b);
    // the cord
    for (let q = 0; q < PER * 2; q++) {
      const f0 = q / (PER * 2);
      const f1 = (q + 1) / (PER * 2);
      const x0 = -BW / 2 + f0 * BW;
      const x1 = -BW / 2 + f1 * BW;
      const y0 = CROWN - 0.16 - 0.32 * (1 - (2 * f0 - 1) ** 2);
      const y1 = CROWN - 0.16 - 0.32 * (1 - (2 * f1 - 1) ** 2);
      put(stringMat, box, inBay(bm, (x0 + x1) / 2, (y0 + y1) / 2, DEPTH + 0.14, Math.hypot(x1 - x0, y1 - y0), 0.018, 0.018, 0, 0, Math.atan2(y1 - y0, x1 - x0)));
    }
    for (let q = 0; q < PER; q++) {
      const f = (q + 0.5) / PER;
      const x = -BW / 2 + f * BW;
      const yTop = CROWN - 0.16 - 0.32 * (1 - (2 * f - 1) ** 2);
      const ch = words[li % words.length];
      li++;
      const gi = GL.indexOf(ch);
      const ci = (b * PER + q) % GC.length;
      const cell = ci * GL.length + (gi < 0 ? GL.length - 1 : gi);
      const g = quad.clone();
      const u0 = ((cell % 16) * PW + 1) / 1024;
      const u1 = ((cell % 16) * PW + PW - 1) / 1024;
      const v1 = 1 - (Math.floor(cell / 16) * PH + 1) / (7 * PH);
      const v0 = 1 - (Math.floor(cell / 16) * PH + PH - 1) / (7 * PH);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) ? u1 : u0, uv.getY(k) ? v1 : v0);
      put(flagMat, g, inBay(bm, x, yTop - 0.3, DEPTH + 0.15, 0.46, 0.58, 1, 0.12, 0, (R() - 0.5) * 0.12));
      g.dispose();
    }
  }

  // ── merge by material, then bake pools of warm light into the vertices ──
  const pools: [number, number][] = []; // [angle, strength]
  for (let i = 0; i < 6; i++) pools.push([(i / 6) * Math.PI * 2 + 0.26, 0.8 + R() * 0.3]);
  const lightAt = (x: number, y: number, z: number) => {
    const a = Math.atan2(x, -z);
    const r = Math.hypot(x, z);
    let l = 0.24;
    for (const [pa, k] of pools) {
      let d = Math.abs(a - pa);
      if (d > Math.PI) d = Math.PI * 2 - d;
      l += k * 0.62 * Math.exp(-(d * d) / (2 * 0.3 * 0.3)) * Math.exp(-((y - 4.2) ** 2) / (2 * 3.4 * 3.4));
    }
    // darker up high and down low, and on the faces deeper in the shelves; the floor lit near the table
    l *= 0.4 + 0.6 * Math.exp(-((y - 4.0) ** 2) / (2 * 4.2 * 4.2));
    if (r > ROOM_R - 0.05) l *= 0.8 + 0.2 * Math.min(1, Math.max(0, (ROOM_R + DEPTH - r) / DEPTH));
    if (y < FLOOR + 0.05) l = 0.18 + 0.5 * Math.exp(-((r - 6) ** 2) / (2 * 4 * 4));
    if (y > CEIL - 0.05) l = 0.12 + 0.12 * Math.exp(-(r * r) / (2 * 6 * 6));
    return Math.min(1.25, l);
  };
  for (const [m, geos] of parts) {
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
    group.add(new THREE.Mesh(merged, m));
  }

  // ── fairy lights from the medallion to every bay, the shelf string lights and the candle flames: soft glows ──
  for (let b = 0; b < N; b++) {
    const end = world(bayM(b), 0, CROWN + 0.7, DEPTH);
    const n = 20;
    for (let q = 1; q < n; q++) {
      const f = q / n;
      const x = end.x * f;
      const z = end.z * f;
      const y = CEIL - 0.3 + (end.y - CEIL + 0.3) * f - 1.5 * 4 * f * (1 - f);
      bulbs[(q + b) % 3].push(x, y, z);
    }
  }
  const glowTex = radialTexture('rgba(255,214,150,1)', 'rgba(255,160,80,0)', 64);
  disposables.push(glowTex);
  const sets: THREE.PointsMaterial[] = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bulbs[k], 3));
    const m = new THREE.PointsMaterial({ map: glowTex, size: 0.5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffd8a0', toneMapped: false, fog: false });
    sets.push(m);
    disposables.push(g, m);
    group.add(new THREE.Points(g, m));
  }
  const flameGeo = new THREE.BufferGeometry();
  flameGeo.setAttribute('position', new THREE.Float32BufferAttribute(candleSpots.flatMap((c) => [c.x, c.y, c.z]), 3));
  const flameMat = new THREE.PointsMaterial({ map: glowTex, size: 0.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffb468', toneMapped: false });
  disposables.push(flameGeo, flameMat);
  group.add(new THREE.Points(flameGeo, flameMat));
  // moonlight through the first window
  const moonPos = world(bayM(WINDOWS[0]), WW * 0.14, WSILL + WSTRAIGHT * 0.95, 0.3);
  const moonGeo = new THREE.BufferGeometry();
  moonGeo.setAttribute('position', new THREE.Float32BufferAttribute([moonPos.x, moonPos.y, moonPos.z], 3));
  const moonMat = new THREE.PointsMaterial({ map: glowTex, size: 2.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#cfd8ff', opacity: 0.35, toneMapped: false, fog: false });
  disposables.push(moonGeo, moonMat);
  group.add(new THREE.Points(moonGeo, moonMat));

  // ── balloons: a few bunches floating under the garland ──
  const PALETTE = ['#e8879e', '#f3d27a', '#fff3e6', '#c23a55', '#e9b7c6', '#d9a54a'];
  const bunches = [2, 7, 9, 14, 16, 22, 24, 29].filter((b) => !WINDOWS.includes(b));
  const balloons: { base: THREE.Vector3; ph: number; s: number }[] = [];
  for (const b of bunches) {
    const bm = bayM(b);
    for (let i = 0; i < 3; i++) {
      const p = world(bm, (i - 1) * 0.42 + (R() - 0.5) * 0.15, CROWN - 1.6 + R() * 0.5 + (i === 1 ? 0.3 : 0), DEPTH + 0.9 + R() * 0.3);
      balloons.push({ base: p, ph: R() * 6, s: 0.36 + R() * 0.06 });
    }
  }
  const balloonGeo = new THREE.SphereGeometry(1, 20, 14);
  const balloonMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.12, envMapIntensity: 1.3, emissive: '#2a0a12', emissiveIntensity: 0.6 });
  const bl = new THREE.InstancedMesh(balloonGeo, balloonMat, balloons.length);
  const tmpC = new THREE.Color();
  balloons.forEach((_, i) => bl.setColorAt(i, tmpC.set(PALETTE[i % PALETTE.length])));
  group.add(bl);
  const strPos = new Float32Array(balloons.length * 6);
  const strGeo = new THREE.BufferGeometry();
  strGeo.setAttribute('position', new THREE.BufferAttribute(strPos, 3));
  const strMat = new THREE.LineBasicMaterial({ color: '#e8dcc0', transparent: true, opacity: 0.45 });
  group.add(new THREE.LineSegments(strGeo, strMat));
  disposables.push(balloonGeo, balloonMat, strGeo, strMat);
  const placeBalloons = (t: number) => {
    balloons.forEach((b, i) => {
      const y = b.base.y + Math.sin(t * 0.7 + b.ph) * 0.08;
      const x = b.base.x + Math.sin(t * 0.43 + b.ph * 1.7) * 0.05;
      M.compose(P.set(x, y, b.base.z), Q.setFromEuler(E.set(0, 0, Math.sin(t * 0.5 + b.ph) * 0.06)), S.set(b.s, b.s * 1.22, b.s));
      bl.setMatrixAt(i, M);
      strPos.set([x, y - b.s * 1.2, b.base.z, b.base.x, y - b.s * 1.2 - 1.3, b.base.z], i * 6);
    });
    bl.instanceMatrix.needsUpdate = true;
    strGeo.attributes.position.needsUpdate = true;
  };
  placeBalloons(0);
  bl.computeBoundingSphere();

  return {
    pickables,
    group,
    photosLoaded,
    update(t: number, glow: number) {
      sets.forEach((m, k) => (m.opacity = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(t * (0.9 + k * 0.37) + k * 2.1))));
      flameMat.opacity = 0.75 + 0.25 * Math.sin(t * 9.3) * Math.sin(t * 5.1 + 1);
      // the room is lit by the candles (and breathes with their flicker); with them out, the string lights
      // and the shelf candles keep it softly visible
      const flick = 0.97 + 0.03 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 0.6);
      const k = (0.42 + 0.4 * glow) * flick;
      for (const [m, c] of base) m.color.copy(c).multiplyScalar(k);
      placeBalloons(t);
    },
    dispose() {
      alive = false;
      scene.remove(group);
      disposables.forEach((d) => d.dispose());
      bl.dispose();
    },
  };
}
