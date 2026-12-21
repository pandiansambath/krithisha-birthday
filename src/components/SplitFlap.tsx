import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/engine';
import './split-flap.css';

const pad = (n: number) => String(n).padStart(2, '0');

const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One card of an airport board. When its character changes, the top half falls and the new one lands. */
function Flap({ ch, sound }: { ch: string; sound: number }) {
  const [s, setS] = useState({ cur: ch, prev: ch, n: 0, anim: false });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setS((o) => (o.cur === ch ? o : { cur: ch, prev: reduced ? ch : o.cur, n: o.n + 1, anim: !reduced }));
    if (sound > 0 && audio.ready) audio.flap(sound);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ch]);
  const settle = () => setS((o) => ({ ...o, prev: o.cur, anim: false }));
  return (
    <span className="flap" aria-hidden="true">
      <span className="flap-half flap-top">
        <span>{s.cur}</span>
      </span>
      <span className="flap-half flap-bottom">
        <span>{s.prev}</span>
      </span>
      {s.anim && (
        <>
          <span key={`t${s.n}`} className="flap-half flap-top flap-fold-top">
            <span>{s.prev}</span>
          </span>
          <span key={`b${s.n}`} className="flap-half flap-bottom flap-fold-bottom" onAnimationEnd={(e) => e.animationName === 'flap-land' && settle()}>
            <span>{s.cur}</span>
          </span>
        </>
      )}
    </span>
  );
}

/** Days, hours, minutes and seconds on a split-flap board. */
export function SplitFlap({ ms }: { ms: number }) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const units: [string, string, number][] = [
    [pad(Math.min(99, Math.floor(s / 86400))), s >= 172800 ? 'days' : 'day', 0.9],
    [pad(Math.floor((s % 86400) / 3600)), 'hours', 0.7],
    [pad(Math.floor((s % 3600) / 60)), 'minutes', 0.5],
    [pad(s % 60), 'seconds', 0.22],
  ];
  const label = `${Math.floor(s / 86400)} days, ${Math.floor((s % 86400) / 3600)} hours, ${Math.floor((s % 3600) / 60)} minutes and ${s % 60} seconds to go`;
  return (
    <div className="board" role="timer" aria-label={label}>
      {units.map(([v, name, loud], i) => (
        <div className="board-unit" key={name + i}>
          <div className="board-cards">
            <Flap ch={v[0]} sound={loud * 1.2} />
            <Flap ch={v[1]} sound={loud} />
          </div>
          <span className="board-label">{name}</span>
        </div>
      ))}
    </div>
  );
}
