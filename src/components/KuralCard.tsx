import { useEffect, useState } from 'react';
import type { Kural } from '../data/kurals';
import './kural-card.css';

interface Props {
  kural: Kural;
  /** appear after this many ms */
  delay?: number;
  /** fold down to a small chip after this many ms (0 = never) */
  foldAfter?: number;
  variant?: 'float' | 'inline' | 'paper';
  className?: string;
}

/** A Thirukkural couplet with its meaning. Floating cards fold into a chip and open again on tap. */
export function KuralCard({ kural, delay = 1200, foldAfter = 0, variant = 'inline', className = '' }: Props) {
  const [shown, setShown] = useState(false);
  const [folded, setFolded] = useState(false);

  useEffect(() => {
    setShown(false);
    setFolded(false);
    const a = setTimeout(() => setShown(true), delay);
    const b = foldAfter ? setTimeout(() => setFolded(true), delay + foldAfter) : 0;
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [kural, delay, foldAfter]);

  return (
    <aside
      className={`kcard kcard-${variant} ${shown ? 'is-shown' : ''} ${folded ? 'is-folded' : ''} ${className}`}
      onPointerDown={(e) => {
        if (variant !== 'float') return;
        e.stopPropagation();
        setFolded((f) => !f);
      }}
      aria-label={`Thirukkural ${kural.n}`}
    >
      <p className="kcard-chip" aria-hidden={!folded}>
        திருக்குறள் {kural.n}
      </p>
      <div className="kcard-body">
        <p className="kcard-ta" lang="ta">
          <span>{kural.ta[0]}</span>
          <span>{kural.ta[1]}</span>
        </p>
        <p className="kcard-en">{kural.en}</p>
        <p className="kcard-num">Thirukkural {kural.n}</p>
      </div>
    </aside>
  );
}
