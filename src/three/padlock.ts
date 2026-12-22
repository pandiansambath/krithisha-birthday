// A photoreal brass combination padlock. Its reflections are built from the scene's own night-sky photo plus a few
// soft lights, so the metal carries the colours of the sky it floats in instead of looking pasted on top.
//
// Layout in world units: body 1.9 × 1.5 × 0.6 (front face at z = FRONT), four number wheels behind a window,
// a polished steel shackle whose long leg is the hinge. The scene drives the wheels (setWheel) and the opening.
import * as THREE from 'three';
import gsap from 'gsap';
import { disposeScene, makeRenderer, onContextRestored, radialTexture } from './common';
import { FONTS, fontReady } from '../lib/fonts';

const W = 1.9;
const H = 1.5;
const D = 0.6;
const BEV = 0.06;
const FRONT = D / 2 + BEV;
const WIN = { w: 1.46, h: 0.58, y: 0.13 };
const WR = 0.36; // wheel radius
const WW = 0.292; // wheel width
const GAP = 0.058;
const SR = 0.1; // shackle tube radius
const SX = 0.56; // shackle legs at ±SX
const LEG = 0.46; // straight shackle above the body
const TOP = H / 2;
/** total height the camera frames: body bottom → top of the shackle (plus room for the pop) */
export const LOCK_SPAN = H + LEG + SX + SR + 0.2;
const CENTER_Y = -H / 2 + LOCK_SPAN / 2;

const wheelX = (i: number) => -(4 * WW + 3 * GAP) / 2 + WW / 2 + i * (WW + GAP);

/** Grey height canvas → tangent-space normal map. Height is the red channel (white = high). */
function heightToNormal(src: HTMLCanvasElement, strength: number) {
  const w = src.width;
  const h = src.height;
  const s = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const at = (x: number, y: number) => s[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = at(x + 1, y) - at(x - 1, y);
      const dy = at(x, y + 1) - at(x, y - 1);
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const i = (y * w + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * 0.5 + 0.5) * 255;
      d[i + 2] = (nz * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

function roundedRect(p: THREE.Path, x: number, y: number, w: number, h: number, r: number) {
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + h - r);
  p.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  p.lineTo(x + r, y + h);
  p.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + r);
  p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
}

/** The U of the shackle: long left leg (the hinge), arc, short right leg. */
class ShacklePath extends THREE.Curve<THREE.Vector3> {
  constructor() {
    super();
  }
  private lb = TOP - 0.62;
  private rb = TOP - 0.16;
  private top = TOP + LEG;
  getPoint(t: number, target = new THREE.Vector3()) {
    const L1 = this.top - this.lb;
    const A = Math.PI * SX;
    const L2 = this.top - this.rb;
    let s = t * (L1 + A + L2);
    if (s <= L1) return target.set(-SX, this.lb + s, 0);
    s -= L1;
    if (s <= A) {
      const a = Math.PI - s / SX;
      return target.set(SX * Math.cos(a), this.top + SX * Math.sin(a), 0);
    }
    s -= A;
    return target.set(SX, this.top - s, 0);
  }
}

/**
 * A number wheel as a revolved profile with ten grip ridges. UV: u across the wheel, v around it, laid out so the
 * digit d faces the viewer at rotation.x = -d·2π/10 and the next digit sits just below it, as on a real lock.
 */
function wheelGeometry(seg = 260, prof = 18) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= prof; j++) {
    const t = j / prof;
    const x = (t - 0.5) * WW;
    const m = Math.min(t, 1 - t);
    const rim = m >= 0.14 ? 0 : 0.03 * (1 - Math.sin((m / 0.14) * Math.PI * 0.5));
    for (let k = 0; k <= seg; k++) {
      const phi = (k / seg) * Math.PI * 2;
      // a ridge at every cell boundary (φ = 2πn/10)
      const c = (phi / (Math.PI * 2)) * 10;
      const f = Math.abs(c - Math.round(c)) * (Math.PI * 2 / 10);
      const ridge = f < 0.075 ? 0.013 * Math.cos((f / 0.075) * Math.PI * 0.5) ** 2 : 0;
      const r = WR - rim + ridge * (rim > 0 ? 0.3 : 1);
      pos.push(x, -r * Math.cos(phi), r * Math.sin(phi));
      uv.push(t, phi / (Math.PI * 2) + 0.7);
    }
  }
  const row = seg + 1;
  for (let j = 0; j < prof; j++) {
    for (let k = 0; k < seg; k++) {
      const a = j * row + k;
      const b = a + row;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // weld the seam's normals so no line shows where the strip closes
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let j = 0; j <= prof; j++) {
    const a = j * row;
    const b = a + seg;
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  // make sure the faces point outwards (flip if the winding came out inside-out)
  const p0 = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute, Math.floor(prof / 2) * row + seg / 4);
  const n0 = new THREE.Vector3().fromBufferAttribute(n, Math.floor(prof / 2) * row + seg / 4);
  if (n0.dot(new THREE.Vector3(0, p0.y, p0.z)) < 0) {
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    const ix = g.getIndex()!;
    for (let i = 0; i < ix.count; i += 3) {
      const t = ix.getX(i + 1);
      ix.setX(i + 1, ix.getX(i + 2));
      ix.setX(i + 2, t);
    }
  }
  return g;
}

export class PadlockWorld {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  private lock = new THREE.Group();
  private hinge = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  private wheelMats: THREE.MeshStandardMaterial[] = [];
  private frontMat: THREE.MeshPhysicalMaterial;
  private flash: THREE.DirectionalLight;
  private halo: THREE.Sprite;
  private sparks: THREE.Points;
  private sparkVel: Float32Array;
  private sparkLife = 0;
  private t = 0;
  private w = 1;
  private h = 1;
  private still = false;
  private sway = 1;
  private envTex: THREE.Texture | null = null;
  private envImg: HTMLImageElement | null = null;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, dpr: number, opts: { name: string; envImage?: string; still?: boolean }) {
    this.still = !!opts.still;
    this.renderer = makeRenderer(canvas, dpr);
    this.renderer.toneMappingExposure = 1.05;
    this.scene.add(this.lock);
    this.setEnv(null);
    // if the phone ever takes the 3D surface away and gives it back, bake the reflections again
    onContextRestored(this.renderer, () => !this.disposed && this.setEnv(this.envImg));
    if (opts.envImage) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => !this.disposed && this.setEnv(img);
      img.src = opts.envImage;
    }

    // --- lights (the env does most of the work; these give the crisp highlights) ---
    const key = new THREE.DirectionalLight('#fff0da', 1.5);
    key.position.set(-3, 5, 6);
    const rim = new THREE.DirectionalLight('#a993ff', 2.4);
    rim.position.set(4.5, 2.5, -5);
    const under = new THREE.DirectionalLight('#ffcf9a', 0.35);
    under.position.set(1.5, -4, 4);
    this.flash = new THREE.DirectionalLight('#fff6e0', 0);
    this.flash.position.set(2, 3, 6);
    this.scene.add(key, rim, under, this.flash);

    // --- body: a rounded slab with a window cut through it ---
    const bs = BEV * 0.85;
    const outer = new THREE.Shape();
    roundedRect(outer, -W / 2 + bs, -H / 2 + bs, W - 2 * bs, H - 2 * bs, 0.2);
    const hole = new THREE.Path();
    roundedRect(hole, -WIN.w / 2, WIN.y - WIN.h / 2, WIN.w, WIN.h, 0.045);
    outer.holes.push(hole);
    const bodyGeo = new THREE.ExtrudeGeometry(outer, { depth: D, bevelEnabled: true, bevelThickness: BEV, bevelSize: bs, bevelSegments: 6, curveSegments: 28 });
    bodyGeo.translate(0, 0, -D / 2);

    const face = this.faceMaps();
    this.frontMat = new THREE.MeshPhysicalMaterial({
      color: '#f2cb76',
      metalness: 1,
      roughness: 1,
      map: face.color,
      roughnessMap: face.rough,
      normalMap: face.normal,
      normalScale: new THREE.Vector2(1, 1),
      anisotropy: 0.45,
      clearcoat: 0.18,
      clearcoatRoughness: 0.25,
      envMapIntensity: 1.15,
    });
    const sideMat = new THREE.MeshPhysicalMaterial({
      color: '#e9c271',
      metalness: 1,
      roughness: 0.26,
      clearcoat: 0.15,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1.15,
    });
    const body = new THREE.Mesh(bodyGeo, [this.frontMat, sideMat]);
    this.lock.add(body);
    // re-draw the engraving once the script face has loaded
    fontReady(`200px ${FONTS.script}`, opts.name).then(() => {
      if (this.disposed) return;
      this.drawFace(face.canvas, opts.name);
      face.color.needsUpdate = true;
      face.rough.needsUpdate = true;
      const n = heightToNormal(face.height(), 9);
      this.copyTransform(face.normal, n);
      this.frontMat.normalMap?.dispose();
      this.frontMat.normalMap = n;
      this.frontMat.needsUpdate = true;
    });

    // --- inside the window: dark well, brass dividers, four wheels ---
    const well = new THREE.Mesh(
      new THREE.BoxGeometry(WIN.w + 0.02, WIN.h + 0.02, 0.04),
      new THREE.MeshStandardMaterial({ color: '#0d0906', roughness: 0.9, metalness: 0.2 }),
    );
    well.position.set(0, WIN.y, FRONT - 2 * WR - 0.06);
    this.lock.add(well);
    for (let i = 0; i < 5; i++) {
      const x = i === 0 ? -(4 * WW + 3 * GAP) / 2 - GAP / 2 : i === 4 ? (4 * WW + 3 * GAP) / 2 + GAP / 2 : (wheelX(i - 1) + wheelX(i)) / 2;
      const wd = i === 0 || i === 4 ? Math.max(0.01, WIN.w / 2 - (4 * WW + 3 * GAP) / 2) * 2 : GAP * 0.92;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(wd, WIN.h + 0.02, 0.52), sideMat);
      plate.position.set(x, WIN.y, FRONT - 0.29);
      this.lock.add(plate);
    }
    const wheelGeo = wheelGeometry();
    const maps = this.wheelMaps();
    for (let i = 0; i < 4; i++) {
      const m = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: maps.color,
        roughnessMap: maps.rough,
        metalnessMap: maps.rough,
        roughness: 1,
        metalness: 1,
        normalMap: maps.normal,
        emissive: new THREE.Color('#ffc65a'),
        emissiveMap: maps.glow,
        emissiveIntensity: 0,
        envMapIntensity: 1.1,
      });
      const wheel = new THREE.Mesh(wheelGeo, m);
      wheel.position.set(wheelX(i), WIN.y, FRONT - WR - 0.004);
      this.wheels.push(wheel);
      this.wheelMats.push(m);
      this.lock.add(wheel);
    }

    // --- shackle: polished steel, hinged on its long leg ---
    const steel = new THREE.MeshPhysicalMaterial({ color: '#e4e7ec', metalness: 1, roughness: 0.13, clearcoat: 0.4, clearcoatRoughness: 0.12, envMapIntensity: 1.3 });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new ShacklePath(), 300, SR, 32, false), steel);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(SR, 32, 16), steel);
    tip.scale.y = 0.55;
    tip.position.set(SX, TOP - 0.16, 0);
    tube.position.x = SX;
    tip.position.x += SX;
    this.hinge.position.set(-SX, 0, 0);
    this.hinge.add(tube, tip);
    this.lock.add(this.hinge);
    // the two holes in the top of the body
    const holeMat = new THREE.MeshBasicMaterial({ color: '#070504' });
    for (const x of [-SX, SX]) {
      const ring = new THREE.Mesh(new THREE.CircleGeometry(SR * 1.28, 40), holeMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, TOP + 0.002, 0);
      this.lock.add(ring);
    }

    // --- light that spills when it opens ---
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,225,160,0.85)', 'rgba(255,190,110,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.halo.scale.set(2.2, 2.2, 1);
    this.halo.position.set(0, 0.32, -0.6);
    this.lock.add(this.halo);
    const N = 90;
    const sp = new Float32Array(N * 3);
    this.sparkVel = new Float32Array(N * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.sparks = new THREE.Points(
      sg,
      new THREE.PointsMaterial({ size: 0.05, map: radialTexture('rgba(255,240,200,1)', 'rgba(255,200,120,0)', 64), color: '#ffe3a6', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }),
    );
    this.lock.add(this.sparks);

    this.lock.rotation.x = 0.05;
  }

  // ---------------------------------------------------------------- textures

  /** Env: the background photo wrapped round the lock, plus soft boxes for highlights. */
  private setEnv(img: HTMLImageElement | null) {
    this.envImg = img;
    const env = new THREE.Scene();
    let skyTex: THREE.Texture | null = null;
    if (img) {
      skyTex = new THREE.Texture(img);
      skyTex.colorSpace = THREE.SRGBColorSpace;
      skyTex.needsUpdate = true;
      env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 48, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, color: new THREE.Color(1.9, 1.75, 2.1) })));
    } else {
      env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: '#2b2140', side: THREE.BackSide })));
    }
    const box = (color: string, k: number, pos: [number, number, number], size: [number, number]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...pos);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    box('#ffe2b4', 7, [-6.5, 6, 8], [8, 5]); // warm key, upper left
    box('#ffd49a', 2.4, [-2, 3, 11], [8, 5]); // warm panel in front: what the flat face mirrors
    box('#c2adff', 3.6, [8.5, 2.5, -4], [3, 10]); // lavender rim, right
    box('#ffffff', 2.6, [0, 10, 3], [10, 2]); // top strip
    box('#fff7ea', 2.2, [5, 0.5, 9], [1.6, 7]); // narrow vertical strip for the shackle's line of light
    box('#ffc98a', 0.9, [0, -8, 6], [12, 3]); // warm bounce from below
    const pm = new THREE.PMREMGenerator(this.renderer);
    const rt = pm.fromScene(env, 0.025);
    pm.dispose();
    disposeScene(env);
    skyTex?.dispose();
    this.envTex?.dispose();
    this.envTex = rt.texture;
    this.scene.environment = rt.texture;
  }

  private copyTransform(from: THREE.Texture, to: THREE.Texture) {
    to.wrapS = to.wrapT = THREE.ClampToEdgeWrapping;
    to.repeat.copy(from.repeat);
    to.offset.copy(from.offset);
  }

  /** Front-face maps: brushed grain, an engraved border, read-line markers and her name. */
  private faceMaps() {
    const PX = 900; // texels per unit
    const cw = Math.round(W * PX);
    const ch = Math.round(H * PX);
    const canvas = { color: document.createElement('canvas'), rough: document.createElement('canvas'), height: document.createElement('canvas') };
    for (const c of Object.values(canvas)) {
      c.width = cw;
      c.height = ch;
    }
    this.drawFace(canvas, '');
    const tex = (c: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 8;
      // ExtrudeGeometry's caps carry world-unit UVs; map [-W/2, W/2] × [-H/2, H/2] onto the texture
      t.repeat.set(1 / W, 1 / H);
      t.offset.set(0.5, 0.5);
      return t;
    };
    const color = tex(canvas.color, true);
    const rough = tex(canvas.rough, false);
    const normal = heightToNormal(canvas.height, 9);
    this.copyTransform(color, normal);
    return { canvas, color, rough, normal, height: () => canvas.height };
  }

  private drawFace(c: { color: HTMLCanvasElement; rough: HTMLCanvasElement; height: HTMLCanvasElement }, name: string) {
    const cw = c.color.width;
    const ch = c.color.height;
    const PX = cw / W;
    const X = (x: number) => (x + W / 2) * PX;
    const Y = (y: number) => (H / 2 - y) * PX;
    const col = c.color.getContext('2d')!;
    const rgh = c.rough.getContext('2d')!;
    const hgt = c.height.getContext('2d')!;
    // base: clean brass, brushed sideways
    col.fillStyle = '#ffffff';
    col.fillRect(0, 0, cw, ch);
    rgh.fillStyle = 'rgb(0,66,0)';
    rgh.fillRect(0, 0, cw, ch);
    hgt.fillStyle = '#c8c8c8';
    hgt.fillRect(0, 0, cw, ch);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < ch; y += 1) {
      const v = 56 + rnd() * 24;
      rgh.fillStyle = `rgba(0,${v | 0},0,0.5)`;
      rgh.fillRect(0, y, cw, 1);
      if (rnd() < 0.3) {
        hgt.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
        hgt.fillRect(rnd() * cw * 0.5, y, cw * (0.3 + rnd() * 0.7), 1);
      }
    }
    // a soft patina toward the edges
    const pat = col.createRadialGradient(cw / 2, ch * 0.45, ch * 0.3, cw / 2, ch * 0.5, cw * 0.75);
    pat.addColorStop(0, 'rgba(255,255,255,0)');
    pat.addColorStop(1, 'rgba(150,110,60,0.22)');
    col.fillStyle = pat;
    col.fillRect(0, 0, cw, ch);

    // everything engraved: dark in colour, rough, low in height
    const engrave = (draw: (ctx: CanvasRenderingContext2D) => void) => {
      col.save();
      col.fillStyle = col.strokeStyle = 'rgba(86,56,22,0.85)';
      draw(col);
      col.restore();
      rgh.save();
      rgh.fillStyle = rgh.strokeStyle = 'rgb(0,170,0)';
      draw(rgh);
      rgh.restore();
      hgt.save();
      hgt.filter = `blur(${Math.max(1, PX * 0.0025)}px)`;
      hgt.fillStyle = hgt.strokeStyle = '#2a2a2a';
      draw(hgt);
      hgt.restore();
    };
    const inset = 0.1;
    engrave((ctx) => {
      ctx.lineWidth = PX * 0.008;
      ctx.beginPath();
      const r = 0.13 * PX;
      const x0 = X(-W / 2 + inset), y0 = Y(H / 2 - inset), x1 = X(W / 2 - inset), y1 = Y(-H / 2 + inset);
      ctx.roundRect(x0, y0, x1 - x0, y1 - y0, r);
      ctx.stroke();
      // the read line, marked on both sides of the window
      const my = Y(WIN.y);
      for (const s of [-1, 1]) {
        const ex = X(s * (WIN.w / 2 + 0.035));
        ctx.beginPath();
        ctx.moveTo(ex + s * PX * 0.035, my - PX * 0.028);
        ctx.lineTo(ex, my);
        ctx.lineTo(ex + s * PX * 0.035, my + PX * 0.028);
        ctx.closePath();
        ctx.fill();
      }
    });
    if (name) {
      engrave((ctx) => {
        ctx.font = `${Math.round(PX * 0.27)}px ${FONTS.script}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name, X(0), Y(-0.43));
        ctx.lineWidth = PX * 0.005;
        ctx.beginPath();
        ctx.moveTo(X(-0.34), Y(-0.6));
        ctx.lineTo(X(0.34), Y(-0.6));
        ctx.stroke();
      });
    }
  }

  /** Wheel maps: ivory digits on dark gunmetal; ridges between the digits. */
  private wheelMaps() {
    const cw = 300;
    const ch = 2048;
    const cell = ch / 10;
    const color = document.createElement('canvas');
    const rough = document.createElement('canvas');
    const glow = document.createElement('canvas');
    const height = document.createElement('canvas');
    for (const c of [color, rough, glow, height]) {
      c.width = cw;
      c.height = ch;
    }
    const col = color.getContext('2d')!;
    const rgh = rough.getContext('2d')!;
    const glw = glow.getContext('2d')!;
    const hgt = height.getContext('2d')!;
    const base = col.createLinearGradient(0, 0, cw, 0);
    base.addColorStop(0, '#3a3630');
    base.addColorStop(0.5, '#4a453d');
    base.addColorStop(1, '#3a3630');
    col.fillStyle = base;
    col.fillRect(0, 0, cw, ch);
    // G = roughness, B = metalness
    rgh.fillStyle = 'rgb(0,100,230)';
    rgh.fillRect(0, 0, cw, ch);
    glw.fillStyle = '#000';
    glw.fillRect(0, 0, cw, ch);
    hgt.fillStyle = '#808080';
    hgt.fillRect(0, 0, cw, ch);
    // fine grip lines around the rims
    for (const x of [cw * 0.06, cw * 0.94]) {
      hgt.fillStyle = '#5a5a5a';
      hgt.fillRect(x - 2, 0, 4, ch);
    }
    const draw = (ctx: CanvasRenderingContext2D, fill: string) => {
      ctx.save();
      ctx.fillStyle = fill;
      ctx.font = `560 ${Math.round(cell * 0.8)}px ${FONTS.sans}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let d = 0; d < 10; d++) ctx.fillText(String(d), cw / 2, (d + 0.5) * cell + cell * 0.04);
      ctx.restore();
    };
    const paint = () => {
      draw(col, '#f4ead2');
      draw(rgh, 'rgb(0,150,0)');
      draw(glw, '#ffffff');
      hgt.save();
      hgt.filter = 'blur(1px)';
      draw(hgt, '#9a9a9a');
      hgt.restore();
    };
    paint();
    const tex = (c: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      return t;
    };
    const out = { color: tex(color, true), rough: tex(rough, false), glow: tex(glow, true), normal: heightToNormal(height, 4) };
    out.normal.wrapT = THREE.RepeatWrapping;
    // repaint once Jost has loaded (the first pass may have used a fallback face)
    fontReady(`560 120px ${FONTS.sans}`, '0123456789').then(() => {
      if (this.disposed) return;
      col.fillStyle = base;
      col.fillRect(0, 0, cw, ch);
      rgh.fillStyle = 'rgb(0,100,230)';
      rgh.fillRect(0, 0, cw, ch);
      glw.fillStyle = '#000';
      glw.fillRect(0, 0, cw, ch);
      paint();
      out.color.needsUpdate = out.rough.needsUpdate = out.glow.needsUpdate = true;
    });
    return out;
  }

  // ---------------------------------------------------------------- control

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // the lock fills a set share of the canvas height (the canvas bleeds past its layout box)
    const share = Math.min(0.72, (w / h) * 1.05);
    const visible = LOCK_SPAN / share;
    const dist = visible / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.set(0, CENTER_Y + dist * 0.06, dist);
    this.camera.lookAt(0, CENTER_Y, 0);
    this.camera.updateProjectionMatrix();
  }

  /** value is continuous: 2 shows "2", 2.5 sits between 2 and 3 */
  setWheel(i: number, value: number) {
    const w = this.wheels[i];
    if (w) w.rotation.x = -value * ((Math.PI * 2) / 10);
  }

  glowWheel(i: number) {
    const m = this.wheelMats[i];
    if (!m) return;
    gsap.fromTo(m, { emissiveIntensity: 0 }, { emissiveIntensity: 1.6, duration: 0.25, ease: 'power2.out' });
  }

  /** Screen rectangles (canvas px) for each wheel, generous in height so they are easy to grab. */
  wheelRects() {
    this.lock.updateMatrixWorld();
    const v = new THREE.Vector3();
    return this.wheels.map((wh) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        v.set(wh.position.x + (dx * (WW + GAP)) / 2, WIN.y + dy * (WIN.h / 2 + 0.16), FRONT);
        v.applyMatrix4(this.lock.matrixWorld).project(this.camera);
        const sx = (v.x * 0.5 + 0.5) * this.w;
        const sy = (-v.y * 0.5 + 0.5) * this.h;
        x0 = Math.min(x0, sx);
        x1 = Math.max(x1, sx);
        y0 = Math.min(y0, sy);
        y1 = Math.max(y1, sy);
      }
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    });
  }

  /** On-screen size of one digit step, so a drag of that many pixels turns a wheel by one. */
  stepPx() {
    const a = new THREE.Vector3(0, WIN.y, FRONT).project(this.camera);
    const b = new THREE.Vector3(0, WIN.y + (WR * Math.PI * 2) / 10, FRONT).project(this.camera);
    return Math.max(14, Math.abs(a.y - b.y) * 0.5 * this.h);
  }

  /** Pop the shackle, swing it open on its long leg, and let the light out. */
  unlock() {
    this.sway = 0;
    return new Promise<void>((res) => {
      const tl = gsap.timeline({ onComplete: res });
      tl.to(this.hinge.position, { y: 0.36, duration: 0.26, ease: 'back.out(2.4)' }, 0);
      tl.add(() => this.burst(), 0.02);
      tl.to(this.lock.position, { x: 0.025, duration: 0.045, yoyo: true, repeat: 5, ease: 'none' }, 0.02);
      tl.to(this.flash, { intensity: 3.2, duration: 0.12, yoyo: true, repeat: 1, ease: 'power2.out' }, 0.03);
      tl.to(this.hinge.rotation, { y: -1.95, duration: 1.05, ease: 'power2.inOut' }, 0.42);
      tl.to(this.halo.material as THREE.SpriteMaterial, { opacity: 0.9, duration: 0.9, ease: 'power1.in' }, 0.6);
      tl.to(this.halo.scale, { x: 3, y: 3, duration: 1.2, ease: 'power1.in' }, 0.6);
    });
  }

  private burst() {
    const p = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, SX + (Math.random() - 0.5) * 0.1, TOP + 0.02, (Math.random() - 0.5) * 0.1);
      const a = Math.random() * Math.PI * 2;
      const s = 0.6 + Math.random() * 1.8;
      this.sparkVel[i * 3] = Math.cos(a) * s * 0.6;
      this.sparkVel[i * 3 + 1] = 1.2 + Math.random() * 2.2;
      this.sparkVel[i * 3 + 2] = Math.sin(a) * s * 0.6;
    }
    p.needsUpdate = true;
    this.sparkLife = 1;
  }

  update(dt: number) {
    this.t += dt;
    const t = this.t;
    if (!this.still) {
      const k = this.sway;
      this.lock.rotation.y = Math.sin(t * 0.45) * 0.11 * k;
      this.lock.rotation.x = 0.05 + Math.sin(t * 0.33) * 0.025 * k;
      this.lock.position.y = Math.sin(t * 0.7) * 0.025 * k;
    }
    if (this.sparkLife > 0) {
      this.sparkLife = Math.max(0, this.sparkLife - dt * 1.1);
      const p = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        this.sparkVel[i * 3 + 1] -= 4.5 * dt;
        p.setXYZ(i, p.getX(i) + this.sparkVel[i * 3] * dt, p.getY(i) + this.sparkVel[i * 3 + 1] * dt, p.getZ(i) + this.sparkVel[i * 3 + 2] * dt);
      }
      p.needsUpdate = true;
      (this.sparks.material as THREE.PointsMaterial).opacity = Math.min(1, this.sparkLife * 1.6);
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    gsap.killTweensOf([this.hinge.position, this.hinge.rotation, this.lock.position, this.flash, this.halo.scale, this.halo.material, ...this.wheelMats]);
    disposeScene(this.scene);
    this.envTex?.dispose();
    this.renderer.dispose();
  }
}

