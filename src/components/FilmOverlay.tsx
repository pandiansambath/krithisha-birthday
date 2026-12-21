import { assetUrl } from '../lib/assets';
import { useEffect, useRef, useState } from 'react';
import { music } from '../audio/music';
import { content } from '../content';
import './film-overlay.css';

/** a lighter copy streams in the page; the full-quality film is what she saves */
export const FILM_SRC = 'film/birthday-film-web.mp4';
export const FILM_FULL = 'film/birthday-film.mp4';
export const FILM_POSTER = 'film/birthday-film-poster.jpg';

/** True when the rendered film is on the server (it is made separately: scripts/film). */
export async function filmAvailable(): Promise<boolean> {
  try {
    const r = await fetch(FILM_SRC, { method: 'HEAD' });
    return r.ok && !(r.headers.get('content-type') ?? '').includes('text/html');
  } catch {
    return false;
  }
}

/** The birthday film, full screen, with its own sound. */
export function FilmOverlay({ onClose }: { onClose: () => void }) {
  // the copy the front page downloaded, when it's in (fixed for as long as the overlay is open)
  const [filmSrc] = useState(() => assetUrl(FILM_SRC));
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    music.stop(0.9); // the film's own song fades in under it
    const v = video.current!;
    v.play().catch(() => {
      /* the controls are there if autoplay with sound is refused */
    });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      v.pause();
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="film-overlay" role="dialog" aria-modal="true" aria-label={content.film.title} onPointerDown={(e) => e.stopPropagation()}>
      <video ref={video} className="film-video" src={filmSrc} poster={FILM_POSTER} controls playsInline preload="auto" />
      <div className="film-bar">
        <a className="btn btn-plain" href={FILM_FULL} download={content.film.fileName}>
          {content.film.save}
        </a>
        <button className="btn btn-plain" onClick={onClose}>
          {content.film.close}
        </button>
      </div>
    </div>
  );
}
