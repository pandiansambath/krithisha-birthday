import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { content } from '../content';
import { balloonMemories, photo } from '../data/story';
import { hasVideo, videoSource } from '../data/videos';
import { fx } from '../fx/confetti';
import { BalloonWorld } from '../three/balloons';
import { webglAvailable } from '../three/common';
import { flags, pixelRatio, rafLoop, vibrate } from '../lib/util';
import { Polaroid } from '../components/Polaroid';
import './balloons.css';

interface Drop {
  key: number;
  /** which memory photo */
  index: number;
  /** position in the tray, in the order they were found */
  slot: number;
  x: number;
  y: number;
}

const TOTAL = balloonMemories.length;

function trayPos(i: number) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const slot = Math.min(58, (W - 40) / TOTAL);
  const x = W / 2 + (i - (TOTAL - 1) / 2) * slot;
  return { x, y: H - Math.max(56, H * 0.075), rot: (i % 2 ? 1 : -1) * (5 + (i % 3) * 3) };
}

function DropCard({ drop, onLanded }: { drop: Drop; onLanded: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const big = Math.min(250, window.innerWidth * 0.62);
  const m = balloonMemories[drop.index];
  useEffect(() => {
    const el = ref.current!;
    const dev = el.querySelector('.polaroid-develop') as HTMLElement;
    const img = el.querySelector('img') as HTMLElement;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const tray = trayPos(drop.slot);
    const tl = gsap.timeline({ onComplete: onLanded });
    gsap.set(el, { x: drop.x, y: drop.y, xPercent: -50, yPercent: -50, scale: 0.2, rotation: gsap.utils.random(-30, 30), opacity: 1 });
    gsap.set(img, { filter: 'saturate(0.1) brightness(1.5) contrast(0.55) sepia(0.4)' });
    tl.to(el, { x: W / 2, y: H * 0.45, scale: 1, rotation: gsap.utils.random(-5, 5), duration: 1.0, ease: 'power3.out' })
      .to(dev, { opacity: 0, duration: 2.6, ease: 'power1.inOut' }, 0.2)
      .to(img, { filter: 'saturate(1) brightness(1) contrast(1) sepia(0)', duration: 2.8, ease: 'power1.inOut' }, 0.2)
      .add(() => audio.sparkle(), 0.9)
      .to(el, { x: tray.x, y: tray.y, scale: 64 / big, rotation: tray.rot, duration: 0.9, ease: 'power2.inOut' }, 3.0)
      .add(() => audio.paper((tray.x / W) * 2 - 1), 3.7);
    return () => {
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} className="drop">
      <Polaroid photoId={m.id} note={m.note} width={big} eager>
        <div className="polaroid-develop" />
      </Polaroid>
    </div>
  );
}

export default function BalloonScene({ next }: SceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<BalloonWorld | null>(null);
  const [drops, setDrops] = useState<Drop[]>([]);
  const [landed, setLanded] = useState(0);
  const found = useRef(0);
  const [done, setDone] = useState(false);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    music.play('party', 2.5);
    if (!webglAvailable()) {
      // no 3D: reveal the memories one by one instead
      balloonMemories.forEach((_, i) =>
        setTimeout(() => {
          found.current++;
          setDrops((d) => [...d, { key: i, index: i, slot: i, x: window.innerWidth / 2, y: window.innerHeight }]);
        }, 900 + i * 1400),
      );
      return;
    }
    const canvas = canvasRef.current!;
    // the real sky by the sea plays behind (BackdropLayer); the balloons' reflections are made from it
    const sky = hasVideo('balloon-sky') ? videoSource('balloon-sky').poster : undefined;
    const world = new BalloonWorld(canvas, Math.min(pixelRatio(), 2), { skyImage: sky });
    worldRef.current = world;
    const resize = () => world.resize(window.innerWidth, window.innerHeight);
    resize();
    world.setMemories(
      balloonMemories.map((m) => {
        const ph = photo(m.id);
        return { url: ph.sm, w: ph.w, h: ph.h };
      }),
    );
    world.populate();
    if (flags.test) world.warmup(11);
    if (flags.test) (window as unknown as { __world: BalloonWorld }).__world = world;
    world.onPop = (p) => {
      const pan = (p.x / window.innerWidth) * 2 - 1;
      const memory = p.memoryIndex !== null;
      audio.pop(pan, memory ? 1.1 : 1);
      vibrate(memory ? [15, 30, 25] : 18);
      // only the clear balloons were filled with confetti
      if (memory) fx.burst(p.x, p.y, 80, 640);
      if (memory && found.current < TOTAL) {
        const slot = found.current++;
        setDrops((d) => [...d, { key: Date.now() + slot, index: p.memoryIndex!, slot, x: p.x, y: p.y }]);
      }
    };
    window.addEventListener('resize', resize);
    const stop = rafLoop((dt) => {
      world.update(dt);
      world.render();
    });
    gsap.fromTo(root.current!.querySelector('.balloon-top'), { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 1.2, delay: 1.2 });
    return () => {
      stop();
      window.removeEventListener('resize', resize);
      world.dispose();
      worldRef.current = null;
    };
  }, []);

  const doneRef = useRef(false);
  useEffect(() => {
    if (landed < TOTAL || doneRef.current) return;
    doneRef.current = true;
    setDone(true);
    audio.chime();
    fx.glint(window.innerWidth / 2, window.innerHeight * 0.4, 24);
    const t1 = setTimeout(() => worldRef.current?.release(), 1400);
    const t2 = setTimeout(() => next({ color: '#120a1c', out: 0.9, in: 1.2 }), 3600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [landed, next]);

  const onPointerDown = (e: React.PointerEvent) => {
    audio.init();
    worldRef.current?.tap(e.clientX, e.clientY);
  };

  return (
    <section ref={root} className={`scene balloons${hasVideo('balloon-sky') ? ' has-sky' : ''}`} onPointerDown={onPointerDown}>
      {!hasVideo('balloon-sky') && <div className="balloon-sky" />}
      <canvas ref={canvasRef} className="balloon-canvas" />
      <div className="balloon-shade" />
      <div className="balloon-top">
        <p className="lede">{done ? content.balloons.done : content.balloons.instruction}</p>
      </div>
      <p className="balloon-count hand" aria-live="polite">
        {content.balloons.found(landed, TOTAL)}
      </p>
      {drops.map((d) => (
        <DropCard key={d.key} drop={d} onLanded={() => setLanded((n) => n + 1)} />
      ))}
    </section>
  );
}
