import { useEffect, useRef, useState, type ReactElement } from 'react';
import { audio } from '../audio/engine';
import { content } from '../content';
import { vibrate } from '../lib/util';
import './hint-cards.css';

type Icon = 'lock' | 'balloon' | 'book' | 'cake' | 'note' | 'film';

const ICONS: Record<Icon, ReactElement> = {
  lock: (
    <>
      <rect x="6" y="11" width="12" height="9" rx="2" />
      <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
      <circle cx="12" cy="15.5" r="1.2" />
    </>
  ),
  balloon: (
    <>
      <path d="M12 3c3.3 0 6 2.6 6 6.2 0 3.7-3 6.8-6 6.8s-6-3.1-6-6.8C6 5.6 8.7 3 12 3z" />
      <path d="M11 16l1 1.4 1-1.4M12 17.4c-.6 1.4.8 2.2 0 3.6" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5C6.5 4.5 9.5 4.6 12 6c2.5-1.4 5.5-1.5 8-.5v13c-2.5-1-5.5-.9-8 .5-2.5-1.4-5.5-1.5-8-.5z" />
      <path d="M12 6v13" />
    </>
  ),
  cake: (
    <>
      <path d="M5 20h14v-6.5a1.5 1.5 0 0 0-1.5-1.5h-11A1.5 1.5 0 0 0 5 13.5z" />
      <path d="M5 15.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0" />
      <path d="M12 12V9M12 7.2c-.9-.9-.2-2.2 0-3 .2.8.9 2.1 0 3z" />
    </>
  ),
  note: (
    <>
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </>
  ),
  film: (
    <>
      <rect x="3.5" y="6" width="17" height="12" rx="2" />
      <path d="M10 9.5v5l4.2-2.5z" />
    </>
  ),
};

const fmtTime = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
const dayKey = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(ms);

function opensIn(at: number, now: number) {
  const left = at - now;
  if (left < 60 * 60000) return `opens in ${Math.max(1, Math.ceil(left / 60000))} min`;
  const when = fmtTime.format(at).replace(':00', '').replace(' ', '\u202f').toLowerCase();
  return dayKey(at) === dayKey(now) ? `opens at ${when}` : `opens tomorrow, ${when}`;
}

/** Hints that unlock one by one on the way to midnight. Tap an open one to turn it over. */
export function HintCards({ now }: { now: number }) {
  const [turned, setTurned] = useState<Record<number, boolean>>({});
  const [shake, setShake] = useState(-1);
  const wasOpen = useRef<boolean[]>([]);
  const hints = content.gate.hints;

  // a soft chime when a hint unlocks while she's watching
  useEffect(() => {
    hints.forEach((h, i) => {
      const open = now >= Date.parse(h.at);
      if (wasOpen.current[i] === false && open && audio.ready) audio.chime();
      wasOpen.current[i] = open;
    });
  }, [now, hints]);

  return (
    <ol className="hints" aria-label="Hints">
      {hints.map((h, i) => {
        const at = Date.parse(h.at);
        const open = now >= at;
        const isTurned = open && turned[i];
        return (
          <li key={i}>
            <button
              className={`hint${open ? ' is-open' : ''}${isTurned ? ' is-turned' : ''}${shake === i ? ' is-shake' : ''}`}
              onClick={() => {
                if (!open) {
                  setShake(i);
                  vibrate(12);
                  setTimeout(() => setShake(-1), 450);
                  return;
                }
                vibrate(8);
                setTurned((t) => ({ ...t, [i]: !t[i] }));
              }}
              aria-label={open ? (isTurned ? h.text : 'Hint, tap to read') : `Hint ${i + 1}, ${opensIn(at, now)}`}
            >
              <span className="hint-inner">
                <span className="hint-face hint-front">
                  <span className="hint-no">{String(i + 1).padStart(2, '0')}</span>
                  <svg className="hint-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {ICONS[h.icon as Icon]}
                  </svg>
                  <span className="hint-state">{open ? 'tap to read' : opensIn(at, now)}</span>
                </span>
                <span className="hint-face hint-back">
                  <span className="hint-text">{h.text}</span>
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
