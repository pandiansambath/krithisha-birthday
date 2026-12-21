import { useEffect, useRef, useState } from 'react';
import { backgrounds, type BgId } from '../data/backgrounds';
import { firstVideo, videoSource } from '../data/videos';

/** How a scene wants its backdrop: which photo (or clip), how dark, tinted toward what. */
export interface BackdropLook {
  id: BgId | null;
  /** a different photo for tall phone screens */
  portrait?: BgId;
  /** clips to prefer over the photo, first one that exists wins (see assets-raw/videos) */
  video?: string[];
  /** 0..1 darkness laid over the picture so text stays readable */
  dim?: number;
  /** colour of the dimming layer */
  tint?: string;
  /** slow drift: zoom in, zoom out, or hold still (only ever within the picture's real resolution) */
  drift?: 'in' | 'out' | 'none';
  /** where to anchor the landscape clip on wide screens (CSS object-position), when its focal point isn't right */
  pos?: string;
}

interface Layer {
  key: number;
  look: BackdropLook;
  id: BgId | null;
  video: string | null;
  on: boolean;
}

let keySeq = 0;

const pickId = (look: BackdropLook): BgId | null => {
  if (!look.id) return null;
  if (look.portrait && window.innerWidth / window.innerHeight < 0.8) return look.portrait;
  return look.id;
};

/** How wide the picture is drawn (object-fit: cover), in device pixels. */
function coverWidth(w: number, h: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return Math.max(vw, (vh * w) / h) * (window.devicePixelRatio || 1);
}

/** Full-screen photographs and clips behind every scene, crossfading as the story moves on. Never blurred. */
export function BackdropLayer({ look }: { look: BackdropLook }) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const id = pickId(look);
  const video = firstVideo(...(look.video ?? []));
  const sig = `${video ?? id}|${look.dim}|${look.tint}`;

  useEffect(() => {
    if (!id && !video) {
      setLayers((ls) => ls.map((l) => ({ ...l, on: false })));
      const t = setTimeout(() => setLayers([]), 1600);
      return () => clearTimeout(t);
    }
    const key = ++keySeq;
    let cancelled = false;
    setLayers((ls) => [...ls.filter((l) => l.on || l.key === key), { key, look, id, video, on: false }]);
    const show = () => {
      if (cancelled) return;
      setLayers((ls) => ls.map((l) => ({ ...l, on: l.key === key })));
      setTimeout(() => setLayers((ls) => ls.filter((l) => l.key === key)), 1600);
    };
    if (video) {
      const poster = new Image();
      poster.src = videoSource(video).poster;
      poster.decode().catch(() => {}).then(show);
    } else if (id) {
      const b = backgrounds[id];
      const img = new Image();
      img.src = b.src2x && coverWidth(b.w, b.h) > b.w * 1.02 ? b.src2x : b.src;
      img.decode().catch(() => {}).then(show);
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  return (
    <div className="backdrop" aria-hidden="true">
      {layers.map((l) => (
        <div key={l.key} className={`bd-layer${l.on ? ' on' : ''}`}>
          {l.video ? <BackdropVideo id={l.video} pos={l.look.pos} /> : l.id ? <BackdropImage id={l.id} drift={l.look.drift ?? 'in'} /> : null}
          <div className="bd-shade" style={{ background: l.look.tint ?? '#05060f', opacity: l.look.dim ?? 0.3 }} />
        </div>
      ))}
    </div>
  );
}

function BackdropImage({ id, drift }: { id: BgId; drift: 'in' | 'out' | 'none' }) {
  const b = backgrounds[id];
  const [fx, fy] = b.focal;
  const ref = useRef<HTMLImageElement>(null);
  const [canDrift, setCanDrift] = useState(false);
  const aspect = b.w / b.h;
  // drawn width for cover: the full viewport width, or the height times the picture's aspect
  const sizes = `(min-aspect-ratio: ${b.w}/${b.h}) 100vw, ${(aspect * 100).toFixed(1)}vh`;
  const check = () => {
    const img = ref.current;
    if (!img) return;
    // drift only if the file has at least 5% more pixels than the screen shows
    setCanDrift(drift !== 'none' && img.naturalWidth >= coverWidth(b.w, b.h) * 1.05);
  };
  return (
    <img
      ref={ref}
      src={b.src}
      srcSet={b.src2x ? `${b.src} ${b.w}w, ${b.src2x} ${b.w2x}w` : undefined}
      sizes={b.src2x ? sizes : undefined}
      alt=""
      decoding="async"
      onLoad={check}
      className={`bd-img drift-${drift}${canDrift ? '' : ' no-drift'}`}
      style={{ objectPosition: `${fx * 100}% ${fy * 100}%`, transformOrigin: `${fx * 100}% ${fy * 100}%` }}
    />
  );
}

function BackdropVideo({ id, pos }: { id: string; pos?: string }) {
  const [tall, setTall] = useState(() => window.innerWidth / window.innerHeight < 0.8);
  const src = videoSource(id, tall);
  const v = { ...src, position: !src.portrait && pos ? pos : src.position };
  const ref = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  // switch between the portrait and landscape cut when the screen turns
  useEffect(() => {
    const on = () => setTall(window.innerWidth / window.innerHeight < 0.8);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.play().catch(() => {
      /* muted autoplay is allowed everywhere; if a data-saver mode blocks it the poster stays */
    });
    // hidden tab: stop decoding; back: carry on
    const vis = () => (document.hidden ? el.pause() : el.play().catch(() => {}));
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [v.src]);
  return (
    <>
      <img className="bd-img no-drift" src={v.poster} alt="" style={{ objectPosition: v.position }} />
      <video
        ref={ref}
        key={v.src}
        className={`bd-img bd-video no-drift${live ? ' is-live' : ''}`}
        src={v.src}
        muted
        loop
        playsInline
        autoPlay
        preload="auto"
        disablePictureInPicture
        onPlaying={() => setLive(true)}
        style={{ objectPosition: v.position }}
      />
    </>
  );
}
