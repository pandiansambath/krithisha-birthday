import { useEffect, useRef } from 'react';
import { content } from '../content';
import type { Pending } from '../lib/progress';

/** "There's still more here": asked when the top arrow would skip a part she hasn't finished yet. */
export function AskNext({ ask, nextName, onStay, onGo }: { ask: Pending; nextName: string; onStay: () => void; onGo: () => void }) {
  const stayRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    stayRef.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onStay();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onStay]);
  // nothing under the box reacts to these taps (a memory turning, a candle going out)
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div
      className="ask-next"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-next-title"
      onPointerDown={stop}
      onClick={(e) => {
        e.stopPropagation();
        onStay();
      }}
    >
      <div className="ask-next-card" onPointerDown={stop} onClick={stop}>
        <h2 id="ask-next-title" className="ask-next-title">
          {ask.title}
        </h2>
        <p className="ask-next-detail">{ask.detail}</p>
        <div className="ask-next-actions">
          <button ref={stayRef} className="btn btn-solid" onClick={onStay}>
            {content.ask.stay}
          </button>
          <button className="btn ask-next-go" onClick={onGo}>
            {ask.go ?? content.ask.go(nextName)}
          </button>
        </div>
      </div>
    </div>
  );
}
