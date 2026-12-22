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
import { afterCurtain } from '../lib/curtain';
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

  // The cake room's own song (Senthuri Nee). Nothing plays while the room is still loading (Ravi, 22 Dec): the
  // letter's song fades out as the flame appears, and while the room builds in that silence, this song and the
  // finale's are decoded (heavy work, so never under a playing song). The song starts the moment the room is
  // revealed, fully loaded, and loops until the candles are out; every pass fades in and out (baked into the file).
  const [roomReady, setRoomReady] = useState(false);
  useEffect(() => {
    music.stop(1.0);
    music.prepare('cake-song');
    music.prepare('gira-gira');
  }, []);
  // the title rises in with the revealed room, then the button appears
  useEffect(() => {
    if (!roomReady) return;
    const tl = gsap.timeline({ delay: 0.6 });
    tl.fromTo(root.current!.querySelectorAll('.wish-top > *'), { opacity: 0, y: 10, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4, stagger: 0.5 }).add(() => setStage('ready'), '+=1.6');
    return () => {
      tl.kill();
    };
  }, [roomReady]);
  useEffect(() => {
    if (!roomReady) return;
    const song = music.song('cake-song', 0.9);
    if (!song) return;
    song.el.loop = true;
    song.start(2.5);
    // leaving any other way (the arrows at the top): fade it out (the candles going out fade it in onAllOut)
    return () => song.stop(1.2);
  }, [roomReady]);

  // The room (the cake and 95 albums) is heavy to build: a phone works on it for a second or two. It's built once the
  // page-turn curtain has lifted (src/lib/curtain.ts); until then, and while it builds and its album photos load, a
  // single candle flame glows in the dark (.wish-ember, pure CSS, so it keeps flickering however busy the phone is).
  // Then the room fades in round it, finished, and its song begins.
  useEffect(() => {
    if (!webglAvailable()) {
      next();
      return;
    }
    let undo = () => {};
    const cancel = afterCurtain(() => {
      undo = buildRoom();
    });
    return () => {
      cancel();
      undo();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buildRoom = () => {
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
      // the finale's song is next: decode it in this quiet, dark moment (nothing playing), so the fireworks start on
      // time and no playing song can blip while it decodes (the finale decodes it itself if this page is skipped)
      window.setTimeout(() => music.prepare('gira-gira'), 1400);
      // a moment in the dark with the wish kural, then the sky lights up
      setTimeout(() => next({ color: '#000000', out: 0.6, in: 0.4 }), 6200);
    };
    let acc = 0;
    let wall = performance.now();
    let first = true;
    const stop = rafLoop((dt) => {
      const nowMs = performance.now();
      const realDt = (nowMs - wall) / 1000;
      wall = nowMs;
      const h = hold.current;
      h.level += ((h.on ? 0.95 : 0) - h.level) * Math.min(1, dt * (h.on ? 7 : 4));
      w.setBlow(h.level);
      w.update(dt, realDt);
      w.render();
      if (first) {
        // the first frame is drawn (the slow one). Wait for the albums' real photos too (their upload is the other
        // heavy moment), then fade the room in round the flame. A slow phone waits at most 8 s.
        first = false;
        Promise.race([w.photosLoaded, new Promise<void>((r) => window.setTimeout(r, 8000))]).then(() => {
          if (world.current !== w) return;
          // two frames: the one that uploads the photos, then one more, before anything starts
          requestAnimationFrame(() => requestAnimationFrame(() => world.current === w && setRoomReady(true)));
        });
      }
      acc += dt;
      if (acc > 0.12) {
        acc = 0;
        // the breath you hear while the button is held
        audio.breath(h.level);
      }
    });
    if (flags.test) (window as unknown as { __cake: CakeWorld }).__cake = w;
    return () => {
      stop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('resize', onBokehResize);
      bokeh.stop();
      w.dispose();
      world.current = null;
    };
  };

  // drag anywhere to swing the view round the room; a tap blows out the flame under it, or opens the photo under it
  const [viewing, setViewing] = useState<string | null>(null);
  // a phone sends "click" just after the finger lifts, and by then the photo has opened under it: that click must not
  // count as "tap outside to close". The photo closes only on a tap that began on the open photo.
  const downOnPhoto = useRef(false);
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
      downOnPhoto.current = false;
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
    <section ref={root} className={`scene wish stage-${stage}${roomReady ? ' room-ready' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
      <div className="wish-ember" aria-hidden="true">
        <div className="wish-ember-in">
          <span className="wish-ember-glow" />
          <span className="wish-ember-flame" />
        </div>
      </div>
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
        <div
          className="wish-photo"
          role="dialog"
          aria-modal="true"
          aria-label={noteFor(viewing) || 'Photo'}
          onPointerDown={(e) => {
            e.stopPropagation();
            downOnPhoto.current = true;
          }}
          onClick={() => downOnPhoto.current && setViewing(null)}
        >
          <figure className="wish-photo-card">
            <img src={photo(viewing)[PHOTO_TIER]} alt={noteFor(viewing)} draggable={false} />
            {noteFor(viewing) && <figcaption>{noteFor(viewing)}</figcaption>}
          </figure>
          <button
            className="icon-btn wish-photo-close"
            aria-label={content.wish.closePhoto}
            onClick={(e) => {
              e.stopPropagation();
              // (a keyboard press has no pointer before it: detail is 0)
              if (downOnPhoto.current || e.detail === 0) setViewing(null);
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
