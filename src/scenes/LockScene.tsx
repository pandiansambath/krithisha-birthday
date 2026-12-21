import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio, NOTE } from '../audio/engine';
import { config } from '../config';
import { content } from '../content';
import { fx } from '../fx/confetti';
import { flags, vibrate } from '../lib/util';
import { Kolam } from '../components/Kolam';
import { Polaroid } from '../components/Polaroid';
import { photos } from '../data/story';
import './lock.css';

const STEP = 36;
const mod10 = (v: number) => ((Math.round(v) % 10) + 10) % 10;

export default function LockScene({ next }: SceneProps) {
  const code = config.lockCode.split('').map(Number);
  const values = useRef([0, 0, 0, 0]);
  const drums = useRef<(HTMLDivElement | null)[]>([]);
  const lastDigit = useRef([0, 0, 0, 0]);
  const [digits, setDigits] = useState([0, 0, 0, 0]);
  const [hint, setHint] = useState(0);
  const [solved, setSolved] = useState(false);
  const root = useRef<HTMLElement>(null);
  const shackle = useRef<SVGSVGElement>(null);
  const lockEl = useRef<HTMLDivElement>(null);
  const solvedRef = useRef(false);
  const L = Math.min(300, window.innerWidth * 0.78, window.innerHeight * 0.42);
  // the toy photo tucked into the shackle (test builds can borrow another photo: ?lockphoto=<id>)
  const toyId = (flags.test && new URLSearchParams(location.search).get('lockphoto')) || config.lockPhoto;
  const toy = toyId && photos[toyId] ? toyId : null;
  const toyRef = useRef<HTMLElement>(null);
  const faceH = L * 0.17;

  const render = useCallback((i: number) => {
    const d = drums.current[i];
    if (d) d.style.transform = `rotateX(${values.current[i] * STEP}deg)`;
    const dig = mod10(values.current[i]);
    if (dig !== lastDigit.current[i]) {
      lastDigit.current[i] = dig;
      audio.tick((i - 1.5) * 0.25);
      vibrate(6);
    }
  }, []);

  const check = useCallback(() => {
    const now = values.current.map(mod10);
    setDigits(now);
    if (!solvedRef.current && now.every((d, i) => d === code[i])) {
      solvedRef.current = true;
      setSolved(true);
    }
  }, [code]);

  const snap = useCallback(
    (i: number, target?: number, dur = 0.35) => {
      const st = { v: values.current[i] };
      gsap.to(st, {
        v: target ?? Math.round(values.current[i]),
        duration: dur,
        ease: 'back.out(1.8)',
        onUpdate: () => {
          values.current[i] = st.v;
          render(i);
        },
        onComplete: check,
      });
    },
    [render, check],
  );

  // drag handling
  const onPointerDown = (i: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (solvedRef.current) return;
    audio.init();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    gsap.killTweensOf(values.current);
    const startY = e.clientY;
    const startV = values.current[i];
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      if (Math.abs(dy) > 4) moved = true;
      values.current[i] = startV - dy / faceH;
      render(i);
    };
    const up = (ev: PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (!moved) {
        const r = el.getBoundingClientRect();
        const dir = ev.clientY < r.top + r.height / 2 ? -1 : 1;
        snap(i, Math.round(startV) + dir);
      } else snap(i);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  const onKey = (i: number) => (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      snap(i, Math.round(values.current[i]) + (e.key === 'ArrowUp' ? 1 : -1));
    } else if (/^[0-9]$/.test(e.key)) {
      const cur = Math.round(values.current[i]);
      const target = cur - mod10(cur) + Number(e.key);
      snap(i, target);
    }
  };

  // hints over time
  useEffect(() => {
    const t1 = setTimeout(() => setHint(1), 16000);
    const t2 = setTimeout(() => setHint(2), 36000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // entrance
  useEffect(() => {
    gsap.fromTo(lockEl.current, { y: 40, opacity: 0, rotateX: 18 }, { y: 0, opacity: 1, rotateX: 0, duration: 1.4, ease: 'power3.out', delay: 0.2 });
    gsap.fromTo(root.current!.querySelectorAll('.lock-text'), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1, stagger: 0.2, delay: 0.6 });
    values.current.forEach((_, i) => render(i));
  }, [render]);

  const autoSolve = () => {
    code.forEach((d, i) => {
      const cur = Math.round(values.current[i]);
      const target = cur - mod10(cur) + d + 10;
      setTimeout(() => snap(i, target, 1.1), i * 220);
    });
  };

  // success
  useEffect(() => {
    if (!solved) return;
    const wheels = root.current!.querySelectorAll('.wheel');
    const tl = gsap.timeline();
    [NOTE.G5, NOTE.B5, NOTE.D6, NOTE.G6].forEach((n, i) => {
      tl.add(() => {
        wheels[i].classList.add('is-glow');
        audio.note(n, 0.45);
      }, i * 0.14);
    });
    tl.add(() => {
      audio.clunk();
      vibrate([30, 40, 60]);
    }, 0.75);
    tl.to(shackle.current, { yPercent: -16, duration: 0.35, ease: 'back.out(3)' }, 0.75);
    tl.to(lockEl.current, { x: 3, duration: 0.05, repeat: 5, yoyo: true, ease: 'none' }, 0.78);
    tl.to(shackle.current, { rotateY: -150, duration: 0.9, ease: 'power2.inOut' }, 1.15);
    // the tucked-in photo slips free and flutters down
    if (toyRef.current) {
      tl.to(toyRef.current, { y: window.innerHeight * 0.75, x: L * 0.35, rotate: 38, duration: 1.5, ease: 'power2.in' }, 0.95);
      tl.to(toyRef.current, { opacity: 0, duration: 0.4 }, 2.0);
    }
    tl.add(() => {
      const r = lockEl.current!.getBoundingClientRect();
      fx.glint(r.left + r.width / 2, r.top + r.height * 0.55, 34, '#FFE7A8', 220);
      audio.chime();
      root.current!.querySelector('.lock-burst')?.classList.add('is-on');
    }, 1.6);
    tl.to(root.current!.querySelectorAll('.lock-text'), { opacity: 0, duration: 0.6 }, 1.6);
    tl.to(lockEl.current, { scale: 1.08, duration: 1.2, ease: 'power1.in' }, 1.7);
    // cut to black: her date slams in next
    tl.add(() => next({ color: '#000000', out: 0.45, in: 0.2 }), 2.4);
    return () => {
      tl.kill();
    };
  }, [solved, next]);

  const todayIsBirthday = (() => {
    const d = new Date();
    return d.getDate() === Number(config.lockCode.slice(0, 2)) && d.getMonth() + 1 === Number(config.lockCode.slice(2));
  })();

  return (
    <section ref={root} className="scene lock-scene">
      <div className="center-stack">
        <h1 className="display lock-text">{content.lock.title}</h1>
        <div className="lock-stage" style={{ '--L': `${L}px`, '--fh': `${faceH}px` } as React.CSSProperties}>
          <div className="lock-burst" />
          {toy && (
            <Polaroid ref={toyRef} className="lock-toy" photoId={toy} width={Math.round(L * 0.42)} tilt={9} aspect={0.86} eager />
          )}
          <div ref={lockEl} className="lock">
            <svg ref={shackle} className="lock-shackle" viewBox="0 0 200 190" aria-hidden="true">
              <defs>
                <linearGradient id="shk" x1="0" x2="1">
                  <stop offset="0" stopColor="#6e4a17" />
                  <stop offset="0.35" stopColor="#f6dc9a" />
                  <stop offset="0.55" stopColor="#d6a54e" />
                  <stop offset="1" stopColor="#5c3c10" />
                </linearGradient>
                <linearGradient id="shk2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fff3cf" stopOpacity="0.9" />
                  <stop offset="1" stopColor="#fff3cf" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M 48 190 V 74 A 52 52 0 0 1 152 74 V 190" fill="none" stroke="#3a250a" strokeWidth="26" strokeLinecap="round" opacity="0.5" transform="translate(3 4)" />
              <path d="M 48 190 V 74 A 52 52 0 0 1 152 74 V 190" fill="none" stroke="url(#shk)" strokeWidth="24" strokeLinecap="round" />
              <path d="M 44 186 V 74 A 56 56 0 0 1 120 22" fill="none" stroke="url(#shk2)" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
            </svg>
            <div className="lock-body">
              <div className="lock-window">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="wheel"
                    role="spinbutton"
                    tabIndex={0}
                    aria-label={`Digit ${i + 1}`}
                    aria-valuemin={0}
                    aria-valuemax={9}
                    aria-valuenow={digits[i]}
                    onPointerDown={onPointerDown(i)}
                    onKeyDown={onKey(i)}
                  >
                    <div className="drum" ref={(el) => { drums.current[i] = el; }}>
                      {Array.from({ length: 10 }, (_, d) => (
                        <div key={d} className="face" style={{ transform: `rotateX(${-d * STEP}deg) translateZ(calc(var(--fh) * 1.54))` }}>
                          {d}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="lock-engrave">
                <Kolam cols={3} rows={2} size={L * 0.3} still glow={false} color="rgba(70,40,8,0.55)" dotColor="rgba(70,40,8,0.6)" stroke={3} />
              </div>
            </div>
          </div>
        </div>
        <div className="lock-hints lock-text">
          <p className="lede">{content.lock.hint}</p>
          {hint >= 1 && <p className="quiet lock-hint-more">{todayIsBirthday ? content.lock.hintToday : content.lock.hintDigits}</p>}
          {hint >= 2 && !solved && (
            <button className="btn-plain btn" onClick={autoSolve}>
              {content.lock.help}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
