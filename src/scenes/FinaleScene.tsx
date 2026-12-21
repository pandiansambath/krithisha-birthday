import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio, NOTE } from '../audio/engine';
import { music } from '../audio/music';
import { config } from '../config';
import { content } from '../content';
import { endingPhoto } from '../data/story';
import { fx } from '../fx/confetti';
import { Fireworks, PALETTES, type PaletteName, type ShellKind } from '../fx/fireworks';
import { drawSkyline } from '../fx/skyline';
import { clamp, flags, pick, pixelRatio, rafLoop, rand, vibrate } from '../lib/util';
import { Polaroid } from '../components/Polaroid';
import { KuralCard } from '../components/KuralCard';
import { Credits } from '../components/Credits';
import { FilmOverlay, filmAvailable } from '../components/FilmOverlay';
import { hasVideo, videoSource } from '../data/videos';
import { kuralFuture } from '../data/kurals';
import './finale.css';

type Phase = 'show' | 'future' | 'end' | 'play' | 'credits' | 'film';
type Tool = 'rocket' | 'pot' | 'wheel' | 'sparkler';

interface Lantern {
  x: number;
  y: number;
  vy: number;
  ph: number;
  s0: number;
  age: number;
}

const PAL_NAMES = Object.keys(PALETTES) as PaletteName[];
const KINDS: ShellKind[] = ['peony', 'chrysanthemum', 'willow', 'palm', 'crossette', 'ring', 'heart', 'strobe', 'multi'];

export default function FinaleScene({ goto }: SceneProps) {
  const skyRef = useRef<HTMLCanvasElement>(null);
  const groundRef = useRef<HTMLCanvasElement>(null);
  const skylineRef = useRef<HTMLCanvasElement>(null);
  const fwRef = useRef<Fireworks | null>(null);
  const lanterns = useRef<Lantern[]>([]);
  const timers = useRef<number[]>([]);
  const [phase, setPhase] = useState<Phase>('show');
  const phaseRef = useRef<Phase>('show');
  const [tamil, setTamil] = useState(false);
  const [hint, setHint] = useState(false);
  const [line, setLine] = useState(-1);
  const [showKural, setShowKural] = useState(false);
  const song = useRef<ReturnType<typeof music.finaleSong>>(null);
  const beatIdx = useRef(0);
  const songMarks = useRef({ future: false, drop: false, fade: false, end: false });
  const nameHold = useRef(0);
  const [tool, setTool] = useState<Tool>('rocket');
  const toolRef = useRef<Tool>('rocket');
  const root = useRef<HTMLElement>(null);
  phaseRef.current = phase;
  toolRef.current = tool;

  const cue = (t: number, fn: () => void) => timers.current.push(window.setTimeout(fn, t * 1000));
  const clearCues = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const releaseLantern = (x01?: number, delayRise = 0) => {
    const H = window.innerHeight;
    lanterns.current.push({
      x: (x01 ?? rand(0.08, 0.92)) * window.innerWidth,
      y: H * 0.97 + delayRise,
      vy: rand(16, 28),
      ph: rand(0, 6.28),
      s0: rand(0.85, 1.25),
      age: 0,
    });
  };

  const drawLanterns = (ctx: CanvasRenderingContext2D, dt: number) => {
    const H = window.innerHeight;
    const list = lanterns.current;
    for (let i = list.length - 1; i >= 0; i--) {
      const l = list[i];
      l.age += dt;
      const depth = clamp(l.y / H, 0, 1);
      const s = l.s0 * (0.3 + 0.7 * depth);
      l.y -= l.vy * (0.5 + 0.5 * depth) * dt;
      const x = l.x + Math.sin(l.age * 0.6 + l.ph) * 14 * s;
      const a = Math.min(1, l.age / 1.6) * clamp((l.y + 30) / (H * 0.25), 0, 1);
      if (l.y < -60) {
        list.splice(i, 1);
        continue;
      }
      const flick = 0.85 + 0.15 * Math.sin(l.age * 9 + l.ph) * Math.sin(l.age * 3.1);
      const w = 19 * s;
      const h = 27 * s;
      // halo
      const hg = ctx.createRadialGradient(x, l.y + h * 0.2, 0, x, l.y + h * 0.2, h * 2.2);
      hg.addColorStop(0, `rgba(255,170,80,${0.28 * a * flick})`);
      hg.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(x - h * 2.2, l.y + h * 0.2 - h * 2.2, h * 4.4, h * 4.4);
      // paper body
      const bg = ctx.createLinearGradient(0, l.y - h / 2, 0, l.y + h / 2);
      bg.addColorStop(0, `rgba(214,98,46,${0.9 * a})`);
      bg.addColorStop(0.55, `rgba(255,170,84,${0.95 * a * flick})`);
      bg.addColorStop(1, `rgba(255,224,150,${a * flick})`);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.58, l.y - h / 2);
      ctx.quadraticCurveTo(x, l.y - h * 0.62, x + w * 0.58, l.y - h / 2);
      ctx.lineTo(x + w * 0.42, l.y + h / 2);
      ctx.quadraticCurveTo(x, l.y + h * 0.56, x - w * 0.42, l.y + h / 2);
      ctx.closePath();
      ctx.fill();
      // flame inside
      const fg = ctx.createRadialGradient(x, l.y + h * 0.38, 0, x, l.y + h * 0.38, w * 0.5);
      fg.addColorStop(0, `rgba(255,255,230,${a * flick})`);
      fg.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(x - w * 0.5, l.y + h * 0.38 - w * 0.5, w, w);
    }
  };

  // ── setup ──────────────────────────────────────────────────
  useEffect(() => {
    const f = new Fireworks(skyRef.current!, groundRef.current!);
    fwRef.current = f;
    const resize = () => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const d = Math.min(pixelRatio(), 2);
      f.resize(W, H, d);
      drawSkyline(skylineRef.current!, W, H, d, f.groundY);
    };
    resize();
    window.addEventListener('resize', resize);
    f.underSky = drawLanterns;
    music.stop(0.6);
    const stop = rafLoop((dt) => {
      f.step(dt);
      syncToSong(f);
    });
    gsap.fromTo(root.current!.querySelector('.fin-sky'), { opacity: 0 }, { opacity: 1, duration: 2.2, ease: 'power1.inOut' });
    gsap.fromTo(skylineRef.current, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 2.4, ease: 'power2.out', delay: 0.3 });
    runShow(f);
    return () => {
      clearCues();
      stop();
      song.current?.stop(0.4);
      f.clearAll();
      window.removeEventListener('resize', resize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runShow = (f: Fireworks) => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const portrait = W / H < 0.9;
    const name = content.finale.name;
    cue(0.9, () => f.launch({ x: 0.5, y: 0.3, kind: 'willow', palette: 'gold', size: 1.2, whistle: true }));
    cue(2.5, () => f.launch({ x: 0.27, y: 0.34, kind: 'peony', palette: 'rose' }));
    cue(2.9, () => f.launch({ x: 0.73, y: 0.31, kind: 'peony', palette: 'teal' }));
    cue(4.2, () => f.launch({ x: 0.5, y: 0.33, kind: 'heart', palette: 'kumkum', size: 1.1 }));
    cue(5.6, () =>
      f.launchText(0.5, portrait ? 0.25 : 0.27, {
        lines: portrait ? content.finale.skyLines : [content.finale.skyLineWide],
        palette: 'gold',
        hold: 2.6,
        fontPx: portrait ? W * 0.3 : Math.min(170, W * 0.11),
      }),
    );
    cue(10.50, () =>
      f.launchText(
        0.5,
        portrait ? 0.3 : 0.33,
        { lines: [name], palette: ['#FFB3C8', '#FFF1D6'], hold: 4.4, fontPx: portrait ? W * 0.27 : Math.min(220, W * 0.15) },
        1.25,
      ),
    );
    // Gira Gira: its first hit lands exactly as her name bursts
    const hit = music.finaleSong()?.info.hit ?? 0.975;
    cue(11.75 - hit, () => {
      song.current = music.finaleSong();
      song.current?.start();
      if (flags.test) (window as unknown as { __song: unknown }).__song = { song: song.current, marks: songMarks.current, phase: () => phaseRef.current, setPhase: (p: Phase) => setPhase(p), t0: performance.now() };
    });
    cue(11.75, () => {
      fx.cannons();
      vibrate([40, 30, 70]);
      setTamil(true);
      realFireworks(0.5, 2.5);
      nameHold.current = performance.now() + 4600;
    });
    cue(12.10, () => f.fountain(portrait ? 0.3 : 0.22, 8));
    cue(12.50, () => f.fountain(portrait ? 0.72 : 0.78, 8));
    if (!portrait) cue(12.90, () => f.fountain(0.5, 7.5));
    cue(13.70, () => f.chakkaram(portrait ? 0.5 : 0.36, 7));
    if (!portrait) cue(14.20, () => f.chakkaram(0.64, 6.5));
    const seq: [number, ShellKind, PaletteName, number, number][] = [
      [16.6, 'chrysanthemum', 'violet', 0.28, 0.3],
      [17.2, 'palm', 'gold', 0.72, 0.24],
      [18.0, 'crossette', 'white', 0.5, 0.22],
      [18.8, 'ring', 'teal', 0.25, 0.28],
      [19.2, 'ring', 'rose', 0.75, 0.28],
      [20.1, 'multi', 'kumkum', 0.5, 0.3],
      [20.9, 'strobe', 'white', 0.33, 0.22],
      [21.3, 'willow', 'gold', 0.68, 0.2],
    ];
    for (let i = 0; i < 16; i++) seq.push([22.4 + i * 0.22, pick(['peony', 'chrysanthemum', 'multi', 'palm', 'ring'] as ShellKind[]), pick(PAL_NAMES), rand(0.14, 0.86), rand(0.16, 0.36)]);
    seq.push([26.2, 'willow', 'gold', 0.5, 0.2], [26.3, 'willow', 'gold', 0.25, 0.26], [26.4, 'willow', 'gold', 0.75, 0.26]);
    for (const [t, kind, pal, x, y] of seq) cue(t, () => f.launch({ x, y, kind, palette: pal, whistle: Math.random() < 0.4 }));
    cue(16.8, () => setHint(true));
    // if the song can't play, the show still moves on by the clock
    cue(41.5, () => !songMarks.current.future && startFuture());
  };

  /** The song's own clock drives the beat-synced bursts and the big moments. */
  const syncToSong = (f: Fireworks) => {
    const s = song.current;
    if (!s || s.el.paused) return;
    const st = s.el.currentTime;
    const info = s.info;
    const beats = info.beats ?? [];
    const downs = info.downbeats ?? [];
    const strong = info.strong ?? [];
    const near = (arr: number[], b: number) => arr.some((x) => Math.abs(x - b) < 0.02);
    while (beatIdx.current < beats.length && beats[beatIdx.current] <= st) {
      const b = beats[beatIdx.current++];
      if (b < (info.hit ?? 0.9) - 0.05 || st - b > 0.25) continue;
      onBeat(f, near(downs, b), near(strong, b));
    }
    const m = songMarks.current;
    if (!m.future && st >= 29.2) {
      m.future = true;
      startFuture();
    }
    if (!m.drop && info.drop && st >= info.drop - 0.04) {
      m.drop = true;
      grandFinale(f);
    }
    // the song fades away over its last bars instead of stopping dead
    if (!m.fade && st >= info.duration - 3.2) {
      m.fade = true;
      s.stop(3.0);
    }
    if (!m.end && (st >= info.duration - 0.35 || s.el.ended)) {
      m.end = true;
      endShow();
    }
  };

  const onBeat = (f: Fireworks, down: boolean, strong: boolean) => {
    const ph = phaseRef.current;
    if (ph !== 'show' && ph !== 'future') return;
    const soft = ph === 'future';
    // keep the centre clear while her name (or a line of text) is on screen
    const textUp = soft || performance.now() < nameHold.current;
    const x = () => (textUp ? (Math.random() < 0.5 ? rand(0.08, 0.26) : rand(0.74, 0.92)) : rand(0.14, 0.86));
    const y = () => (textUp ? rand(0.08, 0.2) : rand(0.12, 0.36));
    if (down) f.burstAt(x(), y(), pick(['peony', 'chrysanthemum', 'ring', 'multi', 'palm', 'crossette'] as ShellKind[]), pick(PAL_NAMES), soft ? 0.5 : rand(0.75, 1.05), false);
    else if (strong && !soft) f.burstAt(x(), y(), pick(['strobe', 'ring', 'peony'] as ShellKind[]), pick(PAL_NAMES), rand(0.32, 0.5), false);
  };

  /** A real fireworks show over the water, blended under the drawn ones: half in for her name, full on the drop. */
  const realFireworks = (to: number, dur: number) => {
    const v = root.current?.querySelector<HTMLVideoElement>('.fin-real');
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    gsap.to(v, { opacity: to, duration: dur, ease: 'power1.inOut' });
  };

  /** On the song's drop: everything at once. */
  const grandFinale = (f: Fireworks) => {
    setLine(-1);
    setShowKural(false);
    realFireworks(1, 0.6);
    fx.cannons();
    vibrate([60, 40, 60, 40, 120]);
    for (let i = 0; i < 26; i++) cue(i * 0.13, () => f.burstAt(rand(0.08, 0.92), rand(0.08, 0.4), pick(KINDS.filter((k) => k !== 'heart')), pick(PAL_NAMES), rand(0.8, 1.25), i % 4 === 0));
    cue(3.6, () => [0.2, 0.5, 0.8].forEach((x) => f.launch({ x, y: 0.18, kind: 'willow', palette: 'gold', size: 1.3, whistle: false })));
    cue(4.4, () => f.fountain(0.25, 6));
    cue(4.6, () => f.fountain(0.75, 6));
  };

  const endShow = () => {
    setLine(-1);
    setShowKural(false);
    setTamil(false);
    realFireworks(0.35, 4);
    setPhase('end');
    music.play('ending', 3);
  };

  const startFuture = () => {
    songMarks.current.future = true;
    setPhase('future');
    setTamil(false);
    setHint(false);
    const f = fwRef.current!;
    for (let i = 0; i < 14; i++) cue(i * 0.85 + rand(0, 0.4), () => releaseLantern());
    const lines = content.future.lines;
    lines.forEach((_, i) => cue(1.0 + i * 3.7, () => setLine(i)));
    const kAt = 1.0 + lines.length * 3.7;
    cue(kAt, () => {
      setLine(-1);
      setShowKural(true);
    });
    // without the song (no audio), end by the clock
    cue(kAt + 9, () => {
      if (!songMarks.current.end && (!song.current || song.current.el.paused)) {
        songMarks.current.end = true;
        endShow();
      }
    });
    // a few soft, distant shells
    for (let t = 3; t < kAt + 70; t += rand(4, 6)) cue(t, () => phaseRef.current !== 'play' && phaseRef.current !== 'credits' && phaseRef.current !== 'film' && f.launch({ x: rand(0.15, 0.85), y: rand(0.15, 0.3), kind: pick(['peony', 'willow', 'ring', 'chrysanthemum'] as ShellKind[]), palette: pick(['gold', 'rose', 'white', 'teal'] as PaletteName[]), size: 0.55, whistle: false }));
  };

  // ── interaction ────────────────────────────────────────────
  const onPointerDown = (e: React.PointerEvent) => {
    audio.init();
    const f = fwRef.current;
    if (!f) return;
    const x01 = e.clientX / window.innerWidth;
    const y01 = e.clientY / window.innerHeight;
    const ph = phaseRef.current;
    if (ph === 'show') {
      f.launch({ x: x01, y: clamp(y01, 0.12, 0.6), kind: pick(KINDS), palette: pick(PAL_NAMES), size: 0.9 });
    } else if (ph === 'future' || ph === 'end') {
      releaseLantern(x01, 0);
      audio.note(pick([NOTE.G5, NOTE.B5, NOTE.D6, NOTE.E6]), 0.3);
    } else if (ph === 'play') {
      const t = toolRef.current;
      if (t === 'rocket') f.launch({ x: x01, y: clamp(y01, 0.1, 0.65), kind: pick(KINDS), palette: pick(PAL_NAMES), size: rand(0.85, 1.15), whistle: Math.random() < 0.6 });
      else if (t === 'pot') f.fountain(x01, 6);
      else if (t === 'wheel') f.chakkaram(x01, 6);
      else if (t === 'sparkler') {
        const el = e.currentTarget as HTMLElement;
        el.setPointerCapture(e.pointerId);
        f.setSparkler({ x: e.clientX, y: e.clientY });
        const move = (ev: PointerEvent) => f.setSparkler({ x: ev.clientX, y: ev.clientY });
        const up = () => {
          f.setSparkler(null);
          el.removeEventListener('pointermove', move);
          el.removeEventListener('pointerup', up);
          el.removeEventListener('pointercancel', up);
        };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
      }
      vibrate(10);
    }
  };

  // animate future lines and the end card
  useEffect(() => {
    if (line < 0) return;
    const el = root.current!.querySelector('.fin-line');
    if (!el) return;
    const tl = gsap.timeline();
    tl.fromTo(el, { opacity: 0, y: 12, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.2, ease: 'power2.out' }).to(el, { opacity: 0, y: -10, filter: 'blur(8px)', duration: 0.9, ease: 'power2.in' }, '+=1.5');
    return () => {
      tl.kill();
    };
  }, [line]);

  useEffect(() => {
    if (phase !== 'end') return;
    const items = root.current!.querySelectorAll('.fin-end > *');
    gsap.fromTo(items, { opacity: 0, y: 14, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.3, stagger: 0.35, ease: 'power2.out' });
    audio.chime();
  }, [phase]);

  useEffect(() => {
    if (!tamil) return;
    gsap.fromTo(root.current!.querySelector('.fin-tamil'), { opacity: 0, y: 10, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.6, ease: 'power2.out' });
  }, [tamil]);

  // the birthday film, if it has been rendered and uploaded with the site
  const [hasFilm, setHasFilm] = useState(false);
  useEffect(() => {
    filmAvailable().then(setHasFilm);
  }, []);
  const closeFilm = useCallback(() => {
    setPhase('end');
    music.play('ending', 2);
  }, []);

  const enterPlay = () => {
    setPhase('play');
    vibrate(15);
  };

  const replay = () => {
    clearCues();
    fwRef.current?.clearAll();
    goto('intro', { color: '#05060f', out: 0.9 });
  };

  const tools: { id: Tool; label: string; icon: ReactElement }[] = [
    { id: 'rocket', label: content.play.rocket, icon: <path d="M12 3c2 2 3 5 3 8l-3 3-3-3c0-3 1-6 3-8zM9 14l-2 4 3-1M15 14l2 4-3-1M12 17v4" /> },
    { id: 'pot', label: content.play.pooVaanam, icon: <path d="M8 21h8l-2-8h-4zM12 13c-1-3-4-5-6-6M12 13c0-3 0-6 0-9M12 13c1-3 4-5 6-6" /> },
    { id: 'wheel', label: content.play.chakkaram, icon: <><circle cx="12" cy="12" r="3" /><path d="M12 9c3-4 7-3 8 0M15 12c4 3 3 7 0 8M12 15c-3 4-7 3-8 0M9 12c-4-3-3-7 0-8" /></> },
    { id: 'sparkler', label: content.play.sparkler, icon: <path d="M4 20l9-9M15 9l-1-3M15 9l3-1M15 9l2 2M15 9l-1 3M15 9l-3-1" /> },
  ];

  return (
    <section ref={root} className={`scene finale phase-${phase}`} onPointerDown={onPointerDown}>
      <div className="fin-sky" />
      {hasVideo('fireworks-show') && (
        <video className="fin-real" src={videoSource('fireworks-show').src} muted loop playsInline preload="auto" disablePictureInPicture aria-hidden="true" style={{ objectPosition: videoSource('fireworks-show').position }} />
      )}
      <canvas ref={skyRef} className="fin-canvas" />
      <canvas ref={skylineRef} className="fin-canvas fin-skyline" />
      <canvas ref={groundRef} className="fin-canvas" />

      {tamil && (
        <p className="fin-tamil tamil" lang="ta">
          {content.finale.tamil}
        </p>
      )}
      {hint && phase === 'show' && <p className="fin-hint quiet">{content.finale.tapHint}</p>}

      {phase === 'future' && showKural && (
        <div className="fin-kural">
          <KuralCard kural={kuralFuture} variant="inline" delay={200} />
        </div>
      )}
      {phase === 'credits' && <Credits onDone={() => setPhase('end')} />}
      {phase === 'film' && <FilmOverlay onClose={closeFilm} />}
      {phase === 'future' && line >= 0 && (
        <p key={line} className="fin-line">
          {content.future.lines[line]}
        </p>
      )}

      {phase === 'end' && (
        <div className="fin-end" onPointerDown={(e) => e.stopPropagation()}>
          <div className="fin-photo">
            <Polaroid photoId={endingPhoto.id} note={endingPhoto.note} width={Math.min(170, window.innerWidth * 0.42)} tilt={-4} eager />
          </div>
          <h2 className="display fin-final">{content.future.final}</h2>
          <p className="fin-bless tamil" lang="ta">
            {content.future.blessing}
          </p>
          <div className="fin-actions">
            {hasFilm && (
              <button className="btn btn-solid fin-film-btn" onClick={() => setPhase('film')}>
                {content.film.open}
              </button>
            )}
            <button className={`btn ${hasFilm ? 'btn-plain' : 'btn-solid'}`} onClick={enterPlay}>
              {content.future.play}
            </button>
            <button className="btn btn-plain" onClick={replay}>
              {content.future.replay}
            </button>
            <button className="btn btn-plain" onClick={() => setPhase('credits')}>
              {content.credits.open}
            </button>
          </div>
          <p className="quiet fin-lantern-hint">{content.future.lanternHint}</p>
        </div>
      )}

      {phase === 'play' && (
        <div className="fin-tools" onPointerDown={(e) => e.stopPropagation()}>
          <p className="quiet fin-tools-hint">{content.play.hint}</p>
          <div className="fin-toolbar" role="radiogroup" aria-label="Crackers">
            {tools.map((t) => (
              <button key={t.id} role="radio" aria-checked={tool === t.id} className={`fin-tool ${tool === t.id ? 'is-on' : ''}`} onClick={() => setTool(t.id)}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {t.icon}
                </svg>
                <span>{t.label}</span>
              </button>
            ))}
          </div>
          <button className="btn btn-plain fin-done" onClick={() => setPhase('end')}>
            {content.play.done}
          </button>
        </div>
      )}
    </section>
  );
}
