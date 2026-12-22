import { useEffect, useRef, useState } from 'react';
import { usePending } from '../lib/progress';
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
import { letterPhotos, photo } from '../data/story';
import { hasVideo, videoSource } from '../data/videos';
import { Polaroid } from '../components/Polaroid';
import { PHOTO_TIER } from '../lib/assets';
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

interface Drop {
  key: number;
  /** which letter (and photo) */
  index: number;
  x: number;
  y: number;
}

/** The photo freed from a letter: it develops in the middle of the sky, then settles into its letter's slot. */
function DropCard({ drop, onLanded }: { drop: Drop; onLanded: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const big = Math.min(240, window.innerWidth * 0.6);
  const m = letterPhotos[drop.index];
  useEffect(() => {
    const el = ref.current!;
    const dev = el.querySelector('.polaroid-develop') as HTMLElement | null;
    const img = el.querySelector('img') as HTMLElement | null;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const slot = document.querySelector<HTMLElement>(`.bl-slot[data-slot="${drop.index}"] .bl-thumb`)?.getBoundingClientRect();
    const tx = slot ? slot.left + slot.width / 2 : W / 2;
    const ty = slot ? slot.top + slot.height / 2 : H - 60;
    const tw = slot ? slot.width : 56;
    const tl = gsap.timeline({ onComplete: onLanded });
    gsap.set(el, { x: drop.x, y: drop.y, xPercent: -50, yPercent: -50, scale: 0.15, rotation: gsap.utils.random(-30, 30), opacity: 1 });
    if (img) gsap.set(img, { filter: 'saturate(0.1) brightness(1.5) contrast(0.55) sepia(0.4)' });
    tl.to(el, { x: W / 2, y: H * 0.44, scale: 1, rotation: gsap.utils.random(-5, 5), duration: 0.9, ease: 'back.out(1.4)' });
    if (dev) tl.to(dev, { opacity: 0, duration: 2.2, ease: 'power1.inOut' }, 0.15);
    if (img) tl.to(img, { filter: 'saturate(1) brightness(1) contrast(1) sepia(0)', duration: 2.4, ease: 'power1.inOut' }, 0.15);
    tl.add(() => audio.sparkle(), 0.8)
      .to(el, { x: tx, y: ty, scale: tw / big, rotation: 0, duration: 0.85, ease: 'power2.inOut' }, 2.7)
      .add(() => audio.paper((tx / W) * 2 - 1), 3.45);
    return () => {
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} className="drop">
      <Polaroid photoId={m.id} note={m.note} width={big} eager>
        <div className="polaroid-develop" />
        <span className="bl-badge">{NAME[drop.index]}</span>
      </Polaroid>
    </div>
  );
}

export default function BalloonScene({ next }: SceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<BalloonWorld | null>(null);
  const root = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(0);
  const [spelled, setSpelled] = useState(false);
  const [drops, setDrops] = useState<Drop[]>([]);
  const [filled, setFilled] = useState<boolean[]>(() => [...NAME].map(() => false));
  usePending(spelled ? null : content.ask.balloons(NAME.length - filled.filter(Boolean).length));
  const landedN = filled.filter(Boolean).length;

  useEffect(() => {
    // the balloons' song starts once the sky is built and drawn, not while it builds (heavy work under a playing song
    // can make it crackle on a first visit)
    if (!webglAvailable()) {
      music.play('party', 2.5);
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
      // the branches-and-sky clip plays behind (BackdropLayer); the balloons' reflections are made from its poster
      const sky = hasVideo('sky-branches') ? videoSource('sky-branches').poster : undefined;
      world = new BalloonWorld(canvas, Math.min(pixelRatio(), 2), { skyImage: sky });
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
      // a letter bursts: a big pop, gold confetti, and its photo comes out
      world.onLetterPop = (i, x, y) => {
        const pan = (x / window.innerWidth) * 2 - 1;
        audio.pop(pan, 1.15);
        vibrate([15, 30, 25]);
        fx.burst(x, y, 90, 680);
        fx.glint(x, y, 14, '#FFE7A8', 120);
        setShown((n) => n + 1);
        setDrops((d) => [...d, { key: Date.now() + i, index: i, x, y }]);
      };
      window.addEventListener('resize', resize);
      let first = true;
      stop = rafLoop((dt) => {
        world!.update(dt);
        world!.render();
        if (first) {
          first = false;
          requestAnimationFrame(() => alive && music.play('party', 2.5));
        }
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

  // all nine photos are home: the sky celebrates
  const doneRef = useRef(false);
  useEffect(() => {
    if (landedN < NAME.length || doneRef.current) return;
    doneRef.current = true;
    const t = window.setTimeout(() => {
      setSpelled(true);
      worldRef.current?.celebrate();
      audio.chime();
      fx.cannons();
      vibrate([40, 30, 80]);
    }, 500);
    return () => window.clearTimeout(t);
  }, [landedN]);

  // no 3D: the photos come out one by one on their own
  useEffect(() => {
    if (webglAvailable()) return;
    const ts = [...NAME].map((_, i) => window.setTimeout(() => setDrops((d) => [...d, { key: i, index: i, x: window.innerWidth / 2, y: window.innerHeight }]), 900 + i * 1300));
    return () => ts.forEach((t) => window.clearTimeout(t));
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
      ) : null}
      {/* her name, one photo per letter: each slot fills as its balloon is popped */}
      <div className="bl-tray" aria-label={content.balloons.found(landedN, NAME.length)}>
        {[...NAME].map((ch, i) => (
          <div key={i} className={`bl-slot${filled[i] ? ' is-filled' : ''}`} data-slot={i}>
            <div className="bl-thumb">{filled[i] && <img src={photo(letterPhotos[i].id)[PHOTO_TIER === 'sm' ? 'sm' : 'md']} alt={letterPhotos[i].note} draggable={false} />}</div>
            <span className="bl-letter">{ch}</span>
          </div>
        ))}
      </div>
      {drops.map((d) => (
        <DropCard
          key={d.key}
          drop={d}
          onLanded={() => {
            setFilled((f) => f.map((v, k) => (k === d.index ? true : v)));
            setDrops((all) => all.filter((x) => x.key !== d.key));
          }}
        />
      ))}
    </section>
  );
}
