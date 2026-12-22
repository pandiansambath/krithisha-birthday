import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music, TRACKS } from '../audio/music';
import { content } from '../content';
import { usePending } from '../lib/progress';
import { chapters, photo, photoSound } from '../data/story';
import { backgrounds } from '../data/backgrounds';
import { hasVideo, videoSource } from '../data/videos';
import { chapterBackdrop, type ChapterBackdrop } from '../data/looks';
import { bgFile, PHOTO_TIER } from '../lib/assets';
import { chapterKurals } from '../data/kurals';
import { KuralCard } from '../components/KuralCard';
import { ChapterExtras } from '../components/ChapterExtras';
import { clamp, flags, hashRand, preloadImage, rafLoop, reducedMotion, vibrate } from '../lib/util';
import { Polaroid } from '../components/Polaroid';
import './memories.css';

const STACK = [
  { x: 0, y: 0, r: 0, s: 1, b: 1 },
  { x: 16, y: -10, r: 5, s: 0.965, b: 0.9 },
  { x: -18, y: -16, r: -6, s: 0.935, b: 0.82 },
  { x: 12, y: -22, r: 8, s: 0.905, b: 0.75 },
];

/** A chapter's backdrop: nature in motion (trees, flowers, sea, all sharp), or a matching real photograph. */
type BgLayer = ChapterBackdrop;
const bgFor = chapterBackdrop;

/** One clip of a chapter's opening film: it fades in over the one before once it is really playing. */
function SeqClip({ id, poster }: { id: string; poster: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const v = videoSource(id);
  useEffect(() => {
    ref.current?.play().catch(() => {});
  }, []);
  return (
    <>
      {poster && <img className="mem-bg-media" src={v.poster} alt="" style={{ objectPosition: v.position }} />}
      <video
        ref={ref}
        className={`mem-bg-media mem-bg-video${live ? ' is-live' : ''}`}
        src={v.src}
        muted
        loop
        playsInline
        autoPlay
        preload="auto"
        disablePictureInPicture
        onPlaying={() => setLive(true)}
        style={{ objectPosition: v.position }}
      />
    </>
  );
}

/** A chapter's opening film: each clip until its second of the chapter's song, then the chapter's own clip. */
function SeqBg({ layer }: { layer: BgLayer }) {
  const seq = layer.seq!;
  const clips = [...seq.map((q) => q.video), layer.video!];
  const t0 = useRef(performance.now());
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const at = () => {
      const el = music.currentEl();
      const t = el ? el.currentTime : (performance.now() - t0.current) / 1000;
      const k = seq.findIndex((q) => t < q.until);
      setIdx(k < 0 ? seq.length : k);
    };
    at();
    const iv = window.setInterval(at, 100);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer.key]);
  // the clip before stays underneath while the new one fades in over it; older ones are let go
  return <>{clips.map((v, i) => (i === idx || i === idx - 1 ? <SeqClip key={v} id={v} poster={i === 0} /> : null))}</>;
}

function MemBg({ layer }: { layer: BgLayer }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    ref.current?.play().catch(() => {});
  }, [layer.key]);
  if (layer.seq?.length && layer.video) return <SeqBg layer={layer} />;
  if (layer.video) {
    const v = videoSource(layer.video);
    return (
      <>
        <img className="mem-bg-media" src={v.poster} alt="" style={{ objectPosition: v.position }} />
        <video
          ref={ref}
          className={`mem-bg-media mem-bg-video${live ? ' is-live' : ''}`}
          src={v.src}
          muted
          loop
          playsInline
          autoPlay
          preload="auto"
          disablePictureInPicture
          onPlaying={() => setLive(true)}
          style={{ objectPosition: v.position }}
        />
      </>
    );
  }
  if (layer.img) {
    const b = backgrounds[layer.img];
    return (
      <img
        className="mem-bg-media"
        src={bgFile(b)}
        alt=""
        style={{ objectPosition: `${b.focal[0] * 100}% ${b.focal[1] * 100}%` }}
      />
    );
  }
  return null;
}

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
  // (test runs can open on a chapter: ?test&ch=flowers)
  const [ci, setCi] = useState(() => {
    const want = flags.test ? new URLSearchParams(window.location.search).get('ch') : null;
    const i = want ? chapters.findIndex((c) => c.id === want) : -1;
    return i >= 0 ? i : 0;
  });
  // the furthest memory she has reached: until the last one, the top arrow asks before skipping to the book
  const [seenTo, setSeenTo] = useState(0);
  useEffect(() => setSeenTo((s) => Math.max(s, ci)), [ci]);
  usePending(seenTo >= chapters.length - 1 ? null : content.ask.memories(seenTo + 1, chapters.length));
  // songs that keep time with a page play from memory: decode them ahead (a story's own song now, the book's
  // song as the last memories come up) so they start the moment they're needed
  useEffect(() => {
    new Set(Object.values(photoSound)).forEach((id) => music.prepare(id));
  }, []);
  useEffect(() => {
    if (ci >= chapters.length - 3) music.prepare('zulfein');
  }, [ci]);
  const [top, setTop] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [bgs, setBgs] = useState<[BgLayer, BgLayer | null]>(() => [bgFor(ci), null]);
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
  // each photo's frame from its own shape, so a portrait photo in a chapter that opens on a landscape one (the bird
  // whisperer) fits the stack's height like every other frame, instead of a landscape-sized frame running off screen
  const frameW = (id: string) => {
    const p = photo(id);
    return Math.round(Math.min(maxW, stackH / (0.89 / clamp(p.w / p.h, 0.68, 1.3) + 0.255)));
  };

  // ── chapter change ─────────────────────────────────────────
  const dealIn = useCallback(() => {
    const cards = stackRef.current?.querySelectorAll('.mem-card-inner');
    if (!cards) return;
    gsap.fromTo(
      cards,
      { x: (i: number) => window.innerWidth * 0.9 + i * 30, rotation: (i: number) => 18 + i * 4, opacity: 1 },
      { x: 0, rotation: 0, duration: 0.75, ease: 'power3.out', stagger: { each: 0.06, from: 'end' }, clearProps: 'x,rotation' },
    );
    if (textRef.current) gsap.fromTo(textRef.current.children, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.08, ease: 'power2.out', clearProps: 'transform' });
    // instant film: the top photo develops in front of her, from a pale wash to full colour
    const top = stackRef.current?.querySelector<HTMLElement>('.mem-card.is-top .polaroid-photo');
    if (top && !reducedMotion)
      gsap.fromTo(
        top,
        { filter: 'sepia(0.5) saturate(0.2) brightness(1.6) contrast(0.72)' },
        { filter: 'sepia(0) saturate(1) brightness(1) contrast(1)', duration: 2.1, delay: 0.3, ease: 'power2.out', clearProps: 'filter' },
      );
  }, []);

  // desktop: the stack leans toward the pointer and a sheen slides across the photo
  const tiltTo = useRef<{ rx: gsap.QuickToFunc; ry: gsap.QuickToFunc } | null>(null);
  useEffect(() => {
    const el = stackRef.current;
    if (!wide || reducedMotion || !el) return;
    gsap.set(el, { transformPerspective: 1300 });
    tiltTo.current = { rx: gsap.quickTo(el, 'rotationX', { duration: 0.7, ease: 'power3' }), ry: gsap.quickTo(el, 'rotationY', { duration: 0.7, ease: 'power3' }) };
    return () => {
      tiltTo.current = null;
      gsap.set(el, { rotationX: 0, rotationY: 0 });
    };
  }, [wide]);
  const onTilt = (e: React.PointerEvent) => {
    const t = tiltTo.current;
    const el = stackRef.current;
    if (!t || !el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * 0.9)));
    const ny = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height * 0.9)));
    t.rx(-ny * 5);
    t.ry(nx * 7);
    el.style.setProperty('--gx', `${50 + nx * 45}%`);
    el.style.setProperty('--gy', `${50 + ny * 45}%`);
  };
  const onTiltEnd = () => {
    tiltTo.current?.rx(0);
    tiltTo.current?.ry(0);
  };

  // a breath before the photos: your own clip of trees in the wind, with its own soothing music
  const [intro, setIntro] = useState(() => hasVideo('nature-sky') && !(flags.test && new URLSearchParams(window.location.search).get('ch')));
  const introRef = useRef<HTMLDivElement>(null);
  const endIntro = useCallback(() => {
    if (!introRef.current) return setIntro(false);
    gsap.to(introRef.current, { opacity: 0, duration: 0.9, ease: 'power2.inOut', onComplete: () => setIntro(false) });
  }, []);
  useEffect(() => {
    if (!intro) return;
    music.play('breeze', 1.5);
    const el = introRef.current;
    if (el) gsap.fromTo(el.querySelectorAll('.mem-intro-in'), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.25, ease: 'power2.out', delay: 0.3, clearProps: 'transform' });
    // tap anywhere or wait for the clip to end
    const t = window.setTimeout(endIntro, 16000);
    return () => clearTimeout(t);
  }, [intro, endIntro]);

  useEffect(() => {
    if (intro) return;
    // Idhaya comes in quick and bright on 'That laugh'; the other chapters ease in
    music.play(chapters[ci].mood, chapters[ci].mood === 'idhaya' ? 1.0 : 2.4);
    // buffer the next two chapters' tracks
    music.prefetch(chapters.slice(ci + 1, ci + 3).map((c) => c.mood));
  }, [ci, intro]);

  // A story that came with its own song ("mission accomplished" in the desk garden): while it is the top card, its
  // song plays in step with the clip instead of the chapter's music, and the chapter's music comes back after.
  const ciNow = useRef(ci);
  ciNow.current = ci;
  useEffect(() => {
    if (intro) return;
    const id = ch.photos[top]?.id;
    const track = id ? photoSound[id] : undefined;
    if (!track) return;
    const sg = music.song(track);
    if (!sg) return;
    sg.el.loop = true;
    const clip = () => stackRef.current?.querySelector<HTMLVideoElement>('.mem-card.is-top video') ?? null;
    // the clip starts from the top when its card comes up; the song starts with it
    const t0 = window.setTimeout(() => sg.start(0.3, clip()?.currentTime ?? 0), 80);
    const sync = window.setInterval(() => {
      const v = clip();
      if (!v || v.paused || sg.el.paused || !v.duration) return;
      const d = v.currentTime - sg.el.currentTime;
      // drifted apart (a stall, or the two loops ending a hair apart): line the song up with the picture
      if (Math.abs(d) > 0.25 && Math.abs(d) < v.duration - 0.6) sg.el.currentTime = v.currentTime;
    }, 400);
    return () => {
      clearTimeout(t0);
      clearInterval(sync);
      sg.stop(0.5);
      music.play(chapters[ciNow.current].mood, 1.2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ci, top, intro]);

  useLayoutEffect(() => {
    dealIn();
    // preload the next chapter at full size
    chapters[ci + 1]?.photos.forEach((p) => preloadImage(photo(p.id)[PHOTO_TIER]));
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

  // 'Nine poses' has its own song: the takes flip on its eighth notes, a breath on the last take, round after
  // round; a touch holds the take under her finger and letting go picks the beat back up
  const beatFlip = ch.mode === 'flipbook' && ch.mood === 'lovewords' && n > 1;
  const flipHold = useRef(false);
  useEffect(() => {
    if (!beatFlip || intro) return;
    const info = TRACKS['love-languages'];
    const beat = 60 / (info?.bpm ?? 93);
    const first = info?.beats?.[0] ?? 0;
    const ROUND = 8; // beats: the takes on eighths (n / 2 beats), then the rest of two bars on the last take
    const wall0 = performance.now();
    let last = -1;
    const stop = rafLoop(() => {
      if (flipHold.current) return;
      const el = music.currentEl();
      const t = el ? el.currentTime : (performance.now() - wall0) / 1000;
      const k = (t - first) / beat;
      if (k < 0) return;
      const frame = Math.min(n - 1, Math.floor((k % ROUND) * 2));
      if (frame !== last) {
        last = frame;
        setTop(frame);
        if (frame > 0) audio.tick(0);
      }
    });
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ci, beatFlip, intro]);

  // first visit to a chapter: show that a live photo moves / play the shoot once
  useEffect(() => {
    let t = 0;
    let t2 = 0;
    if (photo(ch.photos[0].id).clip) {
      // a story plays on its own
    } else if (photo(ch.photos[0].id).live) {
      t = window.setTimeout(() => setPlaying(true), 1300);
      t2 = window.setTimeout(() => setPlaying(false), 1300 + 3800);
    } else if (ch.mode === 'flipbook' && !beatFlip) {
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
      else if (beatFlip) flipHold.current = true; // stop on this take while she looks
      else if (ch.mode === 'flipbook') startFlip();
    }, beatFlip ? 160 : 280);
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
        flipHold.current = false;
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

  const hint = photo(ch.photos[0].id).clip ? (n > 1 ? content.memories.tapMore : '') : photo(ch.photos[0].id).live ? content.memories.holdLive : beatFlip ? content.memories.holdBeat : ch.mode === 'flipbook' ? content.memories.holdFlip : n > 1 ? content.memories.tapMore : '';
  const last = ci === chapters.length - 1;

  return (
    <section className={`scene memories ${wide ? 'is-wide' : ''}`}>
      {bgs.map((b, i) => (
        <div key={i} className="mem-bg" style={{ opacity: bgFront === i ? 1 : 0 }}>
          {b && <MemBg key={b.key} layer={b} />}
        </div>
      ))}
      <div className="mem-shade" />
      <div className="mem-grain" />

      <div className="mem-layout" onPointerMove={onTilt} onPointerLeave={onTiltEnd} style={{ visibility: intro ? 'hidden' : 'visible' }}>
        <div ref={textRef} className="mem-text">
          <p className="mem-when">{ch.when}</p>
          <h2 className="mem-title">{ch.title}</h2>
          <p className="mem-caption hand">{ch.caption}</p>
          {hint && <p className="mem-hint quiet">{hint}</p>}
          {wide && chapterKurals[ch.id] && <KuralCard key={`k-${ch.id}`} kural={chapterKurals[ch.id]} variant="inline" delay={900} />}
        </div>

        <div ref={stackRef} className={`mem-stack ${flipping ? 'is-flipping' : ''}`} style={{ height: stackH }} onPointerDown={onPointerDown}>
          {(ch.id === 'varun' || ch.id === 'keychain') && <ChapterExtras key={`x-${ch.id}`} chapter={ch.id} top={ch.photos[top].id} />}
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
                  <Polaroid photoId={p.id} note={p.note} width={frameW(p.id)} live={pos === 0} playing={pos === 0 && (playing || !!photo(p.id).clip)} showLiveBadge={pos === 0} liveLabel={photo(p.id).clip ? content.memories.storyBadge : undefined} onLiveTap={photo(p.id).live && !photo(p.id).clip ? () => setPlaying((x) => !x) : undefined} eager={ci < 2} />
                  {pos === 0 && <span className="mem-glare" aria-hidden="true" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {intro && (
        <div ref={introRef} className="mem-intro" onClick={endIntro}>
          <div className="mem-intro-frame mem-intro-in">
            <video src={videoSource('nature-sky', false).src} poster={videoSource('nature-sky', false).poster} muted autoPlay playsInline preload="auto" disablePictureInPicture onEnded={endIntro} />
          </div>
          <h2 className="mem-intro-title mem-intro-in">{content.memories.introTitle}</h2>
          <p className="mem-intro-line hand mem-intro-in">{content.memories.introLine}</p>
          <button className="btn-plain btn mem-intro-in" onClick={endIntro}>
            {content.memories.begin}
          </button>
        </div>
      )}

      <nav className="mem-nav" aria-label="Memories" style={{ visibility: intro ? 'hidden' : 'visible' }}>
        <button className="icon-btn" aria-label={content.memories.prev} disabled={ci === 0} onClick={() => goChapter(-1)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <ol className={`mem-dots ${chapters.length > 16 ? 'is-many' : ''}`}>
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
      {!intro && !wide && chapterKurals[ch.id] && <KuralCard key={`k-${ch.id}`} kural={chapterKurals[ch.id]} variant="float" delay={1700} foldAfter={9000} />}
      {!intro && (ch.id === 'treats' || ch.id === 'series') && <ChapterExtras key={`x-${ch.id}`} chapter={ch.id} />}
      <div ref={burnRef} className="mem-burn" aria-hidden="true">
        <div className="mem-burn-film" style={{ backgroundImage: `url(${backgrounds.film.src})` }} />
        <div className="mem-burn-leak" />
      </div>
    </section>
  );
}
