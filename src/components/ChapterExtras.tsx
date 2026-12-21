import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { audio } from '../audio/engine';
import { content } from '../content';
import { kuralReceipt } from '../data/kurals';
import { vibrate } from '../lib/util';
import './chapter-extras.css';

/** The bill for every treat: printed line by line on thermal paper, torn off with a tap. */
function Receipt() {
  const ref = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);
  const r = content.receipt;

  useEffect(() => {
    const el = ref.current!;
    const lines = el.querySelectorAll('.rc-line');
    gsap.set(el, { yPercent: -102 });
    gsap.set(lines, { opacity: 0 });
    const tl = gsap.timeline({ delay: 2.2 });
    tl.add(() => audio.printer(2.6));
    tl.to(el, { yPercent: 0, duration: 2.6, ease: 'steps(28)' });
    tl.to(lines, { opacity: 1, duration: 0.01, stagger: 2.5 / lines.length }, '<');
    return () => {
      tl.kill();
    };
  }, []);

  const tear = () => {
    if (gone) return;
    setGone(true);
    audio.paper(0.3);
    vibrate(12);
    gsap.to(ref.current, { y: -window.innerHeight * 0.9, rotation: -8, opacity: 0, duration: 0.7, ease: 'power2.in' });
  };

  return (
    <div className="rc-slot" onPointerDown={(e) => e.stopPropagation()}>
      <div ref={ref} className="rc" onClick={tear} role="button" aria-label={r.tear}>
        <p className="rc-line rc-shop">{r.shop}</p>
        <p className="rc-line rc-sub">{r.sub}</p>
        <p className="rc-line rc-rule">--------------------------------</p>
        {r.items.map(([a, b]) => (
          <p key={a} className="rc-line rc-row">
            <span>{a}</span>
            <span>{b}</span>
          </p>
        ))}
        <p className="rc-line rc-rule">--------------------------------</p>
        {[r.total, r.paid, r.change].map(([a, b]) => (
          <p key={a} className="rc-line rc-row rc-strong">
            <span>{a}</span>
            <span>{b}</span>
          </p>
        ))}
        <p className="rc-line rc-rule">--------------------------------</p>
        <p className="rc-line rc-kural" lang="ta">
          <span>{kuralReceipt.ta[0]}</span>
          <span>{kuralReceipt.ta[1]}</span>
        </p>
        <p className="rc-line rc-kural-en">{kuralReceipt.en}</p>
        <p className="rc-line rc-kural-n">Thirukkural {kuralReceipt.n}</p>
        <p className="rc-line rc-thanks">{r.thanks}</p>
        <p className="rc-line rc-tear">{r.tear}</p>
      </div>
    </div>
  );
}

/** A rubber stamp slammed onto the photo. */
function Stamp({ text, tone, delay = 2.4 }: { text: [string, string]; tone: 'red' | 'green'; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tl = gsap.timeline({ delay });
    tl.fromTo(ref.current, { scale: 2.6, opacity: 0, rotation: -24 }, { scale: 1, opacity: 0.88, rotation: -12, duration: 0.22, ease: 'power4.in' });
    tl.add(() => {
      audio.stamp();
      vibrate(25);
    });
    tl.fromTo(ref.current, { scale: 1 }, { scale: 1.04, duration: 0.08, yoyo: true, repeat: 1 });
    return () => {
      tl.kill();
    };
  }, []);
  return (
    <div ref={ref} className={`stamp stamp-${tone}`} aria-label={text.join(': ')}>
      <span className="stamp-top">{text[0]}</span>
      <span className="stamp-main">{text[1]}</span>
    </div>
  );
}

/** Waiting for season 2, forever stuck at 99%. */
function Buffering() {
  const b = content.buffering;
  return (
    <div className="buff">
      <span className="buff-ring" aria-hidden="true" />
      <div className="buff-text">
        <p className="buff-title">{b.title}</p>
        <div className="buff-bar">
          <span />
        </div>
        <p className="buff-status">{b.status}</p>
      </div>
    </div>
  );
}

/** Small surprises that belong to particular chapters. */
export function ChapterExtras({ chapter, top }: { chapter: string; top?: string }) {
  if (chapter === 'treats') return <Receipt key="treats" />;
  // the last exhibit is the AI's "reveal": the stamp lands on it (the face stays pixelated)
  if (chapter === 'varun') return top === 'varun-5' ? <Stamp key="varun" text={content.stamps.varun} tone="red" delay={0.9} /> : null;
  if (chapter === 'keychain') return <Stamp key="keychain" text={content.stamps.keychain} tone="green" />;
  if (chapter === 'series') return <Buffering key="series" />;
  return null;
}
