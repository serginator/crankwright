// Lines: resampling, smoothing and fitting a drawing to the paper. Points are [x, y] in mm, y up.
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function length(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

/** n points at equal spacing, both ends included. */
export function resample(pts, n) {
  const total = length(pts), out = [pts[0]];
  let i = 1, done = 0;
  for (let k = 1; k < n - 1; k++) {
    const want = total * k / (n - 1);
    while (i < pts.length - 1 && done + dist(pts[i - 1], pts[i]) < want) { done += dist(pts[i - 1], pts[i]); i++; }
    out.push(lerp(pts[i - 1], pts[i], (want - done) / (dist(pts[i - 1], pts[i]) || 1)));
  }
  out.push(pts.at(-1));
  return out;
}

/** Take the shake out of a hand-drawn line. The ends stay where they are. */
export function steady(pts, rounds) {
  let p = pts;
  for (let r = 0; r < rounds; r++) {
    p = p.map((q, i) => i === 0 || i === p.length - 1 ? q
      : [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4]);
  }
  return p;
}

/** Scale and centre a line in a box { x, y, w, h } around its centre x, y. */
export function fit(pts, box) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min(box.w / Math.max(x1 - x0, 1e-6), box.h / Math.max(y1 - y0, 1e-6));
  return pts.map(([x, y]) => [box.x + (x - (x0 + x1) / 2) * k, box.y + (y - (y0 + y1) / 2) * k]);
}

/** A closed line runs once around. An open line runs to its end and back over itself. */
export function loop(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const closed = dist(pts[0], pts.at(-1)) < 0.07 * size;
  return closed ? { closed, pts: [...pts, pts[0]] } : { closed, pts: [...pts, ...pts.slice(0, -1).reverse()] };
}

/** Distance from a point to a line. */
export function distanceTo(pts, [x, y]) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    best = Math.min(best, (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2);
  }
  return Math.sqrt(best);
}
