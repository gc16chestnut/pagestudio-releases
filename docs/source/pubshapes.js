// Outlines of the Office AutoShapes PageStudio has no shape of its own for, on Office's 21600 x 21600 grid.
// presetPath(type, adj) -> { w, h, ox, oy, cmds } (the same form as freeform shapes), or null when the type isn't here.
'use strict';
const S = 21600, H = 10800;
const DEF = { 7: [5400], 8: [5400], 15: [16200], 21: [3600], 22: [5400], 23: [5400], 55: [16200], 58: [2538], 59: [2700], 60: [2700], 61: [1350, 25920], 62: [1350, 25920], 63: [1350, 25920],
  64: [2809], 65: [18900], 67: [16200, 5400], 68: [5400, 5400], 69: [4320, 5400], 70: [5400, 4320], 84: [2700], 92: [2700], 187: [8100], 188: [1404] };
const poly = (...n) => { const c = []; for (let i = 0; i < n.length; i += 2) c.push([i ? 'L' : 'M', n[i], n[i + 1]]); c.push(['Z']); return c; };
/** Elliptical arc as curves, from angle a to b (degrees, clockwise on screen). */
const arc = (cx, cy, rx, ry, a, b) => {
  const out = [], n = Math.max(1, Math.ceil(Math.abs(b - a) / 90)), st = (b - a) / n * Math.PI / 180, k = 4 / 3 * Math.tan(st / 4);
  for (let i = 0; i < n; i++) { const p = a * Math.PI / 180 + st * i, q = p + st; out.push(['C', cx + rx * (Math.cos(p) - k * Math.sin(p)), cy + ry * (Math.sin(p) + k * Math.cos(p)), cx + rx * (Math.cos(q) + k * Math.sin(q)), cy + ry * (Math.sin(q) - k * Math.cos(q)), cx + rx * Math.cos(q), cy + ry * Math.sin(q)]); }
  return out;
};
const star = (n, inner) => { const p = []; for (let i = 0; i < n * 2; i++) { const g = -Math.PI / 2 + Math.PI * i / n, r = i % 2 ? inner : H; p.push(H + r * Math.cos(g), H + r * Math.sin(g)); } return poly(...p); };
/** Points given Office's way: runs of absolute points and steps from the last point. */
const walk = (...runs) => { let x = 0, y = 0; const p = []; for (const r of runs) { const rel = r[0] === 'r'; for (let i = rel ? 1 : 0; i < r.length; i += 2) { x = rel ? x + r[i] : r[i]; y = rel ? y + r[i + 1] : r[i + 1]; p.push(x, y); } } return poly(...p); };
const waves = (a, n) => {
  const k = a * 10 / 3, c = [['M', 0, a]], w = S / n;
  for (let i = 0; i < n; i++) c.push(['C', w * (i + 1 / 3), a - k, w * (i + 2 / 3), a + k, w * (i + 1), a]);
  c.push(['L', S, S - a]);
  for (let i = n - 1; i >= 0; i--) c.push(['C', w * (i + 2 / 3), S - a + k, w * (i + 1 / 3), S - a - k, w * i, S - a]);
  c.push(['Z']); return c;
};
/** A box with a pointer from one side to (tx, ty). */
const callout = (tx, ty, r) => {
  const dx = tx - H, dy = ty - H, side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'B' : 'T');
  const lo = side === 'R' || side === 'L' ? dy < 0 : dx < 0, a = lo ? 3600 : 12600, b = lo ? 9000 : 18000, c = [['M', r, 0]];
  if (side === 'T') c.push(['L', a, 0], ['L', tx, ty], ['L', b, 0]);
  c.push(['L', S - r, 0]); if (r) c.push(...arc(S - r, r, r, r, -90, 0));
  if (side === 'R') c.push(['L', S, a], ['L', tx, ty], ['L', S, b]);
  c.push(['L', S, S - r]); if (r) c.push(...arc(S - r, S - r, r, r, 0, 90));
  if (side === 'B') c.push(['L', b, S], ['L', tx, ty], ['L', a, S]);
  c.push(['L', r, S]); if (r) c.push(...arc(r, S - r, r, r, 90, 180));
  if (side === 'L') c.push(['L', 0, b], ['L', tx, ty], ['L', 0, a]);
  c.push(['L', 0, r]); if (r) c.push(...arc(r, r, r, r, 180, 270));
  c.push(['Z']); return c;
};
function cmdsFor(t, a, b) {
  const A = S - a, BB = S - b;
  switch (t) {
    case 6: return poly(0, 0, S, S, 0, S);
    case 7: return poly(a, 0, S, 0, A, S, 0, S);
    case 8: return poly(0, 0, S, 0, A, S, a, S);
    case 15: return poly(0, 0, a, 0, S, H, a, S, 0, S);
    case 55: return poly(0, 0, a, 0, S, H, a, S, 0, S, A, H);
    case 21: return [['M', a, 0], ['L', A, 0], ...arc(S, 0, a, a, 180, 90), ['L', S, A], ...arc(S, S, a, a, 270, 180), ['L', a, S], ...arc(0, S, a, a, 0, -90), ['L', 0, a], ...arc(0, 0, a, a, 90, 0), ['Z']];
    case 22: return [['M', 0, a / 2], ...arc(H, a / 2, H, a / 2, 180, 360), ['L', S, S - a / 2], ...arc(H, S - a / 2, H, a / 2, 0, 180), ['Z'], ['M', S, a / 2], ...arc(H, a / 2, H, a / 2, 0, 180)];
    case 23: return [['M', S, H], ...arc(H, H, H, H, 0, 360), ['Z'], ['M', H + (H - a), H], ...arc(H, H, H - a, H - a, 0, -360), ['Z']];
    case 58: return star(8, H - a);
    case 59: return star(16, H - a);
    case 60: return star(32, H - a);
    case 92: return star(24, H - a);
    case 187: return star(4, H - a);
    case 61: return callout(a, b, 0);
    case 62: return callout(a, b, 3600);
    case 63: { const g = Math.atan2(b - H, a - H) * 180 / Math.PI, e = (d) => [H + H * Math.cos(d * Math.PI / 180), H + H * Math.sin(d * Math.PI / 180)]; return [['M', ...e(g + 14)], ...arc(H, H, H, H, g + 14, g + 346), ['L', a, b], ['Z']]; }
    case 64: return waves(a, 1);
    case 188: return waves(a, 2);
    case 65: { const f = (k) => a + A * k / 32768; return [...poly(0, 0, S, 0, S, a, a, S, 0, S), ['M', a, S], ['L', f(8481), f(1117)], ['C', f(11764), f(6144), f(20480), f(6144), S, a], ['Z']]; }
    case 67: return poly(0, a, b, a, b, 0, BB, 0, BB, a, S, a, H, S);
    case 68: return poly(0, a, b, a, b, S, BB, S, BB, a, S, a, H, 0);
    case 69: return poly(0, H, a, S, a, BB, A, BB, A, S, S, H, A, 0, A, b, a, b, a, 0);
    case 70: return poly(H, 0, S, b, A, b, A, BB, S, BB, H, S, 0, BB, a, BB, a, b, 0, b);
    case 71: return walk([10800, 5800, 8352, 2295, 7312, 6320, 370, 2295, 4627, 7617, 0, 8615], ['r', 3722, 3160], [135, 14587], ['r', 5532, -650], [4762, 17617, 7715, 15627], ['r', 770, 5973], [10532, 14935], ['r', 2715, 4802], [14020, 14457], ['r', 4125, 3638], [16837, 12942], ['r', 4763, 348], [17607, 10475, 21097, 8137, 16702, 7315, 18380, 4457], ['r', -4225, 868], [14522, 0]);
    case 72: return walk([11462, 4342, 9722, 1887, 8550, 6382, 4502, 3625], ['r', 870, 4192], [1172, 8270], ['r', 2763, 3322], [0, 12877], ['r', 3330, 2493], [1285, 17825], ['r', 3520, 415], [4917, 21600, 7527, 18125], ['r', 1173, 1587], [9872, 17370], ['r', 1740, 1472], [12180, 15935], ['r', 2762, 1435], [14640, 14350], ['r', 4237, 1282], [16380, 12310], ['r', 1890, -1020], [16985, 9402, 21600, 6645, 16380, 6532, 18007, 3172, 14525, 5777, 14790, 0]);
    case 73: return walk([8472, 0, 0, 3890, 7602, 8382, 5022, 9705], ['r', 7200, 4192], [10012, 14915], ['r', 11588, 6685], [14767, 12877], ['r', 1810, -870], [11050, 6797], ['r', 1810, -717]);
    case 84: return [...poly(0, 0, S, 0, S, S, 0, S), ...poly(a, a, A, a, A, A, a, A), ['M', 0, 0], ['L', a, a], ['M', S, 0], ['L', A, a], ['M', S, S], ['L', A, A], ['M', 0, S], ['L', a, A]];
    case 122: return [['M', 0, 2160], ...arc(5400, 2160, 5400, 2160, 180, 0), ...arc(16200, 2160, 5400, 2160, 180, 360), ['L', S, 19440], ...arc(16200, 19440, 5400, 2160, 0, -180), ...arc(5400, 19440, 5400, 2160, 0, 180), ['Z']];
    default: return null;
  }
}
exports.presetPath = (type, adj) => {
  const d = DEF[type] || [], g = (i) => (adj && adj[i] != null ? adj[i] : d[i] || 0);
  const cmds = cmdsFor(type, g(0), g(1));
  return cmds ? { w: S, h: S, ox: 0, oy: 0, cmds } : null;
};
/** Closest PageStudio shape for the fancier ones. */
exports.SIMILAR = { 53: 'banner', 54: 'banner', 97: 'scroll', 98: 'scroll', 106: 'cloudCallout', 114: 'flowDocument', 183: 'sun', 184: 'moon', 111: 'parallelogram', 117: 'hexagon', 120: 'ellipse', 110: 'diamond', 16: 'cube' };
delete exports.SIMILAR[16];
