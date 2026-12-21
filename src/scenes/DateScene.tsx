import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { content } from '../content';
import { fx } from '../fx/confetti';
import { reducedMotion, vibrate } from '../lib/util';
import { Warp } from '../fx/warp';
import { hasVideo, videoSource } from '../data/videos';
import './date.css';

// Straight after the lock opens: her date, one word at a time. Each word is pulled in from far away by a
// riser and lands huge with a hit, a camera shake, a shock ring, light rays and sparks, then steps back
// out of focus for the next. The three lock up, catch the light, and the camera flies through the 0 of
// 2026 into the story.

const IMPACT = [0.62, 1.42, 2.24];

export default function DateScene({ next }: SceneProps) {
  const root = useRef<HTMLElement>(null);
  const fly = useRef<() => void>(() => {});
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const done = useRef(false);

  useEffect(() => {
    music.stop(0.4);
    const r = root.current!;
    const stage = r.querySelector<HTMLElement>('.ds-stage')!;
    const lockup = r.querySelector<HTMLElement>('.ds-lockup')!;
    const words = Array.from(r.querySelectorAll<HTMLElement>('.ds-word'));
    const ring = r.querySelector<HTMLElement>('.ds-ring')!;
    const rays = r.querySelector<HTMLElement>('.ds-rays')!;
    const flash = r.querySelector<HTMLElement>('.ds-flash')!;
    const lines = Array.from(r.querySelectorAll<HTMLElement>('.ds-line, .ds-tamil'));
    const zero = r.querySelector<HTMLElement>('.ds-zero')!;
    const dust = r.querySelector<HTMLVideoElement>('.ds-dust');
    const burst = r.querySelector<HTMLVideoElement>('.ds-burst');
    gsap.set([...words, ...lines], { opacity: 0 });
    let killed = false;
    // light-speed stars: every word arrives out of a rush of them
    const warpCanvas = r.querySelector<HTMLCanvasElement>('.ds-warp')!;
    const warp = new Warp(warpCanvas, reducedMotion ? 160 : 420);
    if (!reducedMotion) warp.start();
    const onResize = () => warp.resize();
    window.addEventListener('resize', onResize);
    // real footage, blended onto the black: drifting gold dust, and one giant burst for the year
    if (dust) {
      dust.play().catch(() => {});
      gsap.set(dust, { opacity: 0 });
    }
    if (burst) burst.load();

    fly.current = () => {
      if (done.current) return;
      done.current = true;
      tlRef.current?.pause();
      const z = zero.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      gsap.set(stage, { transformOrigin: `${z.left + z.width / 2 - s.left}px ${z.top + z.height * 0.5 - s.top}px` });
      audio.whoosh(1.1);
      gsap.to(lines, { opacity: 0, duration: 0.3 });
      gsap.to(words, { opacity: 1, filter: 'blur(0px)', duration: 0.2 });
      if (!reducedMotion) warp.surge(5, 1.2);
      gsap.to(stage, { scale: reducedMotion ? 1 : 30, duration: 1.1, ease: 'expo.in' });
      gsap.to(stage, { opacity: 0, duration: 0.3, delay: 0.8 });
      window.setTimeout(() => next({ color: '#f7e7c0', out: 0.3, in: 1.5 }), 950);
    };

    const start = () => {
      if (killed) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      // where each word sits in the final lockup, and how big it can be when it's alone on screen
      const hero = words.map((el) => {
        const b = el.getBoundingClientRect();
        const sc = Math.min((W * 0.9) / b.width, (H * 0.5) / b.height);
        return { x: W / 2 - (b.left + b.width / 2), y: H / 2 - (b.top + b.height / 2), s: sc };
      });

      const impact = (i: number) => {
        const big = i === 2 ? 1.3 : 1;
        audio.slam(big);
        vibrate(i === 2 ? [40, 30, 70] : 35);
        if (!reducedMotion) {
          const shake = gsap.timeline();
          for (let k = 0; k < 7; k++) {
            const f = 1 - k / 7;
            shake.to(stage, { x: (Math.random() - 0.5) * 28 * big * f, y: (Math.random() - 0.5) * 22 * big * f, duration: 0.045, ease: 'none' });
          }
          shake.to(stage, { x: 0, y: 0, duration: 0.08 });
        }
        gsap.fromTo(ring, { scale: 0.25, opacity: 0.95 }, { scale: 2.5 + i * 0.5, opacity: 0, duration: 0.95, ease: 'expo.out' });
        gsap.fromTo(rays, { opacity: 0.95, scale: 0.75, rotate: i * 14 }, { opacity: 0, scale: 1.25, rotate: i * 14 + 9, duration: 1.5, ease: 'power2.out' });
        gsap.fromTo(flash, { opacity: 0.42 * big }, { opacity: 0, duration: 0.4, ease: 'power2.out' });
        // chromatic split on the hit: red and blue copies jump apart and settle back
        const [cr, cb] = Array.from(words[i].querySelectorAll<HTMLElement>('.ds-ca'));
        gsap.fromTo(cr, { x: -11 * big, opacity: 0.85 }, { x: 0, opacity: 0, duration: 0.55, ease: 'power2.out' });
        gsap.fromTo(cb, { x: 11 * big, opacity: 0.85 }, { x: 0, opacity: 0, duration: 0.55, ease: 'power2.out' });
        fx.glint(W / 2, H / 2, 24 + i * 10, '#FFE7A8', Math.min(W, H) * 0.42);
        // each hit lifts the gold dust a little higher
        if (dust) gsap.to(dust, { opacity: [0.35, 0.6, 0.9][i], duration: 0.6, ease: 'power2.out' });
        // the earlier words step back, out of focus
        words.slice(0, i).forEach((w) => gsap.to(w, { opacity: 0.2, filter: 'blur(6px)', duration: 0.3 }));
      };

      const tl = gsap.timeline();
      tlRef.current = tl;
      words.forEach((el, i) => {
        const h = hero[i];
        const t = IMPACT[i];
        tl.call(() => {
          audio.riser(0.5);
          if (!reducedMotion) warp.surge(i === 2 ? 3.4 : 2.4, 0.5);
        }, [], Math.max(0, t - 0.5));
        // the year: a real firework bursts behind it, its flash landing exactly on the hit
        if (i === 2 && burst)
          tl.call(() => {
            burst.currentTime = 0;
            burst.play().catch(() => {});
            gsap.fromTo(burst, { opacity: 0 }, { opacity: 1, duration: 0.12 });
          }, [], Math.max(0, t - 0.2));
        tl.fromTo(
          el,
          { x: h.x, y: h.y, scale: h.s * 0.03, opacity: 0, filter: reducedMotion ? 'blur(0px)' : 'blur(16px)' },
          { scale: h.s, opacity: 1, filter: 'blur(0px)', duration: 0.2, ease: 'expo.in', immediateRender: false },
          t - 0.2,
        );
        tl.call(() => impact(i), [], t);
        tl.to(el, { scale: h.s * 0.965, duration: 0.07, ease: 'power2.out' }, t);
        tl.to(el, { scale: h.s, duration: 0.4, ease: 'elastic.out(1, 0.45)' }, t + 0.07);
        // glide into its place in the lockup just before the next word lands
        const leave = i < 2 ? IMPACT[i + 1] - 0.26 : t + 0.55;
        tl.to(el, { x: 0, y: 0, scale: 1, duration: i < 2 ? 0.42 : 0.55, ease: 'power3.inOut' }, leave);
      });
      const locked = IMPACT[2] + 0.55;
      tl.to(words, { opacity: 1, filter: 'blur(0px)', duration: 0.55, ease: 'power2.out' }, locked);
      tl.call(() => {
        lockup.classList.add('is-gleam');
        audio.chime();
      }, [], locked + 0.5);
      tl.fromTo(lines, { opacity: 0, y: 12, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.1, stagger: 0.45, ease: 'power2.out' }, locked + 0.7);
      // after the lockup the camera keeps breathing in, very slowly
      tl.to(stage, { scale: 1.035, duration: 3.4, ease: 'sine.inOut' }, locked + 0.2);
      tl.call(() => fly.current(), [], locked + 3.6);
    };

    const t0 = window.setTimeout(() => {
      (document.fonts?.ready ?? Promise.resolve()).then(start);
    }, 120);
    return () => {
      killed = true;
      clearTimeout(t0);
      warp.stop();
      window.removeEventListener('resize', onResize);
      tlRef.current?.kill();
      gsap.killTweensOf([stage, ring, rays, flash, ...words, ...lines]);
    };
  }, [next]);

  // a tap fast-forwards the slams, and once her date is up it takes her straight in
  const onTap = () => {
    const tl = tlRef.current;
    if (!tl) return;
    if (tl.time() < IMPACT[2] + 0.8) tl.timeScale(2.4);
    else fly.current();
  };

  const year = content.date.year;
  const dust = hasVideo('date-dust') ? videoSource('date-dust') : null;
  const burst = hasVideo('date-burst') ? videoSource('date-burst') : null;
  return (
    <section ref={root} className="scene date-scene" onClick={onTap}>
      <canvas className="ds-warp" aria-hidden="true" />
      {dust && <video className="ds-film ds-dust" src={dust.src} muted loop playsInline preload="auto" disablePictureInPicture aria-hidden="true" style={{ objectPosition: dust.position }} />}
      {burst && <video className="ds-film ds-burst" src={burst.src} muted playsInline preload="auto" disablePictureInPicture aria-hidden="true" style={{ objectPosition: burst.position }} />}
      <div className="ds-stage">
        <div className="ds-rays" />
        <div className="ds-ring" />
        <div className="ds-lockup" aria-label={`${content.date.day} ${content.date.month} ${year}`}>
          <Word cls="ds-day" text={content.date.day} />
          <Word cls="ds-month" text={content.date.month} />
          <Word cls="ds-year" text={year} zeroAt={1} />
        </div>
      </div>
      <div className="ds-flash" />
      <div className="ds-lines">
        <p className="ds-line">{content.date.line}</p>
        <p className="ds-tamil" lang="ta">
          {content.date.tamil}
        </p>
      </div>
    </section>
  );
}

/** One word of the date: the gold type, with red and blue copies behind it for the hit. */
function Word({ cls, text, zeroAt }: { cls: string; text: string; zeroAt?: number }) {
  const body =
    zeroAt === undefined ? (
      text
    ) : (
      <>
        {text.slice(0, zeroAt)}
        <span className="ds-zero">{text.slice(zeroAt, zeroAt + 1)}</span>
        {text.slice(zeroAt + 1)}
      </>
    );
  return (
    <div className={`ds-word ${cls}`}>
      <span className="ds-ca ds-ca-r" aria-hidden="true">
        {text}
      </span>
      <span className="ds-ca ds-ca-b" aria-hidden="true">
        {text}
      </span>
      <span className="ds-gold">{body}</span>
    </div>
  );
}
