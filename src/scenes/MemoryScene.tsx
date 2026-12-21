import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { content } from '../content';
import { chapters, chapterBg, photo } from '../data/story';
import { backgrounds } from '../data/backgrounds';
import { chapterKurals } from '../data/kurals';
import { KuralCard } from '../components/KuralCard';
import { ChapterExtras } from '../components/ChapterExtras';
import { clamp, hashRand, preloadImage, vibrate } from '../lib/util';
import { Polaroid } from '../components/Polaroid';
import './memories.css';

const STACK = [
  { x: 0, y: 0, r: 0, s: 1, b: 1 },
  { x: 16, y: -10, r: 5, s: 0.965, b: 0.9 },
  { x: -18, y: -16, r: -6, s: 0.935, b: 0.82 },
  { x: 12, y: -22, r: 8, s: 0.905, b: 0.75 },
];

interface BgLayer {
  src: string;
  stock: boolean;
}
/** a chapter's backdrop: a matching real photograph, or the chapter's own photo, heavily blurred */
const bgFor = (i: number): BgLayer => {
  const id = chapterBg[chapters[i].id];
  return id ? { src: backgrounds[id].src, stock: true } : { src: photo(chapters[i].photos[0].id).sm, stock: false };
};
let burnFlip = 0;

function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const r = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);
  return vp;
}

export default function MemoryScene({ next }: SceneProps) {
  const [ci, setCi] = useState(0);
  const [top, setTop] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [bgs, setBgs] = useState<[BgLayer, BgLayer | null]>([bgFor(0), null]);
  const burnRef = useRef<HTMLDivElement>(null);
  const [bgFront, setBgFront] = useState(0);
  const stackRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const flipTimer = useRef(0);
  const vp = useViewport();
  const ch = chapters[ci];
  const n = ch.photos.length;
  const wide = vp.w >= 820;

  // size the polaroid so the whole stack fits
  // on phones, leave room under the photos for the chapter's kural card
  const stackH = wide ? vp.h * 0.74 : vp.h * (chapterKurals[ch.id] ? 0.42 : 0.5);
  const coverAspect = clamp(photo(ch.photos[0].id).w / photo(ch.photos[0].id).h, 0.68, 1.3);
  const maxW = wide ? 430 : Math.min(vp.w * 0.74, 380);
  const W = Math.round(Math.min(maxW, stackH / (0.89 / coverAspect + 0.255)));

  // ── chapter change ─────────────────────────────────────────
  const dealIn = useCallback(() => {
    const cards = stackRef.current?.querySelectorAll('.mem-card-inner');
    if (!cards) return;
    gsap.fromTo(
      cards,
      { x: (i: number) => window.innerWidth * 0.9 + i * 30, rotation: (i: number) => 18 + i * 4, opacity: 1 },
      { x: 0, rotation: 0, duration: 0.75, ease: 'power3.out', stagger: { each: 0.06, from: 'end' }, clearProps: 'x,rotation' },
    );
    if (textRef.current) gsap.fromTo(textRef.current.children, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.08, ease: 'power2.out' });
  }, []);

  useEffect(() => {
    music.play(chapters[ci].mood, 2.4);
    // buffer the next two chapters' tracks
    music.prefetch(chapters.slice(ci + 1, ci + 3).map((c) => c.mood));
  }, [ci]);

  useLayoutEffect(() => {
    dealIn();
    // preload the next chapter at full size
    chapters[ci + 1]?.photos.forEach((p) => preloadImage(photo(p.id).src));
  }, [ci, dealIn]);

  const goChapter = (dir: 1 | -1) => {
    if (busy.current) return;
    const target = ci + dir;
    if (target >= chapters.length) {
      audio.whoosh(1);
      next({ color: '#06071a', out: 0.9, in: 1.4 });
      return;
    }
    if (target < 0) return;
    busy.current = true;
    stopFlip();
    setPlaying(false);
    audio.paper(dir * 0.5);
    vibrate(10);
    const cards = stackRef.current!.querySelectorAll('.mem-card-inner');
    gsap.to(cards, {
      x: -dir * window.innerWidth * 0.95,
      rotation: -dir * 22,
      duration: 0.5,
      ease: 'power2.in',
      stagger: 0.04,
      onComplete: () => {
        setTop(0);
        setCi(target);
        // background crossfade
        const nb = bgFor(target);
        setBgs((b) => (bgFront === 0 ? [b[0], nb] : [nb, b[1]]));
        setBgFront((f) => 1 - f);
        busy.current = false;
      },
    });
    if (textRef.current) gsap.to(textRef.current.children, { opacity: 0, y: -8, duration: 0.3 });
    filmBurn(dir);
  };

  /** an old film camera's light leak and burn between memories */
  const filmBurn = (dir: number) => {
    const el = burnRef.current;
    if (!el) return;
    const [film, leak] = Array.from(el.children) as HTMLElement[];
    leak.style.backgroundImage = `url(${backgrounds[burnFlip++ % 2 ? 'leak-2' : 'leak-1'].src})`;
    gsap.killTweensOf([film, leak]);
    gsap
      .timeline()
      .fromTo(leak, { opacity: 0, xPercent: dir * 18, scale: 1.25 }, { opacity: 0.68, xPercent: 0, scale: 1.1, duration: 0.32, ease: 'power2.out' }, 0.12)
      .to(leak, { opacity: 0, xPercent: -dir * 14, duration: 0.9, ease: 'power2.inOut' }, 0.44)
      .fromTo(film, { opacity: 0 }, { opacity: 0.55, duration: 0.12, yoyo: true, repeat: 3, ease: 'steps(2)' }, 0.18)
      .set(film, { opacity: 0 });
  };

  // ── cycle within a chapter ────────────────────────────────
  const cycle = () => {
    if (busy.current || n < 2) {
      if (n < 2) {
        const c = stackRef.current?.querySelector('.mem-card.is-top .mem-card-inner');
        if (c) gsap.fromTo(c, { y: 0 }, { y: -12, duration: 0.18, yoyo: true, repeat: 1, ease: 'power1.out' });
      }
      return;
    }
    busy.current = true;
    audio.paper(0.3);
    const c = stackRef.current!.querySelector('.mem-card.is-top .mem-card-inner');
    gsap.to(c, {
      x: W * 0.75,
      rotation: 14,
      duration: 0.26,
      ease: 'power2.out',
      onComplete: () => {
        setTop((t) => (t + 1) % n);
        gsap.to(c, { x: 0, rotation: 0, duration: 0.45, ease: 'power2.out', delay: 0.02, clearProps: 'x,rotation' });
        busy.current = false;
      },
    });
  };

  // ── flipbook / live ───────────────────────────────────────
  const startFlip = (loops = Infinity, speed = 115) => {
    if (n < 2) return;
    setFlipping(true);
    let frames = 0;
    clearInterval(flipTimer.current);
    flipTimer.current = window.setInterval(() => {
      frames++;
      setTop((t) => (t + 1) % n);
      if (frames % 2 === 0) audio.tick(0);
      if (frames >= loops * n) stopFlip();
    }, speed);
  };
  function stopFlip() {
    clearInterval(flipTimer.current);
    setFlipping(false);
  }

  // first visit to a chapter: show that a live photo moves / play the shoot once
  useEffect(() => {
    let t = 0;
    let t2 = 0;
    if (photo(ch.photos[0].id).live) {
      t = window.setTimeout(() => setPlaying(true), 1300);
      t2 = window.setTimeout(() => setPlaying(false), 1300 + 3800);
    } else if (ch.mode === 'flipbook') {
      t = window.setTimeout(() => startFlip(1, 170), 1300);
    }
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
      stopFlip();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ci]);

  // ── pointer: drag to change chapter, tap to cycle, hold to play ──
  const onPointerDown = (e: React.PointerEvent) => {
    if (busy.current) return;
    audio.init();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const t0 = performance.now();
    const c = stackRef.current!.querySelector('.mem-card.is-top .mem-card-inner') as HTMLElement | null;
    let dx = 0;
    let held = false;
    const holdTimer = window.setTimeout(() => {
      if (Math.abs(dx) > 8) return;
      held = true;
      vibrate(12);
      if (photo(ch.photos[top].id).live) setPlaying(true);
      else if (ch.mode === 'flipbook') startFlip();
    }, 280);
    const move = (ev: PointerEvent) => {
      dx = ev.clientX - x0;
      if (Math.abs(dx) > 8 && !held && c) gsap.set(c, { x: dx, rotation: dx * 0.05, y: Math.abs(dx) * 0.04 });
    };
    const up = (ev: PointerEvent) => {
      clearTimeout(holdTimer);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (held) {
        setPlaying(false);
        stopFlip();
        return;
      }
      const dt = performance.now() - t0;
      const vx = dx / Math.max(1, dt);
      if (dx < -70 || vx < -0.6) goChapter(1);
      else if (dx > 70 || vx > 0.6) {
        if (ci > 0) goChapter(-1);
        else if (c) gsap.to(c, { x: 0, y: 0, rotation: 0, duration: 0.4, ease: 'back.out(2)', clearProps: 'x,y,rotation' });
      } else {
        if (c) gsap.to(c, { x: 0, y: 0, rotation: 0, duration: 0.3, ease: 'back.out(2)', clearProps: 'x,y,rotation' });
        if (Math.abs(dx) < 8 && Math.abs(ev.clientY - y0) < 10) cycle();
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goChapter(1);
      else if (e.key === 'ArrowLeft') goChapter(-1);
      else if (e.key === ' ' || e.key === 'Enter') cycle();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const hint = photo(ch.photos[0].id).live ? content.memories.holdLive : ch.mode === 'flipbook' ? content.memories.holdFlip : n > 1 ? content.memories.tapMore : '';
  const last = ci === chapters.length - 1;

  return (
    <section className={`scene memories ${wide ? 'is-wide' : ''}`}>
      {bgs.map((b, i) => (
        <div key={i} className={`mem-bg ${b?.stock ? 'is-stock' : ''}`} style={{ backgroundImage: b ? `url(${b.src})` : 'none', opacity: bgFront === i ? 1 : 0 }} />
      ))}
      <div className="mem-shade" />
      <div className="mem-grain" />

      <div className="mem-layout">
        <div ref={textRef} className="mem-text">
          <p className="mem-when">{ch.when}</p>
          <h2 className="mem-title">{ch.title}</h2>
          <p className="mem-caption hand">{ch.caption}</p>
          {hint && <p className="mem-hint quiet">{hint}</p>}
          {wide && chapterKurals[ch.id] && <KuralCard key={`k-${ch.id}`} kural={chapterKurals[ch.id]} variant="inline" delay={900} />}
        </div>

        <div ref={stackRef} className={`mem-stack ${flipping ? 'is-flipping' : ''}`} style={{ height: stackH }} onPointerDown={onPointerDown}>
          {(ch.id === 'varun' || ch.id === 'keychain') && <ChapterExtras key={`x-${ch.id}`} chapter={ch.id} />}
          {ch.photos.map((p, i) => {
            const pos = (i - top + n) % n;
            const st = STACK[Math.min(pos, STACK.length - 1)];
            const hidden = pos >= STACK.length;
            const tilt = (hashRand(p.id) - 0.5) * 6;
            return (
              <div
                key={`${ch.id}-${p.id}`}
                className={`mem-card ${pos === 0 ? 'is-top' : ''}`}
                style={{
                  zIndex: 20 - pos,
                  opacity: hidden ? 0 : 1,
                  transform: `translate(-50%, -50%) translate(${st.x}px, ${st.y}px) rotate(${st.r + tilt}deg) scale(${st.s})`,
                  filter: `brightness(${st.b})`,
                }}
              >
                <div className="mem-card-inner">
                  <Polaroid photoId={p.id} note={p.note} width={W} live={pos === 0} playing={pos === 0 && playing} showLiveBadge={pos === 0} eager={ci < 2} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <nav className="mem-nav" aria-label="Memories">
        <button className="icon-btn" aria-label={content.memories.prev} disabled={ci === 0} onClick={() => goChapter(-1)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <ol className="mem-dots">
          {chapters.map((c, i) => (
            <li key={c.id} className={i === ci ? 'is-on' : i < ci ? 'is-past' : ''} />
          ))}
        </ol>
        {last ? (
          <button className="btn mem-finish" onClick={() => goChapter(1)}>
            {content.memories.finish}
          </button>
        ) : (
          <button className="icon-btn" aria-label={content.memories.next} onClick={() => goChapter(1)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        )}
      </nav>
      {!wide && chapterKurals[ch.id] && <KuralCard key={`k-${ch.id}`} kural={chapterKurals[ch.id]} variant="float" delay={1700} foldAfter={9000} />}
      {(ch.id === 'treats' || ch.id === 'series') && <ChapterExtras key={`x-${ch.id}`} chapter={ch.id} />}
      <div ref={burnRef} className="mem-burn" aria-hidden="true">
        <div className="mem-burn-film" style={{ backgroundImage: `url(${backgrounds.film.src})` }} />
        <div className="mem-burn-leak" />
      </div>
    </section>
  );
}
