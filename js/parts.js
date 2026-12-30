// The parts to cut out, laid on A4 sheets. A sheet is a list of marks in mm, y down:
//   { poly: [[x, y], ...], open, dash, fill, w }   { ring: [x, y, r], ... }   { text, x, y, size, bold, mid }
// Sheets become SVG for the page and PDF for the printer.
import { FRAME, rimPoints, elbow, pivotOf } from './machine.js';

const { PI, cos, sin, atan2, hypot, min } = Math;
export const A4 = [210, 297];
export const STRIP = 7;                    // half the width of an arm
export const PIN = 1.5, SHAFT = 3;         // hole radii
export const LOCK = 16;                    // distance from the shaft to the locking skewer
export const CRANK = 60;
export const BAND = 50;                    // rubber band hole, from the pivot along the upper arm
export const anchorOf = side => [side * 95, 85];

const arc = (x, y, r, a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [x + r * cos(t), y + r * sin(t)]; });

/** The outline of a straight or bent strip of card with round ends. */
export function strip(pts, r = STRIP) {
  const side = list => {
    const out = [];
    for (let i = 0; i < list.length - 1; i++) {
      const [x, y] = list[i], [u, v] = list[i + 1], a = atan2(v - y, u - x) - PI / 2;
      if (i === 0) out.push(...arc(x, y, r, a - PI / 2, a, 8));
      else {
        const [p, q] = list[i - 1], b = atan2(y - q, x - p) - PI / 2;
        let turn = a - b;
        while (turn > PI) turn -= 2 * PI;
        while (turn < -PI) turn += 2 * PI;
        if (turn > 0) out.push(...arc(x, y, r, b, b + turn, 12));
        else { const m = b + turn / 2, k = r / cos(turn / 2); out.push([x + k * cos(m), y + k * sin(m)]); }
      }
      if (i === list.length - 2) out.push(...arc(u, v, r, a, a + PI / 2, 8));
    }
    return out;
  };
  return [...side(pts), ...side([...pts].reverse())];
}

/** Three windows in the front cam, so that the cam behind it can be seen. */
export function windows(cam) {
  const outer = min(...cam.rim) - 11, inner = 25;
  if (outer - inner < 9) return [];
  return [0, 1, 2].map(k => {
    const mid = PI / 2 + PI / 3 + k * 2 * PI / 3, h = 0.74, r = 4;
    const o = h - r / outer, i = h - r / inner;
    return [...arc(0, 0, outer, mid - o, mid + o, 24), ...arc(0, 0, inner, mid + i, mid - i, 16)];
  });
}

/** A bent arm in its own frame: pivot at 0, 0 and the elbow straight up. */
export const armPoints = cam => {
  const b = PI / 2 + cam.bend;
  return [[FRAME.follower * cos(b), FRAME.follower * sin(b)], [0, 0], [0, FRAME.upper]];
};

const put = (pts, x, y) => pts.map(([a, b]) => [x + a, y - b]);

export function sheets(machine, box, name) {
  const [L, R] = machine.cams;
  const head = (n, title, note, top = 15) => [
    { text: `${n} of 4   ${title}`, x: 12, y: top, size: 5.4, bold: true }, { text: note, x: 12, y: top + 6.5, size: 3.5 },
    { poly: [[12, 285], [112, 285]], open: true, w: 0.4 }, { poly: [[12, 283], [12, 287]], open: true, w: 0.4 }, { poly: [[112, 283], [112, 287]], open: true, w: 0.4 },
    { text: 'This bar must be 100 mm long. If it is not, print again at 100% size.', x: 12, y: 291.5, size: 3.2 },
  ];
  const cam = (c, n, letter, front) => {
    const x = 105, y = 135;
    return [
      ...head(n, `Cam ${letter}, ${front ? 'blue, in front' : 'red, at the back'}`, 'Cut on the outer line. Keep this side towards you when you build.'),
      { poly: put(rimPoints(c), x, y) }, ...(front ? windows(c).map(w => ({ poly: put(w, x, y) })) : []),
      { ring: [x, y, SHAFT] }, { ring: [x, y - LOCK, PIN] },
      { poly: [[x - 6, y], [x + 6, y]], open: true, w: 0.15 }, { poly: [[x, y - 6], [x, y + 6]], open: true, w: 0.15 },
      { text: letter, x, y: y + 17, size: 9, bold: true, mid: true },
      { text: 'Lock', x: x + 3, y: y - LOCK + 1.2, size: 3 },
      { text: `Drawing: ${name}`, x: 12, y: 270, size: 3.5 },
    ];
  };
  const bent = (c, x, y, label) => {
    const p = armPoints(c);
    return [{ poly: put(strip(p), x, y) }, ...[...p, [0, BAND]].map(q => ({ ring: [x + q[0], y - q[1], PIN] })),
      { text: label, x, y: y - 78, size: 5, bold: true, mid: true }, { text: 'band', x, y: y - BAND + 6, size: 2.8, mid: true }];
  };
  const fore = (x, y, label) => [{ poly: put(strip([[0, 0], [0, FRAME.fore]]), x, y) }, { ring: [x, y, PIN] },
    { ring: [x, y - FRAME.fore, SHAFT] }, { text: label, x, y: y - 50, size: 5, bold: true, mid: true }, { text: 'pen', x, y: y - FRAME.fore + 8.5, size: 2.8, mid: true }];
  const discs = [];
  for (let i = 0; i < 4; i++) discs.push({ ring: [22 + i * 24, 204, machine.roller] }, { ring: [22 + i * 24, 204, PIN] });
  for (let i = 0; i < 4; i++) discs.push({ ring: [22 + i * 24, 232, 9] }, { ring: [22 + i * 24, 232, SHAFT] });
  for (let i = 0; i < 12; i++) discs.push({ ring: [22 + i * 15, 260, 5.5] }, { ring: [22 + i * 15, 260, PIN] });

  const [bx, by] = [105, 272], pin = ([x, y], r, t) => [{ ring: [bx + x, by - y, r] }, { poly: put([[x - 5, y], [x + 5, y]], bx, by), open: true, w: 0.15 },
    { poly: put([[x, y - 5], [x, y + 5]], bx, by), open: true, w: 0.15 }, { text: t, x: bx + x + 6, y: by - y - 2, size: 3.5 }];
  const { x: px, y: py } = FRAME.paper;
  return [
    cam(L, 1, 'A', false), cam(R, 2, 'B', true),
    [...head(3, 'Arms, rollers and handle', 'Every small hole is 3 mm. The holes marked pen and the spacers marked shaft are 6 mm.'),
      ...bent(L, 70, 150, 'L'), ...bent(R, 98, 150, 'R'), ...fore(166, 150, 'L'), ...fore(188, 150, 'R'),
      { poly: strip([[128, 218], [128 + CRANK, 218]]) }, { ring: [128, 218, SHAFT] }, { ring: [128 + LOCK, 218, PIN] }, { ring: [128 + CRANK, 218, PIN] },
      { text: 'Handle', x: 154, y: 219.6, size: 4.4, bold: true },
      { text: 'Rollers. Glue two together for each arm.', x: 12, y: 194, size: 3.5 }, { text: 'Shaft spacers', x: 12, y: 220, size: 3.5 },
      { text: 'Washers for the pins', x: 12, y: 251, size: 3.5 }, ...discs],
    [...head(4, 'Drilling plan for the board', 'Tape this to a board of 24 x 37 cm or more. Leave 8 cm of board below the shaft.', 70),
      ...pin([0, 0], SHAFT, 'Shaft, 6 mm'), ...pin(pivotOf(-1), PIN, 'Left arm'), ...pin(pivotOf(1), PIN, 'Right arm'),
      ...pin(anchorOf(-1), PIN, 'Band'), ...pin(anchorOf(1), PIN, '').slice(0, 3), { text: 'Band', x: bx + 80, y: by - 92, size: 3.5 },
      { poly: put([[px - box.w / 2, py - box.h / 2], [px + box.w / 2, py - box.h / 2], [px + box.w / 2, py + box.h / 2], [px - box.w / 2, py + box.h / 2]], bx, by), dash: true },
      { text: 'Paper', x: bx, y: by - py + 1, size: 5, mid: true }],
  ];
}

const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const f = v => +v.toFixed(2);

export function toSVG(sheet) {
  return `<svg viewBox="0 0 210 297" fill="none" stroke="#111" stroke-width=".25" stroke-linejoin="round">` + sheet.map(m =>
    m.text !== undefined ? `<text x="${f(m.x)}" y="${f(m.y)}" font-size="${m.size}" font-weight="${m.bold ? 700 : 400}" fill="#111" stroke="none"${m.mid ? ' text-anchor="middle"' : ''}>${esc(m.text)}</text>`
      : m.ring ? `<circle cx="${f(m.ring[0])}" cy="${f(m.ring[1])}" r="${m.ring[2]}"/>`
      : `<path d="M${m.poly.map(p => f(p[0]) + ' ' + f(p[1])).join('L')}${m.open ? '' : 'Z'}"${m.w ? ` stroke-width="${m.w}"` : ''}${m.dash ? ' stroke-dasharray="2 1.5"' : ''}/>`).join('') + '</svg>';
}

/** A PDF, written by hand. Returns a string of single-byte characters. */
export function toPDF(list) {
  const k = 72 / 25.4, X = x => (x * k).toFixed(2), Y = y => ((A4[1] - y) * k).toFixed(2);
  const page = sheet => ['1 j', ...sheet.map(m => {
    if (m.text !== undefined) {
      const s = m.size * k, t = String(m.text).replace(/[^ -~]/g, '?').replace(/[\\()]/g, '\\$&');
      const x = m.mid ? m.x - m.text.length * m.size * 0.28 : m.x;
      return `BT /${m.bold ? 'B' : 'F'} ${s.toFixed(2)} Tf ${X(x)} ${Y(m.y)} Td (${t}) Tj ET`;
    }
    const pts = m.ring ? arc(m.ring[0], m.ring[1], m.ring[2], 0, 2 * PI, 64) : m.poly;
    return `${((m.w ?? 0.25) * k).toFixed(2)} w ${m.dash ? '[5.7 4.2] 0 d' : '[] 0 d'} ` +
      pts.map((p, i) => `${X(p[0])} ${Y(p[1])} ${i ? 'l' : 'm'}`).join(' ') + (m.open ? ' S' : ' s');
  })].join('\n');
  const objs = ['<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>',
    `<</Type/Pages/Count ${list.length}/Kids[${list.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}]>>`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold>>'];
  for (const s of list) {
    const c = page(s);
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${(210 * k).toFixed(2)} ${(297 * k).toFixed(2)}]/Resources<</Font<</F 3 0 R/B 4 0 R>>>>/Contents ${objs.length + 2} 0 R>>`,
      `<</Length ${c.length}>>stream\n${c}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const x = out.length;
  return out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`;
}
