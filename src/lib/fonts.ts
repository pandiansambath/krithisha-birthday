/** One place for the type system, for CSS and for text drawn on canvases. */
export const FONTS = {
  /** display and reading serif; Tamil falls through to Noto Serif Tamil */
  serif: '"Bodoni Moda Variable", "Noto Serif Tamil Variable", Georgia, serif',
  /** her name and a few flourishes */
  script: '"Great Vibes", "Bodoni Moda Variable", cursive',
  /** buttons, labels, small print */
  sans: '"Jost Variable", system-ui, -apple-system, "Segoe UI", sans-serif',
  /** handwriting on photos and notes; Tamil handwriting falls through to Kavivanar */
  hand: '"Caveat Variable", Kavivanar, cursive',
  tamil: '"Noto Serif Tamil Variable", serif',
};

/** Make sure a face is ready before drawing it on a canvas. */
export function fontReady(spec: string, sample?: string) {
  return document.fonts?.load(spec, sample).catch(() => []) ?? Promise.resolve([]);
}
