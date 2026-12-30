// The machine. A crank turns two cams on one shaft. A roller rides on each cam and
// rocks an arm. The two arms meet at the pen.
//
// design() goes backwards, from the line to the cams. run() goes forwards, from the
// cut cams to the line. run() knows nothing about the drawing, so it is an honest test.
import { resample, loop, distanceTo } from './line.js';

const { PI, hypot, cos, sin, atan2, acos, min, max, abs, sqrt } = Math;
const TAU = 2 * PI;
export const STEPS = 1440;                 // crank positions in one turn

// Fixed sizes in mm. The shaft is at 0, 0. Everything on the right mirrors the left.
export const FRAME = {
  pivot: [20, 80],                         // where an arm is pinned: 20 mm left or right of the middle
  upper: 110, fore: 110,                   // pivot to elbow, elbow to pen
  follower: 48,                            // pivot to roller
  paper: { x: 0, y: 240, w: 50, h: 40 },   // the drawing area
  hub: 24,                                 // no cam may be thinner than this
};
export const DEFAULTS = { camSize: 68, roller: 5 };

export const pivotOf = side => [side * FRAME.pivot[0], FRAME.pivot[1]];

/** Arm angle that puts the pen at p. side -1 is the left arm. Elbows point outwards. */
export function reach(p, side) {
  const [bx, by] = pivotOf(side), dx = p[0] - bx, dy = p[1] - by, d = hypot(dx, dy);
  const { upper: a, fore: b } = FRAME;
  if (d > a + b || d < abs(a - b)) return NaN;
  return atan2(dy, dx) - side * acos((a * a + d * d - b * b) / (2 * a * d));
}
export const elbow = (angle, side) => {
  const [x, y] = pivotOf(side);
  return [x + FRAME.upper * cos(angle), y + FRAME.upper * sin(angle)];
};
/** Where the pen is, for two arm angles. */
export function pen(left, right) {
  const a = elbow(left, -1), b = elbow(right, 1), dx = b[0] - a[0], dy = b[1] - a[1], d = hypot(dx, dy);
  const h2 = FRAME.fore ** 2 - d * d / 4;
  if (h2 < 0) return [NaN, NaN];
  const h = sqrt(h2);
  return [(a[0] + b[0]) / 2 - dy / d * h, (a[1] + b[1]) / 2 + dx / d * h];
}
export const rollerAt = (angle, bend, side) => {
  const [x, y] = pivotOf(side);
  return [x + FRAME.follower * cos(angle + bend), y + FRAME.follower * sin(angle + bend)];
};

// Choose when the pen is where. The pen slows down in corners and wherever an arm must
// swing far, because a slow pen makes a gentle cam.
function timing(path) {
  const n = path.length - 1, ang = [-1, 1].map(s => path.map(p => reach(p, s)));
  const at = (a, i) => a[((i % n) + n) % n];
  let w = Array.from({ length: n }, (_, i) => {
    const swing = max(...ang.map(a => abs(a[i + 1] - a[i])));
    const p = at(path, i - 4), q = at(path, i), r = at(path, i + 4);
    let turn = abs(atan2(r[1] - q[1], r[0] - q[0]) - atan2(q[1] - p[1], q[0] - p[0]));
    if (turn > PI) turn = TAU - turn;
    return { swing, turn };
  });
  const mean = w.reduce((s, v) => s + v.swing, 0) / n;
  let cost = w.map(v => v.swing / mean + 0.25 + 1.6 * v.turn ** 1.5);
  for (let k = 0; k < 3; k++) cost = cost.map((_, i) => {
    let s = 0;
    for (let j = -6; j <= 6; j++) s += at(cost, i + j) * (7 - abs(j));
    return s / 49;
  });
  const sum = [0];
  for (const c of cost) sum.push(sum.at(-1) + c);
  const out = [];
  for (let k = 0, i = 0; k < STEPS; k++) {
    const want = sum[n] * k / STEPS;
    while (sum[i + 1] < want) i++;
    const t = (want - sum[i]) / (sum[i + 1] - sum[i]);
    out.push([path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t]);
  }
  return out;
}

// Cut a cam the way a cutter with the shape of the roller would do it. For each direction,
// the card ends where the cutter first enters. Corners that are too tight get cut away here.
function cut(centres, r) {
  const rim = new Float64Array(STEPS).fill(Infinity);
  const n = centres.length;
  for (let k = 0; k < n; k++) {
    const [ax, ay] = centres[k], [bx, by] = centres[(k + 1) % n];
    const sub = max(1, Math.ceil(hypot(bx - ax, by - ay) / 0.4));
    for (let s = 0; s < sub; s++) {
      const x = ax + (bx - ax) * s / sub, y = ay + (by - ay) * s / sub, d = hypot(x, y);
      if (d <= r) return null;
      const mid = atan2(y, x), half = Math.asin(r / d);
      const from = Math.ceil((mid - half) / TAU * STEPS), to = Math.floor((mid + half) / TAU * STEPS);
      for (let i = from; i <= to; i++) {
        const off = i * TAU / STEPS - mid, q = d * cos(off) - sqrt(max(0, r * r - (d * sin(off)) ** 2));
        const j = ((i % STEPS) + STEPS) % STEPS;
        if (q < rim[j]) rim[j] = q;
      }
    }
  }
  return rim;
}

/** From a line on the paper to two cams. */
export function design(line, { camSize = DEFAULTS.camSize, roller = DEFAULTS.roller } = {}) {
  const { pts, closed } = loop(line);
  const path = timing(resample(pts, 2401));
  const cams = [-1, 1].map(side => {
    const angles = path.map(p => reach(p, side));
    if (angles.some(Number.isNaN)) throw new Error('The line leaves the reach of the arms');
    const middle = (min(...angles) + max(...angles)) / 2;
    // Bend the arm so that the roller sits at the chosen distance from the shaft at mid swing.
    const [px, py] = pivotOf(side), D = hypot(px, py), L = FRAME.follower, R = camSize;
    if (R > D + L || R < abs(D - L)) throw new Error('No such cam size');
    const bend = atan2(-py, -px) + side * acos((D * D + L * L - R * R) / (2 * D * L)) - middle;
    const centres = angles.map((a, k) => {
      const [x, y] = rollerAt(a, bend, side), t = k * TAU / STEPS;
      return [x * cos(t) + y * sin(t), -x * sin(t) + y * cos(t)];    // as seen by the turning cam
    });
    const rim = cut(centres, roller);
    if (!rim || rim.some(v => !(v >= FRAME.hub))) throw new Error('The cam is too thin at the shaft');
    return { side, bend, rim, start: angles[0], lift: FRAME.follower * (max(...angles) - min(...angles)) };
  });
  return { path, closed, cams, roller };
}

export const rimPoints = cam => Array.from(cam.rim, (r, i) => [r * cos(i * TAU / STEPS), r * sin(i * TAU / STEPS)]);

// Lower the roller onto the card until it touches.
function rest(cam, pts, turn, r, guess) {
  const c = cos(turn), s = sin(turn);
  const gap = angle => {
    const [x, y] = rollerAt(angle, cam.bend, cam.side), u = x * c + y * s, v = -x * s + y * c;
    const d = hypot(u, v), mid = Math.round(atan2(v, u) / TAU * STEPS), span = Math.ceil((r + 9) / max(d - 9, 9) / TAU * STEPS);
    let best = Infinity;
    for (let i = mid - span; i <= mid + span; i++) {
      const p = pts[((i % STEPS) + STEPS) % STEPS], e = (p[0] - u) ** 2 + (p[1] - v) ** 2;
      if (e < best) best = e;
    }
    const inside = d < cam.rim[((mid % STEPS) + STEPS) % STEPS];
    return (inside ? -sqrt(best) : sqrt(best)) - r;
  };
  // Turning the arm by side * + moves the roller towards the shaft.
  const inward = cam.inward;
  let lo = -0.12, hi = 0.12;                 // lo is clear of the card, hi is inside it
  while (gap(guess + lo * inward) < 0) lo -= 0.1;
  while (gap(guess + hi * inward) > 0) hi += 0.1;
  for (let k = 0; k < 22; k++) {
    const m = (lo + hi) / 2;
    if (gap(guess + m * inward) > 0) lo = m; else hi = m;
  }
  return guess + (lo + hi) / 2 * inward;
}

/** Turn the crank once and record what the cut cams really do. */
export function run({ cams, roller }, every = 4) {
  const angles = cams.map(cam => {
    const pts = rimPoints(cam);
    const d = a => hypot(...rollerAt(a, cam.bend, cam.side));
    cam.inward = d(cam.start + 0.01) < d(cam.start) ? 1 : -1;
    const out = [];
    let g = cam.start;
    for (let k = 0; k < STEPS; k += every) out.push(g = rest(cam, pts, k * TAU / STEPS, roller, g));
    return out;
  });
  const trace = angles[0].map((a, k) => pen(a, angles[1][k]));
  return { angles, trace, every };
}

/** How far the drawn line strays from the wanted one, and how much of the wanted line is missed. */
export function judge(drawing, trace) {
  const line = loop(drawing).pts, back = [...trace, trace[0]];
  const a = trace.map(p => distanceTo(line, p)), b = resample(line, 300).map(p => distanceTo(back, p));
  const all = [...a, ...b];
  return { worst: max(...all), mean: all.reduce((s, v) => s + v, 0) / all.length };
}

/** The steepest push between roller and cam, in degrees. Above about 40 a card machine jams. */
export function steepest({ cams }, { angles, every }) {
  let worst = 0;
  cams.forEach((cam, c) => {
    const A = angles[c], n = A.length;
    for (let k = 0; k < n; k++) {
      const p = rollerAt(A[k], cam.bend, cam.side), da = (A[(k + 1) % n] - A[(k - 1 + n) % n]) / (2 * every * TAU / STEPS);
      const [px, py] = pivotOf(cam.side), rx = p[0] - px, ry = p[1] - py;
      // Speed of the roller centre, seen from the turning cam, is along the cam's edge.
      const tx = -ry * da + p[1], ty = rx * da - p[0], t = hypot(tx, ty) || 1;
      const nx = -ty / t, ny = tx / t;               // the push
      const mx = -ry / FRAME.follower, my = rx / FRAME.follower;   // the way the arm can move
      worst = max(worst, acos(min(1, abs(nx * mx + ny * my))) * 180 / PI);
    }
  });
  return worst;
}

/** The same machine, cut by an unsteady hand. slip is the largest cutting error in mm. */
export function roughCut(machine, slip) {
  if (!slip) return machine;
  return { ...machine, cams: machine.cams.map((cam, c) => {
    const wave = i => { let s = 0; for (let k = 1; k <= 9; k++) s += sin(i * TAU / STEPS * (5 * k + c) + k * k * 1.7 + c); return s / 4.6; };
    return { ...cam, rim: cam.rim.map((r, i) => r + slip * max(-1, min(1, wave(i)))) };
  }) };
}
