// OpenType niyom: horof jora (GSUB), harakat boshano (GPOS), glyph-er dhoron (GDEF)
import { glyphs, letters, ligatures } from './glyphs.mjs';

const GAP = 42; // horof ar harakat-er majhe faka

export function layoutTables({ list, id, bbox, u16, cat, tag }) {
  const offsets = (items, start) => { let o = start; return items.map((b) => { const r = o; o += b.length; return r; }); };
  const byId = (a, b) => id(a) - id(b);
  const coverage = (names) => u16(1, names.length, ...names.map(id)); // names age theke sorted
  const lookup = (type, flag, sub) => cat(u16(type, flag, 1, 8), sub);

  // feats: [tag, lookup index...]
  function build(feats, lookups) {
    feats = [...feats].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const lookupList = cat(u16(lookups.length, ...offsets(lookups, 2 + 2 * lookups.length)), ...lookups);
    const recs = feats.map(([, ...ls]) => u16(0, ls.length, ...ls)), at = offsets(recs, 2 + 6 * feats.length);
    const featureList = cat(u16(feats.length), ...feats.map(([t], i) => cat(tag(t), u16(at[i]))), ...recs);
    const script = cat(u16(4, 0), u16(0, 0xffff, feats.length, ...feats.map((_, i) => i)));
    const scriptList = cat(u16(2), tag('DFLT'), u16(14), tag('arab'), u16(14), script);
    return cat(u16(1, 0, 10, 10 + scriptList.length, 10 + scriptList.length + featureList.length), scriptList, featureList, lookupList);
  }

  // ---------- GSUB ----------
  const form = (f) => letters.filter(([n, code]) => code && glyphs[`${n}.${f}`]).map(([n]) => [n, `${n}.${f}`]);
  const single = (pairs) => {
    pairs = [...pairs].sort((a, b) => byId(a[0], b[0])); const n = pairs.length;
    return lookup(1, 0, cat(u16(2, 6 + 2 * n, n, ...pairs.map((p) => id(p[1]))), coverage(pairs.map((p) => p[0]))));
  };
  const firsts = [...new Set(ligatures.map((l) => l[0]))].sort(byId);
  const sets = firsts.map((f) => {
    const ls = ligatures.filter((l) => l[0] === f).map(([, second, lig]) => u16(id(lig), 2, id(second)));
    return cat(u16(ls.length, ...offsets(ls, 2 + 2 * ls.length)), ...ls);
  });
  const head = 6 + 2 * sets.length;
  const ligSub = cat(u16(1, head + sets.reduce((s, b) => s + b.length, 0), sets.length, ...offsets(sets, head)), ...sets, coverage(firsts));
  const swash = [['tehmarbuta.fina', 'tehmarbuta.fina.ss01'], ['heh.fina', 'heh.fina.ss01']];
  // rlig flag 8: majhe harakat thakleo lam+alef jora lage
  const GSUB = build([['fina', 0], ['init', 1], ['medi', 2], ['rlig', 3], ['ss01', 4], ['swsh', 4]],
    [single(form('fina')), single(form('init')), single(form('medi')), lookup(4, 8, ligSub), single(swash)]);

  // ---------- GPOS: x design theke, y horof-er uchchota theke ----------
  const names = Object.keys(glyphs);
  const markNames = names.filter((n) => glyphs[n].cls !== undefined).sort(byId);
  const ligNames = [...new Set(ligatures.map((l) => l[2]))].sort(byId);
  const baseNames = names.filter((n) => glyphs[n].t && !ligNames.includes(n)).sort(byId);
  const inkY = (n) => { const b = bbox(list[id(n)].contours); return [b[1], b[3]]; };
  const anchor = (x, y) => u16(1, x, y);
  const baseAnchors = (n, t = glyphs[n].t, b = glyphs[n].b) => {
    const [lo, hi] = inkY(n);
    return [anchor(t[0], Math.max(hi, 300) + GAP), anchor(b[0], (glyphs[n].below ?? Math.min(lo, 0)) - GAP)];
  };
  const pack = (count, items) => { // count + offset talika + data; null = 0
    const real = items.filter(Boolean), off = offsets(real, 2 + 2 * items.length); let k = 0;
    return cat(u16(count, ...items.map((i) => (i ? off[k++] : 0))), ...real);
  };
  const markArray = cat(u16(markNames.length, ...markNames.flatMap((n, i) => [glyphs[n].cls, 2 + 4 * markNames.length + 6 * i])),
    ...markNames.map((n) => anchor(0, inkY(n)[glyphs[n].cls ? 1 : 0])));
  const attach = (type, targets, array) => {
    const mc = coverage(markNames), tc = coverage(targets), a = 12 + mc.length, m = a + tc.length;
    return lookup(type, 0, cat(u16(1, 12, a, 2, m, m + markArray.length), mc, tc, markArray, array));
  };
  const bases = pack(baseNames.length, baseNames.flatMap((n) => baseAnchors(n)));
  const ligs = pack(ligNames.length, ligNames.map((n) => pack(2, [...baseAnchors(n, glyphs[n].t2, glyphs[n].b2), ...baseAnchors(n)])));
  const marks = pack(markNames.length, markNames.flatMap((n) => (glyphs[n].cls
    ? [null, anchor(0, inkY(n)[0] - 20)] : [anchor(0, inkY(n)[1] + 20), null])));
  const GPOS = build([['mark', 0, 1], ['mkmk', 2]], [attach(4, baseNames, bases), attach(5, ligNames, ligs), attach(6, markNames, marks)]);

  const cls = list.map((g) => (markNames.includes(g.name) ? 3 : ligNames.includes(g.name) ? 2 : 1));
  const GDEF = cat(u16(1, 0, 12, 0, 0, 0), u16(1, 0, cls.length, ...cls));
  return { GDEF, GPOS, GSUB };
}
