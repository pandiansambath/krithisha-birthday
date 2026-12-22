import { useEffect, useRef, useState } from 'react';
import { usePending } from '../lib/progress';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { config } from '../config';
import { content } from '../content';
import { vibrate } from '../lib/util';
import { Polaroid } from '../components/Polaroid';
import { Bokeh } from '../fx/bokeh';
import { KuralCard } from '../components/KuralCard';
import { kuralLittleOne } from '../data/kurals';
import './littleone.css';

// Employee of the month → Wife of the year → Amma for a lifetime.

function ECG() {
  // one heartbeat every 0.42 s (about 144 bpm, a baby's pace), drawn as a scrolling monitor trace
  const beat = 'l 14 0 l 4 -4 l 4 4 l 6 0 l 3 6 l 5 -34 l 5 40 l 4 -12 l 8 0 l 6 -6 l 6 6 l 15 0';
  const d = `M 0 50 ${Array.from({ length: 8 }, () => beat).join(' ')}`;
  return (
    <svg className="ecg" viewBox="0 0 320 80" preserveAspectRatio="none" aria-hidden="true">
      <g className="ecg-scroll">
        <path d={d} />
        <path d={d} transform="translate(320 0)" />
      </g>
    </svg>
  );
}

function Feet() {
  const foot = (
    <g>
      <ellipse cx="0" cy="0" rx="7" ry="11" />
      <circle cx="-5" cy="-14" r="2.2" />
      <circle cx="-1.5" cy="-16" r="2.4" />
      <circle cx="2.5" cy="-16" r="2.2" />
      <circle cx="5.5" cy="-14" r="2" />
      <circle cx="7.5" cy="-11" r="1.7" />
    </g>
  );
  return (
    <svg className="feet" viewBox="-30 -30 60 50" aria-hidden="true">
      <g transform="translate(-10 4) rotate(-12)">{foot}</g>
      <g transform="translate(11 -2) rotate(14) scale(-1 1)">{foot}</g>
    </svg>
  );
}

function AmmaCard({ width }: { width: number }) {
  const inner = width * 0.89;
  return (
    <figure className="polaroid amma-card" style={{ '--w': `${width}px` } as React.CSSProperties}>
      <div className="amma-screen" style={{ height: inner / 0.82 }}>
        <div className="amma-glow" />
        <svg className="amma-heart" viewBox="0 0 32 29" aria-hidden="true">
          <path d="M16 28 C 6 20, 0 14, 0 8 C 0 3.5, 3.5 0, 8 0 C 11.5 0, 14.5 2, 16 5 C 17.5 2, 20.5 0, 24 0 C 28.5 0, 32 3.5, 32 8 C 32 14, 26 20, 16 28 Z" />
        </svg>
        <ECG />
        <Feet />
      </div>
      <figcaption className="polaroid-note amma-note" lang="ta">
        {content.amma}
      </figcaption>
    </figure>
  );
}

export default function LittleOneScene({ next }: SceneProps) {
  const root = useRef<HTMLElement>(null);
  const bokehRef = useRef<HTMLCanvasElement>(null);
  const [showBtn, setShowBtn] = useState(false);
  usePending(showBtn ? null : content.ask.littleone);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const portrait = vw / vh < 0.9;
  const n = config.littleOne ? 3 : 2;
  const bigW = Math.round(Math.min(vw * (portrait ? 0.56 : 0.26), 300, vh * 0.42));
  const rowW0 = Math.round(Math.min((vw - 40) / (n + 0.6), portrait ? 150 : 200, vh * 0.24));
  const steps = content.journey.slice(0, n);
  const cards: { id?: string; note?: string }[] = [{ id: 'pink-1', note: 'badge on ✌' }, { id: 'forever-2', note: 'you two ♡' }, {}].slice(0, n);

  useEffect(() => {
    // the Irugapattru theme: its first swell arrives with the first card
    music.play('emotional', 1.2);
    music.warmSamples(); // the cake's Happy Birthday, two pages from now
    const bokeh = new Bokeh(bokehRef.current!, { count: 30, intensity: 0.85 });
    bokeh.start();
    const onResize = () => bokeh.resize();
    window.addEventListener('resize', onResize);
    const q = <T extends Element>(s: string) => Array.from(root.current!.querySelectorAll<T>(s));
    const els = q<HTMLElement>('.jr-card');
    const labels = q<HTMLElement>('.jr-label');
    const cx = vw / 2;
    const cy = vh * (portrait ? 0.41 : 0.42);
    const gap = portrait ? 12 : 40;
    // Lay out the final composition from measured heights (the couplet and the button included), so the
    // whole thing — cards, words, couplet, button — fits the screen. Smaller cards before anything spills.
    const textEl = root.current!.querySelector<HTMLElement>('.jr-text')!;
    const gap2 = portrait ? 30 : 26;
    const capK = 2 * 34 * 1.12 + 12;
    const room = vh - 36 - 24 - gap2 - textEl.offsetHeight;
    const fitW = Math.floor(room / (0.89 / 0.82 + 0.255 + capK / bigW));
    const rowW = Math.max(88, Math.min(rowW0, fitW));
    const overflow = fitW < 88; // a really short screen: let it scroll rather than hide the button
    if (overflow) root.current!.classList.add('scrolls');
    const rowCardH = rowW * (0.89 / 0.82 + 0.255);
    const rowX = (i: number) => vw / 2 + (i - (n - 1) / 2) * (rowW + gap);
    const s = rowW / bigW;
    const capH = capK * s;
    const blockH = rowCardH + capH + gap2 + textEl.offsetHeight;
    const rowY = Math.max(36 + rowCardH / 2, (vh - blockH) / 2 + rowCardH / 2);
    textEl.style.top = `${rowY + rowCardH / 2 + capH + gap2}px`;
    q<HTMLElement>('.jr-arrow').forEach((a, i) => gsap.set(a, { top: rowY, left: vw / 2 + (i - (n - 1) / 2 + 0.5) * (rowW + gap) }));
    let stopBeat = () => {};
    gsap.set(els, { x: cx, y: cy, xPercent: -50, yPercent: -50, opacity: 0 });
    const tl = gsap.timeline({ delay: 1.0 });
    const hold = 3.9;
    els.forEach((el, i) => {
      const at = i * (hold + 0.6);
      tl.fromTo(el, { opacity: 0, x: cx, scale: 0.88, y: cy + 26, rotation: (i - 1) * 4 }, { opacity: 1, scale: 1, y: cy, rotation: (i - 1) * 2, duration: 1.4, ease: 'power3.out', immediateRender: false }, at);
      tl.fromTo(labels[i], { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 1, ease: 'power2.out', immediateRender: false }, at + 0.5);
      tl.add(() => {
        audio.paper(0);
        if (i === 2) {
          stopBeat = audio.babyHeartbeat(9);
          music.duck(true);
          vibrate([30, 120, 30]);
        }
      }, at + 0.1);
      if (i < n - 1) tl.to(el, { opacity: 0, y: cy - 30, scale: 0.94, duration: 0.7, ease: 'power2.in' }, at + hold);
    });
    const end = (n - 1) * (hold + 0.6) + hold + 1.6;
    // all of them together, in order, with arrows
    tl.to(labels[n - 1], { opacity: 0, duration: 0.5 }, end - 0.1);
    els.forEach((el, i) => {
      if (i === n - 1) tl.to(el, { x: rowX(i), y: rowY, scale: s, rotation: 0, duration: 1.3, ease: 'power2.inOut' }, end);
      else tl.fromTo(el, { x: rowX(i), y: rowY + 20, scale: s * 0.96, opacity: 0, rotation: 0 }, { y: rowY, scale: s, opacity: 1, duration: 1.1, ease: 'power2.out', immediateRender: false }, end + 0.35 + i * 0.25);
    });
    labels.forEach((l) => tl.set(l, { opacity: 0 }, end + 0.3));
    tl.fromTo(q('.jr-cap'), { opacity: 0 }, { opacity: 1, duration: 0.8, stagger: 0.2, immediateRender: false }, end + 1.0);
    tl.add(() => music.duck(false), end + 0.5);
    tl.fromTo(q('.jr-arrow'), { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.7, stagger: 0.25, immediateRender: false }, end + 1.2);
    if (config.littleOne) tl.fromTo(q('.jr-promo'), { opacity: 0, y: 10, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.3, immediateRender: false }, end + 2.0);
    tl.fromTo(q('.lo-word'), { opacity: 0, y: 8, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.9, stagger: 0.16, ease: 'power2.out', immediateRender: false }, end + (config.littleOne ? 4.4 : 2.2));
    tl.add(() => setShowBtn(true), '+=1.2');
    tl.add(() => {
      const btn = root.current?.querySelector<HTMLElement>('.lo-btn');
      if (btn && btn.getBoundingClientRect().bottom > window.innerHeight - 8) btn.scrollIntoView({ block: 'end', behavior: 'smooth' });
    }, '+=0.3');
    return () => {
      tl.kill();
      stopBeat();
      music.duck(false);
      bokeh.stop();
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const words = content.littleOne.split(' ');

  return (
    <section ref={root} className="scene littleone">
      <canvas ref={bokehRef} className="lo-bokeh" aria-hidden="true" />

      {cards.map((c, i) => (
        <div key={i} className="jr-card" style={{ width: bigW }}>
          {c.id ? <Polaroid photoId={c.id} note={c.note} width={bigW} aspect={0.82} eager /> : <AmmaCard width={bigW} />}
          <div className="jr-label">
            <p className="jr-title">{steps[i].title}</p>
            <p className="jr-sub">{steps[i].sub}</p>
          </div>
          <p className="jr-cap">{steps[i].title}</p>
        </div>
      ))}

      {Array.from({ length: n - 1 }, (_, i) => (
        <span key={i} className="jr-arrow" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M5 12h13M13 6l6 6-6 6" />
          </svg>
        </span>
      ))}

      <div className="jr-text">
        {config.littleOne && <p className="jr-promo">{content.promotion}</p>}
        <p className="lo-line">
          {words.map((w, i) => (
            <span key={i} className="lo-word">
              {w}{' '}
            </span>
          ))}
        </p>
        {/* mounted from the start (hidden) so the layout above already counts its height */}
        {config.littleOne && (
          <div className="lo-kural-slot" style={{ opacity: showBtn ? 1 : 0 }} aria-hidden={!showBtn}>
            <KuralCard kural={kuralLittleOne} variant="inline" delay={0} className="lo-kural" />
          </div>
        )}
        <button
          className="btn lo-btn"
          style={{ opacity: showBtn ? 1 : 0, pointerEvents: showBtn ? 'auto' : 'none' }}
          onClick={() => {
            audio.whoosh(0.9);
            next({ color: '#140b16', out: 0.8 });
          }}
        >
          {content.toLetter}
        </button>
      </div>
    </section>
  );
}
