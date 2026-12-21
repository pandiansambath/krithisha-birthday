import { forwardRef, useEffect, useRef, type CSSProperties, type HTMLAttributes } from 'react';
import { clamp } from '../lib/util';
import { photo } from '../data/story';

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
  eager?: boolean;
}

export const Polaroid = forwardRef<HTMLElement, Props>(function Polaroid(
  { photoId, note, width, tilt = 0, aspect, live, playing, showLiveBadge, liveLabel = 'Live', eager, className, style, children, ...rest },
  ref,
) {
  const p = photo(photoId);
  const a = aspect ?? clamp(p.w / p.h, 0.68, 1.3);
  const inner = width * (1 - 0.11);
  const videoRef = useRef<HTMLVideoElement>(null);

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
      {...rest}
    >
      <div
        className={`polaroid-photo ${playing ? 'is-live' : ''}`}
        style={{ height: inner / a, backgroundImage: `url(${p.lqip})` }}
      >
        <img
          src={width > 320 ? p.md : p.sm}
          srcSet={`${p.sm} 560w, ${p.md} 1080w, ${p.src} ${p.w}w`}
          sizes={`${Math.round(inner)}px`}
          alt=""
          draggable={false}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          style={{ objectPosition: `${p.focal[0] * 100}% ${p.focal[1] * 100}%` }}
        />
        {live && p.live && (
          <video ref={videoRef} src={p.live} muted playsInline loop preload="auto" style={{ objectPosition: `${p.focal[0] * 100}% ${p.focal[1] * 100}%` }} />
        )}
        {showLiveBadge && p.live && (
          <span className="live-badge">
            <i />
            {liveLabel}
          </span>
        )}
        {children}
      </div>
      {note && <figcaption className="polaroid-note">{note}</figcaption>}
    </figure>
  );
});
