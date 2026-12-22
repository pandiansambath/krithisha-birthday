// Photoreal balloon sky.
//
// Sky: three's physically based atmosphere (Preetham scattering with volumetric-looking clouds) and a
// low golden-hour sun placed behind the balloons, so they glow when backlit. The sky renders at half
// resolution into a texture every few frames; the same sky, plus a darker ground, becomes the
// reflection environment, so every reflection matches what is on screen.
//
// Latex: MeshPhysicalMaterial with injected translucency (sunlight scattering through the skin), a
// two-layer core glow from the bright sky behind, and thicker, darker latex at the neck. Every balloon
// is slightly lumpy and asymmetric. Ribbons are satin curling strips simulated with verlet.
// Clear "bubble" balloons carry a small polaroid of the memory they hold, with confetti inside.
//
// Popping: the skin tears open from the tap point over a few frames, crumpled scraps flutter down,
// the knot falls with its ribbon and a puff of talc hangs in the air.

import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Lensflare, LensflareElement } from 'three/examples/jsm/objects/Lensflare.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeRenderer, makeStudioEnv, noiseNormalMap, canvasTexture, disposeScene, onContextRestored } from './common';
import { makeFoilLetter, type FoilLetter } from './foilLetter';
import { clamp, rand, pick, tier } from '../lib/util';

export interface PopInfo {
  x: number;
  y: number;
  color: string;
  /** index into the memory list when a clear balloon holding a memory pops */
  memoryIndex: number | null;
}

export interface MemoryPhoto {
  url: string;
  w: number;
  h: number;
}

type Kind = 'latex' | 'bubble' | 'heart' | 'star';
type Finish = 'latex' | 'chrome' | 'pearl' | 'clear' | 'foil';
interface Look {
  color: string;
  kind: Kind;
  finish: Finish;
  ribbon: string;
}

const LOOKS: Look[] = [
  { color: '#F4A3B8', kind: 'latex', finish: 'latex', ribbon: '#fff3ee' }, // blush
  { color: '#16827D', kind: 'latex', finish: 'latex', ribbon: '#f0d08a' }, // peacock, like her wedding saree
  { color: '#C41C38', kind: 'latex', finish: 'latex', ribbon: '#f0d08a' }, // kumkum red
  { color: '#E2B159', kind: 'latex', finish: 'chrome', ribbon: '#fff3e2' }, // chrome gold
  { color: '#E9B19F', kind: 'latex', finish: 'chrome', ribbon: '#fff3ee' }, // rose gold
  { color: '#F7EFE6', kind: 'latex', finish: 'pearl', ribbon: '#f0d08a' }, // pearl
  { color: '#C8AEEB', kind: 'latex', finish: 'latex', ribbon: '#fff3ee' }, // lilac
  { color: '#FF9A7A', kind: 'latex', finish: 'latex', ribbon: '#fff3ee' }, // peach
];
const FOILS: Look[] = [
  { color: '#E8B4A0', kind: 'heart', finish: 'foil', ribbon: '#fff3ee' },
  { color: '#E2B95E', kind: 'star', finish: 'foil', ribbon: '#fff3e2' },
  { color: '#E2B95E', kind: 'heart', finish: 'foil', ribbon: '#fff3e2' },
];
const BUBBLE: Look = { color: '#ffffff', kind: 'bubble', finish: 'clear', ribbon: '#f0d08a' };

// ── small helpers ───────────────────────────────────────────
function rng(seed: number) {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ── geometry ────────────────────────────────────────────────
const KNOT_Y = -1.5;

function balloonProfile(round: number) {
  const V = (x: number, y: number) => new THREE.Vector2(x, y);
  // knot: a tight rolled lip, then the neck flaring into the body
  const prof: THREE.Vector2[] = [V(0, -1.5), V(0.045, -1.495), V(0.08, -1.47), V(0.094, -1.43), V(0.086, -1.39), V(0.062, -1.355), V(0.05, -1.325)];
  const N = 64;
  for (let i = 0; i <= N; i++) {
    const th = Math.PI - (i / N) * Math.PI;
    let r = Math.sin(th);
    let y = Math.cos(th);
    if (y < 0) {
      const k = -y;
      const taper = 1.26 - 0.2 * round;
      y = -k * taper;
      r *= 1 - (0.24 - 0.18 * round) * k * k;
    }
    r *= 1 + 0.035 * y;
    prof.push(V(Math.max(r, 0.05), y));
  }
  return prof;
}

/** A lathe-turned balloon, welded at the seam and made slightly lumpy and asymmetric. */
function balloonGeometry(seed: number, round = 0, segments = 64) {
  const lathe = new THREE.LatheGeometry(balloonProfile(round), segments);
  lathe.deleteAttribute('uv');
  lathe.deleteAttribute('normal');
  const g = mergeVertices(lathe, 1e-4);
  lathe.dispose();
  const r = rng(seed);
  const asym = (r() - 0.5) * 0.07;
  const lean = (r() - 0.5) * 0.06;
  const p1 = r() * 6.28;
  const p2 = r() * 6.28;
  const p3 = r() * 6.28;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = smooth(-1.32, -0.95, v.y);
    if (k > 0) {
      const n = new THREE.Vector3(v.x, v.y * 0.55, v.z).normalize();
      const bump = 0.016 * Math.sin(3.1 * v.x + 1.7 * v.y + p1) * Math.sin(2.3 * v.z - 1.1 * v.y + p2) + 0.009 * Math.sin(5 * v.y + 2 * v.x + p3);
      v.addScaledVector(n, bump * k);
      v.x *= 1 + asym * k;
      v.z *= 1 - asym * k;
      v.x += lean * (v.y + 1.3) * 0.35 * k;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function heartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(5, 5);
  s.bezierCurveTo(5, 5, 4, 0, 0, 0);
  s.bezierCurveTo(-6, 0, -6, 7, -6, 7);
  s.bezierCurveTo(-6, 11, -3, 15.4, 5, 19);
  s.bezierCurveTo(12, 15.4, 16, 11, 16, 7);
  s.bezierCurveTo(16, 7, 16, 0, 10, 0);
  s.bezierCurveTo(7, 0, 5, 5, 5, 5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelThickness: 3.2, bevelSize: 2.4, bevelSegments: 12, curveSegments: 40 });
  g.center();
  g.rotateZ(Math.PI);
  g.scale(0.082, 0.082, 0.082);
  g.computeVertexNormals();
  return g;
}

function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? 10 : 4.7;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelThickness: 3, bevelSize: 2.2, bevelSegments: 10, curveSegments: 12 });
  g.center();
  g.scale(0.085, 0.085, 0.085);
  g.computeVertexNormals();
  return g;
}

/** The tied knot with a ragged torn skirt: what is left in the ribbon's grip after a pop. */
function knotGeometry() {
  const V = (x: number, y: number) => new THREE.Vector2(x, y);
  const prof = [V(0, -1.5), V(0.045, -1.495), V(0.08, -1.47), V(0.094, -1.43), V(0.086, -1.39), V(0.062, -1.355), V(0.05, -1.325), V(0.07, -1.29), V(0.12, -1.25), V(0.17, -1.225)];
  const g = new THREE.LatheGeometry(prof, 20);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.y > -1.3) {
      const a = Math.atan2(v.z, v.x);
      const k = (v.y + 1.3) / 0.075;
      const rag = 1 + 0.35 * k * Math.sin(a * 5 + 1.3) * Math.sin(a * 3 - 0.4);
      v.x *= rag;
      v.z *= rag;
      v.y += 0.03 * k * Math.sin(a * 7);
    }
    pos.setXYZ(i, v.x, v.y - KNOT_Y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A torn latex strip: longer than wide, softly ragged edges, curled and twisted. */
function scrapGeometry(len: number, seed: number) {
  const r = rng(seed);
  const segL = 10;
  const segW = 3;
  const w = len * (0.22 + r() * 0.18);
  const verts: number[] = [];
  for (let i = 0; i <= segL; i++) {
    const u = i / segL;
    const taper = Math.max(0.12, Math.sin(Math.PI * u) ** 0.55);
    const wl = w * taper * (0.82 + r() * 0.3);
    const wr = w * taper * (0.82 + r() * 0.3);
    for (let j = 0; j <= segW; j++) {
      const v = j / segW;
      verts.push((u - 0.5) * len, -wl + (wl + wr) * v, 0);
    }
  }
  const idx: number[] = [];
  const row = segW + 1;
  for (let i = 0; i < segL; i++)
    for (let j = 0; j < segW; j++) {
      const a = i * row + j;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  const curl = (1.4 + r() * 3.2) / len;
  const twist = (r() - 0.5) * 2.6;
  const roll = (r() - 0.5) * 1.6;
  for (let k = 0; k < verts.length; k += 3) {
    const x = verts[k];
    let y = verts[k + 1];
    let z = curl * x * x + roll * y * y / Math.max(w, 1e-3) + (r() - 0.5) * w * 0.18;
    const ang = twist * (x / len + 0.5);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const y2 = y * c - z * sn;
    z = y * sn + z * c;
    y = y2;
    verts[k + 1] = y;
    verts[k + 2] = z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ── textures ────────────────────────────────────────────────
function puffTexture() {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.45, 'rgba(255,250,245,0.22)');
    g.addColorStop(1, 'rgba(255,250,245,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

function flareTextures() {
  const glow = canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,250,235,1)');
    g.addColorStop(0.08, 'rgba(255,236,200,0.85)');
    g.addColorStop(0.3, 'rgba(255,190,140,0.22)');
    g.addColorStop(1, 'rgba(255,160,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
  const ghost = canvasTexture(128, 128, (ctx) => {
    ctx.translate(64, 64);
    const g = ctx.createRadialGradient(0, 0, 20, 0, 0, 60);
    g.addColorStop(0, 'rgba(255,255,255,0.025)');
    g.addColorStop(0.8, 'rgba(255,255,255,0.07)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * 58, Math.sin(a) * 58);
      else ctx.lineTo(Math.cos(a) * 58, Math.sin(a) * 58);
    }
    ctx.closePath();
    ctx.fill();
  });
  return { glow, ghost };
}

// ── latex shading ───────────────────────────────────────────
interface LatexUniforms {
  uTear: { value: number };
  uTearDir: { value: THREE.Vector3 };
  uTearSeed: { value: number };
  uTrans: { value: number };
  uCore: { value: number };
}

/** Adds translucency, neck thickness and the tear-open effect to a physical material. */
function enhance(mat: THREE.MeshPhysicalMaterial, latex: boolean, trans = 0, core = 0) {
  const u: LatexUniforms = {
    uTear: { value: 0 },
    uTearDir: { value: new THREE.Vector3(0, 0, 1) },
    uTearSeed: { value: Math.random() * 50 },
    uTrans: { value: trans },
    uCore: { value: core },
  };
  mat.userData.u = u;
  if (latex) mat.defines = { ...(mat.defines ?? {}), LATEX_SKIN: '' };
  mat.customProgramCacheKey = () => (latex ? 'balloon-latex-v2' : 'balloon-v2');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vObjPos;
uniform float uTear;
uniform vec3 uTearDir;
uniform float uTearSeed;
uniform float uTrans;
uniform float uCore;
float tearNoise( vec3 p ) {
  return sin( p.x * 11.0 + uTearSeed ) * sin( p.y * 13.0 - uTearSeed * 0.7 ) * sin( p.z * 9.0 + uTearSeed * 1.3 )
       + 0.5 * sin( p.x * 27.0 - p.z * 23.0 + uTearSeed );
}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
if ( uTear > 0.0 ) {
  float tearD = 1.0 - dot( normalize( vObjPos ), uTearDir );
  if ( tearD < uTear * 2.4 + tearNoise( vObjPos * 1.4 ) * 0.24 * uTear ) discard;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
#ifdef LATEX_SKIN
  float hN = clamp( ( vObjPos.y + 1.5 ) / 2.55, 0.0, 1.0 );
  float thick = 1.0 - smoothstep( 0.03, 0.42, hN );
  diffuseColor.rgb *= mix( 1.0, 0.6, thick );
  diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb * 1.1 + 0.015, vec3( 1.0 ) ), smoothstep( 0.62, 1.0, hN ) );
#endif`,
      )
      .replace(
        '#include <lights_fragment_begin>',
        `#include <lights_fragment_begin>
#ifdef LATEX_SKIN
{
  float thinK = 1.0 - 0.75 * thick;
  vec3 twoLayer = diffuseColor.rgb * diffuseColor.rgb;
  #if NUM_DIR_LIGHTS > 0
    vec3 sL = directionalLights[ 0 ].direction;
    vec3 sH = normalize( sL + geometryNormal * 0.4 );
    float sV = pow( saturate( dot( geometryViewDir, -sH ) ), 2.5 );
    reflectedLight.directDiffuse += twoLayer * directionalLights[ 0 ].color * sV * uTrans * thinK;
  #endif
  float nv = saturate( dot( geometryNormal, geometryViewDir ) );
  totalEmissiveRadiance += twoLayer * uCore * pow( nv, 1.4 ) * thinK;
}
#endif`,
      );
  };
  return u;
}

// ── ribbons ─────────────────────────────────────────────────
const RIB_N = 14; // verlet points
const RIB_M = 44; // rendered samples
const RIB_W = 0.042;

class Ribbon {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private nrm: Float32Array;
  private samples = Array.from({ length: RIB_M }, () => new THREE.Vector3());
  private curve: THREE.CatmullRomCurve3;
  constructor(color: string, private phase: number, private curlTurns: number) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(RIB_M * 2 * 3);
    this.nrm = new Float32Array(RIB_M * 2 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3));
    const idx: number[] = [];
    for (let i = 0; i < RIB_M - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.3, side: THREE.DoubleSide, envMapIntensity: 1.2 });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.curve = new THREE.CatmullRomCurve3(Array.from({ length: RIB_N }, () => new THREE.Vector3()), false, 'centripetal');
  }

  update(pts: THREE.Vector3[], t: number) {
    this.curve.points.forEach((p, i) => p.copy(pts[i]));
    const T = new THREE.Vector3();
    const N0 = new THREE.Vector3();
    const B0 = new THREE.Vector3();
    const W = new THREE.Vector3();
    const Nf = new THREE.Vector3();
    const radial = new THREE.Vector3();
    const ref = new THREE.Vector3(0, 0, 1);
    const curlEnd = 0.42;
    for (let i = 0; i < RIB_M; i++) {
      const s = i / (RIB_M - 1);
      this.curve.getPoint(s, this.samples[i]);
      this.curve.getTangent(s, T);
      N0.crossVectors(T, ref);
      if (N0.lengthSq() < 1e-6) N0.set(1, 0, 0);
      N0.normalize();
      B0.crossVectors(T, N0).normalize();
      const c = this.samples[i];
      const curl = 1 - smooth(curlEnd * 0.75, curlEnd, s);
      // helix around the hanging line: the flat face looks outward, like a pulled-open curling ribbon
      const th = s * this.curlTurns * Math.PI * 2 + this.phase;
      const r = 0.075 * Math.max(0, 1 - s / curlEnd) ** 0.6 * curl + 0.012;
      radial.copy(N0).multiplyScalar(Math.cos(th)).addScaledVector(B0, Math.sin(th));
      c.addScaledVector(radial, r * curl);
      // straight part: a slow twist so highlights travel down the ribbon as it sways
      const tw = s * 5 + t * 0.6 + this.phase;
      W.copy(N0).multiplyScalar(Math.cos(tw)).addScaledVector(B0, Math.sin(tw));
      W.lerp(T, curl).normalize();
      Nf.crossVectors(W, T).normalize();
      if (curl > 0.5) Nf.copy(radial);
      const o = i * 6;
      const hw = RIB_W * 0.5;
      this.pos[o] = c.x - W.x * hw;
      this.pos[o + 1] = c.y - W.y * hw;
      this.pos[o + 2] = c.z - W.z * hw;
      this.pos[o + 3] = c.x + W.x * hw;
      this.pos[o + 4] = c.y + W.y * hw;
      this.pos[o + 5] = c.z + W.z * hw;
      for (let k = 0; k < 2; k++) {
        this.nrm[o + k * 3] = Nf.x;
        this.nrm[o + k * 3 + 1] = Nf.y;
        this.nrm[o + k * 3 + 2] = Nf.z;
      }
    }
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
    this.mesh.geometry.getAttribute('normal').needsUpdate = true;
  }

  set opacity(v: number) {
    const m = this.mesh.material as THREE.MeshStandardMaterial;
    if (!m.transparent) {
      m.transparent = true;
      m.needsUpdate = true;
    }
    m.opacity = v;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

// ── balloon state ───────────────────────────────────────────
interface Balloon {
  group: THREE.Group;
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry | null; // owned (lumpy) geometry
  u: LatexUniforms;
  look: Look;
  scale: number;
  radius: number;
  x0: number;
  y: number;
  z: number;
  speed: number;
  swayA: number;
  swayF: number;
  ph: number;
  memoryIndex: number | null;
  alive: boolean;
  tear: number; // >0 while tearing open
  ribbon: Ribbon;
  pts: THREE.Vector3[];
  prev: THREE.Vector3[];
  seg: number;
  knot: THREE.Vector3;
  knotMesh: THREE.Mesh | null;
  falling: number; // >0 = ribbon falling after the pop
  inner?: THREE.Group; // polaroid inside a clear balloon
}

interface Scrap {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  life: number;
  ph: number;
}

interface Puff {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  s0: number;
  s1: number;
  a0: number;
  vy: number;
}


/** A clear morning: deep blue overhead, warm haze at the horizon, the low sun's glow, drifting clouds. */
const SKY_FRAG = `
uniform float uTime;
uniform float uAspect;
uniform vec2 uSun;
varying vec2 vUv;
float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float n2( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h2( i ), h2( i + vec2( 1.0, 0.0 ) ), u.x ), mix( h2( i + vec2( 0.0, 1.0 ) ), h2( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
float fbm( vec2 p ) {
  float v = 0.0, a = 0.5;
  for ( int i = 0; i < 6; i++ ) { v += a * n2( p ); p = p * 2.03 + vec2( 1.7, 9.2 ); a *= 0.5; }
  return v;
}
vec3 lin( vec3 c ) { return pow( c, vec3( 2.2 ) ); }
void main() {
  vec2 uv = vUv;
  float y = uv.y;
  vec3 zen = lin( vec3( 0.17, 0.39, 0.74 ) );
  vec3 mid = lin( vec3( 0.46, 0.67, 0.92 ) );
  vec3 low = lin( vec3( 0.93, 0.80, 0.74 ) );
  vec3 hor = lin( vec3( 1.00, 0.86, 0.70 ) );
  vec3 col = mix( hor, low, smoothstep( 0.0, 0.16, y ) );
  col = mix( col, mid, smoothstep( 0.12, 0.55, y ) );
  col = mix( col, zen, smoothstep( 0.5, 1.05, y ) );
  vec2 d = ( uv - uSun ) * vec2( uAspect, 1.0 );
  float r = length( d );
  col += lin( vec3( 1.0, 0.8, 0.55 ) ) * exp( -r * 2.6 ) * 0.5;
  col += vec3( 1.0, 0.92, 0.8 ) * exp( -r * 14.0 ) * 0.8;
  // two layers of cloud drifting at different speeds (the nearer, faster one larger)
  vec2 p = vec2( uv.x * uAspect, uv.y );
  float c1 = fbm( p * 2.4 + vec2( uTime * 0.008, 0.0 ) + fbm( p * 1.3 ) * 0.9 );
  float c2 = fbm( p * 4.2 + vec2( uTime * 0.014, 3.1 ) );
  float band = smoothstep( 0.06, 0.32, y ) * ( 1.0 - 0.35 * smoothstep( 0.75, 1.0, y ) );
  float cov1 = smoothstep( 0.47, 0.8, c1 ) * band;
  float cov2 = smoothstep( 0.55, 0.84, c2 ) * band * 0.6;
  float lit = clamp( 1.15 - r * 0.85, 0.45, 1.0 );
  vec3 cloudLit = mix( lin( vec3( 0.84, 0.86, 0.93 ) ), lin( vec3( 1.0, 0.95, 0.9 ) ), lit );
  vec3 cloudShade = lin( vec3( 0.66, 0.71, 0.84 ) );
  float shade = smoothstep( 0.55, 0.95, c1 ) * 0.5;
  col = mix( col, mix( cloudLit, cloudShade, shade ), cov1 * 0.85 );
  col = mix( col, cloudLit, cov2 * 0.6 );
  // a little film grain so the gradient never bands on phone screens
  col += ( h2( uv * vec2( 913.0, 457.0 ) + uTime ) - 0.5 ) / 255.0;
  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}`;

export class BalloonWorld {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
  private balloons: Balloon[] = [];
  private scraps: Scrap[] = [];
  private puffs: Puff[] = [];
  private sharedGeo: Record<'heart' | 'star' | 'knot', THREE.BufferGeometry>;
  private foilNormal: THREE.Texture;
  private puffTex: THREE.Texture;
  private flareTex: { glow: THREE.Texture; ghost: THREE.Texture };
  private ray = new THREE.Raycaster();
  private W = 1;
  private H = 1;
  private halfW = 3;
  private halfH = 5;
  private t = 0;
  private frame = 0;
  private releasing = false;
  private respawn = true;
  private count = 12;
  private shake = 0;
  private seed = 1;

  // sky
  private sky = new Sky();
  private skyScene = new THREE.Scene();
  private skyCam = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  private skyRT: THREE.WebGLRenderTarget;
  private bg: THREE.Mesh;
  private sun: THREE.DirectionalLight;
  private flareAnchor = new THREE.Object3D();
  private flare: Lensflare | null = null;
  private pitch = THREE.MathUtils.degToRad(14);
  private envTex: THREE.Texture | null = null;
  private far: THREE.InstancedMesh | null = null;
  private farState: { x: number; y: number; z: number; s: number; v: number; ph: number }[] = [];
  private quality: 'high' | 'mid' | 'low';
  private envAspect = 0;
  private tune: number[] | null = null;
  /** a real sky (video) plays behind a transparent canvas; reflections are built from its poster */
  private videoSky = false;
  private skyImg: HTMLImageElement | null = null;
  private backTex: THREE.Texture | null = null;

  // memories
  private photos: MemoryPhoto[] = [];
  private photoTex = new Map<number, THREE.Texture>();
  private found = new Set<number>();
  private loader = new THREE.TextureLoader();
  private paperMat = new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.85, metalness: 0 });

  onPop: (p: PopInfo) => void = () => {};

  // her name, in foil letter balloons floating across the sky: popping one bursts it and frees a photo
  private letters: { L: FoilLetter; slot: THREE.Vector3; from: THREE.Vector3; t0: number; on: boolean; ph: number; s: number; wave: number; popped: boolean }[] = [];
  /** A letter balloon burst: which letter, and where on screen. */
  onLetterPop: (index: number, x: number, y: number) => void = () => {};
  private shown = 0;
  private sweep: THREE.PointLight | null = null;
  private sweepT = -1;
  onLetter: (shown: number, total: number) => void = () => {};
  onSpelled: () => void = () => {};

  constructor(private canvas: HTMLCanvasElement, dpr: number, opts: { skyImage?: string } = {}) {
    this.quality = tier;
    this.renderer = makeRenderer(canvas, dpr);
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.transmissionResolutionScale = this.quality === 'high' ? 1 : 0.5;
    this.camera.position.set(0, 0, 16);
    this.sharedGeo = { heart: heartGeometry(), star: starGeometry(), knot: knotGeometry() };
    this.foilNormal = noiseNormalMap(256, 1.1, 0.5);
    this.puffTex = puffTexture();
    this.flareTex = flareTextures();

    // golden-hour sky
    const su = this.sky.material.uniforms;
    su.turbidity.value = 8;
    su.rayleigh.value = 2.9;
    su.mieCoefficient.value = 0.0042;
    su.mieDirectionalG.value = 0.79;
    su.cloudCoverage.value = 0.5;
    su.cloudScale.value = 0.0004;
    su.cloudDensity.value = 0.55;
    su.cloudElevation.value = 0.62;
    su.cloudSpeed.value = 0.00004;
    this.sky.scale.setScalar(1000);
    this.skyScene.add(this.sky);
    const tune = new URLSearchParams(location.search).get('sky');
    if (tune && new URLSearchParams(location.search).has('test')) this.tune = tune.split(',').map(Number);
    if (this.tune) {
      const [, ray, turb, mie, g, cov, sc] = this.tune;
      if (ray) su.rayleigh.value = ray;
      if (turb) su.turbidity.value = turb;
      if (mie) su.mieCoefficient.value = mie;
      if (g) su.mieDirectionalG.value = g;
      if (cov) su.cloudCoverage.value = cov;
      if (sc) su.cloudScale.value = sc;
    }
    this.skyCam.rotation.x = this.pitch;
    this.skyRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.bg = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAspect: { value: 1 }, uSun: { value: new THREE.Vector2(0.2, 0.14) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }',
        fragmentShader: SKY_FRAG,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    this.bg.frustumCulled = false;
    this.bg.renderOrder = -1000;
    this.scene.add(this.bg);

    // lights: the sun sits behind the balloons; a soft fill stands in for the bright sky behind the viewer
    this.sun = new THREE.DirectionalLight(0xffcf9c, 2.4);
    this.scene.add(this.sun);
    const fill = new THREE.DirectionalLight(0xffe6dc, 1.15);
    fill.position.set(2, 3, 10);
    this.scene.add(fill);
    this.scene.add(this.flareAnchor);
    if (opts.skyImage) {
      // daylight by the sea: the sun is high behind the viewer, nothing to flare
      this.videoSky = true;
      this.bg.visible = false;
      this.sun.color.set(0xfff4e4);
      this.sun.intensity = 2.2;
      fill.intensity = 0.9;
      // a bright sky until the real one has loaded
      this.envTex = makeStudioEnv(this.renderer, { top: '#e6f3ff', mid: '#9cc8ec', bottom: '#4d6e4a', warm: 0.8 });
      this.scene.environment = this.envTex;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.skyImg = img;
        this.buildImageEnvironment(img);
      };
      img.src = opts.skyImage;
    }
    // if the phone ever takes the 3D surface away and gives it back, the foil must come back gold, not black
    onContextRestored(this.renderer, () => {
      if (this.skyImg) this.buildImageEnvironment(this.skyImg);
      else if (this.videoSky) {
        this.envTex = makeStudioEnv(this.renderer, { top: '#e6f3ff', mid: '#9cc8ec', bottom: '#4d6e4a', warm: 0.8 });
        this.scene.environment = this.envTex;
      } else {
        this.envTex = null;
        this.placeSun();
      }
    });
    if (this.quality !== 'low' && !this.videoSky) {
      const lf = new Lensflare();
      lf.addElement(new LensflareElement(this.flareTex.glow, 380, 0, new THREE.Color(1, 0.9, 0.78)));
      this.flareAnchor.add(lf);
      this.flare = lf;
    }
  }

  /** The memory photos the clear balloons carry, in order. */
  setMemories(photos: MemoryPhoto[]) {
    this.photos = photos;
  }

  resize(w: number, h: number) {
    this.W = w;
    this.H = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.75 ? 40 : 35;
    this.camera.updateProjectionMatrix();
    this.skyCam.aspect = this.camera.aspect;
    this.skyCam.fov = this.camera.fov;
    this.skyCam.updateProjectionMatrix();
    this.halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.position.z;
    this.halfW = this.halfH * this.camera.aspect;
    this.count = clamp(Math.round(7 + this.camera.aspect * 6), 10, 18);
    const buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const sc = this.quality === 'low' ? 0.4 : this.quality === 'mid' ? 0.6 : 0.75;
    this.skyRT.setSize(Math.max(2, Math.round(buf.x * sc)), Math.max(2, Math.round(buf.y * sc)));
    this.placeSun();
    this.layoutLetters();
  }

  /** Her name as foil letter balloons. They float up into the sky one after another and wait to be popped. */
  spellName(word: string) {
    const colors = ['#E8BE63', '#EDB09B']; // gold, rose gold
    this.letters = [...word.toUpperCase()].map((ch, i) => {
      const L = makeFoilLetter(ch, colors[i % 2], 1, null);
      L.group.visible = false;
      this.scene.add(L.group);
      return { L, slot: new THREE.Vector3(), from: new THREE.Vector3(), t0: -1, on: false, ph: Math.random() * 6.28, s: 1, wave: -1, popped: false };
    });
    this.layoutLetters();
    // rise in from below, a beat apart
    this.letters.forEach((l, i) => {
      l.from.copy(l.slot).add(new THREE.Vector3((Math.random() - 0.5) * 2, -this.halfH * 2.2 - 2, 0));
      l.t0 = this.t + 0.5 + i * 0.16;
      l.on = true;
      l.L.group.visible = true;
      l.L.group.position.copy(l.from);
    });
    // compile the foil once, before anything moves (every letter is already in the scene, below the frame)
    this.renderer.compile(this.scene, this.camera);
  }

  /** Phones: two rows (KRITH / ISHA); wider screens: one row across the upper sky. */
  private layoutLetters() {
    if (!this.letters.length) return;
    const ZL = 2.4;
    const hh = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * (this.camera.position.z - ZL);
    const hw = hh * this.camera.aspect;
    const tall = this.camera.aspect < 0.8;
    const split = tall ? Math.ceil(this.letters.length / 2) + (this.letters.length % 2 ? 0 : 1) : this.letters.length;
    const rows = tall ? [this.letters.slice(0, split), this.letters.slice(split)] : [this.letters];
    const gap = 0.1;
    const rowW = (r: typeof this.letters) => r.reduce((a, l) => a + l.L.w, 0) + gap * (r.length - 1);
    const maxW = Math.max(...rows.map(rowW));
    const s = Math.min((hw * 2 * (tall ? 0.84 : 0.74)) / maxW, tall ? 1.5 : 1.4);
    const y0 = tall ? hh * 0.5 : hh * 0.36;
    rows.forEach((r, ri) => {
      let x = (-rowW(r) * s) / 2;
      r.forEach((l) => {
        l.s = s;
        l.L.group.scale.setScalar(s);
        l.slot.set(x + (l.L.w * s) / 2, y0 - ri * s * 1.5, ZL);
        x += (l.L.w + gap) * s;
      });
    });
  }

  /** Where letter i will sit, in screen pixels (for sparkles). */
  letterScreen(i: number) {
    const l = this.letters[i];
    return l ? this.screenOf(l.slot) : { x: this.W / 2, y: this.H / 3 };
  }

  /** The letter balloon under a screen point (generous on small screens), or -1. */
  private letterHit(x: number, y: number) {
    let best = -1;
    let bestD = Infinity;
    this.letters.forEach((l, i) => {
      if (l.popped || !l.on || this.t < l.t0 + 0.6) return;
      const g = l.L.group;
      const c = this.screenOf(g.position);
      const e = this.screenOf(g.position.clone().add(new THREE.Vector3((l.L.w * l.s) / 2, (l.L.h * l.s) / 2, 0)));
      const hx = Math.abs(e.x - c.x) * 1.15 + 6;
      const hy = Math.abs(e.y - c.y) * 1.15 + 6;
      if (Math.abs(x - c.x) < hx && Math.abs(y - c.y) < hy) {
        const d = Math.hypot(x - c.x, y - c.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    });
    return best;
  }

  /** Burst letter balloon i: foil shreds, a puff of air, and the photo inside is free. */
  popLetter(i: number) {
    const l = this.letters[i];
    if (!l || l.popped) return;
    l.popped = true;
    const at = l.L.group.position.clone();
    const scr = this.screenOf(at);
    l.L.group.visible = false;
    this.shake = 0.16;
    this.makeFoilShreds(at, i % 2 ? '#EDB09B' : '#E8BE63', Math.max(l.L.w, l.L.h) * l.s * 0.5);
    this.makePuff(at, Math.max(l.L.w, l.L.h) * l.s * 0.45);
    this.onLetterPop(i, scr.x, scr.y);
  }

  /** How many letter balloons are still up. */
  get lettersLeft() {
    return this.letters.filter((l) => !l.popped).length;
  }

  private makeFoilShreds(at: THREE.Vector3, color: string, r: number) {
    const n = this.quality === 'low' ? 12 : 22;
    const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, metalness: 1, clearcoat: 0.5, side: THREE.DoubleSide, transparent: true, envMapIntensity: 2.2 });
    mat.userData.maxOpacity = 1;
    for (let k = 0; k < n; k++) {
      const len = r * (k < 6 ? rand(0.4, 0.65) : rand(0.12, 0.3));
      const mesh = new THREE.Mesh(scrapGeometry(len, this.seed++), mat);
      const dir = new THREE.Vector3(rand(-1, 1), rand(-0.6, 1), rand(-0.6, 0.8)).normalize();
      mesh.position.copy(at).addScaledVector(dir, r * rand(0.2, 0.6));
      mesh.lookAt(mesh.position.clone().add(dir));
      mesh.rotateZ(rand(0, 6.28));
      mesh.scale.setScalar(0.35);
      this.scene.add(mesh);
      const spin = k < 6 ? 4 : 11;
      this.scraps.push({ mesh, vel: dir.multiplyScalar(rand(2.2, 5.5)), spin: new THREE.Vector3(rand(-spin, spin), rand(-spin, spin), rand(-spin, spin)), age: 0, life: rand(1.1, 2.0), ph: rand(0, 6.28) });
    }
  }

  private revealLetter(at: THREE.Vector3) {
    const l = this.letters[this.shown++];
    if (!l) return;
    l.from.copy(at);
    l.t0 = this.t;
    l.on = true;
    l.L.group.visible = true;
    this.onLetter(this.shown, this.letters.length);
    if (this.shown === this.letters.length) setTimeout(() => this.onSpelled(), 1250);
  }

  /** The name is complete: a wave runs through the letters and a light sweeps across the foil. */
  celebrate() {
    this.letters.forEach((l, i) => (l.wave = this.t + 0.2 + i * 0.09));
    if (!this.sweep) {
      this.sweep = new THREE.PointLight(0xfff0d6, 0, 9, 1.6);
      this.scene.add(this.sweep);
    }
    this.sweepT = this.t;
    this.release();
  }

  private updateLetters() {
    const t = this.t;
    for (const l of this.letters) {
      if (!l.on) continue;
      const u = clamp((t - l.t0) / 1.15, 0, 1);
      const e = 1 - Math.pow(1 - u, 3);
      const g = l.L.group;
      g.position.lerpVectors(l.from, l.slot, e);
      g.position.y += Math.sin(Math.PI * e) * 0.5 + (u >= 1 ? Math.sin((t + l.ph) * 1.3) * 0.11 * l.s : 0);
      g.position.x += u >= 1 ? Math.sin((t + l.ph) * 0.7) * 0.06 * l.s : 0;
      if (l.wave > 0) {
        const w = clamp((t - l.wave) / 0.55, 0, 1);
        g.position.y += Math.sin(Math.PI * w) * 0.32 * l.s;
      }
      const grow = u < 1 ? 1 - 0.75 * Math.cos(u * Math.PI * 1.6) * Math.exp(-4 * u) : 1;
      g.scale.setScalar(l.s * grow);
      g.rotation.y = (1 - e) * Math.PI * 1.2 + Math.sin((t + l.ph) * 0.6) * 0.22;
      g.rotation.z = Math.sin((t + l.ph) * 0.8) * 0.07;
    }
    if (this.sweep && this.sweepT >= 0) {
      const a = clamp((t - this.sweepT - 0.3) / 1.7, 0, 1);
      const hh = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * (this.camera.position.z - 2.4);
      const hw = hh * this.camera.aspect;
      const y = this.letters[0]?.slot.y ?? 0;
      this.sweep.position.set(-hw - 1 + a * (hw * 2 + 2), y - 0.2, 4.2);
      this.sweep.intensity = Math.sin(Math.PI * a) * 26;
    }
  }

  /** Put the sun low in the lower-left of the frame, behind the balloons, and rebuild the reflections. */
  private placeSun() {
    // look up just enough that the horizon sits below the frame on every screen shape
    this.pitch = THREE.MathUtils.degToRad(this.camera.fov / 2 + 1.5);
    this.skyCam.rotation.x = this.pitch;
    this.skyCam.updateMatrixWorld();
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const tanH = tanV * this.camera.aspect;
    const nx = this.camera.aspect < 0.75 ? -0.5 : -0.58;
    const ny = -0.62;
    // direction in camera space; the balloon camera looks straight ahead, the sky camera looks up
    const dCam = new THREE.Vector3(nx * tanH, ny * tanV, -1).normalize();
    const sunSky = dCam.clone().applyQuaternion(this.skyCam.quaternion);
    if (this.videoSky) {
      this.sun.position.set(-0.45, 0.8, 0.55).multiplyScalar(30);
      return;
    }
    this.sky.material.uniforms.sunPosition.value.copy(sunSky);
    (this.bg.material as THREE.ShaderMaterial).uniforms.uSun.value.set(nx * 0.5 + 0.5, ny * 0.5 + 0.5);
    this.sun.position.copy(dCam).multiplyScalar(30);
    this.flareAnchor.position.copy(dCam).multiplyScalar(300);
    // mobile browsers resize constantly as the address bar moves; only rebuild reflections for real shape changes
    const a = this.camera.aspect;
    if (!this.envTex || Math.abs(a - this.envAspect) / this.envAspect > 0.12) {
      this.envAspect = a;
      this.buildEnvironment(sunSky);
    }
  }

  /**
   * Reflections for daylight by the sea: a bright sky dome, a white haze at the horizon, the sea's blue and the
   * palms' green kept low and dim (so foil stays gold, not olive), a few soft clouds and the sun behind the viewer.
   * The photo itself only tints the horizon band.
   */
  private buildImageEnvironment(img: HTMLImageElement) {
    const env = new THREE.Scene();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(500, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec3 vP;
void main(){
  float y = vP.y;
  vec3 zenith = vec3(0.42, 0.66, 1.0) * 1.35;
  vec3 haze = vec3(1.0, 0.98, 0.95) * 1.9;
  vec3 sea = vec3(0.10, 0.28, 0.48) * 0.9;
  vec3 ground = vec3(0.22, 0.27, 0.18) * 0.8;
  vec3 c = y > 0.0 ? mix(haze, zenith, smoothstep(0.0, 0.55, y)) : mix(sea, ground, smoothstep(0.0, 0.5, -y));
  c = mix(c, haze, exp(-abs(y) * 14.0) * 0.6);
  gl_FragColor = vec4(c, 1.0);
}`,
      }),
    );
    env.add(dome);
    // the real photo, faint, in a band round the horizon so the colours belong to this place
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(470, 470, 260, 64, 1, true), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, transparent: true, opacity: 0.35 }));
    band.position.y = -20;
    env.add(band);
    const cloud = (x: number, y: number, z: number, w: number, h: number, k: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    cloud(-160, 190, 330, 260, 120, 2.6); // the bright sky behind her, top left
    cloud(220, 120, 300, 200, 90, 1.8);
    cloud(0, 320, -200, 340, 120, 1.5); // overhead
    const sun = new THREE.Mesh(new THREE.SphereGeometry(22, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.97, 0.9).multiplyScalar(30) }));
    sun.position.set(-0.45, 0.8, 0.55).normalize().multiplyScalar(420);
    env.add(sun);
    const pm = new THREE.PMREMGenerator(this.renderer);
    const rt = pm.fromScene(env, 0.02, 0.1, 3000, { size: this.quality === 'low' ? 128 : 256 });
    pm.dispose();
    disposeScene(env);
    tex.dispose();
    this.envTex?.dispose();
    this.envTex = rt.texture;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 1;
    this.scene.environmentRotation.set(0, 0, 0);
  }

  /** The back of a polaroid: cream card, a little gold heart. */
  private cardBack() {
    if (this.backTex) return this.backTex;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#fbf6ec');
    g.addColorStop(1, '#efe6d4');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    x.fillStyle = '#d4a24c';
    x.save();
    x.translate(128, 120);
    x.scale(2.6, 2.6);
    x.beginPath();
    x.moveTo(0, 12);
    x.bezierCurveTo(-14, 2, -16, -10, -8, -14);
    x.bezierCurveTo(-3, -16, 0, -12, 0, -9);
    x.bezierCurveTo(0, -12, 3, -16, 8, -14);
    x.bezierCurveTo(16, -10, 14, 2, 0, 12);
    x.fill();
    x.restore();
    this.backTex = new THREE.CanvasTexture(c);
    this.backTex.colorSpace = THREE.SRGBColorSpace;
    return this.backTex;
  }

  private buildEnvironment(sunSky: THREE.Vector3) {
    const envScene = new THREE.Scene();
    // the same morning as the painted sky: blue overhead, warm at the horizon, the sun low and golden
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(900, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uSun: { value: sunSky.clone().normalize() } },
        vertexShader: 'varying vec3 vDir; void main() { vDir = normalize( position ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `uniform vec3 uSun; varying vec3 vDir;
vec3 lin( vec3 c ) { return pow( c, vec3( 2.2 ) ); }
void main() {
  float y = vDir.y;
  vec3 col = mix( lin( vec3( 1.0, 0.86, 0.72 ) ), lin( vec3( 0.48, 0.68, 0.92 ) ), smoothstep( -0.02, 0.35, y ) );
  col = mix( col, lin( vec3( 0.18, 0.4, 0.75 ) ), smoothstep( 0.35, 1.0, y ) );
  col = mix( col, lin( vec3( 0.86, 0.76, 0.64 ) ), smoothstep( 0.0, -0.12, y ) );
  float s = max( dot( normalize( vDir ), uSun ), 0.0 );
  col += vec3( 1.0, 0.86, 0.66 ) * ( pow( s, 300.0 ) * 30.0 + pow( s, 12.0 ) * 0.9 );
  gl_FragColor = vec4( col, 1.0 );
}`,
      }),
    );
    envScene.add(dome);
    // a few soft clouds for the foil to catch
    for (let i = 0; i < 6; i++) {
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(260, 90), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(1.15), transparent: true, opacity: 0.55, map: this.puffTex, depthWrite: false }));
      const a = (i / 6) * Math.PI * 2 + 0.4;
      cl.position.set(Math.cos(a) * 600, 160 + (i % 3) * 70, Math.sin(a) * 600);
      cl.lookAt(0, 0, 0);
      envScene.add(cl);
    }
    // sunlit sand far below: warm and light, so foil and chrome reflect gold and blush, never mud
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color('#e4cdb2').multiplyScalar(1.2) }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -45;
    envScene.add(ground);
    const pm = new THREE.PMREMGenerator(this.renderer);
    const rt = pm.fromScene(envScene, 0.02, 0.1, 3000, { size: this.quality === 'low' ? 128 : 256 });
    pm.dispose();
    // the clouds borrow the puff texture: free geometry and materials only
    envScene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m === ground) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    ground.geometry.dispose();
    (ground.material as THREE.Material).dispose();
    this.envTex?.dispose();
    this.envTex = rt.texture;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = this.tune?.[7] || 0.95;
    // the visible sky is tilted up; tilt the reflections to match it
    this.scene.environmentRotation.set(-this.pitch, 0, 0);
  }

  private material(look: Look): THREE.MeshPhysicalMaterial {
    const m = this.materialBase(look);
    // the inside of the skin shows for a moment as it tears open
    if (look.finish !== 'clear') m.side = THREE.DoubleSide;
    return m;
  }

  private materialBase(look: Look): THREE.MeshPhysicalMaterial {
    const c = new THREE.Color(look.color);
    let m: THREE.MeshPhysicalMaterial;
    switch (look.finish) {
      case 'chrome':
        m = new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.15, clearcoat: 0.7, clearcoatRoughness: 0.1, envMapIntensity: 2.4 });
        enhance(m, false);
        return m;
      case 'foil':
        m = new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.17, normalMap: this.foilNormal, normalScale: new THREE.Vector2(0.12, 0.12), envMapIntensity: 1.9 });
        enhance(m, false);
        return m;
      case 'pearl':
        m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.9, iridescenceIOR: 1.4, sheen: 0.5, sheenColor: new THREE.Color('#ffe3ee') });
        enhance(m, true, 0.5, 0.18);
        return m;
      case 'clear':
        if (this.quality === 'low') {
          m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.5, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2.2 });
        } else {
          m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, metalness: 0, transmission: 1, thickness: 0, ior: 1.42, clearcoat: 0.6, clearcoatRoughness: 0.04, iridescence: 0.55, iridescenceIOR: 1.3, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520, envMapIntensity: 1.6 });
        }
        enhance(m, false);
        return m;
      default: {
        const pale = (c.r + c.g + c.b) / 3 > 0.62;
        m = new THREE.MeshPhysicalMaterial({
          color: c,
          roughness: 0.36,
          metalness: 0,
          clearcoat: 1,
          clearcoatRoughness: 0.12,
          sheen: 0.45,
          sheenRoughness: 0.4,
          sheenColor: c.clone().lerp(new THREE.Color('#ffffff'), 0.5),
          envMapIntensity: 1.0,
        });
        enhance(m, true, pale ? 0.9 : 1.2, pale ? 0.32 : 0.42);
        return m;
      }
    }
  }

  /** Create the balloons below the screen; they float up into view. */
  populate() {
    this.ensureBubbles(true);
    const start = this.balloons.length;
    for (let i = start; i < this.count; i++) {
      const b = this.spawn(null);
      b.y = -this.halfH - 1.6 - (i / this.count) * this.halfH * 1.4 - rand(0, 0.8);
      this.resetRibbon(b);
    }
    this.buildFarBalloons();
    this.prewarm();
  }

  /** Compile every shader variant now, so the first pop or the first foil balloon never stutters. */
  private prewarm() {
    const tmp: THREE.Object3D[] = [];
    const geo = new THREE.SphereGeometry(0.1, 8, 6);
    for (const look of [...LOOKS, ...FOILS, BUBBLE]) {
      const m = new THREE.Mesh(look.kind === 'heart' || look.kind === 'star' ? this.sharedGeo[look.kind] : geo, this.material(look));
      m.position.set(0, -this.halfH * 3, 0);
      tmp.push(m);
    }
    const fake = { look: LOOKS[0], radius: 0.7, u: { uTearDir: { value: new THREE.Vector3(0, 0, 1) } }, mesh: tmp[0] } as unknown as Balloon;
    const before = this.scraps.length;
    this.makeScraps(fake, new THREE.Vector3(0, -this.halfH * 3, 0));
    this.makeScraps({ ...fake, look: BUBBLE } as Balloon, new THREE.Vector3(0, -this.halfH * 3, 0));
    this.makePuff(new THREE.Vector3(0, -this.halfH * 3, 0), 0.5);
    tmp.forEach((o) => this.scene.add(o));
    this.renderer.compile(this.scene, this.camera);
    tmp.forEach((o) => {
      this.scene.remove(o);
      ((o as THREE.Mesh).material as THREE.Material).dispose();
    });
    geo.dispose();
    // drop the warm-up scraps and puffs
    for (const sc of this.scraps.splice(before)) {
      this.scene.remove(sc.mesh);
      sc.mesh.geometry.dispose();
      (sc.mesh.material as THREE.Material).dispose();
    }
    for (const p of this.puffs.splice(0)) {
      this.scene.remove(p.sprite);
      p.sprite.material.dispose();
    }
  }

  private nextMemory(): number | null {
    const held = new Set(this.balloons.filter((b) => b.alive && b.memoryIndex !== null).map((b) => b.memoryIndex));
    for (let i = 0; i < this.photos.length; i++) if (!this.found.has(i) && !held.has(i)) return i;
    return null;
  }

  /** Keep two clear memory balloons in the sky until every memory is found. */
  private ensureBubbles(initial = false) {
    if (!this.respawn) return;
    const remaining = this.photos.length - this.found.size;
    const live = this.balloons.filter((b) => b.alive && b.memoryIndex !== null).length;
    const want = Math.min(2, remaining);
    for (let k = live; k < want; k++) {
      const idx = this.nextMemory();
      if (idx === null) break;
      const b = this.spawn(idx);
      b.y = initial ? -this.halfH - 1.4 - k * this.halfH * 0.7 : -this.halfH - 1.8 - k * 1.2;
      this.resetRibbon(b);
    }
  }

  private photoTexture(i: number) {
    let tex = this.photoTex.get(i);
    if (tex) return tex;
    const p = this.photos[i];
    tex = this.loader.load(p.url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    // centre-crop to a square
    const a = p.w / p.h;
    if (a > 1) {
      tex.repeat.set(1 / a, 1);
      tex.offset.set((1 - 1 / a) / 2, 0);
    } else {
      tex.repeat.set(1, a);
      tex.offset.set(0, (1 - a) / 2);
    }
    this.photoTex.set(i, tex);
    return tex;
  }

  private makeInner(index: number, s: number) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.012), this.paperMat);
    // the card shows its back: which memory is inside stays a surprise until it pops (and the first one is always "the red")
    void index;
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), new THREE.MeshBasicMaterial({ map: this.cardBack(), color: new THREE.Color(0.95, 0.95, 0.95), toneMapped: false }));
    photo.position.set(0, 0.06, 0.0075);
    g.add(frame, photo);
    g.scale.setScalar(s * 0.95);
    g.position.y = -0.05 * s;
    // confetti clinging to the inside of the skin
    const n = this.quality === 'low' ? 18 : 34;
    const conf = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.06, 0.036),
      new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide }),
      n,
    );
    const palette = ['#E7C06B', '#F2B8C6', '#FFF4E8', '#D9A44C'].map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const look = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const dir = new THREE.Vector3(rand(-1, 1), rand(-1, 0.35), rand(-1, 1)).normalize();
      p.copy(dir).multiplyScalar(0.93 * s);
      p.y *= 1.04;
      look.lookAt(p, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
      q.setFromRotationMatrix(look).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rand(0, 6.28)));
      m.compose(p, q, new THREE.Vector3(1, 1, 1).multiplyScalar(s * rand(0.7, 1.2)));
      conf.setMatrixAt(i, m);
      conf.setColorAt(i, pick(palette));
    }
    const holder = new THREE.Group();
    holder.add(g);
    holder.add(conf);
    holder.userData.card = g;
    return holder;
  }

  private spawn(memoryIndex: number | null): Balloon {
    const memory = memoryIndex !== null;
    const useFoil = !memory && Math.random() < 0.18;
    const look = memory ? BUBBLE : useFoil ? pick(FOILS) : pick(LOOKS);
    let geo: THREE.BufferGeometry | null = null;
    let geometry: THREE.BufferGeometry;
    if (look.kind === 'latex' || look.kind === 'bubble') {
      geo = balloonGeometry(this.seed++, look.kind === 'bubble' ? 1 : 0, this.quality === 'low' ? 40 : 64);
      geometry = geo;
    } else geometry = this.sharedGeo[look.kind];
    const mat = this.material(look);
    const mesh = new THREE.Mesh(geometry, mat);
    const group = new THREE.Group();
    const s = look.kind === 'latex' ? rand(0.66, 0.78) : look.kind === 'bubble' ? rand(0.78, 0.84) : rand(0.85, 1.0);
    mesh.scale.setScalar(s);
    if (look.kind === 'latex') mesh.scale.y *= rand(0.98, 1.05);
    if (look.kind === 'bubble') mesh.scale.y *= 0.95;
    group.add(mesh);
    const knotY = look.kind === 'latex' || look.kind === 'bubble' ? KNOT_Y * s * (look.kind === 'bubble' ? 0.95 : 1) : look.kind === 'heart' ? -0.82 * s : -0.86 * s;
    const knot = new THREE.Vector3(0, knotY, 0);
    const ribbon = new Ribbon(look.ribbon, rand(0, 6.28), rand(3, 4.5));
    this.scene.add(ribbon.mesh);
    const z = memory ? rand(-0.4, 1.6) : rand(-2.6, 1.6);
    const margin = 0.9;
    const x0 = rand(-this.halfW + margin, this.halfW - margin) * (1 + -z * 0.08);
    const b: Balloon = {
      group, mesh, geo, u: mat.userData.u as LatexUniforms, look, scale: s,
      radius: s * (look.kind === 'latex' || look.kind === 'bubble' ? 1.0 : 0.85),
      x0, y: -this.halfH - 2, z,
      speed: memory ? rand(0.42, 0.55) : rand(0.45, 0.8), swayA: rand(0.15, 0.4), swayF: rand(0.35, 0.7), ph: rand(0, 6.28),
      memoryIndex, alive: true, tear: 0, ribbon, pts: [], prev: [], seg: 0.16, knot, knotMesh: null, falling: 0,
    };
    for (let i = 0; i < RIB_N; i++) {
      b.pts.push(new THREE.Vector3());
      b.prev.push(new THREE.Vector3());
    }
    if (memory) {
      b.inner = this.makeInner(memoryIndex!, s);
      group.add(b.inner);
    }
    group.position.set(x0, b.y, z);
    this.scene.add(group);
    this.balloons.push(b);
    return b;
  }

  private resetRibbon(b: Balloon) {
    for (let k = 0; k < RIB_N; k++) {
      b.pts[k].set(b.x0, b.y + b.knot.y - k * b.seg, b.z);
      b.prev[k].copy(b.pts[k]);
    }
  }

  /** A few small balloons far away, for depth. Not tappable. */
  private buildFarBalloons() {
    const n = this.quality === 'low' ? 6 : 11;
    const geo = balloonGeometry(999, 0, 24);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0, envMapIntensity: 0.9 });
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight = mix( outgoingLight + diffuseColor.rgb * 0.55, vec3( 0.98, 0.84, 0.74 ), 0.42 );\n#include <opaque_fragment>',
      );
    };
    this.far = new THREE.InstancedMesh(geo, mat, n);
    this.far.frustumCulled = false;
    const haze = new THREE.Color(this.videoSky ? '#d9e9f4' : '#f3c9a6');
    for (let i = 0; i < n; i++) {
      const z = rand(-90, -40);
      const spread = (16 - z) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect;
      this.farState.push({ x: rand(-spread, spread), y: rand(-1, 1) * (16 - z) * 0.35, z, s: rand(0.5, 0.75), v: rand(0.5, 0.9), ph: rand(0, 6.28) });
      this.far.setColorAt(i, new THREE.Color(pick(LOOKS).color).lerp(haze, 0.45));
    }
    this.scene.add(this.far);
  }

  /** Advance the simulation without rendering (used by automated screenshots). */
  warmup(seconds: number) {
    for (let t = 0; t < seconds; t += 1 / 30) this.update(1 / 30);
  }

  /** Test helper: pop a balloon that is on screen, preferring memory balloons. */
  debugPop(prefer: boolean | 'memory' | 'latex' = true) {
    const vis = this.balloons.filter((b) => b.alive && Math.abs(b.y) < this.halfH - 0.5 && Math.abs(b.group.position.x) < this.halfW - 0.4);
    const want = prefer === true ? 'memory' : prefer;
    const b =
      (want === 'memory' && vis.find((v) => v.memoryIndex !== null)) ||
      (want === 'latex' && vis.sort((p, q) => q.z - p.z).find((v) => v.look.kind === 'latex' && v.look.finish === 'latex')) ||
      vis[0];
    if (b) this.pop(b, null);
    return !!b;
  }

  release() {
    this.releasing = true;
    this.respawn = false;
  }

  private screenOf(v: THREE.Vector3) {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.W, y: ((1 - p.y) / 2) * this.H };
  }

  /** Tap handling. Returns true if a balloon popped. */
  tap(clientX: number, clientY: number): boolean {
    const r = this.canvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    const li = this.letterHit(x, y);
    if (li >= 0) {
      this.popLetter(li);
      return true;
    }
    const ndc = new THREE.Vector2((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const alive = this.balloons.filter((b) => b.alive);
    const hits = this.ray.intersectObjects(alive.map((b) => b.mesh), false);
    let target: Balloon | undefined = hits.length ? alive.find((b) => b.mesh === hits[0].object) : undefined;
    let point: THREE.Vector3 | null = hits.length ? hits[0].point : null;
    if (!target) {
      // forgiving taps on small screens: nearest balloon centre within its on-screen radius
      let best = Infinity;
      for (const b of alive) {
        const c = this.screenOf(b.group.position);
        const edge = this.screenOf(b.group.position.clone().add(new THREE.Vector3(b.radius, 0, 0)));
        const rad = Math.abs(edge.x - c.x) * 1.25;
        const d = Math.hypot(c.x - x, c.y - y);
        if (d < rad && d < best) {
          best = d;
          target = b;
          point = null;
        }
      }
    }
    if (!target) return false;
    this.pop(target, point);
    return true;
  }

  private pop(b: Balloon, hitWorld: THREE.Vector3 | null) {
    b.alive = false;
    b.tear = 0.0001;
    // tear starts where the finger landed (or facing the viewer)
    const local = hitWorld ? b.mesh.worldToLocal(hitWorld.clone()) : b.mesh.worldToLocal(this.camera.position.clone());
    b.u.uTearDir.value.copy(local.normalize());
    const center = b.group.position.clone();
    const scr = this.screenOf(center);
    this.shake = 0.14;
    this.makeScraps(b, center);
    this.makePuff(center, b.radius);
    // the knot and its torn skirt stay on the ribbon and fall with it
    if (b.look.kind === 'latex' || b.look.kind === 'bubble') {
      const km = new THREE.Mesh(this.sharedGeo.knot, this.material(b.look));
      km.scale.setScalar(b.scale);
      this.scene.add(km);
      b.knotMesh = km;
    }
    if (b.inner) b.inner.visible = false;
    // memories come out in their set order, whichever clear balloon she pops: the next unfound one
    let memoryIndex = b.memoryIndex;
    if (memoryIndex !== null) {
      let reveal = memoryIndex;
      for (let i = 0; i < this.photos.length; i++) if (!this.found.has(i)) { reveal = i; break; }
      if (reveal !== memoryIndex) {
        const other = this.balloons.find((o) => o !== b && o.alive && o.memoryIndex === reveal);
        if (other) other.memoryIndex = memoryIndex;
        b.memoryIndex = reveal;
        memoryIndex = reveal;
      }
      this.found.add(memoryIndex);
    }
    this.onPop({ x: scr.x, y: scr.y, color: b.look.color, memoryIndex });
    if (this.respawn) {
      setTimeout(() => {
        if (!this.respawn) return;
        this.ensureBubbles();
        if (memoryIndex === null) {
          const nb = this.spawn(null);
          nb.y = -this.halfH - 1.8;
          this.resetRibbon(nb);
        }
      }, rand(500, 1100));
    }
  }

  private makeScraps(b: Balloon, at: THREE.Vector3) {
    const big = this.quality === 'low' ? 3 : 5;
    const mid = this.quality === 'low' ? 3 : 5;
    const small = this.quality === 'low' ? 5 : 9;
    const clear = b.look.finish === 'clear';
    const metal = b.look.finish === 'chrome' || b.look.finish === 'foil';
    const mat = clear
      ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.1, metalness: 0, side: THREE.DoubleSide, transparent: true, opacity: 0.45, clearcoat: 1, envMapIntensity: 1.6 })
      : new THREE.MeshPhysicalMaterial({
          color: b.look.color,
          roughness: metal ? 0.2 : 0.36,
          metalness: metal ? 1 : 0,
          clearcoat: metal ? 0.5 : 0.9,
          clearcoatRoughness: 0.14,
          side: THREE.DoubleSide,
          transparent: true,
          envMapIntensity: metal ? 2.2 : 1.0,
        });
    mat.userData.maxOpacity = clear ? 0.45 : 1;
    // the rubber is flung away from the puncture
    const away = b.u.uTearDir.value.clone().applyQuaternion(b.mesh.getWorldQuaternion(new THREE.Quaternion())).negate();
    for (let i = 0; i < big + mid + small; i++) {
      const tierK = i < big ? 0 : i < big + mid ? 1 : 2;
      const len = [rand(0.55, 0.8), rand(0.3, 0.45), rand(0.1, 0.18)][tierK] * b.radius;
      const mesh = new THREE.Mesh(scrapGeometry(len, this.seed++), mat);
      const dir = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().addScaledVector(away, 0.6).normalize();
      mesh.position.copy(at).addScaledVector(dir, b.radius * rand(0.55, 0.9));
      mesh.lookAt(mesh.position.clone().add(dir));
      mesh.rotateZ(rand(0, 6.28));
      mesh.scale.setScalar(0.3);
      this.scene.add(mesh);
      const speed = [rand(1.8, 3.2), rand(2.6, 4.2), rand(3.5, 6)][tierK];
      const spin = [3, 6, 12][tierK];
      this.scraps.push({
        mesh,
        vel: dir.multiplyScalar(speed),
        spin: new THREE.Vector3(rand(-spin, spin), rand(-spin, spin), rand(-spin, spin)),
        age: 0,
        life: [rand(1.6, 2.2), rand(1.2, 1.7), rand(0.8, 1.1)][tierK],
        ph: rand(0, 6.28),
      });
    }
  }

  private makePuff(at: THREE.Vector3, r: number) {
    // talc and air: one soft cloud and a few motes
    const add = (pos: THREE.Vector3, s0: number, s1: number, a0: number, life: number, vy: number) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffTex, transparent: true, depthWrite: false, opacity: a0 }));
      sp.position.copy(pos);
      sp.scale.setScalar(s0);
      this.scene.add(sp);
      this.puffs.push({ sprite: sp, age: 0, life, s0, s1, a0, vy });
    };
    add(at, r * 0.8, r * 3.2, 0.32, 0.55, 0.15);
    for (let i = 0; i < (this.quality === 'low' ? 3 : 6); i++) {
      const p = at.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-0.5, 0.5)).multiplyScalar(r * 0.8));
      add(p, r * 0.25, r * rand(0.7, 1.1), 0.25, rand(0.5, 0.9), rand(-0.1, 0.25));
    }
  }

  update(dt: number) {
    this.t += dt;
    const t = this.t;
    const top = this.halfH + 2.2;

    for (let i = this.balloons.length - 1; i >= 0; i--) {
      const b = this.balloons[i];
      if (b.alive) {
        const boost = this.releasing ? 5.5 : 1;
        b.y += b.speed * boost * dt;
        const x = b.x0 + Math.sin(t * b.swayF + b.ph) * b.swayA;
        b.group.position.set(x, b.y, b.z);
        b.group.rotation.z = Math.sin(t * 0.7 + b.ph) * 0.1;
        b.group.rotation.x = Math.cos(t * 0.5 + b.ph) * 0.07;
        b.group.rotation.y = b.look.kind === 'latex' || b.look.kind === 'bubble' ? t * 0.15 + b.ph : Math.sin(t * 0.4 + b.ph) * 0.5;
        if (b.inner) {
          const card = b.inner.userData.card as THREE.Group;
          card.rotation.y = Math.sin(t * 0.6 + b.ph) * 0.5 - b.group.rotation.y;
          card.rotation.z = Math.sin(t * 0.9 + b.ph * 2) * 0.08;
        }
        if (b.y > top + 1.6) {
          if (this.respawn) {
            b.y = -this.halfH - 2 - rand(0, 1.5);
            b.x0 = rand(-this.halfW + 0.9, this.halfW - 0.9);
            this.resetRibbon(b);
          } else {
            this.removeBalloon(i);
            continue;
          }
        }
      } else if (b.tear > 0) {
        // the skin rips open from the puncture in a few frames
        b.tear += dt / 0.11;
        b.u.uTear.value = Math.min(1, b.tear);
        b.mesh.scale.multiplyScalar(1 - dt * 2.2);
        if (b.tear >= 1) {
          b.tear = 0;
          b.group.visible = false;
          b.falling = 0.001;
        }
      }
      this.simRibbon(b, dt);
      b.ribbon.update(b.pts, t);
      if (b.knotMesh) {
        b.knotMesh.position.copy(b.pts[0]);
        const up = b.pts[0].clone().sub(b.pts[1]).normalize();
        b.knotMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      }
      if (!b.alive && (b.falling > 0 || b.tear === 0)) {
        b.falling += dt;
        const k = Math.max(0, 1 - b.falling / 1.9);
        b.ribbon.opacity = k;
        if (b.knotMesh) {
          const km = b.knotMesh.material as THREE.MeshPhysicalMaterial;
          km.transparent = true;
          km.opacity = k;
        }
        if (b.falling > 2) this.removeBalloon(i);
      }
    }

    // scraps flutter: quick drag, gentle fall, sway and spin
    for (let i = this.scraps.length - 1; i >= 0; i--) {
      const s = this.scraps[i];
      s.age += dt;
      s.vel.y -= 3.8 * dt;
      s.vel.multiplyScalar(Math.exp(-3.4 * dt));
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.position.x += Math.sin(t * 5 + s.ph) * 0.35 * dt;
      s.mesh.rotation.x += s.spin.x * dt;
      s.mesh.rotation.y += s.spin.y * dt;
      s.mesh.rotation.z += s.spin.z * dt;
      s.spin.multiplyScalar(Math.exp(-0.9 * dt));
      s.mesh.scale.setScalar(Math.min(1, 0.3 + s.age / 0.09));
      const fade = clamp((s.life - s.age) / 0.35, 0, 1);
      const m = s.mesh.material as THREE.MeshPhysicalMaterial;
      if (s.age > s.life - 0.35) m.opacity = Math.min(m.opacity, fade * (m.userData.maxOpacity ?? 1));
      if (s.age > s.life) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        this.scraps.splice(i, 1);
        if (!this.scraps.some((o) => o.mesh.material === m)) m.dispose();
      }
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      const k = p.age / p.life;
      const e = 1 - (1 - Math.min(1, k)) ** 3;
      p.sprite.scale.setScalar(p.s0 + (p.s1 - p.s0) * e);
      p.sprite.position.y += p.vy * dt;
      p.sprite.material.opacity = p.a0 * Math.max(0, 1 - k) ** 1.5;
      if (k >= 1) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.puffs.splice(i, 1);
      }
    }

    if (this.far) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      this.farState.forEach((f, i) => {
        f.y += f.v * dt * (this.releasing ? 3 : 1);
        const lim = (16 - f.z) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) + 3;
        if (f.y > lim) f.y = -lim;
        e.set(Math.cos(t * 0.4 + f.ph) * 0.06, t * 0.2 + f.ph, Math.sin(t * 0.6 + f.ph) * 0.08);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(f.x + Math.sin(t * 0.3 + f.ph) * 0.5, f.y, f.z), q, new THREE.Vector3(f.s, f.s, f.s));
        this.far!.setMatrixAt(i, m);
      });
      this.far.instanceMatrix.needsUpdate = true;
    }

    // a tiny camera kick on each pop
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const k = (this.shake / 0.14) ** 2;
      this.camera.position.x = Math.sin(t * 93) * 0.035 * k;
      this.camera.position.y = Math.cos(t * 71) * 0.03 * k;
    } else {
      this.camera.position.x = 0;
      this.camera.position.y = 0;
    }
    this.sky.material.uniforms.time.value = t;
  }

  private simRibbon(b: Balloon, dt: number) {
    const pts = b.pts;
    const prev = b.prev;
    const g = b.alive || b.tear > 0 ? -2.2 : -9;
    const wind = Math.sin(this.t * 0.9 + b.ph) * 0.4;
    const anchored = b.alive || b.tear > 0;
    if (anchored) {
      b.group.updateMatrixWorld();
      const anchor = b.knot.clone().applyMatrix4(b.group.matrixWorld);
      pts[0].copy(anchor);
      prev[0].copy(anchor);
    }
    const dt2 = dt * dt;
    for (let i = anchored ? 1 : 0; i < pts.length; i++) {
      const p = pts[i];
      const vx = (p.x - prev[i].x) * 0.97;
      const vy = (p.y - prev[i].y) * 0.97;
      const vz = (p.z - prev[i].z) * 0.97;
      prev[i].copy(p);
      // the knot is heavier than the ribbon, so it leads the fall
      const gi = !anchored && i === 0 ? g * 1.6 : g;
      p.x += vx + wind * dt2 * (i / pts.length);
      p.y += vy + gi * dt2;
      p.z += vz;
    }
    for (let it = 0; it < 3; it++) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const c = pts[i + 1];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const dz = c.z - a.z;
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        const diff = (d - b.seg) / d;
        if (i === 0 && anchored) {
          c.x -= dx * diff;
          c.y -= dy * diff;
          c.z -= dz * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          a.z += dz * diff * 0.5;
          c.x -= dx * diff * 0.5;
          c.y -= dy * diff * 0.5;
          c.z -= dz * diff * 0.5;
        }
      }
    }
  }

  private removeBalloon(i: number) {
    const b = this.balloons[i];
    this.scene.remove(b.group);
    this.scene.remove(b.ribbon.mesh);
    b.ribbon.dispose();
    (b.mesh.material as THREE.Material).dispose();
    b.geo?.dispose();
    if (b.knotMesh) {
      this.scene.remove(b.knotMesh);
      (b.knotMesh.material as THREE.Material).dispose();
    }
    if (b.inner) {
      b.inner.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.material !== this.paperMat) {
          m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mm) => mm !== this.paperMat && mm.dispose());
        } else if (m.isMesh) m.geometry.dispose();
      });
    }
    this.balloons.splice(i, 1);
  }

  get aliveCount() {
    return this.balloons.filter((b) => b.alive).length;
  }

  render() {
    this.updateLetters();
    const su = (this.bg.material as THREE.ShaderMaterial).uniforms;
    su.uTime.value = this.t;
    su.uAspect.value = this.camera.aspect;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.letters.forEach((l) => l.L.dispose());
    for (let i = this.balloons.length - 1; i >= 0; i--) this.removeBalloon(i);
    this.scraps.forEach((s) => s.mesh.geometry.dispose());
    disposeScene(this.scene);
    Object.values(this.sharedGeo).forEach((g) => g.dispose());
    this.photoTex.forEach((t) => t.dispose());
    this.backTex?.dispose();
    this.foilNormal.dispose();
    this.puffTex.dispose();
    this.flareTex.glow.dispose();
    this.flareTex.ghost.dispose();
    this.flare?.dispose();
    this.paperMat.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.skyRT.dispose();
    this.envTex?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
