import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { makeKolam } from '../fx/kolam';

interface Props {
  cols?: number;
  rows?: number;
  /** rendered width in px */
  size?: number;
  color?: string;
  dotColor?: string;
  stroke?: number;
  /** animate: dots first, then the line, the way a kolam is drawn at dawn */
  play?: boolean;
  duration?: number;
  delay?: number;
  onDone?: () => void;
  className?: string;
  glow?: boolean;
  still?: boolean;
}

export function Kolam({
  cols = 4,
  rows = 5,
  size = 180,
  color = 'var(--zari)',
  dotColor = 'var(--malli)',
  stroke = 2.4,
  play = true,
  duration = 2.6,
  delay = 0,
  onDone,
  className,
  glow = true,
  still = false,
}: Props) {
  const geom = useMemo(() => makeKolam(cols, rows, 40), [cols, rows]);
  const pathRef = useRef<SVGPathElement>(null);
  const dotsRef = useRef<SVGGElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const pad = 14;
  const vbW = geom.width + pad * 2;
  const vbH = geom.height + pad * 2;

  useEffect(() => {
    const path = pathRef.current!;
    const dots = dotsRef.current ? Array.from(dotsRef.current.children) : [];
    const len = path.getTotalLength();
    if (still) {
      gsap.set(path, { strokeDasharray: 'none', strokeDashoffset: 0 });
      gsap.set(dots, { scale: 1, opacity: 1 });
      return;
    }
    gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
    gsap.set(dots, { scale: 0, opacity: 0, transformOrigin: '50% 50%', transformBox: 'fill-box' });
    if (!play) return;
    const cx = geom.width / 2;
    const cy = geom.height / 2;
    const tl = gsap.timeline({ delay, onComplete: () => done.current?.() });
    tl.to(dots, {
      scale: 1,
      opacity: 1,
      duration: 0.35,
      ease: 'back.out(3)',
      stagger: (i: number) => {
        const [x, y] = geom.dots[i];
        return Math.hypot(x - cx, y - cy) / 260;
      },
    });
    tl.to(path, { strokeDashoffset: 0, duration, ease: 'power1.inOut' }, '-=0.1');
    return () => {
      tl.kill();
    };
  }, [geom, play, duration, delay, still]);

  return (
    <svg
      className={className}
      width={size}
      height={(size * vbH) / vbW}
      viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`}
      aria-hidden="true"
      style={glow ? { filter: 'drop-shadow(0 0 6px rgba(216,162,74,0.55))', overflow: 'visible' } : { overflow: 'visible' }}
    >
      <path ref={pathRef} d={geom.path} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
      <g ref={dotsRef}>
        {geom.dots.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2.6} fill={dotColor} />
        ))}
      </g>
    </svg>
  );
}
