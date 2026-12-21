import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { config } from '../config';
import { content } from '../content';
import { letterPhoto } from '../data/story';
import { vibrate } from '../lib/util';
import { Polaroid } from '../components/Polaroid';
import './letter.css';
import { KuralCard } from '../components/KuralCard';
import { kuralLetter } from '../data/kurals';

const isTamil = (s: string) => /[\u0B80-\u0BFF]/.test(s);

function Words({ text, className }: { text: string; className?: string }) {
  return (
    <p className={className} lang={isTamil(text) ? 'ta' : undefined}>
      {text.split(' ').map((w, i) => (
        <span key={i} className="lw">
          {w}
          {' '}
        </span>
      ))}
    </p>
  );
}

export default function LetterScene({ next }: SceneProps) {
  const root = useRef<HTMLElement>(null);
  const envRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<'sealed' | 'opening' | 'reading' | 'done'>('sealed');
  const writeTl = useRef<gsap.core.Timeline | null>(null);
  const W = Math.min(window.innerWidth * 0.86, 420);

  useEffect(() => {
    music.play('letter', 3);
    gsap.fromTo(envRef.current, { y: 60, opacity: 0, rotation: -4 }, { y: 0, opacity: 1, rotation: -2, duration: 1.3, ease: 'power3.out', delay: 0.3 });
    gsap.fromTo(root.current!.querySelector('.letter-tap'), { opacity: 0 }, { opacity: 1, duration: 1, delay: 1.6 });
  }, []);

  const crack = () => {
    if (stage !== 'sealed') return;
    setStage('opening');
    audio.init();
    audio.waxCrack();
    vibrate([25, 20, 15]);
    const q = (s: string) => root.current!.querySelector(s) as HTMLElement;
    const tl = gsap.timeline();
    tl.to(q('.letter-tap'), { opacity: 0, duration: 0.3 }, 0)
      .to(q('.seal-l'), { x: -26, y: 40, rotation: -32, opacity: 0, duration: 0.7, ease: 'power2.in' }, 0)
      .to(q('.seal-r'), { x: 22, y: 46, rotation: 26, opacity: 0, duration: 0.7, ease: 'power2.in' }, 0.02)
      .add(() => audio.paper(0), 0.3)
      .to(q('.env-flap'), { rotateX: 180, duration: 0.85, ease: 'power2.inOut' }, 0.3)
      .set(q('.env-flap'), { zIndex: 1 }, 0.72)
      .to(q('.env-paper'), { yPercent: -62, duration: 0.95, ease: 'power2.out' }, 1.05)
      .add(() => audio.paper(0.2), 1.1)
      .add(() => {
        // FLIP from the peeking paper to the full reading letter
        const from = q('.env-paper').getBoundingClientRect();
        const read = readRef.current!;
        read.style.visibility = 'visible';
        const to = read.getBoundingClientRect();
        gsap.fromTo(
          read,
          { x: from.left + from.width / 2 - (to.left + to.width / 2), y: from.top + from.height / 2 - (to.top + to.height / 2), scale: from.width / to.width, opacity: 0.6 },
          { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.9, ease: 'power3.inOut', onComplete: () => setStage('reading') },
        );
        gsap.to(envRef.current, { y: window.innerHeight * 0.6, rotation: 8, opacity: 0, duration: 0.9, ease: 'power2.in' });
      }, 2.0);
  };

  // handwriting: words appear left to right like ink, with breaths at punctuation
  useEffect(() => {
    if (stage !== 'reading') return;
    const read = readRef.current!;
    const blocks = Array.from(read.querySelectorAll('.lblock'));
    const tl = gsap.timeline({ onComplete: () => setStage('done') });
    let t = 0.2;
    blocks.forEach((b) => {
      const words = Array.from(b.querySelectorAll('.lw')) as HTMLElement[];
      words.forEach((w) => {
        const len = Math.max(2, w.textContent!.trim().length);
        const d = Math.min(0.5, len * 0.032 + 0.06);
        tl.fromTo(w, { '--p': 0, opacity: 1 }, { '--p': 1, duration: d, ease: 'none' }, t);
        t += d * 0.85;
        const last = w.textContent!.trim().slice(-1);
        if (last === ',') t += 0.12;
        if (last === '.' || last === '?' || last === '!') t += 0.32;
        tl.add(() => {
          if (w.offsetTop + w.offsetHeight > read.scrollTop + read.clientHeight - 40) read.scrollTo({ top: w.offsetTop - read.clientHeight * 0.45, behavior: 'smooth' });
        }, t);
      });
      t += 0.5;
    });
    writeTl.current = tl;
    return () => {
      tl.kill();
    };
  }, [stage]);

  useEffect(() => {
    if (stage !== 'done') return;
    const btn = root.current!.querySelector('.letter-next') as HTMLElement;
    gsap.fromTo(btn, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.9, ease: 'power2.out' });
    readRef.current!.scrollTo({ top: readRef.current!.scrollHeight, behavior: 'smooth' });
  }, [stage]);

  const finishWriting = () => {
    if (stage === 'reading' && writeTl.current) writeTl.current.progress(1);
  };

  return (
    <section ref={root} className="scene letter-scene">
      <div className="letter-glow" />
      <div className="center-stack">
        <div ref={envRef} className="env" style={{ width: W, height: W * 0.64 } as React.CSSProperties}>
          <div className="env-back" />
          <div className="env-paper">
            <span className="hand">{content.letter.greeting}</span>
          </div>
          <div className="env-front" />
          <div className="env-flap">
            <div className="flap-face flap-front" />
            <div className="flap-face flap-back" />
          </div>
          <button className="seal" onClick={crack} aria-label={content.letter.tapSeal}>
            <span className="seal-half seal-l">
              <span className="seal-wax">
                <span className="seal-mark" style={{ fontSize: W * 0.13 }}>
                  {config.name.charAt(0)}
                </span>
              </span>
            </span>
            <span className="seal-half seal-r">
              <span className="seal-wax">
                <span className="seal-mark" style={{ fontSize: W * 0.13 }}>
                  {config.name.charAt(0)}
                </span>
              </span>
            </span>
          </button>
        </div>
        <p className="letter-tap quiet">{content.letter.tapSeal}</p>
      </div>

      <div className="letter-read-wrap">
      <div ref={readRef} className={`letter-read ${stage === 'reading' || stage === 'done' ? 'is-open' : ''}`} onClick={finishWriting}>
        <div className="letter-paper">
          <div className="letter-photo">
            <Polaroid photoId={letterPhoto.id} note={letterPhoto.note} width={Math.min(118, window.innerWidth * 0.28)} tilt={7} eager />
            <span className="paperclip" />
          </div>
          <div className="lblock">
            <Words text={content.letter.greeting} className="l-greet" />
          </div>
          {content.letter.paragraphs.map((p, i) => (
            <div className="lblock" key={i}>
              <Words text={p} className={isTamil(p) ? 'l-tamil' : 'l-para'} />
            </div>
          ))}
          <div className="lblock">
            <Words text={content.letter.closing} className="l-close" />
          </div>
          <KuralCard kural={kuralLetter} variant="paper" delay={0} className="letter-kural" />
          <svg className="letter-flourish" viewBox="0 0 220 24" aria-hidden="true">
            <path d="M8 12 H92 M128 12 H212" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
            <path d="M110 19 C 101 13, 98 9, 101 6 C 103.5 3.5, 107.5 4.5, 110 8 C 112.5 4.5, 116.5 3.5, 119 6 C 122 9, 119 13, 110 19 Z" fill="currentColor" />
          </svg>
          <div className="letter-actions">
            <button
              className="btn btn-solid letter-next"
              style={{ opacity: 0 }}
              disabled={stage !== 'done'}
              onClick={(e) => {
                e.stopPropagation();
                audio.chime();
                next({ color: '#030308', out: 1.0, in: 1.4 });
              }}
            >
              {content.letter.next}
            </button>
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}
