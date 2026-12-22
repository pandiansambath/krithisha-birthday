import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { content } from '../content';
import { vibrate } from '../lib/util';
import './intro.css';

export default function IntroScene({ next }: SceneProps) {
  const root = useRef<HTMLElement>(null);
  const [stage, setStage] = useState<'ask' | 'prove'>('ask');

  useEffect(() => {
    music.play('welcome', 3);
    const q = (s: string) => root.current!.querySelector(s)!;
    const tl = gsap.timeline({ delay: 0.6 });
    tl.fromTo(q('.intro-l1'), { opacity: 0, y: 14, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.6, ease: 'power2.out' })
      .fromTo(q('.intro-l2'), { opacity: 0, y: 14, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.3, ease: 'power2.out' }, '+=1.4')
      .add(() => audio.note(1174.66, 0.25), '<')
      .fromTo(q('.intro-yes'), { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.8, ease: 'power3.out' }, '+=0.5');
    return () => {
      tl.kill();
    };
  }, []);

  const yes = () => {
    audio.init();
    vibrate(15);
    audio.note(783.99, 0.35);
    const q = (s: string) => root.current!.querySelector(s)!;
    gsap.to([q('.intro-l1'), q('.intro-l2'), q('.intro-yes')], {
      opacity: 0,
      y: -10,
      filter: 'blur(6px)',
      duration: 0.6,
      stagger: 0.05,
      onComplete: () => setStage('prove'),
    });
  };

  // "Prove it." lands, dissolves, and a gold keyhole draws itself in the dark; then the camera flies through it.
  // Its dark inside fills the screen and becomes the page-turn curtain (same colour), and the lock page opens on the
  // same keyhole, glowing where the padlock appears.
  useEffect(() => {
    if (stage !== 'prove') return;
    const el = root.current!.querySelector('.intro-prove')!;
    const key = root.current!.querySelector<HTMLElement>('.intro-key')!;
    const path = key.querySelector('path')!;
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len}`;
    path.style.strokeDashoffset = `${len}`;
    audio.whoosh(1.1);
    const tl = gsap.timeline();
    tl.fromTo(el, { opacity: 0, scale: 1.25, filter: 'blur(14px)', letterSpacing: '0.2em' }, { opacity: 1, scale: 1, filter: 'blur(0px)', letterSpacing: '0em', duration: 1.2, ease: 'power3.out' })
      .to(el, { opacity: 0, scale: 1.12, filter: 'blur(10px)', duration: 0.7, ease: 'power2.in' }, '+=0.9')
      .fromTo(key, { opacity: 0, scale: 0.55 }, { opacity: 1, scale: 1, duration: 0.8, ease: 'power3.out' }, '-=0.3')
      .to(path, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut' }, '<')
      .add(() => audio.sparkle(), '<0.3')
      .add(() => audio.whoosh(0.9), '+=0.35')
      .to(key, { scale: 80, duration: 0.95, ease: 'power3.in' }, '<')
      .add(() => next({ color: '#0b1029', out: 0.12, in: 1.0 }), '-=0.12');
    return () => {
      tl.kill();
    };
  }, [stage, next]);

  return (
    <section ref={root} className="scene intro">
      <div className="center-stack scrim">
        {stage === 'ask' ? (
          <>
            <p className="lede intro-l1 measure">{content.intro.lines[0]}</p>
            <p className="display intro-l2">{content.intro.lines[1]}</p>
            <button className="btn intro-yes" onClick={yes}>
              {content.intro.yes}
            </button>
          </>
        ) : (
          <p className="display intro-prove">{content.intro.prove}</p>
        )}
      </div>
      <div className="intro-key" aria-hidden="true">
        <svg viewBox="0 0 60 90">
          <path d="M30 6a18 18 0 0 1 9.6 33.2L46 84H14l6.4-44.8A18 18 0 0 1 30 6z" />
        </svg>
      </div>
    </section>
  );
}
