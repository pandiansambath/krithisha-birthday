import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { config } from '../config';
import { content } from '../content';
import { fx } from '../fx/confetti';
import { BalloonWorld } from '../three/balloons';
import { webglAvailable } from '../three/common';
import { flags, pixelRatio, rafLoop, reducedMotion, vibrate } from '../lib/util';
import { fontReady, FONTS } from '../lib/fonts';
import './balloons.css';

const NAME = config.name.toUpperCase();

/** A line that rises in word by word, with a slow gold shimmer running through it. */
function RiseLine({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const words = ref.current?.querySelectorAll('.rl-w');
    if (!words?.length || reducedMotion) return;
    gsap.fromTo(words, { opacity: 0, y: 18, rotateX: -70 }, { opacity: 1, y: 0, rotateX: 0, duration: 0.8, ease: 'back.out(1.8)', stagger: 0.07, clearProps: 'transform' });
  }, [text]);
  return (
    <p ref={ref} className={`rise-line ${className ?? ''}`}>
      {text.split(' ').map((w, i) => (
        <span key={i} className="rl-w">
          {w}{' '}
        </span>
      ))}
    </p>
  );
}

/** "Happy Birthday" written on in gold script, as if by a pen, then shimmering. */
function WrittenScript({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion) return;
    gsap.fromTo(el, { clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0% 0 0)', duration: 2.2, ease: 'power1.inOut', clearProps: 'clipPath' });
    gsap.fromTo(el, { y: 10 }, { y: 0, duration: 2.2, ease: 'power2.out', clearProps: 'transform' });
  }, []);
  return (
    <h1 ref={ref} className="balloon-hb">
      {text}
    </h1>
  );
}

export default function BalloonScene({ next }: SceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<BalloonWorld | null>(null);
  const root = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(0);
  const [spelled, setSpelled] = useState(false);

  useEffect(() => {
    music.play('party', 2.5);
    if (!webglAvailable()) {
      setShown(NAME.length);
      setSpelled(true);
      return;
    }
    const canvas = canvasRef.current!;
    let world: BalloonWorld | null = null;
    let stop = () => {};
    let alive = true;
    const resize = () => world?.resize(window.innerWidth, window.innerHeight);
    // the foil letters are cut from the real typeface: wait for it
    fontReady(`800 100px ${FONTS.sans}`, NAME).then(() => {
      if (!alive) return;
      world = new BalloonWorld(canvas, Math.min(pixelRatio(), 2));
      worldRef.current = world;
      resize();
      world.spellName(NAME);
      world.populate();
      if (flags.test) world.warmup(9);
      if (flags.test) (window as unknown as { __world: BalloonWorld }).__world = world;
      world.onPop = (p) => {
        const pan = (p.x / window.innerWidth) * 2 - 1;
        audio.pop(pan, 1);
        vibrate(18);
        fx.burst(p.x, p.y, 36, 460);
      };
      world.onLetter = (n) => {
        setShown(n);
        const at = world!.letterScreen(n - 1);
        window.setTimeout(() => {
          fx.glint(at.x, at.y, 16, '#FFE7A8', 140);
          audio.sparkle();
        }, 1000);
      };
      world.onSpelled = () => {
        setSpelled(true);
        world?.celebrate();
        audio.chime();
        fx.cannons();
        vibrate([40, 30, 80]);
      };
      window.addEventListener('resize', resize);
      stop = rafLoop((dt) => {
        world!.update(dt);
        world!.render();
      });
    });
    gsap.fromTo(root.current!.querySelector('.balloon-top'), { opacity: 0 }, { opacity: 1, duration: 1.0, delay: 0.8 });
    return () => {
      alive = false;
      stop();
      window.removeEventListener('resize', resize);
      world?.dispose();
      worldRef.current = null;
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    audio.init();
    if ((e.target as HTMLElement).closest('button')) return;
    worldRef.current?.tap(e.clientX, e.clientY);
  };

  return (
    <section ref={root} className={`scene balloons${spelled ? ' is-spelled' : ''}`} onPointerDown={onPointerDown}>
      <canvas ref={canvasRef} className="balloon-canvas" />
      <div className="balloon-shade" />
      {!webglAvailable() && <p className="balloon-name-flat">{config.name}</p>}
      <div className="balloon-top">{!spelled && <RiseLine key={shown ? 'keep' : 'pop'} text={shown ? content.balloons.keep : content.balloons.instruction} className="lede" />}</div>
      {spelled ? (
        <div className="balloon-end">
          <WrittenScript text={content.balloons.happy} />
          <RiseLine text={content.balloons.done} className="balloon-sub" />
          <button className="btn btn-solid balloon-next" onClick={() => next({ color: '#120a1c', out: 0.9, in: 1.2 })}>
            {content.balloons.next}
          </button>
        </div>
      ) : (
        <div className="balloon-dots" aria-label={content.balloons.found(shown, NAME.length)}>
          {[...NAME].map((ch, i) => (
            <span key={i} className={i < shown ? 'on' : ''}>
              {i < shown ? ch : ''}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
