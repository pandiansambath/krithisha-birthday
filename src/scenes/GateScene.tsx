import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { SceneId, SceneProps } from '../App';
import { onProgress, progress, whenFirstReady } from '../lib/assets';
import { audio } from '../audio/engine';
import { music } from '../audio/music';
import { config } from '../config';
import { content } from '../content';
import { fx } from '../fx/confetti';
import { flags, pixelRatio, rafLoop, vibrate } from '../lib/util';
import { SplitFlap } from '../components/SplitFlap';
import { HintCards } from '../components/HintCards';
import { GiftWorld } from '../three/gift';

import { webglAvailable } from '../three/common';
import './gate.css';

/** In test mode, ?now=2026-12-22T23:59:50%2B05:30 pretends it is that moment. */
const clockOffset = (() => {
  const q = new URLSearchParams(location.search);
  const n = q.get('now');
  return flags.test && n && !Number.isNaN(Date.parse(n)) ? Date.parse(n) - Date.now() : 0;
})();
const nowMs = () => Date.now() + clockOffset;

/** The way in before midnight: double-tap the date, then a key from config.earlyKeys. Remembered on that browser only. */
const PASS_KEY = 'kb-pass';
const hasPass = () => {
  try {
    return localStorage.getItem(PASS_KEY) === '1';
  } catch {
    return false;
  }
};

/** How much of her surprise has arrived on this phone (the front page downloads everything first). */
function useDownload() {
  const [p, setP] = useState(progress);
  useEffect(() => onProgress(() => setP(progress())), []);
  return p;
}

export function GateScene({ next, goto, onOpen, resume }: SceneProps & { onOpen: () => void; resume: SceneId | null }) {
  const unlockAt = new Date(config.unlockAt).getTime();
  const gated = config.countdownGate && !flags.preview && !hasPass() && nowMs() < unlockAt;
  const [locked, setLocked] = useState(gated);
  const [now, setNow] = useState(nowMs());
  const [soundOn, setSoundOn] = useState(false);
  const [justOpened, setJustOpened] = useState(false);
  const [toast, setToast] = useState('');
  const [bypass, setBypass] = useState(false);
  const [opening, setOpening] = useState(false);
  const root = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const giftRef = useRef<HTMLDivElement>(null);
  const world = useRef<GiftWorld | null>(null);
  const finalRef = useRef<HTMLDivElement>(null);
  const lastSec = useRef(-1);
  const toastN = useRef(0);
  const dateTaps = useRef<number[]>([]);
  const remaining = unlockAt - now;
  const dl = useDownload();
  const [waiting, setWaiting] = useState(false);

  // the music waits for her first tap; ask for it now so that tap starts it
  useEffect(() => {
    music.play('front', 3);
  }, []);

  // the present
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !webglAvailable()) return;
    const w = new GiftWorld(canvas, Math.min(pixelRatio(), 2), config.name);
    world.current = w;
    const fit = () => {
      const r = canvas.getBoundingClientRect();
      w.resize(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas.parentElement!);
    const stop = rafLoop((dt) => {
      w.update(dt);
      w.render();
    });
    if (flags.test) (window as unknown as { __gift: GiftWorld }).__gift = w;
    return () => {
      stop();
      ro.disconnect();
      w.dispose();
      world.current = null;
    };
  }, []);

  useEffect(() => {
    world.current?.setReady(!locked);
  }, [locked]);

  // The present is sized to the room the words leave, measured on the real screen, so the front page always fits
  // whatever it's opened on (any phone, laptop, browser bars or text size). Only a really tiny screen scrolls, and
  // the download line has its own row at the bottom, so nothing ever sits on anything else.
  useLayoutEffect(() => {
    const r = root.current;
    const grid = r?.querySelector<HTMLElement>('.gate-grid');
    const side = r?.querySelector<HTMLElement>('.gate-side');
    const dl = r?.querySelector<HTMLElement>('.gate-dl');
    if (!r || !grid || !side) return;
    const fit = () => {
      const g = getComputedStyle(grid);
      const stacked = g.gridTemplateColumns.trim().split(/\s+/).length < 2;
      const padTop = parseFloat(g.paddingTop);
      const room = r.clientHeight - padTop - parseFloat(g.paddingBottom) - (dl?.offsetHeight ?? 0);
      // one column: the words sit under the present. Two columns: beside it, centred; its glow (the canvas reaches
      // 20% past the box) must also end inside the screen, or the page would scroll for nothing.
      const h = stacked ? room - side.offsetHeight - (parseFloat(g.rowGap) || 0) : Math.min(room, (r.clientHeight - padTop - room / 2) / 0.7);
      r.style.setProperty('--gift', `${Math.floor(Math.max(h, stacked ? 96 : 220))}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(r);
    ro.observe(side);
    if (dl) ro.observe(dl);
    return () => ro.disconnect();
  }, [locked]);

  // the clock
  useEffect(() => {
    if (!locked) return;
    const id = window.setInterval(() => {
      const t = nowMs();
      setNow(t);
      const r = unlockAt - t;
      // the last ten seconds: a tick and a heartbeat each second
      const sec = Math.ceil(r / 1000);
      if (r > 0 && sec <= 10 && sec !== lastSec.current) {
        lastSec.current = sec;
        audio.tick(0);
        vibrate(sec <= 3 ? 30 : 12);
        const n = finalRef.current?.querySelector('.final-num');
        if (n) gsap.fromTo(n, { scale: 1.35, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'power3.out' });
      }
      if (r <= 0) {
        setLocked(false);
        setJustOpened(true);
        audio.chime();
        audio.boom(0, 1.1, 0.2);
        fx.cannons();
        vibrate([60, 40, 120]);
      }
    }, 200);
    return () => clearInterval(id);
  }, [locked, unlockAt]);

  // entrance
  useEffect(() => {
    const el = root.current!.querySelectorAll('.gate-in');
    gsap.fromTo(el, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1.1, ease: 'power3.out', stagger: 0.12, delay: 0.3, clearProps: 'transform' });
  }, [locked]);

  const say = (line: string) => {
    toastN.current++;
    const n = toastN.current;
    setToast(line);
    window.setTimeout(() => toastN.current === n && setToast(''), 2400);
  };

  const open = async (target?: SceneId) => {
    if (opening) return;
    setOpening(true);
    // the first scenes must be on the phone before she goes in (a slow network still lets her in after a while)
    if (!progress().firstReady) {
      setWaiting(true);
      audio.init();
      music.play('front', 3);
      await whenFirstReady();
      setWaiting(false);
    }
    audio.init();
    music.preload();
    music.play('front', 3);
    audio.chime();
    audio.whoosh(1.2);
    vibrate([20, 30, 60]);
    onOpen();
    gsap.to(root.current!.querySelectorAll('.gate-in'), { opacity: 0, y: -10, duration: 0.45, stagger: 0.04 });
    const g = giftRef.current?.getBoundingClientRect();
    if (g) {
      fx.glint(g.left + g.width / 2, g.top + g.height * 0.45, 40, '#FFE7A8', 220);
      // the light spills out over the whole screen, from the box
      const wash = root.current!.querySelector<HTMLElement>('.gate-wash')!;
      wash.style.setProperty('--x', `${g.left + g.width / 2}px`);
      wash.style.setProperty('--y', `${g.top + g.height * 0.4}px`);
      gsap.fromTo(wash, { opacity: 0 }, { opacity: 1, duration: 1.15, ease: 'power2.in' });
    }
    if (world.current) await world.current.open();
    if (target) goto(target, { color: '#fff3dc', out: 0.25, in: 1.3 });
    else next({ color: '#fff3dc', out: 0.25, in: 1.3 });
  };

  const tapGift = () => {
    if (!locked) return open();
    world.current?.wiggle();
    audio.init();
    audio.rattle();
    vibrate([10, 30, 10, 30, 10]);
    const lines = content.gate.notYet;
    say(lines[Math.floor(Math.random() * lines.length)]);
  };

  // the easter egg: two quick taps on the date
  const tapDate = () => {
    const t = performance.now();
    dateTaps.current = [...dateTaps.current.filter((x) => t - x < 500), t];
    if (dateTaps.current.length >= 2 && locked) {
      dateTaps.current = [];
      setBypass(true);
    }
  };

  const waitWithSound = () => {
    audio.init();
    music.preload();
    music.play('front', 3);
    setSoundOn(true);
    vibrate(15);
  };

  const hours = remaining / 3600000;
  const daily = content.gate.daily.find(([h]) => hours > h)?.[1] ?? content.gate.daily[content.gate.daily.length - 1][1];
  const finalSecs = Math.ceil(remaining / 1000);
  const inFinal = locked && remaining > 0 && finalSecs <= 10;

  return (
    <section ref={root} className={`scene gate scrolls ${locked ? 'is-locked' : 'is-open'} ${inFinal ? 'is-final' : ''}`}>
      <button className="gate-date label gate-in" onClick={tapDate} aria-label={content.gate.dateLabel}>
        {content.gate.dateMark}
      </button>

      <div className="gate-grid">
        <div ref={giftRef} className={`gate-gift gate-in${opening ? ' is-opening' : ''}`} onClick={tapGift} role="button" aria-label={locked ? 'A present. It opens at midnight.' : content.gate.open}>
          <canvas ref={canvasRef} />
          <p className={`gate-toast${toast ? ' on' : ''}`} aria-live="polite">
            {toast}
          </p>
        </div>

        <div className="gate-side">
          {locked ? (
            <>
              <h1 className="gate-title gate-in">{content.gate.lockedTitle}</h1>
              <div className="gate-in">
                <SplitFlap ms={remaining} />
              </div>
              <p className="gate-line gate-in">{daily}</p>
              <div className="gate-in gate-hints">
                <HintCards now={now} />
              </div>
              <button className={`btn btn-plain gate-wait gate-in ${soundOn ? 'is-on' : ''}`} onClick={waitWithSound} disabled={soundOn}>
                {soundOn ? content.gate.waitingSound : content.gate.waitSound}
              </button>
            </>
          ) : (
            <>
              {justOpened && <p className="gate-time gate-in">{content.gate.itsTime}</p>}
              <h1 className="gate-title gate-in">
                For you, <span className="gate-name">{config.name}</span>
              </h1>
              <button className="btn btn-solid gate-open gate-in" onClick={() => open()} disabled={opening}>
                {resume ? content.gate.fromStart : content.gate.open}
              </button>
              {resume && (
                <button className="btn btn-plain gate-resume gate-in" onClick={() => open(resume)} disabled={opening}>
                  {content.gate.resume}
                </button>
              )}
              <p className="label gate-sound gate-in">{content.gate.soundHint}</p>
            </>
          )}
        </div>
      </div>

      <Download p={dl} waiting={waiting} />

      <div className="gate-wash" aria-hidden="true" />

      {inFinal && (
        <div ref={finalRef} className="final-count" aria-live="assertive">
          <span className="final-num">{finalSecs}</span>
          <span className="final-hold">{content.gate.finalHold}</span>
        </div>
      )}

      {bypass && (
        <Bypass
          onClose={() => setBypass(false)}
          onPass={() => {
            try {
              localStorage.setItem(PASS_KEY, '1');
            } catch {
              /* private mode: works for this visit */
            }
            setBypass(false);
            setLocked(false);
            setJustOpened(true);
          }}
        />
      )}
    </section>
  );
}

/**
 * A thin gold thread along the bottom: everything arriving. It has its own row under everything else (never on top
 * of the button or the hints), and keeps that row after it's done and fades away, so nothing jumps.
 */
function Download({ p, waiting }: { p: ReturnType<typeof progress>; waiting: boolean }) {
  const done = p.allReady && !waiting;
  const pct = Math.round((waiting ? p.first : p.all) * 100);
  return (
    <div className={`gate-dl${done ? ' is-done' : ''}${waiting ? ' is-waiting' : ''}${p.firstReady ? ' is-first' : ''}`} aria-live="polite" aria-hidden={done || undefined}>
      <div className="gate-dl-bar">
        <span style={{ transform: `scaleX(${done ? 1 : Math.max(0.02, waiting ? p.first : p.all)})` }} />
      </div>
      <p className="gate-dl-text">{done ? '\u00a0' : waiting ? content.gate.arriving(pct) : p.firstReady ? content.gate.readyRest(pct) : content.gate.loading(pct)}</p>
    </div>
  );
}

function Bypass({ onClose, onPass }: { onClose: () => void; onPass: () => void }) {
  const [v, setV] = useState('');
  const [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const k = v.trim().toLowerCase();
    if (config.earlyKeys.some((key) => key.toLowerCase() === k)) return onPass();
    setBad(true);
    vibrate([30, 40, 30]);
    setTimeout(() => setBad(false), 600);
  };
  return (
    <div className="bypass" role="dialog" aria-modal="true" aria-label={content.gate.bypass.title} onClick={onClose}>
      <form className={`bypass-card${bad ? ' is-bad' : ''}`} onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <label className="label" htmlFor="bypass-key">
          {content.gate.bypass.title}
        </label>
        <input ref={input} id="bypass-key" type="password" autoComplete="off" value={v} onChange={(e) => setV(e.target.value)} placeholder={content.gate.bypass.placeholder} />
        <button className="btn btn-solid" type="submit">
          {content.gate.bypass.go}
        </button>
        <p className="bypass-wrong" aria-live="polite">
          {bad ? content.gate.bypass.wrong : ''}
        </p>
      </form>
    </div>
  );
}
