// Sikku (pulli) kolam generator.
// A grid of dots; one continuous line runs diagonally between them, bouncing off the border like a light ray
// between mirrors (the "mirror curve" construction). Inside the grid the strands cross between neighbouring
// dots; at the border the line swings round the outer dot in a perfect loop (three-quarter loops at corners).
// Straight runs are exactly tangent to the loops, so the drawing is one smooth stroke.
// With gcd(cols, rows) = 1 the whole kolam is a single unbroken line, as it is traditionally drawn.

export interface KolamGeom {
  path: string;
  dots: [number, number][];
  width: number;
  height: number;
  loops: number;
}

type V = [number, number];

export function makeKolam(cols: number, rows: number, spacing = 40): KolamGeom {
  const W = 2 * cols;
  const H = 2 * rows;
  const total = 4 * cols * rows;
  const sc = spacing / 2; // doubled grid units → px
  const r = Math.SQRT2 / 2; // loop radius in doubled units (= spacing·√2/4)
  const isBorder = (p: V) => p[0] === 0 || p[0] === W || p[1] === 0 || p[1] === H;
  const seen = new Set<string>();
  const paths: string[] = [];
  let loops = 0;

  const starts: [number, number, number, number][] = [];
  for (let x = 2; x < W; x += 2) for (let y = 1; y < H; y += 2) starts.push([x, y, 1, 1], [x, y, 1, -1], [x, y, -1, 1], [x, y, -1, -1]);
  if (!starts.length) starts.push([1, 2, 1, 1]);

  for (const [sx, sy, sdx, sdy] of starts) {
    if (seen.size >= total) break;
    if (seen.has(`${sx},${sy},${sdx},${sdy}`)) continue;
    const P: V[] = [];
    const D: V[] = [];
    const C: V[] = [];
    let px = sx, py = sy, dx = sdx, dy = sdy, guard = 0;
    do {
      seen.add(`${px},${py},${dx},${dy}`);
      P.push([px, py]);
      D.push([dx, dy]);
      C.push(px % 2 === 0 ? [px + dx, py] : [px, py + dy]);
      px += dx;
      py += dy;
      if (px === 0 || px === W) dx = -dx;
      if (py === 0 || py === H) dy = -dy;
    } while (!(px === sx && py === sy && dx === sdx && dy === sdy) && ++guard < total + 4);

    const n = P.length;
    const at = <T,>(a: T[], i: number) => a[((i % n) + n) % n];
    const foot = (p: V, d: V, c: V): V => {
      const len = Math.hypot(d[0], d[1]);
      const u: V = [d[0] / len, d[1] / len];
      const t = (c[0] - p[0]) * u[0] + (c[1] - p[1]) * u[1];
      return [p[0] + u[0] * t, p[1] + u[1] * t];
    };
    const f = (v: number) => (v * sc).toFixed(2);
    const R = (r * sc).toFixed(2);
    const segs: string[] = [];
    let first: V | null = null;
    for (let k = 0; k < n; k++) {
      if (!isBorder(P[k]) || isBorder(at(P, k - 1))) continue; // start of a border run
      let k2 = k;
      while (isBorder(at(P, k2 + 1))) k2++;
      const dot = C[k];
      const before = at(P, k - 1);
      const dIn = at(D, k - 1);
      const after = at(P, k2 + 1);
      const dOut = at(D, k2);
      const tIn = foot(before, dIn, dot);
      const tOut = foot(after, dOut, dot);
      const cw = dIn[0] * -(tIn[1] - dot[1]) + dIn[1] * (tIn[0] - dot[0]) > 0 ? 1 : 0;
      const large = k2 > k ? 1 : 0;
      if (!first) first = tIn;
      segs.push(`L ${f(tIn[0])} ${f(tIn[1])} A ${R} ${R} 0 ${large} ${cw} ${f(tOut[0])} ${f(tOut[1])}`);
    }
    if (!first) continue;
    paths.push(`M ${f(first[0])} ${f(first[1])} ${segs.join(' ').replace(/^L [^A]+/, '')} Z`);
    loops++;
    if (loops > 12) break;
  }

  const dots: [number, number][] = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) dots.push([(2 * i + 1) * sc, (2 * j + 1) * sc]);
  return { path: paths.join(' '), dots, width: cols * spacing, height: rows * spacing, loops };
}
