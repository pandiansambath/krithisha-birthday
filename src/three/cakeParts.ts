// Pieces of a realistic three-tier celebration cake, all generated in code.
// Textures are drawn on canvases (buttercream palette-knife strokes, marble veins, strawberry seeds);
// geometry is lathed, piped along spirals, or extruded.

import * as THREE from 'three';
import { FONTS, fontReady } from '../lib/fonts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Height field -> tangent-space normal map. */
function normalFromHeight(hc: HTMLCanvasElement, strength: number) {
  const w = hc.width;
  const h = hc.height;
  const src = hc.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const ctx = out.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const H = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Buttercream smoothed with a palette knife: soft vertical strokes, a few spatula rings, fine grain. */
export function buttercreamNormal() {
  const c = canvas(512, 256);
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 90; i++) {
    const x = rnd(0, 512);
    const w = rnd(6, 34);
    const grd = g.createLinearGradient(x - w, 0, x + w, 0);
    const v = Math.random() < 0.5 ? 255 : 0;
    grd.addColorStop(0, `rgba(${v},${v},${v},0)`);
    grd.addColorStop(0.5, `rgba(${v},${v},${v},${rnd(0.05, 0.14)})`);
    grd.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = grd;
    g.fillRect(x - w, rnd(-40, 60), w * 2, rnd(160, 320));
  }
  for (let i = 0; i < 4; i++) {
    const y = rnd(20, 236);
    const grd = g.createLinearGradient(0, y - 6, 0, y + 6);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, y - 6, 512, 12);
  }
  const id = g.getImageData(0, 0, 512, 256);
  for (let i = 0; i < id.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = Math.max(0, Math.min(255, id.data[i] + n));
  }
  g.putImageData(id, 0, 0);
  // wrap seamlessly: blur the seam by mirroring a strip
  return normalFromHeight(c, 3.2);
}

/** White marble with grey and gold veins, for the cake board. */
export function marbleTexture() {
  const c = canvas(1024, 1024);
  const g = c.getContext('2d')!;
  const bg = g.createRadialGradient(512, 512, 60, 512, 512, 720);
  bg.addColorStop(0, '#fbfaf7');
  bg.addColorStop(1, '#ebe8e2');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 1024);
  const vein = (color: string, width: number, alpha: number) => {
    g.strokeStyle = color;
    g.globalAlpha = alpha;
    g.lineWidth = width;
    g.lineCap = 'round';
    let x = rnd(-100, 1100);
    let y = rnd(-100, 200);
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i < 40; i++) {
      x += rnd(-30, 50);
      y += rnd(10, 40);
      g.lineTo(x, y);
    }
    g.stroke();
  };
  for (let i = 0; i < 9; i++) vein('#8d8a86', rnd(1, 4), rnd(0.15, 0.35));
  for (let i = 0; i < 14; i++) vein('#b5b1ab', rnd(0.5, 1.6), rnd(0.15, 0.3));
  for (let i = 0; i < 3; i++) vein('#c9a15a', rnd(1, 2.2), 0.45);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A buttercream tier: slightly rounded foot, straight sides, a crisp raised lip, a soft top. */
export function tierGeometry(r: number, h: number) {
  const p = [
    [0, 0],
    [r - 0.015, 0],
    [r, 0.012],
    [r + 0.002, h * 0.5],
    [r, h - 0.02],
    [r - 0.004, h - 0.004],
    [r - 0.022, h + 0.008],
    [r - 0.05, h - 0.002],
    [r * 0.5, h - 0.01],
    [0, h - 0.008],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(p, 160);
  // keep texture repeats sensible around the circumference
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.max(1, Math.round(r * 3)));
  return g;
}

/** A piped "shell" (star tip): a teardrop with ridges, for borders. */
export function shellGeometry(size: number) {
  const g = new THREE.SphereGeometry(size, 24, 14);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.z, v.y);
    const ridge = 1 + 0.12 * Math.cos(a * 8);
    const tail = v.x < 0 ? 1 + (-v.x / size) * 0.9 : 1 - (v.x / size) * 0.25;
    pos.setXYZ(i, v.x * tail * 1.25, v.y * ridge * 0.72 * (v.x < 0 ? 1 + v.x / size * 0.35 : 1), v.z * ridge * 0.8);
  }
  g.computeVertexNormals();
  return g;
}

/** A piped rosette: a star-tipped bead spiralling inwards and upwards. */
export function rosetteGeometry(R: number) {
  const pts: THREE.Vector3[] = [];
  const turns = 2.2;
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const a = t * turns * Math.PI * 2;
    const r = R * (1 - t * 0.85);
    pts.push(new THREE.Vector3(Math.cos(a) * r, t * R * 0.55, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, 120, R * 0.34, 10, false);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  // star-tip ridges along the tube
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + 0.18 * Math.cos((i % 11) * ((Math.PI * 2) / 10) * 6);
    pos.setXYZ(i, pos.getX(i) + n.getX(i) * R * 0.04 * (k - 1) * 4, pos.getY(i) + n.getY(i) * R * 0.04 * (k - 1) * 4, pos.getZ(i) + n.getZ(i) * R * 0.04 * (k - 1) * 4);
  }
  g.computeVertexNormals();
  return g;
}

/** Glossy chocolate ganache poured over a tier: a domed cap and drips of different lengths. */
export function ganache(r: number, topY: number, mat: THREE.Material) {
  const grp = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.035, 160), mat);
  cap.position.y = topY + 0.012;
  grp.add(cap);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 8, 0, Math.PI * 2, 0, 0.18), mat);
  dome.scale.y = 0.35;
  dome.position.y = topY + 0.02 - r * 0.35 * Math.cos(0.18) + 0.0;
  grp.add(dome);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(r + 0.004, 0.022, 10, 160), mat);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = topY - 0.002;
  grp.add(lip);
  const n = Math.round(r * 40);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(-0.06, 0.06);
    const len = 0.03 + Math.pow(Math.random(), 1.7) * r * 0.55;
    const w = rnd(0.022, 0.034);
    const d = new THREE.Mesh(new THREE.CapsuleGeometry(w, len, 6, 12), mat);
    d.position.set(Math.cos(a) * (r + 0.004), topY - len / 2 - 0.01, Math.sin(a) * (r + 0.004));
    d.scale.set(1, 1, 0.62);
    d.lookAt(0, d.position.y, 0);
    grp.add(d);
    // a heavier bead at the tip
    const tip = new THREE.Mesh(new THREE.SphereGeometry(w * 1.18, 12, 10), mat);
    tip.position.set(Math.cos(a) * (r + 0.006), topY - len - 0.012, Math.sin(a) * (r + 0.006));
    tip.scale.set(1, 1.15, 0.7);
    tip.lookAt(0, tip.position.y, 0);
    grp.add(tip);
  }
  return grp;
}

/** A French macaron: two domed shells with ruffled feet and a cream filling. */
export function macaron(color: string, fill: string) {
  const grp = new THREE.Group();
  const shellMat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.62, sheen: 0.4, sheenColor: new THREE.Color('#ffffff') });
  const feetMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.92), roughness: 0.95 });
  const fillMat = new THREE.MeshPhysicalMaterial({ color: fill, roughness: 0.5, sheen: 0.5 });
  for (const s of [1, -1]) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), shellMat);
    dome.scale.set(1, 0.42, 1);
    dome.position.y = s * 0.04;
    if (s < 0) dome.rotation.x = Math.PI;
    grp.add(dome);
    const feet = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.016, 8, 40), feetMat);
    feet.rotation.x = Math.PI / 2;
    feet.scale.z = 0.7;
    feet.position.y = s * 0.03;
    const p = feet.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 + Math.random() * 0.5));
    feet.geometry.computeVertexNormals();
    grp.add(feet);
  }
  const f = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.04, 32), fillMat);
  grp.add(f);
  return grp;
}

let seedTex: THREE.Texture | null = null;
function strawberrySkin() {
  if (seedTex) return seedTex;
  const c = canvas(256, 256);
  const g = c.getContext('2d')!;
  g.fillStyle = '#b8101f';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const x = rnd(0, 256);
    const y = rnd(0, 256);
    g.fillStyle = 'rgba(90, 0, 10, 0.5)';
    g.beginPath();
    g.ellipse(x, y, 4, 5.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e9c44a';
    g.beginPath();
    g.ellipse(x, y, 1.6, 2.3, 0, 0, Math.PI * 2);
    g.fill();
  }
  seedTex = new THREE.CanvasTexture(c);
  seedTex.colorSpace = THREE.SRGBColorSpace;
  seedTex.wrapS = seedTex.wrapT = THREE.RepeatWrapping;
  return seedTex;
}

/** A glossy strawberry with seeds and a green crown. */
export function strawberry() {
  const grp = new THREE.Group();
  const prof = [
    [0, -0.1],
    [0.025, -0.085],
    [0.05, -0.05],
    [0.066, -0.01],
    [0.068, 0.025],
    [0.058, 0.05],
    [0.03, 0.064],
    [0, 0.066],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(prof, 32),
    new THREE.MeshPhysicalMaterial({ map: strawberrySkin(), roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
  );
  body.scale.set(1.08, 1, 1);
  grp.add(body);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.018, 0.02, 0, 0.055);
  leafShape.quadraticCurveTo(-0.018, 0.02, 0, 0);
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3f7d2c', roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const l = new THREE.Mesh(new THREE.ShapeGeometry(leafShape), leafMat);
    l.position.y = 0.064;
    l.rotation.set(-1.15, (i / 6) * Math.PI * 2, 0, 'YXZ');
    grp.add(l);
  }
  return grp;
}

/** Blueberries with their powdery bloom. */
export function blueberries(n: number) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: '#28345e', roughness: 0.55, sheen: 1, sheenColor: new THREE.Color('#9aa6c8'), sheenRoughness: 0.6 });
  const geo = new THREE.SphereGeometry(0.03, 18, 14);
  for (let i = 0; i < n; i++) {
    const b = new THREE.Mesh(geo, mat);
    b.position.set(rnd(-0.06, 0.06), rnd(0, 0.02), rnd(-0.05, 0.05));
    b.scale.setScalar(rnd(0.85, 1.15));
    grp.add(b);
  }
  return grp;
}

/** Gold leaf flakes stuck to the side of a tier. */
export function goldLeaf(r: number, y0: number, y1: number, a0: number, a1: number, n: number, mat: THREE.Material) {
  const grp = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = new THREE.Shape();
    const k = Math.floor(rnd(6, 10));
    const size = rnd(0.02, 0.07);
    for (let j = 0; j < k; j++) {
      const a = (j / k) * Math.PI * 2;
      const rr = size * rnd(0.55, 1.15);
      if (j === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const g = new THREE.ShapeGeometry(s);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let j = 0; j < p.count; j++) p.setZ(j, rnd(-0.003, 0.003));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    const a = rnd(a0, a1);
    const y = rnd(y0, y1);
    m.position.set(Math.sin(a) * (r + 0.004), y, Math.cos(a) * (r + 0.004));
    m.rotation.y = a;
    m.rotation.z = rnd(0, Math.PI);
    grp.add(m);
  }
  return grp;
}

/** A laser-cut mirror-gold name topper on two sticks. */
export function nameTopper(name: string, mat: THREE.MeshStandardMaterial) {
  const c = canvas(1024, 360);
  const g = c.getContext('2d')!;
  const draw = () => {
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 360);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.lineJoin = 'round';
  g.lineWidth = 16;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `230px ${FONTS.script}`;
  g.strokeText(name, 512, 168);
  g.fillText(name, 512, 168);
  // a little heart over the end
  g.beginPath();
  const hx = 512 + g.measureText(name).width / 2 + 26;
  g.moveTo(hx, 92);
  g.bezierCurveTo(hx - 4, 70, hx - 34, 70, hx - 30, 98);
  g.bezierCurveTo(hx - 28, 116, hx - 6, 126, hx, 140);
  g.bezierCurveTo(hx + 6, 126, hx + 28, 116, hx + 30, 98);
  g.bezierCurveTo(hx + 34, 70, hx + 4, 70, hx, 92);
  g.fill();
  };
  draw();
  const alpha = new THREE.CanvasTexture(c);
  // redraw once the handwriting font has arrived
  fontReady(`230px ${FONTS.script}`, name).then(() => {
    draw();
    alpha.needsUpdate = true;
  });
  const grp = new THREE.Group();
  const front = mat.clone();
  front.alphaMap = alpha;
  front.alphaTest = 0.5;
  front.side = THREE.DoubleSide;
  const W = 1.15;
  const H = W * (360 / 1024);
  for (const z of [0, -0.012]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), front);
    p.position.set(0, H / 2, z);
    grp.add(p);
  }
  // sticks long enough to reach down into the top tier (the topper stands above the flames)
  const stickGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.96, 8);
  const stickMat = new THREE.MeshStandardMaterial({ color: '#b8873c', metalness: 0.9, roughness: 0.35, envMapIntensity: 1.2 });
  for (const x of [-0.26, 0.26]) {
    const st = new THREE.Mesh(stickGeo, stickMat);
    st.position.set(x, -0.43, -0.006);
    grp.add(st);
  }
  return grp;
}

/** A twisted, fluted party candle with a drip of wax near the top. */
export function spiralCandleGeometry(h: number, r = 0.034) {
  const rings = 56;
  const seg = 40;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let iy = 0; iy <= rings; iy++) {
    const y = (iy / rings) * h;
    for (let ix = 0; ix <= seg; ix++) {
      const th = (ix / seg) * Math.PI * 2;
      const rr = r * (1 + 0.13 * Math.cos(5 * th + y * 24));
      pos.push(Math.cos(th) * rr, y, Math.sin(th) * rr);
      uv.push(ix / seg, iy / rings);
    }
  }
  for (let iy = 0; iy < rings; iy++)
    for (let ix = 0; ix < seg; ix++) {
      const a = iy * (seg + 1) + ix;
      const b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  // top cap
  const c0 = pos.length / 3;
  pos.push(0, h - 0.004, 0);
  uv.push(0.5, 1);
  const top = rings * (seg + 1);
  for (let ix = 0; ix < seg; ix++) idx.push(c0, top + ix + 1, top + ix);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Bake a static group into one mesh per material (instanced meshes are kept as they are). */
export function mergeByMaterial(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const keep: THREE.Object3D[] = [];
  root.traverse((o) => {
    if ((o as THREE.InstancedMesh).isInstancedMesh) {
      keep.push(o);
      return;
    }
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.getAttribute('position').count) * 2), 2));
    const list = byMat.get(m.material) ?? [];
    list.push(g);
    byMat.set(m.material, list);
  });
  const out = new THREE.Group();
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (merged) out.add(new THREE.Mesh(merged, mat));
  }
  for (const k of keep) {
    k.updateMatrixWorld(true);
    k.matrix.copy(k.matrixWorld);
    k.matrix.decompose(k.position, k.quaternion, k.scale);
    out.add(k);
  }
  return out;
}

/**
 * A soft dark ring lying flat at height y: dark at radius rIn, fading out over `width`.
 * With rIn = 0 it is a round blob shadow of radius `width`.
 */
export function contactShadow(rIn: number, width: number, y: number, strength: number) {
  const rOut = rIn + width;
  const c = canvas(256, 256);
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  const k = rIn / rOut;
  grd.addColorStop(0, rIn ? 'rgba(0,0,0,0)' : `rgba(0,0,0,${strength})`);
  if (rIn) grd.addColorStop(Math.max(0, k - 0.01), 'rgba(0,0,0,0)');
  grd.addColorStop(k, `rgba(0,0,0,${strength})`);
  grd.addColorStop(k + (1 - k) * 0.35, `rgba(0,0,0,${strength * 0.45})`);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    rIn ? new THREE.RingGeometry(rIn - 0.005, rOut, 128, 1) : new THREE.CircleGeometry(rOut, 64),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = 1;
  return m;
}
