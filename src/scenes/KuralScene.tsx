import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { content } from '../content';
import './kural.css';

export default function KuralScene({ next }: SceneProps) {
  const root = useRef<HTMLElement>(null);
  const [canGo, setCanGo] = useState(false);
  const gone = useRef(false);

  // Keep the couplet on its traditional two lines when it fits comfortably; otherwise let it wrap.
  useLayoutEffect(() => {
    const quote = root.current!.querySelector('.kural-quote') as HTMLElement;
    const leaf = root.current!.querySelector('.olai') as HTMLElement;
    const fit = () => {
      quote.style.fontSize = '';
      quote.classList.remove('is-wrapped');
      const cs = getComputedStyle(leaf);
      const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const avail = Math.min(window.innerWidth - 28 - pad, 860);
      const widest = Math.max(...Array.from(quote.querySelectorAll('.kural-line')).map((l) => l.getBoundingClientRect().width));
      if (widest <= avail) return;
      const size = (parseFloat(getComputedStyle(quote).fontSize) * avail) / widest;
      if (size >= 17) quote.style.fontSize = `${size}px`;
      else quote.classList.add('is-wrapped');
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    const q = (s: string) => root.current!.querySelectorAll(s);
    const tl = gsap.timeline({ delay: 0.9 });
    // the palm leaf unrolls from its middle, then the couplet is etched onto it, line by line
    tl.fromTo(q('.olai'), { clipPath: 'inset(0% 50% 0% 50% round 18px)', opacity: 0 }, { clipPath: 'inset(0% 0% 0% 0% round 18px)', opacity: 1, duration: 1.3, ease: 'power3.inOut', clearProps: 'clipPath' })
      .fromTo(q('.olai-thread'), { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out' }, '-=0.2')
      .add(() => audio.sparkle(), '-=0.4')
      .fromTo(q('.kural-line'), { '--p': 0, opacity: 1 }, { '--p': 1, duration: 2.1, ease: 'power1.inOut', stagger: 1.6 }, '-=0.3')
      .fromTo(q('.kural-en'), { opacity: 0, y: 10, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4, ease: 'power2.out' }, '-=0.6')
      .fromTo(q('.kural-src'), { opacity: 0 }, { opacity: 1, duration: 1 }, '-=0.6')
      .add(() => setCanGo(true), '+=0.8');
    const auto = setTimeout(() => go(), 17000);
    return () => {
      tl.kill();
      clearTimeout(auto);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = () => {
    if (gone.current) return;
    gone.current = true;
    audio.whoosh(1);
    next({ color: '#2b1838', out: 0.8, in: 1.2 });
  };

  return (
    <section ref={root} className="scene kural" onClick={() => canGo && go()}>
      <div className="center-stack scrim">
        {/* the Kural was first written on palm leaves: here it is, etched on one */}
        <div className="olai">
          <span className="olai-hole" style={{ left: '7%' }} aria-hidden="true" />
          <span className="olai-hole" style={{ right: '7%' }} aria-hidden="true" />
          <svg className="olai-thread" viewBox="0 0 60 150" aria-hidden="true">
            <path d="M30 4 C 26 40, 40 70, 30 104 C 26 118, 30 128, 31 140" fill="none" stroke="#8e1b22" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M30 4 C 33 40, 22 70, 34 104" fill="none" stroke="#c7a24a" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
            <circle cx="31" cy="104" r="5.5" fill="#7d151c" />
            <path d="M27 108 L 23 146 M31 109 L 31 148 M35 108 L 39 146" stroke="#8e1b22" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <blockquote className="kural-quote" lang="ta">
            {content.kural.tamil.map((l, i) => (
              <span key={i} className="kural-line tamil">
                {l}
              </span>
            ))}
          </blockquote>
        </div>
        <p className="kural-en measure">{content.kural.english}</p>
        <p className="kural-src quiet">{content.kural.source}</p>
        <button className="btn-plain btn kural-next" style={{ opacity: canGo ? 1 : 0, pointerEvents: canGo ? 'auto' : 'none' }} onClick={go}>
          {content.kural.next}
        </button>
      </div>
    </section>
  );
}
