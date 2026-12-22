import { useEffect, useRef } from 'react';
import { Starfield } from '../fx/starfield';
import { pixelRatio, rafLoop } from '../lib/util';

/** `density`: more stars than usual; `mask`: a CSS mask-image (to keep the stars above a page's horizon). */
export function StarfieldLayer({ visible, intensity = 1, density = 1, mask, crisp = false }: { visible: boolean; intensity?: number; density?: number; mask?: string; crisp?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sf = useRef<Starfield | null>(null);

  useEffect(() => {
    const c = ref.current!;
    const s = new Starfield(c);
    sf.current = s;
    const resize = () => s.resize(window.innerWidth, window.innerHeight, Math.min(pixelRatio(), 2));
    resize();
    window.addEventListener('resize', resize);
    const onMove = (e: PointerEvent) => s.parallax(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5);
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  useEffect(() => {
    if (!visible || !sf.current) return;
    const s = sf.current;
    return rafLoop((dt, t) => s.draw(dt, t));
  }, [visible]);

  useEffect(() => {
    if (sf.current) sf.current.intensity = intensity;
  }, [intensity]);

  useEffect(() => {
    sf.current?.setDensity(density);
  }, [density]);

  useEffect(() => {
    if (sf.current) sf.current.crisp = crisp;
  }, [crisp]);

  return <canvas ref={ref} className="starfield" style={{ opacity: visible ? 1 : 0, WebkitMaskImage: mask, maskImage: mask }} aria-hidden="true" />;
}
