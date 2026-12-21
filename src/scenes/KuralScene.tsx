import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { content } from '../content';
import { Kolam } from '../components/Kolam';
import './kural.css';

export default function KuralScene({ next }: SceneProps) {
  const root = useRef<HTMLElement>(null);
  const [canGo, setCanGo] = useState(false);
  const gone = useRef(false);

  // Keep the couplet on its traditional two lines when it fits comfortably; otherwise let it wrap.
  useLayoutEffect(() => {
    const quote = root.current!.querySelector('.kural-quote') as HTMLElement;
    const fit = () => {
      quote.style.fontSize = '';
      quote.classList.remove('is-wrapped');
      const avail = Math.min(window.innerWidth - 36, 900);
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
    tl.add(() => audio.sparkle())
      .fromTo(q('.kural-line'), { '--p': 0, opacity: 1 }, { '--p': 1, duration: 2.1, ease: 'power1.inOut', stagger: 1.6 })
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
        <Kolam cols={3} rows={4} size={70} duration={1.6} delay={0.2} stroke={2.6} />
        <blockquote className="kural-quote" lang="ta">
          {content.kural.tamil.map((l, i) => (
            <span key={i} className="kural-line tamil">
              {l}
            </span>
          ))}
        </blockquote>
        <p className="kural-en measure">{content.kural.english}</p>
        <p className="kural-src quiet">{content.kural.source}</p>
        <button className="btn-plain btn kural-next" style={{ opacity: canGo ? 1 : 0, pointerEvents: canGo ? 'auto' : 'none' }} onClick={go}>
          {content.kural.next}
        </button>
      </div>
    </section>
  );
}
