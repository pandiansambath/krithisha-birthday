// Foil letter balloons (the K-R-I-T-H-I-S-H-A kind you buy for a birthday wall).
//
// Each letter is a pillow: the glyph is drawn on a canvas, a distance field gives every pixel its distance
// from the edge, and a rounded profile of that distance becomes the height (flat-ish in the middle, rolling
// over at the edge where the two foil sheets are heat-sealed together). The front and back are two displaced
// planes that meet exactly at the seam. Lighting comes from a normal map built from the same heights, plus fine
// crinkles near the seam, on mirror-like metallic foil, so the sky and the sun slide over it as it turns.

import * as THREE from 'three';
import { FONTS } from '../lib/fonts';

const RES = 256;
const SEG = 84;

export interface FoilLetter {
  group: THREE.Group;
  /** the glyph's width and height in world units (for layout) */
  w: number;
  h: number;
  materials: THREE.MeshPhysicalMaterial[];
  dispose: () => void;
}

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

interface Maps {
  height: THREE.DataTexture;
  normal: THREE.DataTexture;
  alpha: THREE.CanvasTexture;
  bbox: { x0: number; x1: number; y0: number; y1: number };
}

const cache = new Map<string, Maps>();

function letterMaps(ch: string): Maps {
  const hit = cache.get(ch);
  if (hit) return hit;
  // 1) the glyph, white on black, antialiased
  const c = document.createElement('canvas');
  c.width = c.height = RES;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, RES, RES);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = `800 ${Math.round(RES * 0.74)}px ${FONTS.sans}`;
  g.fillText(ch, RES / 2, RES * 0.8);
  const px = g.getImageData(0, 0, RES, RES).data;
  const N = RES * RES;
  const inside = new Uint8Array(N);
  let x0 = RES, x1 = 0, y0 = RES, y1 = 0;
  for (let i = 0; i < N; i++) {
    if (px[i * 4] > 127) {
      inside[i] = 1;
      const x = i % RES, y = (i / RES) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  // 2) distance from the edge, inside the glyph (two-pass chamfer, close to Euclidean)
  const d = new Float32Array(N);
  for (let i = 0; i < N; i++) d[i] = inside[i] ? 1e6 : 0;
  const D1 = 1, D2 = Math.SQRT2;
  for (let y = 1; y < RES - 1; y++)
    for (let x = 1; x < RES - 1; x++) {
      const i = y * RES + x;
      if (!inside[i]) continue;
      d[i] = Math.min(d[i], d[i - 1] + D1, d[i - RES] + D1, d[i - RES - 1] + D2, d[i - RES + 1] + D2);
    }
  for (let y = RES - 2; y > 0; y--)
    for (let x = RES - 2; x > 0; x--) {
      const i = y * RES + x;
      if (!inside[i]) continue;
      d[i] = Math.min(d[i], d[i + 1] + D1, d[i + RES] + D1, d[i + RES + 1] + D2, d[i + RES - 1] + D2);
    }
  // 3) the pillow: a rounded roll-over at the seam, a gentle dome inside, crinkles near the seam
  const R = RES * 0.085;
  const hgt = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (!inside[i]) continue;
    const t = Math.min(d[i] / R, 1);
    let h = Math.sqrt(1 - (1 - t) * (1 - t));
    h += 0.16 * Math.min(d[i] / (R * 2.6), 1);
    const x = i % RES, y = (i / RES) | 0;
    const near = 1 - Math.min(d[i] / (R * 1.6), 1);
    // foil crinkles: short ridges running in from the seam
    const cr = vnoise(x * 0.16, y * 0.16) * 0.6 + vnoise(x * 0.42 + 9.1, y * 0.42 - 3.7) * 0.4;
    h += near * near * (cr - 0.5) * 0.035;
    hgt[i] = h;
  }
  // height texture (displacement), 0..1
  const hd = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const v = Math.max(0, Math.min(255, Math.round((hgt[i] / 1.2) * 255)));
    hd[i * 4] = hd[i * 4 + 1] = hd[i * 4 + 2] = v;
    hd[i * 4 + 3] = 255;
  }
  const height = new THREE.DataTexture(hd, RES, RES);
  height.flipY = true;
  height.needsUpdate = true;
  // 4) normals from the heights (tangent space)
  const nd = new Uint8Array(N * 4);
  const S = 16;
  for (let y = 0; y < RES; y++)
    for (let x = 0; x < RES; x++) {
      const i = y * RES + x;
      const l = hgt[y * RES + Math.max(0, x - 1)], r = hgt[y * RES + Math.min(RES - 1, x + 1)];
      const u = hgt[Math.max(0, y - 1) * RES + x], dn = hgt[Math.min(RES - 1, y + 1) * RES + x];
      const nx = (l - r) * S, ny = (dn - u) * S, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nd[i * 4] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      nd[i * 4 + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      nd[i * 4 + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      nd[i * 4 + 3] = 255;
    }
  const normal = new THREE.DataTexture(nd, RES, RES);
  normal.flipY = true;
  normal.needsUpdate = true;
  // 5) the cut-out (the antialiased glyph itself)
  const alpha = new THREE.CanvasTexture(c);
  const m: Maps = { height, normal, alpha, bbox: { x0, x1, y0, y1 } };
  for (const t of [height, normal]) {
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
  }
  cache.set(ch, m);
  return m;
}

const sharedPlane = new THREE.PlaneGeometry(1, 1, SEG, SEG);

/**
 * A foil balloon shaped like `ch`. `size` is the height of a capital in world units.
 * The group's origin sits at the centre of the letter; its ribbon hangs from the bottom.
 */
export function makeFoilLetter(ch: string, color: string, size: number, env: THREE.Texture | null): FoilLetter {
  const maps = letterMaps(ch);
  const capPx = maps.bbox.y1 - maps.bbox.y0 + 1;
  const scale = size / capPx; // world units per canvas pixel
  const plane = RES * scale;
  const thick = size * 0.21;
  const group = new THREE.Group();
  const mats: THREE.MeshPhysicalMaterial[] = [];
  for (const side of [1, -1]) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      metalness: 1,
      roughness: 0.2,
      clearcoat: 0.5,
      clearcoatRoughness: 0.1,
      envMap: env,
      envMapIntensity: 1.3,
      normalMap: maps.normal,
      normalScale: new THREE.Vector2(1, 1),
      displacementMap: maps.height,
      displacementScale: thick,
      alphaMap: maps.alpha,
      alphaTest: 0.5,
      side: THREE.FrontSide,
    });
    mats.push(mat);
    const mesh = new THREE.Mesh(sharedPlane, mat);
    mesh.scale.set(plane, plane, 1);
    if (side < 0) mesh.rotation.y = Math.PI;
    group.add(mesh);
  }
  // centre the glyph on the origin
  const cx = ((maps.bbox.x0 + maps.bbox.x1) / 2 - RES / 2) * scale;
  const cy = (RES / 2 - (maps.bbox.y0 + maps.bbox.y1) / 2) * scale;
  group.children.forEach((m) => m.position.set(-cx * (m.rotation.y ? -1 : 1), -cy, 0));
  // a curl of satin ribbon from the bottom
  const pts: THREE.Vector3[] = [];
  const len = size * 1.15;
  for (let k = 0; k <= 24; k++) {
    const u = k / 24;
    pts.push(new THREE.Vector3(Math.sin(u * Math.PI * 3) * size * 0.05 * u, -size * 0.5 - u * len, Math.cos(u * Math.PI * 3) * size * 0.04 * u));
  }
  const ribbon = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, size * 0.012, 5, false),
    new THREE.MeshStandardMaterial({ color: '#f3dfb4', roughness: 0.35, metalness: 0.25, envMap: env, envMapIntensity: 0.8 }),
  );
  group.add(ribbon);
  const w = (maps.bbox.x1 - maps.bbox.x0 + 1) * scale;
  return {
    group,
    w,
    h: size,
    materials: mats,
    dispose: () => {
      mats.forEach((m) => m.dispose());
      ribbon.geometry.dispose();
      (ribbon.material as THREE.Material).dispose();
    },
  };
}
