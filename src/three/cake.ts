// Candle-lit 3D cake. The room is dark; the only real light comes from the candles,
// so when she blows them out the scene genuinely goes dark.
// Flames are a custom shader (teardrop with a blue base, flickering with noise) that lean away when she blows;
// each candle has its own "breath exposure" so they go out one by one and leave curling smoke.

import * as THREE from 'three';
import { canvasTexture, disposeScene, makeRenderer, noiseNormalMap, radialTexture, setStudioEnv, smokeTexture } from './common';
import { blueberries, buttercreamNormal, contactShadow, ganache, goldLeaf, macaron, marbleTexture, mergeByMaterial, nameTopper, rosetteGeometry, shellGeometry, spiralCandleGeometry, strawberry, tierGeometry } from './cakeParts';
import { rand } from '../lib/util';
import { addAlbumRoom, type AlbumRoom } from './albumRoom';

const flameVert = /* glsl */ `
uniform float uTime; uniform float uBend; uniform float uSeed; uniform float uSize;
varying vec2 vUv;
void main(){
  vUv = uv;
  vec3 p = position;
  float h = uv.y;
  p.x += uBend * h * h * 0.11;
  p.x += sin(uTime * 13.0 + uSeed * 7.0 + h * 5.0) * 0.005 * h;
  p.xy *= uSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const flameFrag = /* glsl */ `
uniform float uTime; uniform float uSeed; uniform float uFlicker; uniform float uAlpha;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  float y = vUv.y;
  float x = (vUv.x - 0.5) * 2.0;
  float n = noise(vec2(x * 1.5 + uSeed, y * 3.0 - uTime * 3.5));
  float n2 = noise(vec2(x * 3.0 - uSeed, y * 6.0 - uTime * 7.0));
  x += (n - 0.5) * 0.28 * y * uFlicker + (n2 - 0.5) * 0.08 * y * uFlicker;
  // teardrop width profile: round base, pointed tip
  float yy = y + (n - 0.5) * 0.05 * uFlicker;
  float w = 0.62 * pow(clamp(yy * 1.25, 0.0, 1.0), 0.45) * pow(clamp(1.0 - yy, 0.0, 1.0), 1.25) * 1.9;
  float d = abs(x) / max(w, 0.001);
  float body = smoothstep(1.0, 0.45, d);
  float core = smoothstep(0.42, 0.0, d) * smoothstep(0.1, 0.28, y) * smoothstep(0.6, 0.22, y);
  vec3 outer = vec3(1.0, 0.36, 0.05);
  vec3 midc = vec3(1.0, 0.66, 0.22);
  vec3 coreC = vec3(1.0, 0.93, 0.72);
  vec3 blue = vec3(0.2, 0.35, 1.0);
  vec3 col = mix(outer, midc, smoothstep(0.1, 0.75, 1.0 - d));
  col = mix(col, coreC, core);
  float b = smoothstep(0.2, 0.03, y) * smoothstep(1.0, 0.3, d);
  col = mix(col, blue, b * 0.55);
  float a = body * smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.62, 1.0, y) * 0.7);
  a *= 0.9 + 0.1 * sin(uTime * 30.0 + uSeed * 10.0);
  gl_FragColor = vec4(col * (0.85 + core * 0.6), a * uAlpha);
}`;

interface Candle {
  group: THREE.Group;
  flame: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  glow: THREE.Sprite;
  wax: THREE.MeshPhysicalMaterial;
  wick: THREE.MeshStandardMaterial;
  ember: number;
  lit: boolean;
  dying: number;
  exposure: number;
  sens: number;
  seed: number;
  bend: number;
  top: THREE.Vector3;
}
interface Puff {
  s: THREE.Sprite;
  v: THREE.Vector3;
  age: number;
  life: number;
  seed: number;
  delay: number;
}

export class CakeWorld {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  private candles: Candle[] = [];
  private puffs: Puff[] = [];
  private lights: THREE.PointLight[] = [];
  private smokeTex = smokeTexture(128);
  private glowTex = radialTexture('rgba(255,196,120,0.85)', 'rgba(255,140,50,0)');
  private t = 0;
  private blow = 0;
  private portrait = false;
  private frameCorners: THREE.Vector3[] = [];
  private room: AlbumRoom | null = null;
  private allOutFired = false;
  private envLevel = 0.45;
  private W = 1;
  private H = 1;
  private fill!: THREE.DirectionalLight;
  private pool: THREE.Mesh | null = null;
  private band = { top: 0, bottom: 1 };
  private target = new THREE.Vector3(0, 2.1, 0);
  private elev = 0.34;
  private frameD = 9;
  // drag to look around the room: the camera swings round the cake (so the cake turns and the side shelves come
  // into view), with a little glide after a flick and a soft stop at the ends
  private yaw = 0;
  private yawVel = 0;
  private dragging = false;
  private lastDrag = 0;
  private idle = 0; // seconds since she last turned the room (then it turns slowly by itself)
  private ray = new THREE.Raycaster();
  onCandleOut: (left: number, x: number) => void = () => {};
  onAllOut: () => void = () => {};

  constructor(private canvas: HTMLCanvasElement, dpr: number, count: number, framePhoto?: string, private name = '') {
    this.renderer = makeRenderer(canvas, dpr);
    this.renderer.toneMappingExposure = 1.3;
    setStudioEnv(this.renderer, this.scene, { top: '#2a1a22', mid: '#3a2026', bottom: '#0a0507', warm: 0.55 });
    this.scene.environmentIntensity = 0.45;
    this.build(count, framePhoto);
  }

  private build(count: number, framePhoto?: string) {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x3b2b4d, 0x070306, 0.18));
    const moon = new THREE.DirectionalLight(0x8090ff, 0.25);
    moon.position.set(-5, 4, -4);
    s.add(moon);
    // candle glow falling on the front of the cake (dims with the candles)
    this.fill = new THREE.DirectionalLight(0xffc896, 1.1);
    this.fill.position.set(1.4, 4.6, 6.5);
    this.fill.target.position.set(0, 1.8, 0);
    s.add(this.fill, this.fill.target);
    // a soft pink rim from behind so the silhouette separates from the dark room
    const rim = new THREE.DirectionalLight(0xff9ab8, 0.9);
    rim.position.set(-1.5, 5, -6);
    s.add(rim);
    for (const x of [-0.25, 0.25]) {
      const l = new THREE.PointLight(0xffb066, 7, 0, 2);
      l.position.set(x, 3.95, 0.15);
      s.add(l);
      this.lights.push(l);
    }

    // the room: bookcases of photo albums behind the table, a little fog for depth
    this.room = addAlbumRoom(s, { maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy() });
    s.fog = new THREE.Fog('#100604', 18, 52);

    // a velvet table that melts into the dark at its edges (no hard rim against the background)
    const fade = canvasTexture(512, 512, (ctx) => {
      const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.45, '#fff');
      g.addColorStop(0.8, '#555');
      g.addColorStop(1, '#000');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }, false);
    // an old teak table: long grain, a soft sheen where the candles light it, dark at the far edges
    const wood = canvasTexture(1024, 1024, (ctx) => {
      ctx.fillStyle = '#5b3522';
      ctx.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 260; i++) {
        const y = Math.random() * 1024;
        const a = 0.04 + Math.random() * 0.1;
        ctx.strokeStyle = Math.random() < 0.5 ? `rgba(30,14,6,${a})` : `rgba(150,96,60,${a * 0.8})`;
        ctx.lineWidth = 1 + Math.random() * 3;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= 1024; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.006 + i) * 6 + Math.sin(x * 0.021 + i * 3) * 2);
        ctx.stroke();
      }
      // two planks meeting under the cake, a fine dark seam
      for (const y of [256, 768]) {
        ctx.fillStyle = 'rgba(16,6,2,0.55)';
        ctx.fillRect(0, y - 1.5, 1024, 3);
      }
    });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(2.2, 2.2);
    wood.anisotropy = 8;
    const table = new THREE.Mesh(
      new THREE.CircleGeometry(7.6, 96), // fades out just before the bookcases
      new THREE.MeshStandardMaterial({ color: '#c48a62', map: wood, roughness: 0.58, metalness: 0, normalMap: noiseNormalMap(256, 0.4, 3), normalScale: new THREE.Vector2(0.25, 0.25), alphaMap: fade, transparent: true }),
    );
    table.rotation.x = -Math.PI / 2;
    s.add(table);
    // the candles' warm pool of light on the wood
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 64),
      new THREE.MeshBasicMaterial({
        map: canvasTexture(256, 256, (ctx) => {
          const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
          g.addColorStop(0, 'rgba(255,170,90,0.32)');
          g.addColorStop(0.5, 'rgba(255,150,80,0.12)');
          g.addColorStop(1, 'rgba(255,140,70,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 256, 256);
        }),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.002;
    s.add(pool);
    this.pool = pool;
    // soft contact shadow under the stand
    s.add(contactShadow(0, 1.45, 0.003, 0.6));

    const gold = new THREE.MeshStandardMaterial({ color: '#d9ae5f', metalness: 1, roughness: 0.27 });
    const standProfile = [
      [0, 0], [0.95, 0], [0.98, 0.03], [0.9, 0.07], [0.34, 0.13], [0.2, 0.26], [0.17, 0.5], [0.24, 0.6], [1.55, 0.655], [1.62, 0.685], [1.56, 0.72], [0, 0.72],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const stand = new THREE.Mesh(new THREE.LatheGeometry(standProfile, 96), gold);
    s.add(stand);

    const deco = new THREE.Group();
    // ── the cake: three tiers of buttercream on a marble board ──
    const knife = buttercreamNormal();
    knife.repeat.set(1, 1);
    const cream = (color: string) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.52,
        sheen: 0.7,
        sheenColor: new THREE.Color('#fff8f0'),
        sheenRoughness: 0.45,
        clearcoat: 0.06,
        normalMap: knife,
        normalScale: new THREE.Vector2(0.5, 0.5),
      });
    const ivory = cream('#f6ecdc');
    const blush = cream('#efc1c9');
    const board = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.05, 128), new THREE.MeshPhysicalMaterial({ map: marbleTexture(), roughness: 0.16, clearcoat: 0.7, clearcoatRoughness: 0.1 }));
    board.position.y = 0.745;
    deco.add(board);
    const Y0 = 0.77;
    const T = [
      { r: 1.3, h: 0.95, mat: ivory },
      { r: 0.94, h: 0.8, mat: blush },
      { r: 0.62, h: 0.66, mat: ivory },
    ];
    let y = Y0;
    const tops: number[] = [];
    for (const t of T) {
      const m = new THREE.Mesh(tierGeometry(t.r, t.h), t.mat);
      m.position.y = y;
      deco.add(m);
      y += t.h;
      tops.push(y);
    }
    const topY = tops[2];
    // the soft shadow where each tier meets the one below
    deco.add(contactShadow(1.3, 0.17, Y0 + 0.001, 0.38));
    deco.add(contactShadow(0.94, 0.15, tops[0] - 0.004, 0.42));
    deco.add(contactShadow(0.62, 0.12, tops[1] - 0.004, 0.42));

    // piped shell borders at the foot of the bottom and top tiers
    const shellRing = (radius: number, yy: number, size: number, mat: THREE.Material) => {
      const n = Math.round((Math.PI * 2 * radius) / (size * 1.85));
      const im = new THREE.InstancedMesh(shellGeometry(size), mat, n);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        q.setFromEuler(new THREE.Euler(0, -a + Math.PI / 2, rand(-0.08, 0.08)));
        m4.compose(new THREE.Vector3(Math.cos(a) * (radius + size * 0.25), yy, Math.sin(a) * (radius + size * 0.25)), q, new THREE.Vector3(1, rand(0.92, 1.06), 1));
        im.setMatrixAt(i, m4);
      }
      deco.add(im);
    };
    shellRing(1.3, Y0 + 0.035, 0.058, ivory);
    shellRing(0.62, tops[1] + 0.026, 0.04, ivory);

    // a string of pearls at the foot of the middle tier
    const pearl = new THREE.MeshPhysicalMaterial({ color: '#fbf3ea', roughness: 0.2, metalness: 0.1, iridescence: 1, iridescenceIOR: 1.35, clearcoat: 1 });
    {
      const radius = 0.955;
      const size = 0.036;
      const n = Math.round((Math.PI * 2 * radius) / (size * 2.1));
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 16, 12), pearl, n);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        im.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * radius, tops[0] + size * 0.9, Math.sin(a) * radius));
      }
      deco.add(im);
    }

    // rosettes around the bottom ledge
    const roseGeo = rosetteGeometry(0.088);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.11;
      const r = new THREE.Mesh(roseGeo, i % 2 ? ivory : blush);
      r.position.set(Math.cos(a) * 1.12, tops[0] + 0.004, Math.sin(a) * 1.12);
      r.rotation.y = rand(0, 6.28);
      deco.add(r);
    }

    // glossy dark chocolate ganache poured over the top tier
    const choc = new THREE.MeshPhysicalMaterial({ color: '#2a150b', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.2 });
    deco.add(ganache(0.62, topY, choc));

    // gold leaf on the front of the middle tier
    const leafGold = new THREE.MeshStandardMaterial({ color: '#f7d27a', metalness: 0.8, roughness: 0.24, emissive: '#8a5a14', emissiveIntensity: 0.55, envMapIntensity: 3.4, side: THREE.DoubleSide });
    deco.add(goldLeaf(0.94, tops[0] + 0.14, tops[1] - 0.18, -0.65, 0.45, 26, leafGold));
    // gold dragées scattered over the chocolate
    {
      const n = 26;
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 12, 10), leafGold, n);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const r = Math.sqrt(rand(0.04, 1)) * 0.56;
        const k = rand(0.7, 1.25);
        im.setMatrixAt(i, m4.makeScale(k, k, k).setPosition(Math.cos(a) * r, topY + 0.035, Math.sin(a) * r));
      }
      deco.add(im);
    }

    // macarons, strawberries and blueberries on the middle ledge, where the camera sees them
    const place = (o: THREE.Object3D, ang: number, r: number, yy: number, tilt = 0) => {
      o.position.set(Math.sin(ang) * r, yy, Math.cos(ang) * r);
      o.rotation.set(tilt, ang, 0, 'YXZ');
      deco.add(o);
    };
    place(macaron('#f4b3c3', '#fff1ea'), -0.62, 0.79, tops[1] + 0.07, -0.55);
    place(macaron('#cfe1a6', '#fffaf0'), 0.5, 0.8, tops[1] + 0.07, -0.55);
    place(macaron('#cbb7e6', '#fff6ee'), 0.86, 0.79, tops[1] + 0.07, -0.5);
    place(strawberry(), -0.25, 0.8, tops[1] + 0.06, 1.15);
    place(strawberry(), 0.18, 0.79, tops[1] + 0.06, 1.25);
    place(blueberries(6), -0.42, 0.8, tops[1] + 0.03);
    place(blueberries(5), 0.7, 0.81, tops[1] + 0.03);
    place(blueberries(4), 1.1, 0.8, tops[1] + 0.03);

    // a mirror-gold name topper behind the candles
    const topperGold = new THREE.MeshStandardMaterial({ color: '#f5d391', metalness: 0.95, roughness: 0.18, emissive: '#5c3a0c', emissiveIntensity: 0.25, envMapIntensity: 3.2 });
    const topper = nameTopper(this.name, topperGold);
    topper.position.set(0, topY + 0.86, -0.42);
    topper.rotation.x = -0.06;
    deco.add(topper);

    // candles: twisted, in soft colours, glowing through the wax near the flame
    const waxGlow = canvasTexture(4, 64, (ctx) => {
      const g = ctx.createLinearGradient(0, 64, 0, 0);
      g.addColorStop(0, '#000');
      g.addColorStop(0.72, '#000');
      g.addColorStop(1, '#ff9a40');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 64);
    });
    const waxColors = ['#f6cad4', '#f5ecdb', '#e9c27c', '#d9caef', '#f6cad4', '#f5ecdb', '#e9c27c', '#d9caef'];
    for (let i = 0; i < count; i++) {
      const center = count >= 6 && i === count - 1;
      const k = center ? 0 : i / (count - 1);
      const a = k * Math.PI * 2 + 0.35;
      const r = center ? 0 : 0.36;
      const g = new THREE.Group();
      g.position.set(Math.cos(a) * r, topY + 0.006, Math.sin(a) * r);
      const h = center ? 0.6 : rand(0.5, 0.56);
      const wax = new THREE.MeshPhysicalMaterial({ color: waxColors[i % waxColors.length], roughness: 0.42, sheen: 0.4, emissive: new THREE.Color('#ff8a3a'), emissiveMap: waxGlow, emissiveIntensity: 0.9 });
      const body = new THREE.Mesh(spiralCandleGeometry(h), wax);
      g.add(body);
      const drip = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, rand(0.03, 0.07), 4, 8), wax);
      drip.position.set(0.034, h - 0.06, 0);
      g.add(drip);
      const wickMat = new THREE.MeshStandardMaterial({ color: '#1c130d', roughness: 0.9, emissive: new THREE.Color('#ff5a1a'), emissiveIntensity: 0 });
      const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.008, 0.075, 6), wickMat);
      wick.position.y = h + 0.03;
      wick.rotation.z = rand(-0.2, 0.2);
      g.add(wick);
      const flameMat = new THREE.ShaderMaterial({
        vertexShader: flameVert,
        fragmentShader: flameFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uBend: { value: 0 }, uSeed: { value: Math.random() * 10 }, uSize: { value: 1 }, uFlicker: { value: 1 }, uAlpha: { value: 1 } },
      });
      const fg = new THREE.PlaneGeometry(0.15, 0.32, 1, 12);
      fg.translate(0, 0.16, 0);
      const flame = new THREE.Mesh(fg, flameMat);
      flame.position.y = h + 0.035;
      g.add(flame);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
      glow.scale.setScalar(0.5);
      glow.position.y = h + 0.14;
      g.add(glow);
      s.add(g);
      this.candles.push({
        group: g, flame, glow, wax, wick: wickMat, ember: 0, lit: true, dying: 0, exposure: 0, sens: rand(0.7, 1.35), seed: Math.random() * 100, bend: 0,
        top: new THREE.Vector3(g.position.x, g.position.y + h + 0.06, g.position.z),
      });
    }
    // the cake doesn't move: one mesh per material keeps phones at 60 fps
    s.add(mergeByMaterial(deco));

    // a framed photo from last year's birthday, lit by the candles
    if (framePhoto) {
      const frame = new THREE.Group();
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.32, 0.07), gold);
      frame.add(fr);
      const mat = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.2), new THREE.MeshStandardMaterial({ color: '#f4ece0', roughness: 0.9 }));
      mat.position.z = 0.036;
      frame.add(mat);
      new THREE.TextureLoader().load(framePhoto, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const img = tex.image as HTMLImageElement;
        const aspect = img.width / img.height;
        const h = 1.05;
        const w = Math.min(0.78, h * aspect);
        const ph = new THREE.Mesh(new THREE.PlaneGeometry(w, w / aspect > h ? h : w / aspect), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
        ph.position.z = 0.04;
        frame.add(ph);
      });
      // further back on the table and a little larger: the cake's base sits below the screen's edge now, and
      // from back here the whole frame stays in view above it
      frame.scale.setScalar(1.22);
      frame.position.set(2.45, 0.66 * 1.22, -2.35);
      frame.rotation.set(-0.1, -0.55, 0);
      s.add(frame);
      frame.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(frame);
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) this.frameCorners.push(new THREE.Vector3(x, y, z));
    }
  }

  /**
   * Size the canvas and frame the cake inside the free band between the heading and the buttons
   * (CSS pixels), so text and flames never overlap on any screen.
   */
  resize(w: number, h: number, band?: { top: number; bottom: number }) {
    this.renderer.setSize(w, h, false);
    this.W = w;
    this.H = h;
    this.camera.aspect = w / h;
    this.portrait = w / h < 0.8;
    this.camera.fov = this.portrait ? 40 : 30;

    this.band = band ?? { top: h * 0.2, bottom: h * 0.86 };
    this.frameCake();
  }

  /** Where the screen's bottom edge cuts the cake: above the stand and the board, low in the bottom tier. */
  static readonly CUT = 1.0;

  private frameCake() {
    const cam = this.camera;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    // The cake rises from the bottom of the screen: its stand and board stay below the edge, and everything
    // above (the tiers, flames and the name topper, and the photo frame beside it on a wide screen) fits
    // between the heading and the bottom edge.
    const corners: THREE.Vector3[] = [];
    const cut: THREE.Vector3[] = [];
    const ring = (out: THREE.Vector3[], r: number, y: number, n = 24) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
      }
    };
    ring(cut, 1.34, CakeWorld.CUT, 36);
    // the board's rim, where it shows beside the tier (the camera looks down, so its sides sit higher on
    // screen than the front of the cut): all of it has to be under the edge too
    const base: THREE.Vector3[] = [];
    ring(base, 1.62, 0.8, 72);
    for (let i = base.length - 1; i >= 0; i--) if (base[i].z < -0.25) base.splice(i, 1);
    ring(corners, 1.34, 1.74);
    ring(corners, 0.99, 2.54);
    ring(corners, 0.66, 3.22);
    ring(corners, 0.48, 4.12, 12);
    corners.push(new THREE.Vector3(-0.62, 4.5, -0.42), new THREE.Vector3(0.62, 4.5, -0.42));
    if (!this.portrait) corners.push(...this.frameCorners);
    const dir = new THREE.Vector3(0, Math.sin(this.elev), Math.cos(this.elev));
    // the cut sits a hair below the edge, so no sliver of the board shows
    const edge = this.H * 1.012;
    const wantH = (Math.max(90, edge - this.band.top) / this.H) * 0.985;
    const p = new THREE.Vector3();
    const measure = (d: number) => {
      cam.position.copy(this.target).addScaledVector(dir, d);
      cam.lookAt(this.target);
      cam.updateMatrixWorld();
      const axis = p.set(0, this.target.y, 0).project(cam).x;
      let x0 = Infinity, x1 = -Infinity, y1 = -Infinity, yc = Infinity;
      for (const c of corners) {
        p.copy(c).project(cam);
        x0 = Math.min(x0, p.x);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
      for (const c of cut) {
        p.copy(c).project(cam);
        x0 = Math.min(x0, p.x);
        x1 = Math.max(x1, p.x);
        yc = Math.min(yc, p.y);
      }
      // the line that goes on the edge: the front of the cut, or higher if the board would peek out beside it
      for (const c of base) yc = Math.max(yc, p.copy(c).project(cam).y);
      return { axis, fw: Math.max(axis - x0, x1 - axis), fh: (y1 - yc) / 2, yc };
    };
    let d = 9;
    for (let it = 0; it < 6; it++) {
      const m = measure(d);
      d *= Math.max(m.fh / wantH, m.fw / 0.92);
    }
    const m = measure(d);
    this.frameD = d;
    // slide the view so the front of the cut lands on the bottom edge
    const ycPx = ((1 - m.yc) / 2) * this.H;
    const xc = ((m.axis + 1) / 2) * this.W;
    cam.setViewOffset(this.W, this.H, xc - this.W / 2, ycPx - edge, this.W, this.H);
  }

  setBlow(level: number) {
    this.blow = level;
  }

  /** A finger (or the mouse) is dragging across the room. */
  dragStart() {
    this.dragging = true;
    this.yawVel = 0;
    this.lastDrag = performance.now();
  }

  /** Dragged dx CSS pixels: a full screen-width drag turns the room about a third of the way round. */
  dragBy(dx: number) {
    const now = performance.now();
    const dt = Math.max(0.008, (now - this.lastDrag) / 1000);
    this.lastDrag = now;
    const d = -dx * (2.1 / Math.max(320, Math.min(this.W, 900)));
    this.yaw += d;
    this.idle = 0;
    // the speed of the last moments, for the glide after she lets go
    this.yawVel = this.yawVel * 0.6 + (d / dt) * 0.4;
  }

  dragEnd() {
    this.dragging = false;
    this.idle = 0;
    if (performance.now() - this.lastDrag > 90) this.yawVel = 0; // held still before letting go: no glide
    this.yawVel = Math.max(-4, Math.min(4, this.yawVel));
  }

  /** The photo under a tap (its id), if the tap lands on an album and not on the cake in front of it. */
  pickPhoto(clientX: number, clientY: number): string | null {
    const room = this.room;
    if (!room) return null;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(ndc, this.camera);
    const photo = this.ray.intersectObjects(room.pickables, false)[0];
    if (!photo) return null;
    // the cake, its table and the frame stand in front of the shelves: a tap on them isn't a tap on a photo
    const front = this.scene.children.filter((o) => o !== room.group);
    const block = this.ray.intersectObjects(front, true).find((h) => (h.object as THREE.Mesh).isMesh && h.object.visible);
    if (block && block.distance < photo.distance) return null;
    return (photo.object.userData.id as string) ?? null;
  }

  /** Tap directly on a candle to blow just that one out. */
  tap(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect();
    let best: Candle | null = null;
    let bd = 60;
    for (const c of this.candles) {
      if (!c.lit) continue;
      const p = c.top.clone().project(this.camera);
      const x = ((p.x + 1) / 2) * r.width + r.left;
      const y = ((1 - p.y) / 2) * r.height + r.top;
      const d = Math.hypot(x - clientX, y - clientY);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    if (best) this.extinguish(best);
    return !!best;
  }

  /** Resolves once the album covers carry their real photos (the room is then fully loaded after one more frame). */
  get photosLoaded(): Promise<void> {
    return this.room?.photosLoaded ?? Promise.resolve();
  }

  get litCount() {
    return this.candles.filter((c) => c.lit).length;
  }

  private extinguish(c: Candle) {
    if (!c.lit) return;
    c.lit = false;
    c.dying = 0.0001;
    c.ember = 1;
    for (let i = 0; i < 26; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: '#d6d6de', transparent: true, depthWrite: false, opacity: 0 }));
      sp.position.copy(c.top);
      sp.scale.setScalar(0.05);
      this.scene.add(sp);
      this.puffs.push({ s: sp, v: new THREE.Vector3(rand(-0.04, 0.04), rand(0.32, 0.5), rand(-0.04, 0.04)), age: 0, life: rand(2.4, 3.6), seed: Math.random() * 10, delay: i * 0.055 });
    }
    const p = c.top.clone().project(this.camera);
    this.onCandleOut(this.litCount, p.x);
    if (this.litCount === 0 && !this.allOutFired) {
      this.allOutFired = true;
      setTimeout(() => this.onAllOut(), 1300);
    }
  }

  /** dt drives animation (clamped by the loop); realDt is wall-clock time for the breath, so slow phones blow out just as fast. */
  update(dt: number, realDt = dt) {
    this.t += dt;
    const t = this.t;
    // where she has turned the room (a glide after a flick); left alone a while, it turns slowly by itself
    if (!this.dragging) {
      this.idle += dt;
      const drift = this.idle > 7 ? 0.045 * Math.min(1, (this.idle - 7) / 3) : 0;
      this.yawVel += (drift - this.yawVel) * (1 - Math.exp(-2.2 * dt));
      this.yaw += this.yawVel * dt;
      if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
      else if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;
    }
    const d = this.frameD;
    const ce = Math.cos(this.elev);
    const sway = Math.sin(t * 0.11) * 0.05 * d;
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    this.camera.position.set(this.target.x + sy * ce * d + cy * sway, this.target.y + Math.sin(this.elev) * d, this.target.z + cy * ce * d - sy * sway);
    this.camera.lookAt(this.target);

    const b = this.blow;
    let lit = 0;
    for (const c of this.candles) {
      const u = c.flame.material.uniforms;
      u.uTime.value = t;
      // face the camera (yaw only)
      const wp = c.group.position;
      c.flame.rotation.y = Math.atan2(this.camera.position.x - wp.x, this.camera.position.z - wp.z);
      if (c.lit) {
        lit++;
        const target = b * (0.8 + 0.3 * Math.sin(t * 9 + c.seed)) * (c.seed > 50 ? 1 : -1) * 1.4;
        c.bend += (target - c.bend) * Math.min(1, dt * 10);
        u.uBend.value = c.bend;
        u.uFlicker.value = 1 + b * 3.2;
        u.uSize.value = 1 - b * 0.22 + Math.sin(t * 17 + c.seed) * 0.02;
        (c.glow.material as THREE.SpriteMaterial).opacity = (0.55 + 0.08 * Math.sin(t * 23 + c.seed)) * (1 - b * 0.3);
        if (b > 0.1) {
          // a good one-second breath puts them all out; a gentle one bends them and takes a few
          c.exposure += Math.pow(b, 1.5) * Math.min(0.25, realDt) * c.sens * 2.7;
          if (c.exposure > 1) this.extinguish(c);
        } else c.exposure = Math.max(0, c.exposure - dt * 0.25);
      } else if (c.dying > 0) {
        c.dying += dt;
        const k = Math.max(0, 1 - c.dying / 0.16);
        u.uSize.value = k;
        u.uAlpha.value = k;
        (c.glow.material as THREE.SpriteMaterial).opacity = 0.8 * k;
        c.wax.emissiveIntensity = 0.9 * Math.max(0, 1 - c.dying / 1.5);
        if (c.dying > 1.6) c.dying = 0;
      }
      // the wick keeps a glowing ember for a moment after the flame goes out
      if (c.ember > 0) {
        c.ember = Math.max(0, c.ember - dt * 0.45);
        c.wick.emissiveIntensity = 3.2 * c.ember * c.ember * (0.85 + 0.15 * Math.sin(t * 31 + c.seed));
      }
    }
    const frac = lit / Math.max(1, this.candles.length);
    const flick = 0.88 + 0.08 * Math.sin(t * 21) * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 43);
    this.lights.forEach((l, i) => (l.intensity = 7.5 * frac * flick * (1 - b * 0.35) * (i ? 1.02 : 0.98)));
    if (this.pool) (this.pool.material as THREE.MeshBasicMaterial).opacity = frac * flick;
    this.fill.intensity = 1.1 * frac * (0.94 + 0.06 * flick);
    this.room?.update(performance.now() / 1000, frac);
    this.envLevel += (0.08 + 0.37 * frac - this.envLevel) * Math.min(1, dt * 3);
    this.scene.environmentIntensity = this.envLevel;

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.age += dt;
      const k = p.age / p.life;
      p.s.position.x += (p.v.x + Math.sin(p.age * 2.6 + p.seed) * 0.12) * dt;
      p.s.position.y += p.v.y * dt;
      p.s.position.z += p.v.z * dt;
      p.v.multiplyScalar(Math.exp(-0.25 * dt));
      p.s.scale.setScalar(0.05 + k * 0.6);
      const m = p.s.material as THREE.SpriteMaterial;
      m.opacity = (k < 0.08 ? k / 0.08 : 1 - (k - 0.08) / 0.92) * 0.42;
      m.rotation += dt * 0.3;
      if (p.age >= p.life) {
        this.scene.remove(p.s);
        m.dispose();
        this.puffs.splice(i, 1);
      }
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.room?.dispose();
    disposeScene(this.scene);
    this.smokeTex.dispose();
    this.glowTex.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
