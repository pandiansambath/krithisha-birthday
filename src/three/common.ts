// Shared Three.js helpers: a warm "studio" environment for reflections, and procedural textures.
import * as THREE from 'three';

/** Gradient room with soft boxes → PMREM env map. Gives balloons and gold their glossy, believable highlights. */
export function makeStudioEnv(renderer: THREE.WebGLRenderer, opts: { top?: string; mid?: string; bottom?: string; warm?: number } = {}) {
  const scene = new THREE.Scene();
  const top = new THREE.Color(opts.top ?? '#fff1e6');
  const mid = new THREE.Color(opts.mid ?? '#f3b9c8');
  const bottom = new THREE.Color(opts.bottom ?? '#2a1838');
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: top }, mid: { value: mid }, bottom: { value: bottom } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.8, y)) : mix(mid, bottom, smoothstep(0.0, 0.6, -y)); gl_FragColor = vec4(c, 1.0); }',
    }),
  );
  scene.add(sky);
  const box = (color: string, intensity: number, pos: [number, number, number], size: [number, number]) => {
    const c = new THREE.Color(color).multiplyScalar(intensity);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  const w = opts.warm ?? 1;
  box('#fff3e2', 5 * w, [-6, 7, 8], [9, 6]); // key softbox
  box('#ffc6d8', 2.2 * w, [9, 1, 2], [3, 10]); // pink strip
  box('#ffffff', 3 * w, [2, 9, -5], [6, 2]); // top rim
  box('#ffd59a', 1.6 * w, [-8, -2, -6], [4, 4]); // warm kicker
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.035).texture;
  pmrem.dispose();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  });
  return env;
}

export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Soft radial sprite (glow, smoke). */
export function radialTexture(inner: string, outer: string, size = 128) {
  return canvasTexture(size, size, (ctx) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

/** Wispy smoke puff texture built from layered soft blobs. */
export function smokeTexture(size = 128) {
  return canvasTexture(size, size, (ctx) => {
    for (let i = 0; i < 26; i++) {
      const x = size / 2 + (Math.random() - 0.5) * size * 0.45;
      const y = size / 2 + (Math.random() - 0.5) * size * 0.45;
      const r = size * (0.12 + Math.random() * 0.22);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(235,235,240,0.16)');
      g.addColorStop(1, 'rgba(235,235,240,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
  });
}

/** Fine noise normal map so surfaces aren't CG-perfect (frosting, foil). */
export function noiseNormalMap(size = 256, strength = 1.5, scale = 1) {
  const h = new Float32Array(size * size);
  // value noise via a few octaves of smoothed random grids
  for (let o = 0; o < 4; o++) {
    const cell = Math.max(2, Math.floor((size / (6 * scale)) / Math.pow(2, o)));
    const gw = Math.ceil(size / cell) + 2;
    const grid = Array.from({ length: gw * gw }, () => Math.random());
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = x / cell, gy = y / cell;
        const x0 = Math.floor(gx), y0 = Math.floor(gy);
        const fx = gx - x0, fy = gy - y0;
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const a = grid[y0 * gw + x0], b = grid[y0 * gw + x0 + 1], c = grid[(y0 + 1) * gw + x0], d = grid[(y0 + 1) * gw + x0 + 1];
        h[y * size + x] += ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy) / Math.pow(2, o);
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
      const u = h[((y - 1 + size) % size) * size + x], d = h[((y + 1) % size) * size + x];
      let nx = (l - r) * strength, ny = (u - d) * strength;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      const i = (y * size + x) * 4;
      data[i] = (nx * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * 0.5 + 0.5) * 255;
      data[i + 2] = (nz / len * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

export function disposeScene(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((mm) => {
      Object.values(mm).forEach((v) => {
        if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
      });
      mm.dispose();
    });
  });
}

export function makeRenderer(canvas: HTMLCanvasElement, dpr: number) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(dpr);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.0;
  r.setClearColor(0x000000, 0);
  // three.js listens first and sets itself up again; then each page bakes its lighting again
  canvas.addEventListener('webglcontextrestored', () => {
    for (const fn of restoreHooks.get(r) ?? []) {
      try {
        fn();
      } catch (e) {
        console.warn('3D restore:', e);
      }
    }
  });
  return r;
}

/**
 * A phone can take a page's 3D surface away (too many open, low memory, a switch to another app) and hand it
 * back later. three.js uploads everything again by itself, except lighting that was baked on the graphics chip
 * (PMREM environments): that comes back black, so metal and foil turn black. Pages bake it again here.
 */
const restoreHooks = new WeakMap<THREE.WebGLRenderer, (() => void)[]>();
export function onContextRestored(renderer: THREE.WebGLRenderer, fn: () => void) {
  const list = restoreHooks.get(renderer);
  if (list) list.push(fn);
  else restoreHooks.set(renderer, [fn]);
}

/** makeStudioEnv as the scene's lighting, baked again if the 3D surface is ever lost and given back. */
export function setStudioEnv(renderer: THREE.WebGLRenderer, scene: THREE.Scene, opts: Parameters<typeof makeStudioEnv>[1] = {}) {
  scene.environment = makeStudioEnv(renderer, opts);
  onContextRestored(renderer, () => {
    scene.environment = makeStudioEnv(renderer, opts);
  });
}

/**
 * Whether this device can draw 3D. The answer is kept: each check opens a real 3D surface, phones allow only a
 * handful at once, and when there are too many the browser takes away the oldest one (the page's own).
 * The test surface is closed straight away so it never counts.
 */
let webglOk = false;
export function webglAvailable() {
  if (webglOk) return true;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    webglOk = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglOk = false;
  }
  return webglOk;
}
