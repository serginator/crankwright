import test from 'node:test';
import assert from 'node:assert/strict';
import { design, run, judge, steepest, roughCut, reach, pen, pivotOf, rollerAt, FRAME, STEPS } from '../js/machine.js';
import { fit, resample, loop, length } from '../js/line.js';
import { SHAPES } from '../js/shapes.js';
import { sheets, toPDF, strip, armPoints } from '../js/parts.js';

const box = FRAME.paper;
const made = Object.fromEntries(Object.entries(SHAPES).map(([k, s]) => {
  const line = fit(resample(s, 900), box), m = design(line);
  return [k, { line, m, r: run(m) }];
}));

test('arm angles and pen position are inverse to each other', () => {
  for (const p of [[0, 240], [25, 258], [-25, 228], [12, 240]]) {
    const q = pen(reach(p, -1), reach(p, 1));
    assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9);
  }
});

for (const [k, { line, m, r }] of Object.entries(made)) {
  test(`${k}: the cut cams draw the line again, and the crank can turn`, () => {
    const j = judge(line, r.trace);
    assert.ok(j.worst < 0.3, `worst ${j.worst}`);
    assert.ok(j.mean < 0.03, `mean ${j.mean}`);
    assert.ok(steepest(m, r) < 45, `push ${steepest(m, r)}`);
  });
  test(`${k}: no part hits another`, () => {
    const clear = Math.hypot(...pivotOf(1)) - 3;
    for (const c of m.cams) assert.ok(Math.max(...c.rim) < clear && Math.min(...c.rim) > FRAME.hub);
  });
}

test('the forward run is a real test: a cam from another drawing fails it', () => {
  const mixed = { ...made.cat.m, cams: [made.cat.m.cams[0], made.star.m.cams[1]] };
  assert.ok(judge(made.cat.line, run(mixed).trace).worst > 5);
});

test('the roller touches the card and does not enter it', () => {
  const { m, r } = made.hello;
  m.cams.forEach((cam, c) => r.angles[c].forEach((a, k) => {
    const t = k * r.every * 2 * Math.PI / STEPS, [x, y] = rollerAt(a, cam.bend, cam.side);
    const u = x * Math.cos(t) + y * Math.sin(t), v = -x * Math.sin(t) + y * Math.cos(t);
    let near = Infinity;
    cam.rim.forEach((q, i) => { near = Math.min(near, Math.hypot(q * Math.cos(i * 2 * Math.PI / STEPS) - u, q * Math.sin(i * 2 * Math.PI / STEPS) - v)); });
    assert.ok(Math.abs(near - m.roller) < 0.01, `${near}`);
  }));
});

test('a fat roller loses detail, and a slip of the knife shows on the paper', () => {
  const { line, m } = made.hello;
  const fat = design(line, { roller: 14 });
  assert.ok(judge(line, run(fat).trace).worst > 2 * judge(line, run(m).trace).worst);
  assert.ok(judge(line, run(roughCut(m, 0.5)).trace).worst > 0.5);
});

test('open lines go back over themselves, closed lines do not', () => {
  assert.equal(loop(SHAPES.hello).closed, false);
  assert.equal(loop(SHAPES.cat).closed, true);
  assert.ok(Math.abs(length(loop(SHAPES.hello).pts) - 2 * length(SHAPES.hello)) < 1e-6);
});

test('a bent arm keeps its true lengths and fits its strip', () => {
  const [roller, pivot, el] = armPoints(made.cat.m.cams[0]);
  assert.ok(Math.abs(Math.hypot(...roller) - FRAME.follower) < 1e-9);
  assert.deepEqual([pivot, el], [[0, 0], [0, FRAME.upper]]);
  assert.ok(strip([roller, pivot, el]).every(p => p.every(Number.isFinite)));
});

test('every mark stays on the A4 sheet', () => {
  for (const { m } of Object.values(made)) for (const s of sheets(m, box, 'x')) for (const o of s) {
    const pts = o.ring ? [[o.ring[0] - o.ring[2], o.ring[1] - o.ring[2]], [o.ring[0] + o.ring[2], o.ring[1] + o.ring[2]]] : o.poly ?? [[o.x, o.y]];
    for (const [x, y] of pts) assert.ok(x >= 4 && x <= 206 && y >= 4 && y <= 293, `${x} ${y}`);
  }
});

test('the PDF index points at its objects', () => {
  const pdf = toPDF(sheets(made.cat.m, box, 'cat (1)'));
  const start = +pdf.match(/startxref\n(\d+)/)[1];
  assert.equal(pdf.slice(start, start + 4), 'xref');
  [...pdf.slice(start).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, +m[1])));
});
