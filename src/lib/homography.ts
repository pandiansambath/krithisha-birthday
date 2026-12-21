// Projective mapping of a rectangle onto any quadrilateral, as a CSS matrix3d().
// Used to lay a gold-foil title onto the cover of a book photographed at an angle.

type P = [number, number];

/** Solve the 8x8 system for the homography taking src[i] to dst[i]. */
function solve(src: P[], dst: P[]) {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * h[k];
    h[r] = s / A[r][r];
  }
  return h; // h0..h7, h8 = 1
}

/**
 * CSS transform that maps an element of size w×h (origin top-left) onto the quad
 * [topLeft, topRight, bottomRight, bottomLeft] given in the same pixel space as the element's parent.
 */
export function quadTransform(w: number, h: number, quad: [P, P, P, P]): string {
  const [a, b, c, d, e, f, g, k] = solve(
    [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ],
    quad,
  );
  // column-major 4x4 for matrix3d
  const m = [a, d, 0, g, b, e, 0, k, 0, 0, 1, 0, c, f, 0, 1];
  return `matrix3d(${m.map((x) => +x.toFixed(10)).join(',')})`;
}

/** How a photo is scaled and placed on screen. */
export interface Frame {
  s: number;
  ox: number;
  oy: number;
  /** true when the photo does not fill the screen and needs a soft fill behind it */
  letterbox: boolean;
}

/**
 * Fill the screen with a photo if possible, but never crop away `region` (in image pixels).
 * `anchorY` is where (0..1 of screen height) the region's centre should sit.
 */
export function frameRegion(
  W: number,
  H: number,
  imgW: number,
  imgH: number,
  region: { x: number; y: number; w: number; h: number },
  maxFillW = 0.94,
  maxFillH = 0.8,
  anchorY = 0.5,
): Frame {
  const cover = Math.max(W / imgW, H / imgH);
  const fit = Math.min((W * maxFillW) / region.w, (H * maxFillH) / region.h);
  const s = Math.min(cover, fit);
  let ox = W / 2 - (region.x + region.w / 2) * s;
  let oy = H * anchorY - (region.y + region.h / 2) * s;
  if (imgW * s >= W) ox = Math.min(0, Math.max(W - imgW * s, ox));
  if (imgH * s >= H) oy = Math.min(0, Math.max(H - imgH * s, oy));
  return { s, ox, oy, letterbox: imgW * s < W - 1 || imgH * s < H - 1 };
}
