// Small shared helpers: math, device tier, haptics, preloading, URL flags.

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Gaussian-ish random in [-1, 1] */
export const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

/** Deterministic pseudo-random from a string (for stable polaroid tilts). */
export function hashRand(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// ── Device / quality ────────────────────────────────────────
const nav = typeof navigator !== 'undefined' ? navigator : ({} as Navigator);
export const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || (nav.maxTouchPoints ?? 0) > 0);
export const isSmallScreen = () => Math.min(window.innerWidth, window.innerHeight) < 600;
export const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export type Tier = 'low' | 'mid' | 'high';
export const tier: Tier = (() => {
  if (typeof window === 'undefined') return 'mid';
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = (nav as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  if (reducedMotion) return 'low';
  if (isTouch) return cores >= 8 && mem >= 6 ? 'mid' : cores <= 4 || mem <= 3 ? 'low' : 'mid';
  return cores >= 6 ? 'high' : 'mid';
})();
export const tierScale = tier === 'high' ? 1 : tier === 'mid' ? 0.75 : 0.5;
export const pixelRatio = () => Math.min(window.devicePixelRatio || 1, tier === 'high' ? 2 : tier === 'mid' ? 2 : 1.5);

// ── Haptics (Android Chrome; silently ignored elsewhere) ────
export function vibrate(pattern: number | number[]) {
  try {
    if (!isTouch) return;
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}

// ── URL flags ───────────────────────────────────────────────
const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
export const flags = {
  preview: params.has('preview') || import.meta.env.VITE_PREVIEW === '1',
  scene: params.get('scene'),
  test: params.has('test'),
};

// ── Preloading ──────────────────────────────────────────────
const cache = new Map<string, Promise<void>>();
export function preloadImage(url: string): Promise<void> {
  if (cache.has(url)) return cache.get(url)!;
  const p = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).finally(() => resolve());
    };
    img.onerror = () => resolve();
    img.src = url;
  });
  cache.set(url, p);
  return p;
}
export async function preloadAll(urls: string[], concurrency = 4) {
  const queue = [...urls];
  const workers = Array.from({ length: concurrency }, async () => {
    while (queue.length) await preloadImage(queue.shift()!);
  });
  await Promise.all(workers);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** requestAnimationFrame loop with dt in seconds; returns stop(). Pauses when the tab is hidden. */
export function rafLoop(fn: (dt: number, t: number) => void): () => void {
  let last = performance.now();
  let id = 0;
  let running = true;
  const frame = (now: number) => {
    if (!running) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    fn(dt, now / 1000);
    id = requestAnimationFrame(frame);
  };
  id = requestAnimationFrame(frame);
  const onVis = () => {
    if (!document.hidden) last = performance.now();
  };
  document.addEventListener('visibilitychange', onVis);
  return () => {
    running = false;
    cancelAnimationFrame(id);
    document.removeEventListener('visibilitychange', onVis);
  };
}

/** Size a canvas to its CSS box × pixel ratio. Returns the CSS size. */
export function fitCanvas(canvas: HTMLCanvasElement, dpr = pixelRatio()) {
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr));
  const h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w: r.width, h: r.height, dpr };
}
