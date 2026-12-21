import { forwardRef, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';
import { clamp } from '../lib/util';
import { photo } from '../data/story';
import { assetUrl, PHOTO_TIER } from '../lib/assets';

interface Props extends HTMLAttributes<HTMLElement> {
  photoId: string;
  note?: string;
  width: number;
  tilt?: number;
  /** fixed aspect (w/h) for the photo window; defaults to the photo's own, clamped */
  aspect?: number;
  live?: boolean;
  playing?: boolean;
  showLiveBadge?: boolean;
  liveLabel?: string;
  /** makes the Live badge a play / pause button (long-presses open the phone's image menu instead) */
  onLiveTap?: () => void;
  eager?: boolean;
}

export const Polaroid = forwardRef<HTMLElement, Props>(function Polaroid(
  { photoId, note, width, tilt = 0, aspect, live, playing, showLiveBadge, liveLabel = 'Live', onLiveTap, eager, className, style, children, ...rest },
  ref,
) {
  const p = photo(photoId);
  const a = aspect ?? clamp(p.w / p.h, 0.68, 1.3);
  const inner = width * (1 - 0.11);
  const videoRef = useRef<HTMLVideoElement>(null);
  // the clip's address is fixed when it first shows (the downloaded copy if it's in)
  const [liveSrc] = useState(() => (p.live ? assetUrl(p.live) : ''));
  // the same file the front page downloaded for this screen (tiny polaroids take the small one)
  const file = width < 190 ? p.sm : p[PHOTO_TIER];

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.currentTime = 0;
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [playing]);

  return (
    <figure
      ref={ref as React.Ref<HTMLElement>}
      className={`polaroid ${className ?? ''}`}
      style={{ '--w': `${width}px`, '--tilt': `${tilt}deg`, ...style } as CSSProperties}
      onContextMenu={(e) => e.preventDefault()}
      {...rest}
    >
      <div
        className={`polaroid-photo ${playing ? 'is-live' : ''}`}
        style={{ height: inner / a, backgroundImage: `url(${p.lqip})` }}
      >
        <img
          src={file}
          alt=""
          draggable={false}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          style={{ objectPosition: `${p.focal[0] * 100}% ${p.focal[1] * 100}%` }}
        />
        {live && p.live && (
          <video ref={videoRef} src={liveSrc} muted playsInline loop preload="auto" disablePictureInPicture style={{ objectPosition: `${p.focal[0] * 100}% ${p.focal[1] * 100}%` }} />
        )}
        {showLiveBadge && p.live && onLiveTap ? (
          <button
            type="button"
            className={`live-badge is-btn${playing ? ' is-playing' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onLiveTap();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              {playing ? <path d="M3 2h2v8H3zM7 2h2v8H7z" fill="currentColor" /> : <path d="M3 1.5l7 4.5-7 4.5z" fill="currentColor" />}
            </svg>
            {liveLabel}
          </button>
        ) : (
          showLiveBadge &&
          p.live && (
            <span className="live-badge">
              <i />
              {liveLabel}
            </span>
          )
        )}
        {children}
      </div>
      {note && <figcaption className="polaroid-note">{note}</figcaption>}
    </figure>
  );
});
