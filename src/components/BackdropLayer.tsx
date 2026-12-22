import { useEffect, useRef, useState } from 'react';
import { backgrounds, type BgId } from '../data/backgrounds';
import { videoSource } from '../data/videos';
import { lookImage, lookVideo, type BackdropLook } from '../data/looks';
import { bgFile } from '../lib/assets';

export type { BackdropLook };

interface Layer {
  key: number;
  look: BackdropLook;
  id: BgId | null;
  video: string | null;
  on: boolean;
}

let keySeq = 0;

/** How wide the picture is drawn (object-fit: cover), in device pixels. */
function coverWidth(w: number, h: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return Math.max(vw, (vh * w) / h) * (window.devicePixelRatio || 1);
}

/** Full-screen photographs and clips behind every scene, crossfading as the story moves on. Never blurred. */
export function BackdropLayer({ look }: { look: BackdropLook }) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const id = lookImage(look);
  const video = lookVideo(look);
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
      const img = new Image();
      img.src = bgFile(backgrounds[id]);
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
          {l.video ? <BackdropVideo id={l.video} pos={l.look.pos} maskP={l.look.maskP} /> : l.id ? <BackdropImage id={l.id} drift={l.look.drift ?? 'in'} /> : null}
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
  const check = () => {
    const img = ref.current;
    if (!img) return;
    // drift only if the file has at least 5% more pixels than the screen shows
    setCanDrift(drift !== 'none' && img.naturalWidth >= coverWidth(b.w, b.h) * 1.05);
  };
  return (
    <img
      ref={ref}
      src={bgFile(b)}
      alt=""
      decoding="async"
      onLoad={check}
      className={`bd-img drift-${drift}${canDrift ? '' : ' no-drift'}`}
      style={{ objectPosition: `${fx * 100}% ${fy * 100}%`, transformOrigin: `${fx * 100}% ${fy * 100}%` }}
    />
  );
}

function BackdropVideo({ id, pos, maskP }: { id: string; pos?: string; maskP?: string }) {
  const [tall, setTall] = useState(() => window.innerWidth / window.innerHeight < 0.8);
  const src = videoSource(id, tall);
  const v = { ...src, position: !src.portrait && pos ? pos : src.position };
  const mask = tall && maskP ? { WebkitMaskImage: maskP, maskImage: maskP } : {};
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
    // Safari checks the muted attribute as well as the property before it allows autoplay
    el.muted = true;
    el.defaultMuted = true;
    const kick = () => {
      if (el.paused && !document.hidden) el.play().catch(() => {});
    };
    kick();
    // a phone in battery-saver mode (iPhone Low Power Mode) refuses autoplay until the first touch: start it then
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('pointerdown', kick, opts);
    window.addEventListener('touchend', kick, opts);
    window.addEventListener('keydown', kick, opts);
    // hidden tab: stop decoding; back: carry on
    const vis = () => (document.hidden ? el.pause() : kick());
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('pointerdown', kick, opts);
      window.removeEventListener('touchend', kick, opts);
      window.removeEventListener('keydown', kick, opts);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [v.src]);
  return (
    <>
      <img className="bd-img no-drift" src={v.poster} alt="" style={{ objectPosition: v.position, ...mask }} />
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
        style={{ objectPosition: v.position, ...mask }}
      />
    </>
  );
}
