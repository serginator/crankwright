import { design, run, judge, steepest, roughCut, rimPoints, elbow, rollerAt, pivotOf, FRAME } from './machine.js';
import { fit, resample, steady, length } from './line.js';
import { SHAPES } from './shapes.js';
import { sheets, toSVG, toPDF, strip, windows, anchorOf, STRIP, PIN, SHAFT, LOCK, CRANK, BAND } from './parts.js';

const $ = id => document.getElementById(id);
const PAPER = FRAME.paper;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TURN = 11000;                        // one automatic turn, in ms

const state = { shape: 'hello', own: null, size: 50, roller: 5, slip: 0, turn: 235, going: !calm.matches };
let m, r, line, good = true;               // the machine, what it does, the wanted line

const d = (pts, open) => 'M' + pts.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + (open ? '' : 'Z');
const ring = (x, y, q) => `M${x + q} ${y}A${q} ${q} 0 1 0 ${x - q} ${y}A${q} ${q} 0 1 0 ${x + q} ${y}Z`;
const box = () => ({ ...PAPER, w: state.size, h: state.size * 0.8 });
const name = () => state.shape === 'own' ? 'your line' : state.shape;

// ---- The stage. y points up, as in the workshop drawing. Each part has a flat shadow. ----
const part = (id, fill, cls = '') => `<path id="${id}S" fill="#1b160c" opacity=".2"/><path id="${id}" class="${cls}" fill="${fill}" fill-rule="evenodd" stroke="#1b160c" stroke-width=".8" stroke-linejoin="round"/>`;
$('stage').innerHTML = `<g transform="scale(1,-1)">
  <rect x="-116" y="-78" width="232" height="348" fill="#f2b200"/>
  <rect id="sheetS" fill="#1b160c" opacity=".18"/><rect id="sheet" fill="#fffdf5"/>
  <path id="ink" fill="none" stroke="#e23b24" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
  ${[-1, 1].map(s => `<path d="${ring(...anchorOf(s), 2.4)}" fill="#1b160c"/>`).join('')}
  ${part('camA', '#e23b24', 'wheel')}${part('rollA', '#fffdf5')}${part('armA', '#fff1c9')}
  ${part('camB', '#1d4fd8', 'wheel')}${part('rollB', '#fffdf5')}${part('armB', '#fff1c9')}
  ${part('foreA', '#fffdf5')}${part('foreB', '#fffdf5')}
  <path id="bands" fill="none" stroke="#1b160c" stroke-width="1.6" stroke-linecap="round"/>
  ${part('handle', '#ffcb1f', 'wheel')}
  <path id="pins" fill="#1b160c"/><path id="knob" class="wheel" fill="#e23b24" stroke="#1b160c" stroke-width=".8"/>
  <path id="pen" fill="#1b160c"/>
</g>`;
$('pad').innerHTML = `<g transform="scale(1,-1)" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path id="want" stroke="#1b160c" stroke-width="2.6" opacity=".17"/><path id="got" stroke="#e23b24" stroke-width=".8"/>
  <path id="draft" stroke="#1b160c" stroke-width="1"/><circle id="dot" r="1.3" fill="#1b160c"/></g>`;

const paths = {};
function shape(id, path, at = '') {
  const e = paths[id] ??= [$(id), $(id + 'S')];
  if (path) for (const x of e) x.setAttribute('d', path);
  e[0].setAttribute('transform', at);
  e[1].setAttribute('transform', `translate(2.2,-2.2)${at}`);
}

const camPath = (cam, front) => d(rimPoints(cam)) + ring(0, 0, SHAFT) + (front ? windows(cam).map(w => d(w)).join('') : '');
shape('handle', d(strip([[0, 0], [0, CRANK]])));
shape('foreA', d(strip([[0, 0], [FRAME.fore, 0]], STRIP - 1.5)));
shape('foreB', d(strip([[0, 0], [FRAME.fore, 0]], STRIP - 1.5)));

function pose() {
  const n = r.trace.length, k = Math.min(n - 1, Math.floor(state.turn / 360 * n)), t = `rotate(${state.turn.toFixed(2)})`;
  shape('camA', null, t); shape('camB', null, t); shape('handle', null, t);
  const [px, py] = r.trace[k], a = state.turn * Math.PI / 180;
  let pins = ring(0, 0, SHAFT) + ring(-LOCK * Math.sin(a), LOCK * Math.cos(a), PIN), bands = '';
  m.cams.forEach((cam, i) => {
    const s = 'AB'[i], ang = r.angles[i][k], [x, y] = pivotOf(cam.side), e = elbow(ang, cam.side), w = rollerAt(ang, cam.bend, cam.side);
    const deg = v => (v * 180 / Math.PI).toFixed(3);
    shape('arm' + s, null, `translate(${x},${y})rotate(${deg(ang)})`);
    shape('roll' + s, null, `translate(${w[0].toFixed(3)},${w[1].toFixed(3)})`);
    shape('fore' + s, null, `translate(${e[0].toFixed(3)},${e[1].toFixed(3)})rotate(${deg(Math.atan2(py - e[1], px - e[0]))})`);
    for (const p of [[x, y], e, w]) pins += ring(p[0], p[1], PIN + 0.4);
    const h = [x + BAND * Math.cos(ang), y + BAND * Math.sin(ang)];
    bands += d([anchorOf(cam.side), h], true);
    pins += ring(h[0], h[1], PIN);
  });
  $('pins').setAttribute('d', pins);
  $('bands').setAttribute('d', bands);
  $('pen').setAttribute('d', ring(px, py, 2.6));
  $('knob').setAttribute('d', ring(-CRANK * Math.sin(a), CRANK * Math.cos(a), 5));
  $('ink').setAttribute('d', d(r.trace.slice(0, k + 1), true));
  $('got').setAttribute('d', d(r.trace.slice(0, k + 1).map(toPad), true));
  const q = toPad([px, py]);
  $('dot').setAttribute('cx', q[0]); $('dot').setAttribute('cy', q[1]);
  if (document.activeElement !== $('turn')) $('turn').value = state.turn;
}
// The pad shows the paper with the drawing scaled up to fill it.
const toPad = ([x, y]) => { const k = 56 / state.size; return [(x - PAPER.x) * k, (y - PAPER.y) * k]; };

// ---- Make a machine for the current line ----
let sheetTimer;
function make() {
  const source = state.shape === 'own' ? state.own : SHAPES[state.shape];
  line = fit(source, box());
  $('want').setAttribute('d', d(line.map(toPad), true));
  try {
    m = design(resample(line, 900), { roller: state.roller });
  } catch {
    good = false;
    $('verdict').textContent = 'These sizes make a cam that is too thin at the shaft. Use a smaller drawing or a smaller roller.';
    $('save').disabled = true;
    return;
  }
  good = true;
  const real = roughCut(m, state.slip);
  r = run(real);
  const j = judge(line, r.trace), push = steepest(m, run(m));
  const feel = push < 32 ? 'The crank turns easily.' : push < 45 ? 'The crank is stiff in places.'
    : 'The cams are too steep, so a card machine would jam. Make the drawing smaller or the line simpler.';
  $('verdict').textContent = `The pen stays within ${Math.max(0.1, j.worst).toFixed(1)} mm of the wanted line. ${feel}`
    + (m.closed ? '' : ' This line is open, so the pen goes back over it.');
  shape('camA', camPath(real.cams[0], false));
  shape('camB', camPath(real.cams[1], true));
  real.cams.forEach((cam, i) => {
    const b = cam.bend, p = [[FRAME.follower * Math.cos(b), FRAME.follower * Math.sin(b)], [0, 0], [FRAME.upper, 0]];
    shape('arm' + 'AB'[i], d(strip(p)));
    shape('roll' + 'AB'[i], ring(0, 0, state.roller));
  });
  for (const [id, o] of [['sheet', 0], ['sheetS', 2.2]]) {
    const e = $(id), w = state.size + 12, h = state.size * 0.8 + 12;
    for (const [k, v] of Object.entries({ x: PAPER.x - w / 2 + o, y: PAPER.y - h / 2 - o, width: w, height: h })) e.setAttribute(k, v);
  }
  pose();
  clearTimeout(sheetTimer);
  sheetTimer = setTimeout(() => { $('sheets').innerHTML = sheets(m, box(), name()).map(toSVG).join(''); }, 120);
}

// ---- Controls ----
const labels = { hello: 'Hello', cat: 'Cat', house: 'House', fish: 'Fish', star: 'Star', snail: 'Snail' };
$('shapes').innerHTML = Object.entries(SHAPES).map(([k, s]) => {
  const p = fit(s, { x: 0, y: 0, w: 30, h: 22 });
  return `<button type="button" data-shape="${k}" aria-label="${labels[k]}"><svg viewBox="-17 -13 34 26" fill="none" stroke="#1b160c" stroke-width="1.4" stroke-linejoin="round"><path transform="scale(1,-1)" d="${d(p, true)}"/></svg></button>`;
}).join('');
function press() {
  for (const b of $('shapes').children) b.setAttribute('aria-pressed', b.dataset.shape === state.shape);
  for (const [k, unit] of [['size', ' mm'], ['roller', ' mm'], ['slip', ' mm']]) { $(k).value = state[k]; $(k + 'Out').textContent = state[k] + unit; }
  $('go').textContent = state.going ? 'Stop' : 'Turn';
}
$('shapes').onclick = e => {
  const b = e.target.closest('button');
  if (b) { state.shape = b.dataset.shape; state.turn = 0; press(); make(); if (!state.going) { state.turn = 359; pose(); } }
};
for (const k of ['size', 'roller', 'slip']) $(k).oninput = e => { state[k] = +e.target.value; press(); make(); };
$('turn').oninput = e => { state.going = false; state.turn = +e.target.value; press(); pose(); };
$('go').onclick = () => { state.going = !state.going; press(); };

// Draw on the pad
{
  const pad = $('pad'), pts = [];
  let on = false;
  const at = e => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(pad.getScreenCTM().inverse());
    return [Math.max(-34, Math.min(34, p.x)), Math.max(-25, Math.min(25, -p.y))];
  };
  pad.onpointerdown = e => {
    if (e.button) return;
    on = true; pts.length = 0; pts.push(at(e));
    pad.setPointerCapture(e.pointerId);
    for (const id of ['want', 'got', 'dot']) $(id).style.display = 'none';
  };
  pad.onpointermove = e => {
    if (!on) return;
    for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const p = at(c), q = pts.at(-1);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.25) pts.push(p);
    }
    $('draft').setAttribute('d', d(pts, true));
  };
  const end = () => {
    if (!on) return;
    on = false;
    $('draft').setAttribute('d', '');
    for (const id of ['want', 'got', 'dot']) $(id).style.display = '';
    if (pts.length > 4 && length(pts) > 12) {
      state.own = steady(resample(pts, 500), 10);
      state.shape = 'own';
      state.turn = state.going ? 0 : 359;
      make();
    }
    press();
  };
  pad.onpointerup = end;
  pad.onpointercancel = end;
}

// Turn the crank by hand
{
  const stage = $('stage');
  let last = null;
  const angle = e => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(stage.getScreenCTM().inverse());
    return Math.atan2(-p.y, p.x) * 180 / Math.PI;
  };
  stage.onpointerdown = e => {
    if (!e.target.classList.contains('wheel')) return;
    last = angle(e); state.going = false; press();
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = e => {
    if (last === null) return;
    const a = angle(e), step = ((a - last + 540) % 360) - 180;
    last = a;
    state.turn = (state.turn + step + 360) % 360;
    pose();
  };
  stage.onpointerup = stage.onpointercancel = () => { last = null; };
}

let before = 0;
function tick(now) {
  if (state.going && good && r) { state.turn = (state.turn + Math.min(60, now - before) / TURN * 360) % 360; pose(); }
  before = now;
  requestAnimationFrame(tick);
}

// Save the sheets. On claude.ai the page asks the viewer first. Elsewhere it is a normal download.
let downloads = null;
const framed = !!window.claude?.use;
if (framed) {
  $('save').disabled = true;
  window.claude.use('downloads').then(x => {
    downloads = x;
    $('save').disabled = !x;
    if (!x) $('saved').textContent = 'Downloads are not available in this view.';
  });
}
$('save').onclick = async () => {
  const filename = `crankwright-${name().replace(' ', '-')}.pdf`;
  const data = new Blob([toPDF(sheets(m, box(), name()))], { type: 'application/pdf' });
  try {
    if (framed) await downloads.save({ filename, data });
    else {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(data), download: filename });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    $('saved').textContent = 'Print it at 100% size.';
  } catch { $('saved').textContent = 'The file was not saved.'; }
};

function start(old) {
  if (old?.shape && (SHAPES[old.shape] || old.own)) Object.assign(state, old);
  press(); make();
  requestAnimationFrame(tick);
}
window.claude?.hot?.snapshot?.(() => state);
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
