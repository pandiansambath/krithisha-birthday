import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { hasVideo, videoSource } from '../data/videos';
import { FONTS, fontReady } from '../lib/fonts';
import { content } from '../content';
import { backgrounds } from '../data/backgrounds';
import { chapters, photo } from '../data/story';
import { frameRegion, quadTransform, type Frame } from '../lib/homography';
import { flags, pixelRatio, rafLoop, vibrate } from '../lib/util';
import { BOOK, BookRiffle } from '../three/book';
import { webglAvailable } from '../three/common';
import './book.css';

type Stage = 'cover' | 'riffle' | 'landed' | 'written';

// The linen cover in the "book-closed" photo (image px): front board, spine excluded.
const COVER: [[number, number], [number, number], [number, number], [number, number]] = [
  [925, 326],
  [1694, 563],
  [1180, 1588],
  [343, 1300],
];
const COVER_REGION = { x: 250, y: 280, w: 1490, h: 1360 };
const TITLE_W = 1000;
const TITLE_H = 1330;
const PW = 512;
const PH = 784;

function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

const load = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });

function rng(seed: number) {
  let s = (seed * 9301 + 49297) % 233280;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

/** Cream notebook paper with faint rules and a soft gutter shadow. */
function paper(ctx: CanvasRenderingContext2D, spine: 'left' | 'right') {
  ctx.fillStyle = '#f4eee1';
  ctx.fillRect(0, 0, PW, PH);
  const sx = spine === 'left' ? 0 : PW;
  const g = ctx.createLinearGradient(sx, 0, spine === 'left' ? 70 : PW - 70, 0);
  g.addColorStop(0, 'rgba(110, 90, 60, 0.24)');
  g.addColorStop(1, 'rgba(110, 90, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, PW, PH);
  ctx.strokeStyle = 'rgba(120, 120, 120, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const y = Math.round(PH * (0.075 + i * 0.0287)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(PW * 0.1, y);
    ctx.lineTo(PW * 0.87, y);
    ctx.stroke();
  }
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const a = img.width / img.height;
  let sw = img.width;
  let sh = img.height;
  if (a > w / h) sw = sh * (w / h);
  else sh = sw / (w / h);
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

/** A scrapbook page: a taped photo with a handwritten line under it. */
function photoPage(img: HTMLImageElement, caption: string, seed: number, spine: 'left' | 'right') {
  const c = document.createElement('canvas');
  c.width = PW;
  c.height = PH;
  const ctx = c.getContext('2d')!;
  paper(ctx, spine);
  const r = rng(seed);
  const aspect = Math.min(1.35, Math.max(0.72, img.width / img.height));
  let w = PW * 0.7;
  let h = w / aspect;
  if (h > PH * 0.5) {
    h = PH * 0.5;
    w = h * aspect;
  }
  const cx = PW / 2 + (spine === 'left' ? 34 : -14);
  const cy = PH * 0.4;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((r() - 0.5) * 0.1);
  ctx.shadowColor = 'rgba(70, 45, 20, 0.35)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(-w / 2 - 11, -h / 2 - 11, w + 22, h + 22);
  ctx.shadowColor = 'transparent';
  drawCover(ctx, img, -w / 2, -h / 2, w, h);
  // two strips of tape
  ctx.fillStyle = 'rgba(236, 222, 186, 0.72)';
  for (const sgn of [-1, 1]) {
    ctx.save();
    ctx.translate((sgn * w) / 2.6, -h / 2 - 8);
    ctx.rotate(sgn * 0.5 + (r() - 0.5) * 0.2);
    ctx.fillRect(-26, -9, 52, 18);
    ctx.restore();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy + h / 2 + 62);
  ctx.rotate((r() - 0.5) * 0.06);
  ctx.fillStyle = 'rgba(30, 40, 72, 0.9)';
  ctx.font = `600 40px ${FONTS.hand}`;
  ctx.textAlign = 'center';
  ctx.fillText(caption, 0, 0);
  ctx.restore();
  return c;
}

/** The first page: an ex libris, in ink, with a small heart. */
function prologuePage(line1: string, name: string) {
  const c = document.createElement('canvas');
  c.width = PW;
  c.height = PH;
  const ctx = c.getContext('2d')!;
  paper(ctx, 'right');
  ctx.fillStyle = 'rgba(30, 40, 72, 0.88)';
  ctx.textAlign = 'center';
  ctx.font = `500 36px ${FONTS.hand}`;
  ctx.fillText(line1, PW * 0.6, PH * 0.36);
  ctx.font = `600 76px ${FONTS.hand}`;
  ctx.fillText(name, PW * 0.6, PH * 0.46);
  // a small inked heart on a short rule
  const cx = PW * 0.6;
  const cy = PH * 0.6;
  ctx.strokeStyle = 'rgba(30, 40, 72, 0.7)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 110, cy);
  ctx.lineTo(cx - 28, cy);
  ctx.moveTo(cx + 28, cy);
  ctx.lineTo(cx + 110, cy);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy + 14);
  ctx.bezierCurveTo(cx - 20, cy + 2, cx - 18, cy - 14, cx - 8, cy - 14);
  ctx.bezierCurveTo(cx - 3, cy - 14, cx, cy - 10, cx, cy - 7);
  ctx.bezierCurveTo(cx, cy - 10, cx + 3, cy - 14, cx + 8, cy - 14);
  ctx.bezierCurveTo(cx + 18, cy - 14, cx + 20, cy + 2, cx, cy + 14);
  ctx.stroke();
  return c;
}

/** A page cut straight out of the notebook photograph, so the riffle lands on the real thing. */
function cropPage(img: HTMLImageElement, x: number) {
  const c = document.createElement('canvas');
  c.width = PW;
  c.height = PH;
  const k = img.width / 1920;
  c.getContext('2d')!.drawImage(img, x * k, BOOK.topY * k, BOOK.pageW * k, BOOK.pageH * k, 0, 0, PW, PH);
  return c;
}

/** Fill the screen with the photo, centred on (cx, cy) in image px, cropping what does not fit. */
function cropFrame(W: number, H: number, cx: number, cy: number, anchorY = 0.45, zoom = 1): Frame {
  const s = Math.max(W / 1920, H / 1920) * zoom;
  const ox = Math.min(0, Math.max(W - 1920 * s, W / 2 - cx * s));
  const oy = Math.min(0, Math.max(H - 1920 * s, H * anchorY - cy * s));
  return { s, ox, oy, letterbox: false };
}

export default function BookScene({ next }: SceneProps) {
  const vp = useViewport();
  const [stage, setStage] = useState<Stage>('cover');
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const openRef = useRef<HTMLDivElement>(null);
  const openPhotoRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const writeRef = useRef<HTMLDivElement>(null);
  const riffle = useRef<BookRiffle | null>(null);
  const art = useRef<{ pages: { recto: HTMLCanvasElement; verso: HTMLCanvasElement }[]; prologue: HTMLCanvasElement; finalRight: HTMLCanvasElement } | null>(null);
  const W = vp.w;
  const H = vp.h;
  const portrait = W / H < 0.9;
  const c = content.book;

  // phones: full-bleed close-ups; wider screens: the whole book with a soft dark surround
  const coverFrame = portrait ? cropFrame(W, H, 1140, 860, 0.44) : frameRegion(W, H, 1920, 1920, COVER_REGION, 0.94, 0.7, 0.46);
  const openFrame = portrait ? cropFrame(W, H, 1032, 1368, 0.45) : frameRegion(W, H, 1920, 1920, BOOK.region, 0.97, 0.82, 0.48);
  // lean in on the right-hand page so the handwriting is easy to read on a phone
  const ps = Math.min((W * 0.97) / 570, (H * 0.76) / 870);
  const pageFrame: Frame = { s: ps, ox: W / 2 - (985 + 285) * ps, oy: H * 0.46 - (940 + 435) * ps, letterbox: false };
  const zoomFrame = pageFrame.s > openFrame.s * 1.08 ? pageFrame : openFrame;
  const tf = (f: Frame) => `translate(${f.ox}px, ${f.oy}px) scale(${f.s})`;

  // build the pages while she looks at the cover
  useEffect(() => {
    music.play('book', 2.5);
    let alive = true;
    (async () => {
      await Promise.all([fontReady(`600 40px ${FONTS.hand}`), fontReady(`500 36px ${FONTS.hand}`)]);
      const ids: { id: string; note: string }[] = [];
      for (const ch of chapters) for (const p of ch.photos) if (!/^(series-|varun-|keychain-|campus-5|kids-|rakhi-|desk-3)/.test(p.id)) ids.push(p); // screenshots and stories stay out of the notebook
      const pick = ids.filter((_, i) => i % Math.max(1, Math.floor(ids.length / 27)) === 0).slice(0, 27);
      const [open, ...imgs] = await Promise.all([load(backgrounds['book-open'].src), ...pick.map((p) => load(photo(p.id).sm).catch(() => null))]);
      if (!alive) return;
      const sides = pick.map((p, i) => (imgs[i] ? photoPage(imgs[i]!, p.note, i + 3, i % 2 === 0 ? 'left' : 'right') : null));
      const pages: { recto: HTMLCanvasElement; verso: HTMLCanvasElement }[] = [];
      const finalLeft = cropPage(open, BOOK.spineX - BOOK.pageW);
      for (let i = 0; i < 14; i++) {
        const recto = sides[i * 2] ?? finalLeft;
        const verso = i === 13 ? finalLeft : sides[i * 2 + 1] ?? finalLeft;
        pages.push({ recto, verso });
      }
      art.current = { pages, prologue: prologuePage(c.belongs, content.finale.name), finalRight: cropPage(open, BOOK.spineX) };
      setReady(true);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the riffle world
  useEffect(() => {
    if (stage !== 'riffle' || !art.current) return;
    if (!webglAvailable()) {
      setStage('landed');
      return;
    }
    const a = art.current;
    const r = new BookRiffle(canvasRef.current!, Math.min(pixelRatio(), 2), a.pages, a.prologue, a.finalRight);
    riffle.current = r;
    if (flags.test) (window as unknown as { __riffle: BookRiffle }).__riffle = r;
    r.frame(openFrame, W, H);
    r.onDone = () => {
      vibrate(15);
      setTimeout(() => setStage('landed'), 450);
    };
    const stop = rafLoop((dt) => r.update(dt));
    // let the open spread settle into view, then riffle (straight away when the wind was already turning them)
    const t = setTimeout(() => r.start(), hasVideo('book-wind') ? 350 : 900);
    return () => {
      clearTimeout(t);
      stop();
      r.dispose();
      riffle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage === 'riffle']);

  useEffect(() => {
    riffle.current?.frame(openFrame, W, H);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H]);

  // landing: the 3D book fades into the real photograph, the camera leans in, the pen writes
  useEffect(() => {
    if (stage !== 'landed') return;
    music.play('tender', 3);
    const tl = gsap.timeline();
    tl.to(canvasRef.current, { opacity: 0, duration: 0.8, ease: 'power1.inOut' });
    tl.to(openPhotoRef.current, { transform: tf(zoomFrame), duration: 1.6, ease: 'power2.inOut' }, '+=0.1');
    const lines = writeRef.current ? Array.from(writeRef.current.querySelectorAll<HTMLElement>('.bk-ink')) : [];
    lines.forEach((el) => {
      const len = (el.textContent ?? '').length;
      const d = Math.max(0.6, len * 0.06);
      tl.add(() => audio.pen(d), '+=0.22');
      tl.fromTo(el, { clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0% -20% 0)', duration: d, ease: 'none' }, '<');
    });
    tl.add(() => setStage('written'), '+=0.5');
    return () => {
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const openBook = () => {
    if (stage !== 'cover' || !ready) return;
    audio.paper(0.1);
    vibrate(12);
    // push in on the fluttering pages and match-cut into her own pages riffling
    gsap.to(coverRef.current, { opacity: 0, scale: wind ? 1.14 : 1.06, duration: wind ? 1.2 : 0.9, ease: 'power2.in' });
    gsap.fromTo(openRef.current, { opacity: 0 }, { opacity: 1, duration: 0.9, delay: wind ? 0.45 : 0.35, ease: 'power1.out' });
    setTimeout(() => setStage('riffle'), wind ? 250 : 400);
  };

  const coverImg = backgrounds['book-closed'];
  const wind = hasVideo('book-wind') ? videoSource('book-wind', portrait) : null;
  const openImg = backgrounds['book-open'];

  return (
    <section className={`scene book stage-${stage}`}>
      {/* 5 pm, on the beach: the wind is already turning the pages (falls back to the closed book photo) */}
      <div ref={coverRef} className="bk-layer" aria-hidden={stage !== 'cover'} style={{ pointerEvents: stage === 'cover' ? 'auto' : 'none' }}>
        {wind ? (
          <div className="bk-wind" onClick={openBook}>
            <img className="bk-wind-media" src={wind.poster} alt="" style={{ objectPosition: wind.position }} />
            <video className="bk-wind-media" src={wind.src} poster={wind.poster} muted loop playsInline autoPlay preload="auto" disablePictureInPicture style={{ objectPosition: wind.position }} />
            <div className="bk-wind-shade" />
          </div>
        ) : (
          <>
        {coverFrame.letterbox && <div className="bk-fill" />}
        <div className="bk-photo" style={{ transform: tf(coverFrame) }} onClick={openBook}>
          <img src={coverImg.src} alt="" width={1920} height={1920} draggable={false} className={coverFrame.letterbox ? 'is-boxed' : ''} />
          <div className="bk-title" style={{ width: TITLE_W, height: TITLE_H, transform: quadTransform(TITLE_W, TITLE_H, COVER) }}>
            <span className="bk-name">{content.finale.name}</span>
            <span className="bk-vol">{c.volume}</span>
          </div>
        </div>
          </>
        )}
        <div className="bk-cover-ui">
          <p className="lede bk-lede">{c.lede}</p>
          <button className="btn btn-solid" onClick={openBook} disabled={!ready}>
            {ready ? c.open : c.preparing}
          </button>
        </div>
      </div>

      {/* the open book: real photograph underneath, 3D pages on top while riffling */}
      <div ref={openRef} className="bk-layer bk-open" style={{ opacity: 0, pointerEvents: stage === 'cover' ? 'none' : 'auto' }}>
        {openFrame.letterbox && <div className="bk-fill" />}
        <div ref={openPhotoRef} className="bk-photo" style={{ transform: tf(openFrame) }}>
          <img src={openImg.src} alt="" width={1920} height={1920} draggable={false} className={openFrame.letterbox ? 'is-boxed' : ''} />
          <div ref={writeRef} className="bk-writing" aria-label={c.write.join(' ')}>
            {c.write.map((t, i) => (
              <span key={i} className="bk-ink" style={{ left: BOOK.lineX0 + (i === 0 ? 0 : 6), top: BOOK.rule0 + BOOK.ruleGap * (i * 2 + 1) - 44 }}>
                {t}
              </span>
            ))}
          </div>
        </div>
        <canvas ref={canvasRef} className="bk-canvas" />
      </div>

      {stage === 'written' && (
        <div className="bk-next">
          <button className="btn btn-solid" onClick={() => next({ color: '#140b16', out: 0.9 })}>
            {c.turn}
          </button>
        </div>
      )}
    </section>
  );
}
