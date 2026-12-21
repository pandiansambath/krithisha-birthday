import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture, disposeScene, makeRenderer, makeStudioEnv, noiseNormalMap, radialTexture } from './common';
import { FONTS } from '../lib/fonts';

// A wrapped present: wine-red paper with gold foil stars (real metalness where the foil is), a satin
// ribbon with anisotropic sheen, a bow built from curved ribbon strips, and a kraft tag with her name.
// Before midnight it rattles when tapped; when it is time, light leaks from under the lid, and opening it
// throws the lid off in a burst of light.

const W = 1.6; // body
const H = 1.2;
const LW = 1.72; // lid
const LH = 0.34;
const RIB = 0.24; // ribbon width

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function wrapMaps() {
  const S = 1024;
  const cell = 128;
  const star = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 ? r * 0.22 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  };
  const pattern = (ctx: CanvasRenderingContext2D, fill: string | CanvasGradient) => {
    ctx.fillStyle = fill;
    for (let y = 0; y <= S; y += cell)
      for (let x = 0; x <= S; x += cell) {
        star(ctx, x, y, 17);
        star(ctx, x + cell / 2, y + cell / 2, 7);
        ctx.beginPath();
        ctx.arc(x + cell / 2, y, 2.2, 0, Math.PI * 2);
        ctx.arc(x, y + cell / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
  };
  const map = canvasTexture(S, S, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#5c0a1f');
    g.addColorStop(0.5, '#7a1430');
    g.addColorStop(1, '#600c22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // paper fibre
    ctx.globalAlpha = 0.05;
    for (let i = 0; i < 2200; i++) {
      ctx.strokeStyle = Math.random() < 0.5 ? '#000' : '#fff';
      ctx.beginPath();
      const x = Math.random() * S;
      const y = Math.random() * S;
      ctx.moveTo(x, y);
      ctx.lineTo(x + rand(-14, 14), y + rand(-3, 3));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const gold = ctx.createLinearGradient(0, 0, 0, S);
    gold.addColorStop(0, '#f7dc96');
    gold.addColorStop(0.5, '#d9a64e');
    gold.addColorStop(1, '#f2cf83');
    pattern(ctx, gold);
  });
  const metal = canvasTexture(
    S,
    S,
    (ctx) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, S, S);
      pattern(ctx, '#fff');
    },
    false,
  );
  const rough = canvasTexture(
    S,
    S,
    (ctx) => {
      ctx.fillStyle = '#8c8c8c'; // paper ~0.55
      ctx.fillRect(0, 0, S, S);
      pattern(ctx, '#3c3c3c'); // foil ~0.24
    },
    false,
  );
  return { map, metal, rough };
}

/** A flat ribbon following a curve. `side(t)` gives the direction the ribbon's width lies along. */
function ribbonStrip(curve: THREE.Curve<THREE.Vector3>, width: (t: number) => number, side: (t: number, tan: THREE.Vector3) => THREE.Vector3, seg = 72, vcut = false, cup = 0) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const s = side(t, tan).normalize().multiplyScalar(width(t) / 2);
    const c = p.clone();
    if (cup) c.addScaledVector(tan.clone().cross(s).normalize(), width(t) * cup);
    if (vcut && i === seg) c.addScaledVector(tan, -width(t) * 0.45);
    pos.push(p.x - s.x, p.y - s.y, p.z - s.z, c.x, c.y, c.z, p.x + s.x, p.y + s.y, p.z + s.z);
    uv.push(0, t, 0.5, t, 1, t);
  }
  for (let i = 0; i < seg; i++)
    for (let k = 0; k < 2; k++) {
      const a = i * 3 + k;
      const b = a + 3;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class GiftWorld {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  private root = new THREE.Group();
  private lid = new THREE.Group();
  private tagPivot = new THREE.Group();
  private seam: THREE.MeshBasicMaterial;
  private glow: THREE.Sprite;
  private beam: THREE.Mesh;
  private beamMat: THREE.ShaderMaterial;
  private sparks: THREE.Points;
  private sparkV: Float32Array;
  private shadow: THREE.Mesh;
  private t = 0;
  private wiggleT = -1;
  private ready = false;
  private openT = -1;
  // the canvas reaches well past its box (so light never gets clipped): the camera sits back to match
  private camFrom = new THREE.Vector3(0, 3.55, 8.4);
  private look = new THREE.Vector3(0, 0.62, 0);

  constructor(
    private canvas: HTMLCanvasElement,
    dpr: number,
    private name: string,
  ) {
    this.renderer = makeRenderer(canvas, dpr);
    this.renderer.toneMappingExposure = 1.12;
    this.scene.environment = makeStudioEnv(this.renderer, { top: '#fff0e0', mid: '#4a3466', bottom: '#120b1c', warm: 0.85 });
    this.scene.environmentIntensity = 0.9;
    this.camera.position.copy(this.camFrom);
    this.camera.lookAt(this.look);

    const key = new THREE.DirectionalLight(0xffe0b8, 2.4);
    key.position.set(-3, 5, 5);
    const rim = new THREE.DirectionalLight(0x9fb2ff, 2.2);
    rim.position.set(4, 3, -5);
    const fill = new THREE.HemisphereLight(0x6a74b8, 0x1a1020, 0.55);
    this.scene.add(key, rim, fill, this.root);

    // ── materials ──
    const maps = wrapMaps();
    const paper = new THREE.MeshPhysicalMaterial({
      map: maps.map,
      metalnessMap: maps.metal,
      metalness: 1,
      roughnessMap: maps.rough,
      roughness: 1,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
    });
    const satin = new THREE.MeshPhysicalMaterial({
      color: '#c99236',
      metalness: 0.62,
      roughness: 0.36,
      normalMap: noiseNormalMap(256, 0.5, 10),
      normalScale: new THREE.Vector2(0.18, 0.18),
      sheen: 1,
      sheenColor: new THREE.Color('#ffe2a0'),
      sheenRoughness: 0.4,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      anisotropy: 0.8,
      side: THREE.DoubleSide,
    });

    // ── body and lid ──
    const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, W, 5, 0.05), paper);
    body.position.y = H / 2;
    const bandA = new THREE.Mesh(new RoundedBoxGeometry(W + 0.02, H + 0.006, RIB, 2, 0.008), satin);
    const bandB = new THREE.Mesh(new RoundedBoxGeometry(RIB, H + 0.006, W + 0.02, 2, 0.008), satin);
    bandA.position.y = bandB.position.y = H / 2;
    this.root.add(body, bandA, bandB);

    const lidY = H - 0.1; // the lid sits over the top 10 cm of the box
    const lidMesh = new THREE.Mesh(new RoundedBoxGeometry(LW, LH, LW, 5, 0.06), paper);
    lidMesh.position.y = LH / 2;
    const lbA = new THREE.Mesh(new RoundedBoxGeometry(LW + 0.02, LH + 0.016, RIB, 2, 0.008), satin);
    const lbB = new THREE.Mesh(new RoundedBoxGeometry(RIB, LH + 0.016, LW + 0.02, 2, 0.008), satin);
    lbA.position.y = lbB.position.y = LH / 2;
    this.lid.position.y = lidY;
    this.lid.add(lidMesh, lbA, lbB);
    this.root.add(this.lid);

    // ── bow on the lid ──
    const top = LH + 0.006;
    const bow = new THREE.Group();
    bow.position.y = top;
    const loop = (dir: 1 | -1, tilt: number, size: number) => {
      const c = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(0.18 * dir, 0.1, 0.02),
          new THREE.Vector3(0.48 * dir * size, 0.3 * size, 0.06),
          new THREE.Vector3(0.62 * dir * size, 0.16 * size, 0),
          new THREE.Vector3(0.5 * dir * size, 0.03, -0.05),
          new THREE.Vector3(0.16 * dir, 0.0, -0.02),
          new THREE.Vector3(0, 0.02, 0),
        ],
        true,
        'catmullrom',
        0.5,
      );
      const g = ribbonStrip(
        c,
        (t) => RIB * 1.15 * (0.42 + 0.58 * Math.sin(Math.PI * t)),
        () => new THREE.Vector3(0, 0, 1),
        110,
        false,
        0.16,
      );
      const m = new THREE.Mesh(g, satin);
      m.rotation.y = tilt;
      return m;
    };
    bow.add(loop(1, 0.16, 1.22), loop(-1, -0.14, 1.16), loop(1, -0.62, 0.9), loop(-1, 0.66, 0.88));
    const knot = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.18, 0.3, 3, 0.08), satin);
    knot.position.y = 0.06;
    bow.add(knot);
    // two tails draping over the front edge, with V-cut ends
    const tail = (x: number, sway: number) => {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.03, 0),
        new THREE.Vector3(x * 0.4, 0.015, 0.42),
        new THREE.Vector3(x * 0.7, 0.008, LW / 2 - 0.03),
        new THREE.Vector3(x * 0.8, -0.1, LW / 2 + 0.012),
        new THREE.Vector3(x * 0.85 + sway, -0.42, LW / 2 + 0.03),
      ]);
      const g = ribbonStrip(
        c,
        () => RIB * 0.82,
        (t, tan) => tan.clone().cross(t < 0.62 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1)),
        64,
        true,
      );
      return new THREE.Mesh(g, satin);
    };
    bow.add(tail(-0.32, -0.04), tail(0.36, 0.05));
    this.lid.add(bow);

    // ── kraft tag on a thread, hanging off the front of the lid ──
    this.tagPivot.position.set(-0.36, top - 0.01, LW / 2 + 0.02);
    const thread = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.36, 0.05, -0.55), new THREE.Vector3(0.1, 0.03, -0.2), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, -0.22, 0.02)]), 32, 0.006, 6),
      new THREE.MeshStandardMaterial({ color: '#c79a4a', roughness: 0.5, metalness: 0.4 }),
    );
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshPhysicalMaterial({ map: this.tagTexture(), roughness: 0.85, sheen: 0.4, side: THREE.DoubleSide }));
    tag.position.set(0.06, -0.38, 0.05);
    tag.rotation.set(-0.1, 0.12, -0.12);
    this.tagPivot.add(thread, tag);
    this.lid.add(this.tagPivot);

    // ── light from inside, once it's time ──
    this.seam = new THREE.MeshBasicMaterial({ color: '#ffd38a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    // a thin line of light just under the lid's overhang
    const seamRing = new THREE.Mesh(new THREE.BoxGeometry(W + 0.035, 0.018, W + 0.035), this.seam);
    seamRing.position.y = lidY + 0.004;
    this.root.add(seamRing);
    // the light sits inside the box: depth-tested, so the walls hide its lower half and it only spills out of the top
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,214,140,0.9)', 'rgba(255,170,80,0)'), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true, opacity: 0 }));
    this.glow.scale.set(3.0, 2.4, 1);
    this.glow.position.y = H * 0.95;
    this.root.add(this.glow);

    // the beam of light when it opens
    this.beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader:
        'uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float fall = pow(1.0 - vUv.y, 2.6) * smoothstep(1.0, 0.55, vUv.y); vec3 c = mix(vec3(1.0,0.78,0.45), vec3(1.0,0.97,0.88), fall); gl_FragColor = vec4(c, uA * edge * fall); }',
    });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.72, 3.4, 48, 1, true), this.beamMat);
    this.beam.position.y = H + 1.65;
    this.beam.visible = false;
    this.root.add(this.beam);

    const N = 260;
    const sp = new Float32Array(N * 3);
    this.sparkV = new Float32Array(N * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.sparks = new THREE.Points(
      sg,
      new THREE.PointsMaterial({ size: 0.06, map: radialTexture('rgba(255,240,200,1)', 'rgba(255,190,90,0)'), color: '#ffe2a6', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.sparks.visible = false;
    this.root.add(this.sparks);

    // a soft shadow so it sits in the scene instead of pasted on it
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,0,0,0.62)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = -0.18;
    this.scene.add(this.shadow);
  }

  private tagTexture() {
    const tex = new THREE.CanvasTexture(this.tagTextureCanvas());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    // repaint once the handwriting face has arrived
    document.fonts?.load(`600 92px ${FONTS.hand}`).then(() => {
      tex.image = this.tagTextureCanvas();
      tex.needsUpdate = true;
    });
    return tex;
  }

  private tagTextureCanvas() {
    const c = document.createElement('canvas');
    c.width = 620;
    c.height = 360;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 620, 360);
    g.addColorStop(0, '#d8b98d');
    g.addColorStop(1, '#c39d6c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(70, 0);
    ctx.lineTo(620, 0);
    ctx.lineTo(620, 360);
    ctx.lineTo(70, 360);
    ctx.lineTo(0, 180);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? '#3a2410' : '#fff';
      ctx.fillRect(Math.random() * 620, Math.random() * 360, rand(1, 6), 1);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#b88a3c';
    ctx.beginPath();
    ctx.arc(62, 180, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(30,18,8,0.85)';
    ctx.beginPath();
    ctx.arc(62, 180, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2412';
    ctx.textBaseline = 'middle';
    ctx.font = `600 70px ${FONTS.hand}`;
    ctx.fillText('For', 120, 118);
    ctx.font = `600 92px ${FONTS.hand}`;
    ctx.fillText(this.name, 120, 228);
    return c;
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = 30;
    this.camera.updateProjectionMatrix();
  }

  /** The present rattles: something is in there. */
  wiggle() {
    this.wiggleT = 0;
  }

  setReady(r: boolean) {
    this.ready = r;
  }

  /** Lid off, light out. Resolves when the light fills the screen. */
  open(): Promise<void> {
    this.openT = 0;
    this.beam.visible = true;
    this.sparks.visible = true;
    const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.6;
      pos.setXYZ(i, Math.cos(a) * r, H, Math.sin(a) * r);
      this.sparkV[i * 3] = Math.cos(a) * rand(0.3, 1.4);
      this.sparkV[i * 3 + 1] = rand(2.2, 5.2);
      this.sparkV[i * 3 + 2] = Math.sin(a) * rand(0.3, 1.4);
    }
    return new Promise((res) => setTimeout(res, 1150));
  }

  update(dt: number) {
    this.t += dt;
    const t = this.t;
    const R = this.root;
    // idle: a slow turn that keeps the bow and the tag towards her, and a gentle float
    R.rotation.y = -0.38 + Math.sin(t * 0.33) * 0.32;
    const bob = Math.sin(t * 1.1) * 0.045;
    R.position.y = -0.1 + bob;
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.85 - bob * 3;
    this.shadow.scale.setScalar(1 - bob * 0.8);
    this.tagPivot.rotation.z = Math.sin(t * 1.7) * 0.06;
    this.tagPivot.rotation.x = Math.sin(t * 1.3 + 1) * 0.04;

    if (this.wiggleT >= 0) {
      this.wiggleT += dt;
      const k = Math.max(0, 1 - this.wiggleT / 0.7);
      R.rotation.z = Math.sin(this.wiggleT * 34) * 0.07 * k;
      R.position.y += Math.abs(Math.sin(this.wiggleT * 17)) * 0.06 * k;
      this.lid.position.y = H - 0.1 + Math.abs(Math.sin(this.wiggleT * 34)) * 0.025 * k;
      if (k <= 0) this.wiggleT = -1;
    } else if (this.openT < 0) {
      R.rotation.z = 0;
    }

    // light leaking from under the lid when it's time (a slow breath)
    const breath = this.ready && this.openT < 0 ? 0.55 + 0.45 * Math.sin(t * 2.2) : 0;
    this.seam.opacity += ((this.ready ? 0.5 + 0.5 * breath : 0) - this.seam.opacity) * Math.min(1, dt * 4);
    const gm = this.glow.material as THREE.SpriteMaterial;
    gm.opacity += ((this.ready ? 0.22 + 0.2 * breath : 0) - gm.opacity) * Math.min(1, dt * 3);
    if (this.ready && this.openT < 0) this.lid.position.y = H - 0.1 + Math.max(0, Math.sin(t * 2.2)) * 0.012;

    if (this.openT >= 0) {
      this.openT += dt;
      const o = this.openT;
      const u = Math.min(1, o / 0.9);
      const e = 1 - Math.pow(1 - u, 3);
      this.lid.position.y = H - 0.1 + e * 2.6;
      this.lid.position.x = e * 0.9;
      this.lid.rotation.set(-e * 1.1, e * 1.4, e * 0.6);
      this.beamMat.uniforms.uA.value = Math.min(1, o / 0.35) * 0.9;
      this.beam.scale.set(0.4 + e * 0.8, 0.3 + e * 0.9, 0.4 + e * 0.8);
      gm.opacity = Math.min(1, 0.3 + o * 1.6);
      this.glow.scale.set(3.0 + Math.min(1, o) * 0.9, 2.4 + Math.min(1, o) * 0.9, 1);
      this.seam.opacity = 1;
      const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        this.sparkV[i * 3 + 1] -= 3.2 * dt;
        pos.setXYZ(i, pos.getX(i) + this.sparkV[i * 3] * dt, pos.getY(i) + this.sparkV[i * 3 + 1] * dt, pos.getZ(i) + this.sparkV[i * 3 + 2] * dt);
      }
      pos.needsUpdate = true;
      // the camera leans into the light
      const c = Math.min(1, o / 1.2);
      const ce = c * c;
      this.camera.position.set(0, this.camFrom.y + ce * 1.4, this.camFrom.z - ce * 2.6);
      this.camera.lookAt(this.look.x, this.look.y + ce * 0.9, this.look.z);
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    disposeScene(this.scene);
    this.renderer.dispose();
  }
}
