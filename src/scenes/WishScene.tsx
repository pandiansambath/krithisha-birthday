import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { BlowDetector } from '../audio/mic';
import { config } from '../config';
import { content } from '../content';
import { cakeFramePhoto, photo } from '../data/story';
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
  const mic = useRef<BlowDetector | null>(null);
  const hold = useRef({ on: false, level: 0 });
  const [stage, setStage] = useState<'intro' | 'ready' | 'out'>('intro');
  const [micState, setMicState] = useState<'idle' | 'asking' | 'on' | 'denied'>('idle');
  const [level, setLevel] = useState(0);
  const root = useRef<HTMLElement>(null);
  const bokehRef = useRef<HTMLCanvasElement>(null);
  const resizeRef = useRef<() => void>(() => {});

  useEffect(() => {
    resizeRef.current();
  }, [stage, micState]);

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
      mic.current?.stop();
      music.duck(false);
      music.stop(1.2);
      // a moment in the dark with the wish kural, then the sky lights up
      setTimeout(() => next({ color: '#000000', out: 0.6, in: 0.4 }), 6200);
    };
    let acc = 0;
    let uiAcc = 0;
    let wall = performance.now();
    const stop = rafLoop((dt) => {
      const nowMs = performance.now();
      const realDt = (nowMs - wall) / 1000;
      wall = nowMs;
      const h = hold.current;
      h.level += ((h.on ? 0.95 : 0) - h.level) * Math.min(1, dt * (h.on ? 7 : 4));
      const m = mic.current ? mic.current.read() : 0;
      const lv = Math.max(h.level, m);
      w.setBlow(lv);
      w.update(dt, realDt);
      w.render();
      acc += dt;
      if (acc > 0.12) {
        acc = 0;
        // the whoosh is for the hold button only: from the speaker it would feed back into the mic
        audio.breath(h.level);
      }
      uiAcc += dt;
      if (uiAcc > 0.08) {
        uiAcc = 0;
        setLevel(lv);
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
      mic.current?.stop();
      music.duck(false);
      w.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startMic = async () => {
    audio.init();
    setMicState('asking');
    const d = new BlowDetector();
    const ok = await d.start();
    if (ok) {
      mic.current = d;
      // the room goes quiet for the wish: the music drops almost to silence while we listen, so the speaker
      // can't put the candles out by itself (it comes back when they're out)
      music.duck(true, 0.035);
      if (flags.test) (window as unknown as { __mic: BlowDetector }).__mic = d;
      setMicState('on');
    } else setMicState('denied');
  };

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
    <section ref={root} className={`scene wish stage-${stage}`} onPointerDown={(e) => stage === 'ready' && world.current?.tap(e.clientX, e.clientY)}>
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
        {micState === 'on' ? (
          <p className="wish-listening">
            <span className="wish-meter" style={{ '--lv': level } as React.CSSProperties} />
            {content.wish.listening}
          </p>
        ) : micState === 'denied' ? (
          <p className="quiet wish-nomic">{content.wish.noMic}</p>
        ) : (
          BlowDetector.supported() && (
            <button className="btn btn-solid" onClick={startMic} disabled={micState === 'asking'}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
              </svg>
              {content.wish.mic}
            </button>
          )
        )}
        <button className="btn wish-hold" onPointerDown={holdOn} onPointerUp={holdOff} onPointerCancel={holdOff} onPointerLeave={holdOff} onContextMenu={(e) => e.preventDefault()}>
          {content.wish.hold}
        </button>
      </div>
    </section>
  );
}
