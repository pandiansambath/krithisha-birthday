import { useEffect, useState } from 'react';
import { backgrounds, type BgId } from '../data/backgrounds';

/** How a scene wants its photograph: which one, how dark, how soft, tinted toward what. */
export interface BackdropLook {
  id: BgId | null;
  /** a different photo for tall phone screens */
  portrait?: BgId;
  /** 0..1 darkness laid over the photo so text stays readable */
  dim?: number;
  blur?: number;
  /** colour of the dimming layer */
  tint?: string;
  /** slow drift: zoom in, zoom out, or hold still */
  drift?: 'in' | 'out' | 'none';
}

interface Layer {
  key: number;
  look: BackdropLook;
  id: BgId;
  on: boolean;
}

let keySeq = 0;

const pickId = (look: BackdropLook): BgId | null => {
  if (!look.id) return null;
  if (look.portrait && window.innerWidth / window.innerHeight < 0.8) return look.portrait;
  return look.id;
};

/** Full-screen photographs behind every scene, crossfading as the story moves on. */
export function BackdropLayer({ look }: { look: BackdropLook }) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const id = pickId(look);
  const sig = `${id}|${look.dim}|${look.blur}|${look.tint}`;

  useEffect(() => {
    if (!id) {
      setLayers((ls) => ls.map((l) => ({ ...l, on: false })));
      const t = setTimeout(() => setLayers([]), 1600);
      return () => clearTimeout(t);
    }
    const key = ++keySeq;
    const img = new Image();
    img.src = backgrounds[id].src;
    let cancelled = false;
    setLayers((ls) => [...ls.filter((l) => l.on || l.key === key), { key, look, id, on: false }]);
    img
      .decode()
      .catch(() => {})
      .then(() => {
        if (cancelled) return;
        setLayers((ls) => ls.map((l) => ({ ...l, on: l.key === key })));
        setTimeout(() => setLayers((ls) => ls.filter((l) => l.key === key)), 1600);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  return (
    <div className="backdrop" aria-hidden="true">
      {layers.map((l) => {
        const b = backgrounds[l.id];
        const [fx, fy] = b.focal;
        return (
          <div key={l.key} className={`bd-layer${l.on ? ' on' : ''}`} style={{ backgroundImage: `url(${b.lqip})`, backgroundPosition: `${fx * 100}% ${fy * 100}%` }}>
            <img
              src={b.src}
              alt=""
              decoding="async"
              className={`bd-img drift-${l.look.drift ?? 'in'}`}
              style={{
                objectPosition: `${fx * 100}% ${fy * 100}%`,
                transformOrigin: `${fx * 100}% ${fy * 100}%`,
                filter: l.look.blur ? `blur(${l.look.blur}px)` : undefined,
              }}
            />
            <div className="bd-shade" style={{ background: l.look.tint ?? '#05060f', opacity: l.look.dim ?? 0.3 }} />
          </div>
        );
      })}
    </div>
  );
}
