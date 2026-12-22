import { useEffect, useRef, useState } from 'react';
import { usePending } from '../lib/progress';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music, TRACKS, type SongHandle } from '../audio/music';
import { hasVideo, videoSource } from '../data/videos';
import { FONTS, fontReady } from '../lib/fonts';
import { content } from '../content';
import { backgrounds } from '../data/backgrounds';
import { chapters, photo } from '../data/story';
import { frameRegion, quadTransform, type Frame } from '../lib/homography';
import { clamp, flags, pixelRatio, rafLoop, vibrate } from '../lib/util';
import { BOOK, BookRiffle } from '../three/book';
import { webglAvailable } from '../three/common';
import './book.css';

type Stage = 'cover' | 'riffle' | 'landed' | 'written' | 'pages';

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
/** The 3D book's sharpness: its pages are 512 px images, so a big screen gains nothing past 1.5× (and the riffle
 *  stays light on a laptop); phones keep 2× for crisp page edges. */
const bookDpr = (W: number, H: number) => Math.min(pixelRatio(), W * H > 900_000 ? 1.5 : 2);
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

/** A promise that gives up after `ms` with a fallback, so a stalled download never holds the book shut. */
const within = <T,>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => window.setTimeout(() => r(fallback), ms))]);

function blankPage(spine: 'left' | 'right') {
  const c = document.createElement('canvas');
  c.width = PW;
  c.height = PH;
  paper(c.getContext('2d')!, spine);
  return c;
}

/** One page filling the screen (both the photograph and the 3D book use it), clear of the controls. */
function pageZoom(W: number, H: number, left: boolean): Frame {
  const s = Math.min((W * 0.97) / BOOK.pageW, (H * 0.72) / BOOK.pageH);
  const cx = BOOK.spineX + (left ? -BOOK.pageW / 2 : BOOK.pageW / 2);
  const cy = BOOK.topY + BOOK.pageH / 2;
  return { s, ox: W / 2 - cx * s, oy: H * 0.42 - cy * s, letterbox: false };
}

/** The whole open spread across a phone's width, above the page controls. */
function spreadFit(W: number, H: number): Frame {
  const R = BOOK.region;
  const s = Math.min((W * 0.98) / R.w, (H * 0.6) / R.h);
  return { s, ox: W / 2 - (R.x + R.w / 2) * s, oy: H * 0.4 - (R.y + R.h / 2) * s, letterbox: true };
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
  usePending(stage === 'cover' || stage === 'riffle' ? content.ask.book : null);
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const openRef = useRef<HTMLDivElement>(null);
  const openPhotoRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const writeRef = useRef<HTMLDivElement>(null);
  const riffle = useRef<BookRiffle | null>(null);
  const art = useRef<{ pages: { recto: HTMLCanvasElement; verso: HTMLCanvasElement }[]; prologue: HTMLCanvasElement; finalRight: HTMLCanvasElement } | null>(null);
  const song = useRef<SongHandle | null>(null);
  const mountAt = useRef(performance.now());
  // Zulfein carries the whole page and comes round again when it ends; the page's clock keeps counting through
  const passStart = useRef(0); // page time at which the song's current pass began
  const looping = useRef(false); // the song has ended once (the breath before it rises again)
  const lastClock = useRef({ t: 0, at: 0 });
  const loopTimer = useRef(0);
  const opened = useRef(false);
  const riffleAt = useRef(0);
  const landAt = useRef(0);
  const [spread, setSpread] = useState(0);
  const [zoom, setZoom] = useState<'none' | 'left' | 'right'>('none');
  const camFrame = useRef<Frame | null>(null);
  const W = vp.w;
  const H = vp.h;
  const portrait = W / H < 0.9;
  const c = content.book;

  // Zulfein: the voice alone over the wind clip, the book opens in the hush at 9.7 s, the pages riffle from the drop
  const marks = TRACKS['zulfein']?.marks ?? {};
  const OPEN = marks.open ?? 9.7;
  const DROP = marks.drop ?? 10.3;
  const BAR = marks.bar ?? 2.425;
  const BEAT = BAR / 4;
  /** The page's clock: the song's own time (counting on through its repeats), or the wall clock if it can't play. */
  const clock = () => {
    // the book waits at 0, in silence, until its pages are drawn and uploaded and its song begins (startSong)
    if (!songOn.current) return 0;
    const sg = song.current;
    // asked to start but still loading (no copy on the phone: it comes from the network): wait for the sound, so the
    // riffle stays on the drop (a song that never comes lets the page carry on by the clock after 6 s)
    if (sg && sg.el.paused && !sg.el.error && !looping.current && performance.now() - mountAt.current < 6000) return 0;
    const now = performance.now();
    let t: number;
    if (sg && !sg.el.paused && !sg.el.error) t = passStart.current + sg.el.currentTime;
    else if (looping.current) t = lastClock.current.t + (now - lastClock.current.at) / 1000; // the breath between passes
    else t = (now - mountAt.current) / 1000;
    lastClock.current = { t, at: now };
    return t;
  };

  // phones: full-bleed close-ups; wider screens: the whole book with a soft dark surround
  const coverFrame = portrait ? cropFrame(W, H, 1140, 860, 0.44) : frameRegion(W, H, 1920, 1920, COVER_REGION, 0.94, 0.7, 0.46);
  const openFrame = portrait ? cropFrame(W, H, 1032, 1368, 0.45) : frameRegion(W, H, 1920, 1920, BOOK.region, 0.97, 0.82, 0.48);
  // lean in on the right-hand page so the handwriting is easy to read on a phone
  const ps = Math.min((W * 0.97) / 570, (H * 0.76) / 870);
  const pageFrame: Frame = { s: ps, ox: W / 2 - (985 + 285) * ps, oy: H * 0.46 - (940 + 435) * ps, letterbox: false };
  const zoomFrame = pageFrame.s > openFrame.s * 1.08 ? pageFrame : openFrame;
  // page by page: phones see the whole spread (tap a page to lean in), wider screens the usual view
  const spreadFrame = portrait ? spreadFit(W, H) : openFrame;
  const tf = (f: Frame) => `translate(${f.ox}px, ${f.oy}px) scale(${f.s})`;

  // First the book is made, in silence: the last chapter's song fades out, Zulfein is decoded, the pages are drawn
  // and uploaded to the graphics chip and the 3D book is warmed ("Binding the pages…" on the cover). Only then does
  // Zulfein start, so nothing heavy happens while it plays: on a first visit that work (all done at once, nothing
  // cached yet) made the song stop and crackle as the pages riffled (Ravi, 22 Dec). A slow phone waits at most 9 s.
  const songOn = useRef(false);
  const [songStarted, setSongStarted] = useState(false);
  const startSong = () => {
    if (songOn.current) return;
    songOn.current = true;
    setSongStarted(true);
    mountAt.current = performance.now();
    if (song.current) song.current.start(0.25);
    else music.play('book', 2.5);
  };
  useEffect(() => {
    music.stop(0.9);
    music.prepare('zulfein');
    const safety = window.setTimeout(startSong, 9000);
    return () => window.clearTimeout(safety);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    mountAt.current = performance.now();
    const sg = music.song('zulfein');
    song.current = sg;
    // the song plays on repeat for the whole book: a breath, then it rises again from the top (Ravi, 22 Dec)
    const onEnd = () => {
      looping.current = true;
      // the letter's song (two pages on) is decoded in this breath, while nothing plays: decoding is heavy work, and
      // at the book's opening (Zulfein starting, the pages being drawn) it could make the song blip on a phone.
      // If she leaves the book before this, the letter decodes it itself before its song is needed.
      music.prepare('yaara');
      clearTimeout(loopTimer.current);
      loopTimer.current = window.setTimeout(() => {
        passStart.current = clock();
        song.current?.start(1.2, 0, true);
      }, 900);
    };
    if (sg) sg.el.addEventListener('ended', onEnd);
    let alive = true;
    (async () => {
      await within(Promise.all([fontReady(`600 40px ${FONTS.hand}`), fontReady(`500 36px ${FONTS.hand}`)]), 2500, undefined);
      const ids: { id: string; note: string }[] = [];
      for (const ch of chapters) for (const p of ch.photos) if (!/^(series-|varun-|keychain-|campus-5|kids-|rakhi-|desk-3)/.test(p.id)) ids.push(p); // screenshots and stories stay out of the notebook
      const pick = ids.filter((_, i) => i % Math.max(1, Math.floor(ids.length / 27)) === 0).slice(0, 27);
      const [open, ...imgs] = await Promise.all([
        within(load(backgrounds['book-open'].src).catch(() => null), 7000, null),
        ...pick.map((p) => within(load(photo(p.id).sm).catch(() => null), 6000, null)),
      ]);
      if (!alive) return;
      const sides = pick.map((p, i) => (imgs[i] ? photoPage(imgs[i]!, p.note, i + 3, i % 2 === 0 ? 'left' : 'right') : null));
      const pages: { recto: HTMLCanvasElement; verso: HTMLCanvasElement }[] = [];
      const finalLeft = open ? cropPage(open, BOOK.spineX - BOOK.pageW) : blankPage('left');
      for (let i = 0; i < 14; i++) {
        const recto = sides[i * 2] ?? blankPage('right');
        const verso = i === 13 ? finalLeft : sides[i * 2 + 1] ?? blankPage('left');
        pages.push({ recto, verso });
      }
      art.current = { pages, prologue: prologuePage(c.belongs, content.finale.name), finalRight: open ? cropPage(open, BOOK.spineX) : blankPage('right') };
      readyRef.current = true;
      setReady(true);
    })();
    const lede = coverRef.current?.querySelector('.bk-lede');
    if (lede) gsap.fromTo(lede, { opacity: 0, y: 10, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.6, delay: 1.2, ease: 'power2.out' });
    return () => {
      alive = false;
      clearTimeout(loopTimer.current);
      sg?.el.removeEventListener('ended', onEnd);
      riffle.current?.dispose(); // a book warmed up but never opened (she pressed Next)
      riffle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wind = hasVideo('book-wind') ? videoSource('book-wind', portrait) : null;

  /** Push in on the fluttering pages and match-cut into her own pages. */
  const openBook = () => {
    if (opened.current) return;
    opened.current = true;
    // the riffle starts on the drop (or the next downbeat if the pages were late)
    const t = clock();
    riffleAt.current = t <= DROP - 0.3 ? DROP : DROP + Math.ceil((t + 0.3 - DROP) / BAR) * BAR;
    audio.paper(0.1);
    vibrate(12);
    gsap.to(coverRef.current, { opacity: 0, scale: wind ? 1.14 : 1.06, duration: 0.75, ease: 'power2.in' });
    gsap.fromTo(openRef.current, { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.05, ease: 'power1.out' });
    window.setTimeout(() => setStage('riffle'), 60);
  };

  // before the song: build the 3D book, upload its pages and decode the open-book photo, so the riffle on the drop
  // and the cut at 9.7 s are only movement (that work under the song is what made it stutter), then start the song
  const openImgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!ready || stage !== 'cover') return;
    if (riffle.current || !art.current || !webglAvailable()) {
      startSong();
      return;
    }
    const t = window.setTimeout(() => {
      if (riffle.current || !art.current || !canvasRef.current) return startSong();
      try {
        const a = art.current;
        const r = new BookRiffle(canvasRef.current, bookDpr(W, H), a.pages, a.prologue, a.finalRight);
        r.frame(openFrame, W, H);
        r.warm();
        riffle.current = r;
        if (flags.test) (window as unknown as { __riffle: BookRiffle; __riffleWarm: number }).__riffleWarm = performance.now();
      } catch {
        /* the riffle will try again when it starts */
      }
      const img = openImgRef.current;
      Promise.resolve(img?.decode?.())
        .catch(() => {})
        // two frames after the warm-up (its uploads finish on the graphics chip), then the song
        .then(() => requestAnimationFrame(() => requestAnimationFrame(startSong)));
    }, 200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, stage]);

  // the book opens itself in the hush after the voice, as soon as its pages are ready
  useEffect(() => {
    if (stage !== 'cover') return;
    return rafLoop(() => {
      if (!opened.current && readyRef.current && clock() >= OPEN - 0.02) openBook();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const land = () => {
    landAt.current = clock();
    setStage('landed');
  };

  // the riffle, locked to the beat: eighths, a blur of sixteenths, then slowing onto the downbeat two bars on
  useEffect(() => {
    if (stage !== 'riffle' || !art.current) return;
    if (!webglAvailable()) {
      land();
      return;
    }
    const a = art.current;
    // usually already built and warmed during the voice
    const r = riffle.current ?? new BookRiffle(canvasRef.current!, bookDpr(W, H), a.pages, a.prologue, a.finalRight);
    riffle.current = r;
    if (flags.test) (window as unknown as { __riffle: BookRiffle }).__riffle = r;
    r.frame(openFrame, W, H);
    const S = [0, 0.5, 1, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.75, 4.5, 5.5];
    const D = [1.6, 1.4, 1.2, 0.9, 0.7, 0.6, 0.55, 0.55, 0.6, 0.7, 0.9, 1.2, 1.6, 2.5];
    r.schedule(S.map((b) => b * BEAT), D.map((b) => b * BEAT));
    r.clock = () => clock() - riffleAt.current;
    r.onDone = () => {
      vibrate(15);
      window.setTimeout(land, 250);
    };
    r.start(0);
    const stop = rafLoop((dt) => r.update(dt));
    return () => {
      stop();
      r.dispose();
      riffle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage === 'riffle']);

  useEffect(() => {
    if (stage === 'riffle') riffle.current?.frame(openFrame, W, H);
    if (stage === 'pages' && riffle.current) {
      const f = zoom === 'none' ? spreadFrame : pageZoom(W, H, zoom === 'left');
      camFrame.current = f;
      riffle.current.frame(f, W, H);
      if (openPhotoRef.current) openPhotoRef.current.style.transform = tf(f);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H]);

  // landing: the 3D book fades into the real photograph, the camera leans in, the pen writes on the half-bars
  useEffect(() => {
    if (stage !== 'landed') return;
    const base = landAt.current;
    const tl = gsap.timeline();
    tl.to(canvasRef.current, { opacity: 0, duration: 0.8, ease: 'power1.inOut' }, 0);
    tl.to(openPhotoRef.current, { transform: tf(zoomFrame), duration: 1.6, ease: 'power2.inOut' }, 0.1);
    const lines = writeRef.current ? Array.from(writeRef.current.querySelectorAll<HTMLElement>('.bk-ink')) : [];
    const HALF = BAR / 2;
    let at = base + 1.9;
    lines.forEach((el) => {
      const len = (el.textContent ?? '').length;
      const d = Math.max(0.6, len * 0.06);
      const start = DROP + Math.ceil((at - DROP) / HALF - 0.001) * HALF;
      tl.add(() => audio.pen(d), start - base);
      tl.fromTo(el, { clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0% -20% 0)', duration: d, ease: 'none' }, start - base);
      at = start + d + 0.12;
    });
    tl.add(() => setStage('written'), at - base + 0.5);
    // stay on the song's clock if it drifts (a stall, a slow frame)
    const stop = rafLoop(() => {
      const t = clock() - base;
      if (Math.abs(tl.time() - t) > 0.15 && t < tl.duration()) tl.time(t);
    });
    return () => {
      stop();
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  useEffect(() => {
    if (stage !== 'written') return;
    const b = document.querySelectorAll('.bk-next .btn');
    gsap.fromTo(b, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.15, ease: 'power2.out' });
  }, [stage]);

  // ── page by page ──────────────────────────────────────────
  const enterPages = () => {
    if (!art.current) return;
    setZoom('none');
    setSpread(14);
    setStage('pages');
  };

  useEffect(() => {
    if (stage !== 'pages' || !art.current) return;
    if (!webglAvailable()) {
      setStage('written');
      return;
    }
    const a = art.current;
    gsap.set(canvasRef.current, { opacity: 0 });
    let r: BookRiffle;
    try {
      r = new BookRiffle(canvasRef.current!, bookDpr(W, H), a.pages, a.prologue, a.finalRight);
    } catch {
      setStage('written');
      return;
    }
    riffle.current = r;
    if (flags.test) (window as unknown as { __riffle: BookRiffle }).__riffle = r;
    camFrame.current = spreadFrame;
    r.frame(spreadFrame, W, H);
    r.resetToEnd(); // matches the photograph exactly…
    const stop = rafLoop((dt) => r.update(dt));
    const ink = writeRef.current;
    const tl = gsap.timeline();
    tl.to(openPhotoRef.current, { transform: tf(spreadFrame), duration: 0.9, ease: 'power2.inOut' }, 0);
    if (ink) tl.to(ink, { opacity: 0, duration: 0.5 }, 0);
    tl.to(canvasRef.current, { opacity: 1, duration: 0.45 }, 0.75);
    tl.add(() => {
      r.toStart(); // …then the pages fall back to the first one
      setSpread(0);
    }, 1.25);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && r.forward()) setSpread(r.turned);
      if (e.key === 'ArrowLeft' && r.back()) setSpread(r.turned);
    };
    window.addEventListener('keydown', key);
    return () => {
      stop();
      tl.kill();
      window.removeEventListener('keydown', key);
      r.dispose();
      riffle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage === 'pages']);

  const setCam = (to: 'none' | 'left' | 'right') => {
    const r = riffle.current;
    if (!r) return;
    const target = to === 'none' ? spreadFrame : pageZoom(W, H, to === 'left');
    const from = { ...(camFrame.current ?? spreadFrame) };
    gsap.to(from, {
      s: target.s,
      ox: target.ox,
      oy: target.oy,
      duration: 0.7,
      ease: 'power2.inOut',
      onUpdate: () => {
        camFrame.current = { ...from };
        r.frame(from, W, H);
        if (openPhotoRef.current) openPhotoRef.current.style.transform = tf(from);
      },
    });
    setZoom(to);
  };

  const turn = (dir: 1 | -1) => {
    const r = riffle.current;
    if (!r) return;
    if (zoom !== 'none') setCam('none');
    if (dir === 1 ? r.forward() : r.back()) {
      vibrate(8);
      setSpread(r.turned);
    }
  };

  const toFirst = () => {
    const r = riffle.current;
    if (!r || r.turned === 0) return;
    if (zoom !== 'none') setCam('none');
    r.toStart();
    setSpread(0);
  };

  const closePages = () => {
    if (zoom !== 'none') setCam('none');
    const tl = gsap.timeline({ onComplete: () => setStage('written') });
    tl.to(canvasRef.current, { opacity: 0, duration: 0.5 }, 0);
    tl.to(openPhotoRef.current, { transform: tf(zoomFrame), duration: 1.0, ease: 'power2.inOut' }, 0.1);
    if (writeRef.current) tl.to(writeRef.current, { opacity: 1, duration: 0.6 }, 0.6);
  };

  // swipe: the page follows the finger and finishes (or falls back) when it lets go
  const drag = useRef<{ x0: number; y0: number; t0: number; leaf: number; dir: 0 | 1 | -1; p: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (stage !== 'pages') return;
    drag.current = { x0: e.clientX, y0: e.clientY, t0: performance.now(), leaf: -1, dir: 0, p: 0, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const r = riffle.current;
    if (!d || !r) return;
    const dx = e.clientX - d.x0;
    if (Math.abs(dx) > 8 || Math.abs(e.clientY - d.y0) > 8) d.moved = true;
    if (d.dir === 0 && Math.abs(dx) > 10) {
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      const leaf = dir === 1 ? r.turned : r.turned - 1;
      if (leaf < 0 || leaf >= r.leafCount || r.busy) return;
      if (zoom !== 'none') setCam('none');
      d.dir = dir;
      d.leaf = leaf;
    }
    if (d.leaf < 0) return;
    const span = BOOK.pageW * (camFrame.current?.s ?? spreadFrame.s) * 1.5;
    const k = clamp(Math.abs(dx) / span, 0, 1);
    d.p = d.dir === 1 ? (dx < 0 ? k : 0) : dx > 0 ? 1 - k : 1;
    r.hold(d.leaf, d.p);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    const r = riffle.current;
    if (!d || !r) return;
    if (d.leaf < 0) {
      // a tap on a page leans in on it (phones), a second tap leans back out
      if (!d.moved && portrait) {
        const f = camFrame.current ?? spreadFrame;
        const ix = (e.clientX - f.ox) / f.s;
        if (zoom !== 'none') setCam('none');
        else setCam(ix < BOOK.spineX ? 'left' : 'right');
      }
      return;
    }
    const v = (e.clientX - d.x0) / Math.max(1, performance.now() - d.t0); // px per ms
    if (d.dir === 1) {
      const done = d.p > 0.35 || v < -0.5;
      r.settle(d.leaf, done ? 1 : 0);
      r.turned = done ? d.leaf + 1 : d.leaf;
    } else {
      const done = d.p < 0.65 || v > 0.5;
      r.settle(d.leaf, done ? 0 : 1);
      r.turned = done ? d.leaf : d.leaf + 1;
    }
    setSpread(r.turned);
  };

  const coverImg = backgrounds['book-closed'];
  const openImg = backgrounds['book-open'];
  const nSpreads = 15;

  return (
    <section className={`scene book stage-${stage}${zoom !== 'none' ? ' is-zoomed' : ''}`}>
      {/* 5 pm, on the beach: the wind is already turning the pages (falls back to the closed book photo) */}
      <div ref={coverRef} className="bk-layer" aria-hidden={stage !== 'cover'} style={{ pointerEvents: 'none' }}>
        {wind ? (
          <div className="bk-wind">
            <img className="bk-wind-media" src={wind.poster} alt="" style={{ objectPosition: wind.position }} />
            <video className="bk-wind-media" src={wind.src} poster={wind.poster} muted loop playsInline autoPlay preload="auto" disablePictureInPicture style={{ objectPosition: wind.position }} />
            <div className="bk-wind-shade" />
          </div>
        ) : (
          <>
            {coverFrame.letterbox && <div className="bk-fill" />}
            <div className="bk-photo" style={{ transform: tf(coverFrame) }}>
              <img src={coverImg.src} alt="" width={1920} height={1920} draggable={false} className={coverFrame.letterbox ? 'is-boxed' : ''} />
              <div className="bk-title" style={{ width: TITLE_W, height: TITLE_H, transform: quadTransform(TITLE_W, TITLE_H, COVER) }}>
                <span className="bk-name">{content.finale.name}</span>
                <span className="bk-vol">{c.volume}</span>
              </div>
            </div>
          </>
        )}
        <div className="bk-cover-ui">
          <p className="lede bk-lede" style={{ opacity: 0 }}>
            {c.lede}
          </p>
          {!songStarted && <p className="quiet bk-binding">{c.preparing}</p>}
        </div>
      </div>

      {/* the open book: real photograph underneath, 3D pages on top while riffling or turning */}
      <div
        ref={openRef}
        className="bk-layer bk-open"
        style={{ opacity: 0, pointerEvents: stage === 'cover' ? 'none' : 'auto', touchAction: stage === 'pages' ? 'none' : undefined }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {(openFrame.letterbox || (stage === 'pages' && portrait)) && <div className="bk-fill" />}
        <div ref={openPhotoRef} className="bk-photo" style={{ transform: tf(openFrame) }}>
          <img ref={openImgRef} src={openImg.src} alt="" width={1920} height={1920} draggable={false} className={openFrame.letterbox ? 'is-boxed' : ''} />
          <div ref={writeRef} className="bk-writing" aria-label={c.write.join(' ')}>
            {c.write.map((t, i) => (
              <span key={i} className="bk-ink" style={{ left: BOOK.lineX0 + (i === 0 ? 0 : 6), top: BOOK.rule0 + BOOK.ruleGap * (i * 2 + 1) - 44 }}>
                {t}
              </span>
            ))}
          </div>
        </div>
        {/* a fresh canvas for the page-by-page book: the riffle's WebGL context is gone once it is disposed */}
        <canvas key={stage === 'pages' ? 'pages' : 'riffle'} ref={canvasRef} className="bk-canvas" />
      </div>

      {stage === 'written' && (
        <div className="bk-next">
          <button className="btn" style={{ opacity: 0 }} onClick={enterPages}>
            {c.browse}
          </button>
          <button className="btn btn-solid" style={{ opacity: 0 }} onClick={() => next({ color: '#140b16', out: 0.9 })}>
            {c.turn}
          </button>
        </div>
      )}

      {stage === 'pages' && (
        <div className="bk-pager" onPointerDown={(e) => e.stopPropagation()}>
          {zoom === 'none' && <p className="quiet bk-pager-hint">{portrait ? c.swipeHintPhone : c.swipeHint}</p>}
          <div className="bk-pager-row">
            <button className="icon-btn" onClick={() => turn(-1)} disabled={spread === 0} aria-label={c.prev}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <span className="bk-pager-count">
              {spread + 1} / {nSpreads}
            </span>
            <button className="icon-btn" onClick={() => turn(1)} disabled={spread >= nSpreads - 1} aria-label={c.nextPage}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
          <div className="bk-pager-row">
            <button className="btn btn-plain" onClick={toFirst} disabled={spread === 0}>
              {c.first}
            </button>
            <button className="btn btn-solid" onClick={closePages}>
              {c.close}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
