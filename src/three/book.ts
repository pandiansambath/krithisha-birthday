// A book riffled from cover to back in a few seconds, seen from straight above.
// World units are pixels of the "book-open" photograph (1920x1920) with y flipped, so when the
// riffle comes to rest its last spread lines up exactly with the open notebook in that photo.

import * as THREE from 'three';
import { makeRenderer } from './common';
import { clamp } from '../lib/util';
import { audio } from '../audio/engine';
import type { Frame } from '../lib/homography';

export const BOOK = {
  spineX: 996,
  topY: 955,
  pageW: 540,
  pageH: 827,
  /** the spread, for framing */
  region: { x: 440, y: 930, w: 1120, h: 880 },
  /** the right-hand page */
  rightPage: { x: 997, y: 955, w: 540, h: 827 },
  /** ruled lines on the right page (image px) */
  rule0: 1017,
  ruleGap: 23.75,
  lineX0: 1052,
  lineX1: 1465,
};

const SEG = 32;

interface Leaf {
  geo: THREE.BufferGeometry;
  front: THREE.Mesh;
  back: THREE.Mesh;
  t0: number;
  dur: number;
  p: number;
  zRight: number;
  zLeft: number;
  started: boolean;
}

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function texture(src: CanvasImageSource) {
  const t = new THREE.Texture(src as TexImageSource);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export class BookRiffle {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(16, 1, 1, 100000);
  private leaves: Leaf[] = [];
  private shadowR: THREE.Mesh;
  private shadowL: THREE.Mesh;
  t = 0;
  running = false;
  frames = 0;
  private doneFired = false;
  private textures: THREE.Texture[] = [];
  onDone: () => void = () => {};

  constructor(
    canvas: HTMLCanvasElement,
    dpr: number,
    pages: { recto: CanvasImageSource; verso: CanvasImageSource }[],
    prologue: CanvasImageSource,
    finalRight: CanvasImageSource,
  ) {
    this.renderer = makeRenderer(canvas, dpr);
    // keep paper colours exactly as drawn so the last spread matches the photograph
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x000000, 0);

    // light from the upper left, like the photo; flat pages come out at their true colour
    const sun = new THREE.DirectionalLight(0xffffff, Math.PI * 0.74);
    sun.position.set(-0.35, 0.45, 1);
    this.scene.add(sun);
    this.scene.add(new THREE.AmbientLight(0xffffff, Math.PI * 0.32));

    const { spineX, topY, pageW, pageH } = BOOK;
    const flatPage = (map: THREE.Texture, left: boolean, z: number) => {
      const g = new THREE.PlaneGeometry(pageW, pageH);
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map }));
      m.position.set(spineX + (left ? -pageW / 2 : pageW / 2), -(topY + pageH / 2), z);
      this.scene.add(m);
      return m;
    };
    const tp = texture(prologue);
    const tr = texture(finalRight);
    this.textures.push(tp, tr);
    flatPage(tp, true, 0);
    flatPage(tr, false, 0);

    const n = pages.length;
    pages.forEach((pg, i) => {
      const geo = new THREE.PlaneGeometry(pageW, pageH, SEG, 1);
      geo.translate(pageW / 2, -pageH / 2, 0);
      const tf = texture(pg.recto);
      const tb = texture(pg.verso);
      // the back is seen from behind: mirror it
      tb.wrapS = THREE.RepeatWrapping;
      tb.repeat.x = -1;
      tb.offset.x = 1;
      this.textures.push(tf, tb);
      const front = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tf, side: THREE.FrontSide }));
      const back = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tb, side: THREE.BackSide }));
      const zRight = (n - i) * 0.5 + 0.4;
      const zLeft = (i + 1) * 0.5 + 0.4;
      for (const m of [front, back]) {
        m.position.set(spineX, -topY, zRight);
        m.frustumCulled = false;
        this.scene.add(m);
      }
      this.leaves.push({ geo, front, back, t0: 0, dur: 1, p: 0, zRight, zLeft, started: false });
    });

    // riffle schedule: slow, then a blur of pages, then slowing to a stop
    let t = 0.15;
    this.leaves.forEach((l, i) => {
      const x = n > 1 ? i / (n - 1) : 0;
      const speed = Math.pow(Math.sin(Math.PI * x), 0.75);
      l.t0 = t;
      l.dur = 1.0 - 0.72 * speed;
      t += 0.5 - 0.44 * speed;
    });

    // soft shadows thrown by a lifting page onto the pages beneath
    const grad = document.createElement('canvas');
    grad.width = 256;
    grad.height = 4;
    const g = grad.getContext('2d')!;
    const lg = g.createLinearGradient(0, 0, 256, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0.85)');
    lg.addColorStop(0.35, 'rgba(0,0,0,0.35)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lg;
    g.fillRect(0, 0, 256, 4);
    const gt = new THREE.CanvasTexture(grad);
    this.textures.push(gt);
    const shadow = (left: boolean) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pageW, pageH), new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0, depthWrite: false }));
      m.position.set(spineX + (left ? -pageW / 2 : pageW / 2), -(topY + pageH / 2), 0.2);
      if (left) m.scale.x = -1;
      m.renderOrder = 1;
      this.scene.add(m);
      return m;
    };
    this.shadowR = shadow(false);
    this.shadowL = shadow(true);
    this.leaves.forEach((l) => this.bend(l, 0));
  }

  /** Place the camera so the table plane lands on screen exactly as the photograph does. */
  frame(f: Frame, W: number, H: number) {
    this.renderer.setSize(W, H, false);
    const cam = this.camera;
    cam.aspect = W / H;
    // image point under the screen centre
    const cx = (W / 2 - f.ox) / f.s;
    const cy = (H / 2 - f.oy) / f.s;
    const visibleH = H / f.s;
    const D = visibleH / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    cam.position.set(cx, -cy, D);
    cam.near = D * 0.5;
    cam.far = D * 1.6;
    cam.lookAt(cx, -cy, 0);
    cam.updateProjectionMatrix();
  }

  /** Upload every page texture and compile the shaders now, while nothing is moving, so the cut into the
   *  riffle never stalls a frame. */
  warm() {
    const seen = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
        for (const v of Object.values(mat as unknown as Record<string, unknown>)) {
          if (v instanceof THREE.Texture && !seen.has(v)) {
            seen.add(v);
            this.renderer.initTexture(v);
          }
        }
      }
    });
    this.renderer.compile(this.scene, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  /** An outside clock (the song): seconds since the riffle began, or null to run on frame time. */
  clock: (() => number | null) | null = null;

  start(at = 0) {
    this.running = true;
    this.t = at;
  }

  /** Replace the riffle's timing: when each leaf starts turning and how long it takes (seconds). */
  schedule(starts: number[], durs: number[]) {
    this.leaves.forEach((l, i) => {
      if (starts[i] !== undefined) l.t0 = starts[i];
      if (durs[i] !== undefined) l.dur = durs[i];
    });
  }

  // ── page by page (after the riffle) ───────────────────────
  private anim: { l: Leaf; from: number; to: number; t: number; dur: number }[] = [];
  /** Leaves lying on the left: 0 is the first spread, leafCount the last. */
  turned = 0;
  get leafCount() {
    return this.leaves.length;
  }
  get busy() {
    return this.anim.length > 0;
  }

  /** Lay the book open at the first spread, every leaf on the right. */
  resetToStart() {
    this.running = false;
    this.doneFired = true;
    this.anim = [];
    this.leaves.forEach((l) => {
      l.p = 0;
      l.started = true;
      this.bend(l, 0);
    });
    this.turned = 0;
  }

  /** Follow a finger: leaf i held at progress p (0 = on the right, 1 = turned over to the left). */
  hold(i: number, p: number) {
    const l = this.leaves[i];
    if (!l) return;
    this.anim = this.anim.filter((a) => a.l !== l);
    l.p = clamp(p, 0, 1);
    this.bend(l, l.p);
  }

  /** Let leaf i finish its turn (to 1) or fall back (to 0), from wherever it is. */
  settle(i: number, to: 0 | 1, dur = 0.95) {
    const l = this.leaves[i];
    if (!l) return;
    this.anim = this.anim.filter((a) => a.l !== l);
    const dist = Math.abs(to - l.p);
    if (dist < 0.001) return;
    if (dist > 0.3) audio.paper(to === 1 ? 0.15 : -0.15);
    this.anim.push({ l, from: l.p, to, t: 0, dur: dur * Math.max(0.4, dist) });
  }

  /** Every leaf turned over: the last spread, exactly where the riffle comes to rest. */
  resetToEnd() {
    this.resetToStart();
    this.leaves.forEach((l) => {
      l.p = 1;
      this.bend(l, 1);
    });
    this.turned = this.leaves.length;
  }

  /** Turn to the next spread (false at the end). */
  forward() {
    if (this.turned >= this.leaves.length) return false;
    this.settle(this.turned, 1);
    this.turned++;
    return true;
  }

  /** Turn back a spread (false at the start). */
  back() {
    if (this.turned <= 0) return false;
    this.turned--;
    this.settle(this.turned, 0);
    return true;
  }

  /** Back to the first spread: the turned leaves fall back one after another, last first. */
  toStart() {
    const n = this.turned;
    for (let k = 0; k < n; k++) {
      const i = n - 1 - k;
      const l = this.leaves[i];
      this.anim = this.anim.filter((a) => a.l !== l);
      this.anim.push({ l, from: l.p, to: 0, t: -k * 0.09, dur: 0.75 });
    }
    if (n) audio.paper(-0.1);
    this.turned = 0;
  }

  private stepManual(dt: number) {
    for (let k = this.anim.length - 1; k >= 0; k--) {
      const a = this.anim[k];
      a.t += dt;
      const x = clamp(a.t / a.dur, 0, 1);
      a.l.p = a.from + (a.to - a.from) * x;
      this.bend(a.l, a.l.p);
      if (x >= 1) this.anim.splice(k, 1);
    }
  }

  /** Curl the leaf: the spine side turns first, the free edge follows. */
  private bend(l: Leaf, p: number) {
    const pos = l.geo.getAttribute('position') as THREE.BufferAttribute;
    const { pageW } = BOOK;
    const th0 = Math.PI * ease(p);
    const lag = 1.05 * Math.sin(Math.PI * p);
    const du = pageW / SEG;
    const xs: number[] = [0];
    const zs: number[] = [0];
    let x = 0;
    let z = 0;
    for (let j = 0; j < SEG; j++) {
      const u = (j + 0.5) / SEG;
      const a = clamp(th0 - lag * Math.pow(u, 1.5), 0, Math.PI);
      x += Math.cos(a) * du;
      z += Math.sin(a) * du;
      xs.push(x);
      zs.push(Math.max(0, z));
    }
    const lift = l.zRight + (l.zLeft - l.zRight) * ease(p);
    for (let i = 0; i < pos.count; i++) {
      const col = i % (SEG + 1);
      pos.setX(i, xs[col]);
      pos.setZ(i, zs[col]);
    }
    pos.needsUpdate = true;
    l.geo.computeVertexNormals();
    l.front.position.z = lift;
    l.back.position.z = lift;
  }

  update(dt: number) {
    this.frames++;
    if (!this.running && this.doneFired) {
      // page by page: animate the leaves in motion and the shadows they throw
      this.stepManual(dt);
      let shR = 0;
      let shL = 0;
      for (const l of this.leaves) {
        if (l.p > 0 && l.p < 1) {
          const k = Math.sin(Math.PI * l.p);
          if (l.p < 0.5) shR = Math.max(shR, k);
          else shL = Math.max(shL, k);
        }
      }
      (this.shadowR.material as THREE.MeshBasicMaterial).opacity = 0.32 * shR;
      (this.shadowL.material as THREE.MeshBasicMaterial).opacity = 0.32 * shL;
    }
    if (this.running) {
      const ext = this.clock?.();
      this.t = ext ?? this.t + dt;
      let shR = 0;
      let shL = 0;
      let allDone = true;
      for (const l of this.leaves) {
        const p = clamp((this.t - l.t0) / l.dur, 0, 1);
        if (p > 0 && !l.started) {
          l.started = true;
          audio.paper(-0.2 + Math.random() * 0.2);
        }
        if (p !== l.p) {
          l.p = p;
          this.bend(l, p);
        }
        if (p < 1) allDone = false;
        if (p > 0 && p < 1) {
          const k = Math.sin(Math.PI * p);
          if (p < 0.5) shR = Math.max(shR, k);
          else shL = Math.max(shL, k);
        }
      }
      (this.shadowR.material as THREE.MeshBasicMaterial).opacity = 0.32 * shR;
      (this.shadowL.material as THREE.MeshBasicMaterial).opacity = 0.32 * shL;
      if (allDone && !this.doneFired) {
        this.doneFired = true;
        this.running = false;
        this.onDone();
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  private disposed = false;
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    this.textures.forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
