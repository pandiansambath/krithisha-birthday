import { useEffect, useRef, useState } from 'react';
import { usePending } from '../lib/progress';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { config } from '../config';
import { content } from '../content';
import { cakeFramePhoto, chapters, photo } from '../data/story';
import { PHOTO_TIER } from '../lib/assets';
import { CakeWorld } from '../three/cake';
import { Bokeh } from '../fx/bokeh';
import { KuralCard } from '../components/KuralCard';
import { kuralWish } from '../data/kurals';
import { webglAvailable } from '../three/common';
import { flags, pixelRatio, rafLoop, vibrate } from '../lib/util';
import './wish.css';

export default function WishScene({ next }: SceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const world = useRef<CakeWorld | null>(null);
  const hold = useRef({ on: false, level: 0 });
  const [stage, setStage] = useState<'intro' | 'ready' | 'out'>('intro');
  usePending(stage === 'out' ? null : content.ask.wish);
  const root = useRef<HTMLElement>(null);
  const bokehRef = useRef<HTMLCanvasElement>(null);
  const resizeRef = useRef<() => void>(() => {});

  useEffect(() => {
    resizeRef.current();
  }, [stage]);

  // the finale's song is next: decode it now (if the letter didn't already), so the fireworks start on time
  useEffect(() => {
    music.prepare('gira-gira');
  }, []);

  // everyone sings before she blows: Happy Birthday on piano, then a soft music box while she wishes
  useEffect(() => {
    if (stage !== 'ready') return;
    music.stop(0.8);
    const len = music.happyBirthday(0.6);
    const t = window.setTimeout(() => music.play('night', 3), (len + 0.8) * 1000);
    return () => clearTimeout(t);
  }, [stage]);

  useEffect(() => {
    music.stop(1.5);
    if (!webglAvailable()) {
      next();
      return;
    }
    const w = new CakeWorld(canvasRef.current!, Math.min(pixelRatio(), 2), config.candles, photo(cakeFramePhoto).src, content.finale.name);
    world.current = w;
    const bokeh = new Bokeh(bokehRef.current!, { count: 26, band: [0, 0.62], intensity: 0.75, drift: 0.4, palette: ['#ffc27a', '#ffad66', '#ffd9a0', '#ff9a8a', '#fff0c8'] });
    bokeh.start();
    const onBokehResize = () => bokeh.resize();
    window.addEventListener('resize', onBokehResize);
    const resize = () => {
      const r = root.current!;
      const top = r.querySelector('.wish-top')!.getBoundingClientRect().bottom;
      const ctr = r.querySelector('.wish-controls')!.getBoundingClientRect().top;
      w.resize(window.innerWidth, window.innerHeight, { top: top + 12, bottom: ctr - 10 });
    };
    resizeRef.current = resize;
    resize();
    window.addEventListener('resize', resize);
    w.onCandleOut = (_left, x) => {
      audio.candleOut(x);
      vibrate(12);
    };
    w.onAllOut = () => {
      setStage('out');
      music.stop(1.2);
      // a moment in the dark with the wish kural, then the sky lights up
      setTimeout(() => next({ color: '#000000', out: 0.6, in: 0.4 }), 6200);
    };
    let acc = 0;
    let wall = performance.now();
    const stop = rafLoop((dt) => {
      const nowMs = performance.now();
      const realDt = (nowMs - wall) / 1000;
      wall = nowMs;
      const h = hold.current;
      h.level += ((h.on ? 0.95 : 0) - h.level) * Math.min(1, dt * (h.on ? 7 : 4));
      w.setBlow(h.level);
      w.update(dt, realDt);
      w.render();
      acc += dt;
      if (acc > 0.12) {
        acc = 0;
        // the breath you hear while the button is held
        audio.breath(h.level);
      }
    });
    if (flags.test) (window as unknown as { __cake: CakeWorld }).__cake = w;
    const tl = gsap.timeline({ delay: 0.8 });
    tl.fromTo(root.current!.querySelectorAll('.wish-top > *'), { opacity: 0, y: 10, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4, stagger: 0.5 }).add(() => setStage('ready'), '+=1.6');
    return () => {
      stop();
      tl.kill();
      window.removeEventListener('resize', resize);
      window.removeEventListener('resize', onBokehResize);
      bokeh.stop();
      w.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // drag anywhere to swing the view round the room; a tap blows out the flame under it, or opens the photo under it
  const [viewing, setViewing] = useState<string | null>(null);
  const drag = useRef<{ id: number; x0: number; y0: number; last: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (viewing || !world.current || drag.current) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, last: e.clientX, moved: false };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* the moves still arrive while the finger stays on the page */
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const w = world.current;
    if (!d || d.id !== e.pointerId || !w) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) {
      d.moved = true;
      w.dragStart();
    }
    if (d.moved) {
      w.dragBy(e.clientX - d.last);
      d.last = e.clientX;
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    const w = world.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!w) return;
    if (d.moved) {
      w.dragEnd();
      return;
    }
    if (stage === 'ready' && w.tap(e.clientX, e.clientY)) return;
    const id = w.pickPhoto(e.clientX, e.clientY);
    if (id) {
      audio.paper(0);
      setViewing(id);
    }
  };
  const onCancel = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.moved) world.current?.dragEnd();
  };
  useEffect(() => {
    if (!viewing) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setViewing(null);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [viewing]);
  const noteFor = (id: string) => chapters.flatMap((c) => c.photos).find((p) => p.id === id)?.note ?? '';

  const holdOn = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    audio.init();
    hold.current.on = true;
    vibrate(10);
  };
  const holdOff = () => {
    hold.current.on = false;
  };

  return (
    <section ref={root} className={`scene wish stage-${stage}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
      <canvas ref={bokehRef} className="wish-bokeh" aria-hidden="true" />
      <canvas ref={canvasRef} className="wish-canvas" />
      <div className="wish-vignette" />
      <div className="wish-top">
        <h2 className="display">{content.wish.title}</h2>
        <p className="lede">{content.wish.sub}</p>
      </div>
      {stage === 'out' && (
        <div className="wish-kural">
          <KuralCard kural={kuralWish} variant="inline" delay={1600} />
        </div>
      )}
      <div className="wish-controls" onPointerDown={(e) => e.stopPropagation()}>
        <button className="btn btn-solid wish-hold" onPointerDown={holdOn} onPointerUp={holdOff} onPointerCancel={holdOff} onPointerLeave={holdOff} onContextMenu={(e) => e.preventDefault()}>
          {content.wish.hold}
        </button>
        <p className="wish-hint">{content.wish.explore}</p>
      </div>
      {viewing && (
        <div className="wish-photo" role="dialog" aria-modal="true" aria-label={noteFor(viewing) || 'Photo'} onPointerDown={(e) => e.stopPropagation()} onClick={() => setViewing(null)}>
          <figure className="wish-photo-card">
            <img src={photo(viewing)[PHOTO_TIER]} alt={noteFor(viewing)} draggable={false} />
            {noteFor(viewing) && <figcaption>{noteFor(viewing)}</figcaption>}
          </figure>
          <button className="icon-btn wish-photo-close" aria-label={content.wish.closePhoto} onClick={() => setViewing(null)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
