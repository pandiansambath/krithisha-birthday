import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneProps } from '../App';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { config } from '../config';
import { content } from '../content';
import { fx } from '../fx/confetti';
import { flags, vibrate } from '../lib/util';
import { Kolam } from '../components/Kolam';
import { Polaroid } from '../components/Polaroid';
import './gate.css';

const pad = (n: number) => String(n).padStart(2, '0');
const DAY = 86400000;

/** In test mode, ?now=2026-12-22T23:59:50%2B05:30 pretends it is that moment. */
const clockOffset = (() => {
  const q = new URLSearchParams(location.search);
  const n = q.get('now');
  return flags.test && n && !Number.isNaN(Date.parse(n)) ? Date.parse(n) - Date.now() : 0;
})();
const nowMs = () => Date.now() + clockOffset;

/** A clay diya; lit ones flicker. */
function Diya({ lit, i }: { lit: boolean; i: number }) {
  return (
    <svg className={`diya ${lit ? 'is-lit' : ''}`} viewBox="0 0 60 60" style={{ '--i': i } as React.CSSProperties} aria-hidden="true">
      <defs>
        <radialGradient id={`dg${i}`} cx="50%" cy="60%" r="60%">
          <stop offset="0%" stopColor="#fff6d0" />
          <stop offset="45%" stopColor="#ffc24a" />
          <stop offset="100%" stopColor="#ff6a1a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`clay${i}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c8743f" />
          <stop offset="100%" stopColor="#7a3a1a" />
        </linearGradient>
      </defs>
      <g className="diya-flame">
        <circle cx="34" cy="26" r="16" fill={`url(#dg${i})`} opacity="0.55" />
        <path d="M34 12c4 6 6 10 2 15-2 2-6 2-7-1-1-4 3-8 5-14z" fill="#ffe08a" />
        <path d="M34 18c2 3 3 6 1 8-1 1-3 1-3-1 0-2 1-4 2-7z" fill="#fff8e0" />
      </g>
      <path d="M8 34c6 12 38 14 46 0 1-2-2-3-4-2-8 4-30 4-38 0-2-1-5 0-4 2z" fill={`url(#clay${i})`} />
      <path d="M50 32c4-1 7 0 7 2-3 1-6 1-9 0z" fill="#9c4d24" />
      <ellipse cx="30" cy="33" rx="20" ry="3" fill="#3a1a0a" opacity="0.6" />
    </svg>
  );
}

function Countdown({ ms }: { ms: number }) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const parts: [string, string][] = [];
  if (d > 0) parts.push([String(d), d === 1 ? 'day' : 'days']);
  parts.push([pad(Math.floor((s % 86400) / 3600)), 'hours'], [pad(Math.floor((s % 3600) / 60)), 'minutes'], [pad(s % 60), 'seconds']);
  return (
    <div className="countdown" role="timer" aria-live="off">
      {parts.map(([v, label]) => (
        <div className="cd-unit" key={label}>
          <span className="cd-num">
            {v.split('').map((ch, i) => (
              <span className="cd-digit" key={`${label}-${i}-${ch}`}>
                {ch}
              </span>
            ))}
          </span>
          <span className="cd-label">{label}</span>
        </div>
      ))}
    </div>
  );
}

export function GateScene({ next, onOpen }: SceneProps & { onOpen: () => void }) {
  const unlockAt = new Date(config.unlockAt).getTime();
  const gated = config.countdownGate && !flags.preview && nowMs() < unlockAt;
  const [locked, setLocked] = useState(gated);
  const [remaining, setRemaining] = useState(unlockAt - nowMs());
  const [soundOn, setSoundOn] = useState(false);
  const finalRef = useRef<HTMLDivElement>(null);
  const lastSec = useRef(-1);
  const [justOpened, setJustOpened] = useState(false);
  const [ready, setReady] = useState(false);
  const kolamWrap = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const pressTimer = useRef(0);

  useEffect(() => {
    if (!locked) return;
    const id = window.setInterval(() => {
      const r = unlockAt - nowMs();
      setRemaining(r);
      // the last ten seconds: a tick and a heartbeat each second
      const sec = Math.ceil(r / 1000);
      if (r > 0 && sec <= 10 && sec !== lastSec.current) {
        lastSec.current = sec;
        audio.tick(0);
        vibrate(sec <= 3 ? 30 : 12);
        if (finalRef.current) gsap.fromTo(finalRef.current.querySelector('.final-num'), { scale: 1.35, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'power3.out' });
      }
      if (r <= 0) {
        setLocked(false);
        setJustOpened(true);
        audio.chime();
        audio.boom(0, 1.1, 0.2);
        fx.cannons();
        fx.glint(window.innerWidth / 2, window.innerHeight * 0.32, 40);
        vibrate([60, 40, 120]);
      }
    }, 100);
    return () => clearInterval(id);
  }, [locked, unlockAt]);

  useEffect(() => {
    const el = root.current!.querySelectorAll('.gate-reveal');
    gsap.fromTo(el, { opacity: 0, y: 12, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4, ease: 'power2.out', stagger: 0.25, delay: 1.6 });
  }, [locked]);

  const open = () => {
    audio.init();
    music.preload();
    music.play('night', 3);
    audio.chime();
    vibrate(20);
    onOpen();
    const k = kolamWrap.current!;
    const r = k.getBoundingClientRect();
    fx.glint(r.left + r.width / 2, r.top + r.height / 2, 30, '#FFE7A8', 160);
    gsap.to(k, { scale: 1.6, opacity: 0, filter: 'blur(6px)', duration: 1.1, ease: 'power2.in' });
    gsap.to(root.current!.querySelectorAll('.gate-reveal'), { opacity: 0, y: -8, duration: 0.5 });
    setTimeout(() => next({ color: '#0b1029', out: 0.5, in: 1.2 }), 650);
  };

  const waitWithSound = () => {
    audio.init();
    music.preload();
    music.play('night', 3);
    setSoundOn(true);
    vibrate(15);
  };

  // live teasers: they change as midnight gets closer
  const total = 3 * DAY;
  const progress = Math.min(1, Math.max(0, 1 - remaining / total));
  const lit = Math.min(3, Math.max(0, Math.floor((total - remaining) / DAY) + 1));
  const hours = remaining / 3600000;
  const daily = content.gate.daily.find(([h]) => hours > h)?.[1] ?? content.gate.daily[content.gate.daily.length - 1][1];
  const finalSecs = Math.ceil(remaining / 1000);
  const inFinal = locked && remaining > 0 && finalSecs <= 10;
  const devFilter = `brightness(${(0.12 + 0.88 * progress).toFixed(3)}) contrast(${(0.55 + 0.45 * progress).toFixed(3)}) saturate(${progress.toFixed(3)}) sepia(${((1 - progress) * 0.55).toFixed(3)}) blur(${((1 - progress) * 7).toFixed(2)}px)`;
  const teaserW = Math.round(Math.min(window.innerWidth * 0.42, window.innerHeight * 0.21, 220));

  // Secret for testing on a real phone: press and hold the kolam for 3 seconds to skip the countdown.
  const holdStart = () => {
    if (!locked) return;
    pressTimer.current = window.setTimeout(() => {
      setLocked(false);
      setJustOpened(true);
      vibrate([20, 40, 20]);
    }, 3000);
  };
  const holdEnd = () => clearTimeout(pressTimer.current);

  return (
    <section ref={root} className={`scene gate ${locked ? 'is-locked' : ''} ${inFinal ? 'is-final' : ''}`}>
      <div className="center-stack scrim">
        <div
          ref={kolamWrap}
          className={`gate-kolam ${ready ? 'is-ready' : ''}`}
          onPointerDown={holdStart}
          onPointerUp={holdEnd}
          onPointerLeave={holdEnd}
        >
          <Kolam cols={4} rows={5} size={locked ? Math.min(window.innerHeight < 760 ? 52 : 66, window.innerWidth * 0.18) : Math.min(210, window.innerWidth * 0.48)} duration={3} delay={0.3} onDone={() => setReady(true)} />
        </div>
        {locked ? (
          <>
            <h1 className="display gate-reveal">{content.gate.lockedTitle}</h1>
            <div className="gate-live gate-reveal">
              <div className="gate-teaser">
                <Polaroid photoId="lastyear-1" note={content.gate.teaserNote} width={teaserW} tilt={-3} eager className="teaser" style={{ '--dev': devFilter } as React.CSSProperties}>
                  <span className="develop-veil" style={{ opacity: Math.pow(1 - progress, 1.4) }} />
                </Polaroid>
              </div>
              <div className="gate-side">
                <Countdown ms={remaining} />
                <p className="lede gate-daily">{daily}</p>
                <div className="gate-lamps" aria-label={`${lit} of 3 lamps lit`}>
                  {[0, 1, 2].map((i) => (
                    <Diya key={i} i={i} lit={i < lit} />
                  ))}
                </div>
                <p className="quiet gate-lamps-note">{content.gate.lamps}</p>
                <button className={`btn btn-plain gate-wait ${soundOn ? 'is-on' : ''}`} onClick={waitWithSound} disabled={soundOn}>
                  {soundOn ? content.gate.waitingSound : content.gate.waitSound}
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {justOpened && <p className="lede gate-reveal">{content.gate.itsTime}</p>}
            <button className="btn btn-solid gate-reveal gate-open" onClick={open}>
              {content.gate.open}
            </button>
            <p className="quiet gate-reveal gate-sound">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
                <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18 6.8a7.5 7.5 0 0 1 0 10.4" strokeLinecap="round" />
              </svg>
              {content.gate.soundHint}
            </p>
          </>
        )}
      </div>
      {inFinal && (
        <div ref={finalRef} className="final-count" aria-live="assertive">
          <span className="final-num">{finalSecs}</span>
          <span className="final-hold">{content.gate.finalHold}</span>
        </div>
      )}
    </section>
  );
}
