import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { backgrounds } from '../data/backgrounds';
import { TRACKS } from '../audio/music';
import { content } from '../content';
import './credits.css';

const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])];

/** A film-style credits roll. The Pixabay photographers and musicians get their names in lights. */
export function Credits({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const c = content.credits;
  const photographers = uniq(Object.values(backgrounds).map((b) => b.credit));
  const FILM_SONGS = new Set(['gira-gira', 'gira-gira-film', 'kalla']);
  const musicians = uniq(Object.entries(TRACKS).filter(([id, t]) => !FILM_SONGS.has(id) && t.kind !== 'song').map(([, t]) => t.credit));
  const songs = uniq([...Object.values(TRACKS).filter((t) => t.kind === 'song').map((t) => t.credit), c.song, TRACKS['kalla']?.credit]);

  useEffect(() => {
    const roll = ref.current!.querySelector<HTMLElement>('.cr-roll')!;
    const h = roll.offsetHeight;
    const vh = window.innerHeight;
    const tw = gsap.fromTo(roll, { y: vh }, { y: -h, duration: Math.max(28, (h + vh) / 46), ease: 'none', onComplete: onDone });
    return () => {
      tw.kill();
    };
  }, [onDone]);

  return (
    <div ref={ref} className="credits" onPointerDown={(e) => e.stopPropagation()}>
      <div className="cr-roll">
        <p className="cr-title display">{c.title}</p>
        {c.cast.map(([role, who]) => (
          <div key={role} className="cr-block">
            <p className="cr-role">{role}</p>
            <p className="cr-name">{who}</p>
          </div>
        ))}
        <div className="cr-block">
          <p className="cr-role">{c.photosRole}</p>
          <p className="cr-names">{photographers.join(' · ')}</p>
        </div>
        <div className="cr-block">
          <p className="cr-role">{c.musicRole}</p>
          <p className="cr-names">{musicians.join(' · ')}</p>
        </div>
        <div className="cr-block">
          <p className="cr-role">{c.songRole}</p>
          <p className="cr-names">{songs.join(' · ')}</p>
        </div>
        <div className="cr-block">
          <p className="cr-role">{c.wordsRole}</p>
          <p className="cr-name">{c.words}</p>
        </div>
        <p className="cr-thanks">{c.thanks}</p>
        <p className="cr-bless tamil" lang="ta">
          {content.future.blessing}
        </p>
      </div>
      <button className="btn btn-plain cr-skip" onClick={onDone}>
        {c.skip}
      </button>
    </div>
  );
}
