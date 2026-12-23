// node build.mjs  ->  fonts/*.ttf, fonts/*.woff2   (kono package lagbe na)
import { mkdirSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { glyphs, cmap as designCmap } from './glyphs.mjs';
import { layoutTables } from './layout.mjs';

const FAMILY = 'Arabic Calligraphy Font', PS = 'ArabicCalligraphyFont-Regular', FILE = PS, VERSION = '1.000';
const OWNER = 'Arabic Calligraphy', COPYRIGHT = `Copyright 2026 ${OWNER}`;
const LICENSE = 'This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://openfontlicense.org', LICENSE_URL = 'https://openfontlicense.org';
const UPM = 1000, ASC = 1050, DESC = -500;

// ---------- kolom-er poth -> outline ----------
const STEPS = 10, RAD = Math.PI / 180;
// Knot [x, y, dik, chowra] -> dui pasher bindu. Dui knot-er majhe cubic Bezier, chowra monotone.
function sample(knots) {
  const n = knots.length, out = [];
  const turn = (d) => ((d % 360) + 540) % 360 - 180;
  const d = knots.slice(1).map((k, i) => (k[3] - knots[i][3]));
  const mw = knots.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2]
    : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])));
  for (let i = 0; i < n - 1; i++) {
    const [ax, ay, ad, aw] = knots[i], [bx, by, bd, bw] = knots[i + 1];
    const chord = Math.hypot(bx - ax, by - ay), cd = Math.atan2(by - ay, bx - ax) / RAD;
    const phi = Math.max(1, Math.abs(turn(cd - ad)) + Math.abs(turn(bd - cd))) * RAD;
    const h = chord * Math.min(0.7, (4 / 3) * Math.tan(phi / 4) / (2 * Math.sin(Math.min(phi, Math.PI) / 2)));
    const X = [ax, ax + h * Math.cos(ad * RAD), bx - h * Math.cos(bd * RAD), bx];
    const Y = [ay, ay + h * Math.sin(ad * RAD), by - h * Math.sin(bd * RAD), by];
    const steps = chord < 25 ? 2 : STEPS;
    for (let s = i ? 1 : 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      const at = (P) => u * u * u * P[0] + 3 * u * u * t * P[1] + 3 * u * t * t * P[2] + t * t * t * P[3];
      const der = (P) => u * u * (P[1] - P[0]) + 2 * u * t * (P[2] - P[1]) + t * t * (P[3] - P[2]);
      const w = aw * (2 * t ** 3 - 3 * t * t + 1) + mw[i] * (t ** 3 - 2 * t * t + t) + bw * (3 * t * t - 2 * t ** 3) + mw[i + 1] * (t ** 3 - t * t);
      const dx = der(X), dy = der(Y), l = Math.hypot(dx, dy) || 1, r = Math.max(3, w) / 2;
      const nx = (dy / l) * r, ny = (-dx / l) * r;
      out.push([[at(X) + nx, at(Y) + ny], [at(X) - nx, at(Y) - ny]]);
    }
  }
  return out;
}
const area = (p) => p.reduce((s, [x, y], i) => { const q = p[(i + 1) % p.length]; return s + x * q[1] - q[0] * y; }, 0) / 2;

// Ribbon ulte gele (nib == direction) alada contour kori, jate shob contour ek dike ghore
function strokeContours(knots) {
  const nibs = sample(knots), runs = [];
  for (let i = 0; i < nibs.length - 1; i++) {
    const sign = area([nibs[i][0], nibs[i + 1][0], nibs[i + 1][1], nibs[i][1]]) >= 0 ? 1 : -1;
    const last = runs.at(-1);
    if (last && last.sign === sign) last.nibs.push(nibs[i + 1]);
    else runs.push({ sign, nibs: [nibs[i], nibs[i + 1]] });
  }
  return runs.map(({ sign, nibs }) => {
    const side = (k) => nibs.map((n, i) => ({ x: n[k][0], y: n[k][1], on: i === 0 || i === nibs.length - 1 }));
    const c = [...side(0), ...side(1).reverse()];
    return sign > 0 ? c.reverse() : c; // TrueType: clockwise
  });
}
function dotContour([x, y, s]) {
  const P = (dx, dy, on = true) => ({ x: x + dx * s, y: y + dy * s, on });
  return [P(-0.1, 1), P(0.62, 0.62, false), P(0.92, 0.12), P(0.5, -0.3, false), P(0.1, -1),
    P(-0.42, -0.62, false), P(-0.92, -0.12), P(-0.5, 0.36, false)];
}
function outline(g) {
  const cs = [...g.strokes.flatMap(strokeContours), ...(g.dots ?? []).map((d) => dotContour(d.dot))];
  return cs.map((c) => {
    const r = c.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), on: p.on }));
    return r.filter((p, i) => { const q = r[(i + r.length - 1) % r.length]; return p.x !== q.x || p.y !== q.y; });
  }).filter((c) => c.length > 2);
}

// ---------- glyph talika ----------
const box = [[[60, 0], [60, 700], [440, 700], [440, 0]], [[110, 50], [390, 50], [390, 650], [110, 650]]]
  .map((c) => c.map(([x, y]) => ({ x, y, on: true })));
const list = [{ name: '.notdef', adv: 500, contours: box }, { name: 'space', adv: 260, contours: [] },
  { name: 'zwnj', adv: 0, contours: [] }, { name: 'zwj', adv: 0, contours: [] },
  ...Object.entries(glyphs).map(([name, g]) => ({ name, adv: g.adv, contours: outline(g) }))];
const id = (n) => { const i = list.findIndex((g) => g.name === n); if (i < 0) throw Error('glyph nei: ' + n); return i; };

const cmap = { 0x20: 'space', 0xa0: 'space', 0x200c: 'zwnj', 0x200d: 'zwj', ...designCmap };

// ---------- binary ----------
const u8 = (...v) => Buffer.from(v.map((x) => x & 255));
const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const tag = (s) => Buffer.from(s.padEnd(4), 'latin1');
const cat = (...b) => Buffer.concat(b);
const pad = (b) => cat(b, Buffer.alloc((4 - (b.length % 4)) % 4));

const bbox = (cs) => { const p = cs.flat(); return p.length ? [Math.min(...p.map((q) => q.x)), Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.x)), Math.max(...p.map((q) => q.y))] : [0, 0, 0, 0]; };
function glyfData(cs) {
  if (!cs.length) return Buffer.alloc(0);
  let end = -1, px = 0, py = 0; const flags = [], xs = [], ys = [];
  cs.flat().forEach((p, i) => { flags.push((p.on ? 1 : 0) | (i ? 0 : 0x40)); xs.push(p.x - px); ys.push(p.y - py); px = p.x; py = p.y; });
  return pad(cat(u16(cs.length, ...bbox(cs)), u16(...cs.map((c) => (end += c.length))), u16(0), u8(...flags), u16(...xs), u16(...ys)));
}
function cmapTable() {
  const codes = Object.keys(cmap).map(Number).sort((a, b) => a - b), n = codes.length + 1;
  const e = Math.floor(Math.log2(n)), sr = 2 * 2 ** e;
  const sub = cat(u16(n * 2, sr, e, n * 2 - sr), u16(...codes, 0xffff), u16(0), u16(...codes, 0xffff),
    u16(...codes.map((c) => id(cmap[c]) - c), 1), u16(...Array(n).fill(0)));
  return cat(u16(0, 2, 0, 3), u32(20), u16(3, 1), u32(20), u16(4, sub.length + 6, 0), sub);
}
function nameTable() {
  const rec = { 0: COPYRIGHT, 1: FAMILY, 2: 'Regular', 3: `${VERSION};${PS}`, 4: FAMILY, 5: `Version ${VERSION}`, 6: PS, 8: OWNER, 9: OWNER, 13: LICENSE, 14: LICENSE_URL };
  const str = Object.values(rec).map((s) => Buffer.from(s, 'utf16le').swap16()); let o = 0;
  return cat(u16(0, str.length, 6 + 12 * str.length), ...Object.keys(rec).map((k, i) => { const r = u16(3, 1, 0x409, +k, str[i].length, o); o += str[i].length; return r; }), ...str);
}

const data = list.map((g) => glyfData(g.contours));
let off = 0; const loca = [0, ...data.map((d) => (off += d.length))];
const boxes = list.map((g) => bbox(g.contours)), ink = boxes.filter((_, i) => list[i].contours.length);
const font = [Math.min(...ink.map((b) => b[0])), Math.min(...ink.map((b) => b[1])), Math.max(...ink.map((b) => b[2])), Math.max(...ink.map((b) => b[3]))];
const advMax = Math.max(...list.map((g) => g.adv));
const now = Math.floor(Date.now() / 1000) + 2082844800;
const codes = Object.keys(cmap).map(Number);
const winAsc = Math.max(ASC, font[3]), winDesc = Math.max(-DESC, -font[1]);
const post = list.map((g) => cat(u8(g.name.length), Buffer.from(g.name)));

const tables = {
  ...layoutTables({ list, id, bbox, u16, cat, tag }),
  'OS/2': cat(u16(4, Math.round(list.reduce((s, g) => s + g.adv, 0) / list.length), 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10),
    u32(1 << 13, 0, 1 << 3, 0), tag('NONE'), u16(0x40, Math.min(...codes), Math.max(...codes), ASC, DESC, 0, winAsc, winDesc), u32(1 << 6, 0), u16(300, 600, 0, 32, 2)),
  'cmap': cmapTable(),
  'gasp': u16(1, 1, 0xffff, 0xf),
  'glyf': cat(...data),
  'head': cat(u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(0x0803, UPM), u32(0, now, 0, now), u16(...font, 0, 8, 2, 1, 0)),
  'hhea': cat(u32(0x10000), u16(ASC, DESC, 0, advMax, Math.min(...ink.map((b) => b[0])),
    Math.min(...list.map((g, i) => g.adv - boxes[i][2])), font[2], 1, 0, 0, 0, 0, 0, 0, 0, list.length)),
  'hmtx': cat(...list.map((g, i) => u16(g.adv, boxes[i][0]))),
  'loca': u32(...loca),
  'maxp': cat(u32(0x10000), u16(list.length, Math.max(...list.map((g) => g.contours.flat().length)), Math.max(...list.map((g) => g.contours.length)), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)),
  'name': nameTable(),
  'post': cat(u32(0x20000, 0), u16(-75, 50), u32(0, 0, 0, 0, 0), u16(list.length, ...list.map((_, i) => 258 + i)), ...post),
};
const tags = Object.keys(tables).sort((a, b) => (a < b ? -1 : 1));
const sum = (b) => { b = pad(b); let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0; return s; };

function ttf() {
  const e = Math.floor(Math.log2(tags.length)), sr = 16 * 2 ** e;
  let o = 12 + 16 * tags.length;
  const dir = tags.map((t) => { const r = cat(tag(t), u32(sum(tables[t]), o, tables[t].length)); o += pad(tables[t]).length; return r; });
  return cat(u32(0x10000), u16(tags.length, sr, e, tags.length * 16 - sr), ...dir, ...tags.map((t) => pad(tables[t])));
}
tables.head.writeUInt32BE((0xb1b0afba - sum(ttf())) >>> 0, 8);
const sfnt = ttf();

function woff2() {
  const known = { cmap: 0, head: 1, hhea: 2, hmtx: 3, maxp: 4, name: 5, 'OS/2': 6, post: 7, glyf: 10, loca: 11, gasp: 17, GDEF: 26, GPOS: 27, GSUB: 28 };
  const b128 = (n) => { const r = [n & 127]; while ((n >>>= 7)) r.unshift((n & 127) | 128); return u8(...r); };
  const order = tags.filter((t) => t !== 'loca'); order.splice(order.indexOf('glyf') + 1, 0, 'loca');
  const dir = cat(...order.map((t) => cat(u8(known[t] | (t === 'glyf' || t === 'loca' ? 0xc0 : 0)), b128(tables[t].length))));
  const raw = cat(...order.map((t) => tables[t]));
  const z = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT, [constants.BROTLI_PARAM_QUALITY]: 11 } });
  const body = pad(cat(dir, z)), len = 48 + body.length;
  return cat(tag('wOF2'), u32(0x10000, len), u16(order.length, 0), u32(sfnt.length, z.length), u16(0, 1), u32(0, 0, 0, 0, 0), body);
}

mkdirSync(new URL('./fonts/', import.meta.url), { recursive: true });
for (const [ext, buf] of [['ttf', sfnt], ['woff2', woff2()]]) {
  writeFileSync(new URL(`./fonts/${FILE}.${ext}`, import.meta.url), buf);
  console.log(`fonts/${FILE}.${ext}  ${buf.length} bytes`);
}
console.log(`${list.length} glyph, bbox ${font}`);
