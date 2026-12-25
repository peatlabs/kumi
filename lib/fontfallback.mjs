// While a web font is on its way, the browser draws text in a font the visitor already has. If that stand-in takes up
// much more or less room, lines re-wrap when the real font arrives and the page jumps. This gives each web font a
// stand-in that is stretched to the same average width and line box, and lists it right after the font in the built CSS.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// How often each letter appears in English text, per thousand (the space is the biggest share)
const FREQ = {
  ' ': 183, e: 102, t: 75, a: 65, o: 62, i: 57, n: 57, s: 53, r: 50, h: 50, l: 33, d: 33, u: 23, c: 22, m: 20,
  f: 20, w: 17, g: 16, y: 15, p: 15, b: 13, v: 8, k: 6, x: 1, j: 1, q: 1, z: 1,
}; // prettier-ignore

// Fonts visitors already have, with their average width as a share of the font size (measured with fontMetrics(), then
// raised 1% to match how wide a browser really draws running text in them).
// Roboto, Android's font, is close to Arial in width, so it shares Arial's figure.
const STAND_INS = {
  sans: {
    regular: ['Arial', 'ArialMT', 'Liberation Sans', 'Arimo', 'Roboto', 'Roboto-Regular'],
    bold: ['Arial Bold', 'Arial-BoldMT', 'Liberation Sans Bold', 'Arimo Bold', 'Roboto Bold', 'Roboto-Bold'],
    width: { regular: 0.4443, bold: 0.4802 },
  },
  serif: {
    regular: ['Times New Roman', 'TimesNewRomanPSMT', 'Liberation Serif', 'Tinos'],
    bold: ['Times New Roman Bold', 'TimesNewRomanPS-BoldMT', 'Liberation Serif Bold', 'Tinos Bold'],
    width: { regular: 0.3984, bold: 0.424 },
  },
};
const standInName = (family) => `${family} fallback`;

// The tables of a .ttf, .otf or .woff (a .woff2 is unpacked to .ttf before it gets here)
function tables(buf) {
  const sig = buf.toString('latin1', 0, 4);
  const woff = sig === 'wOFF';
  const count = buf.readUInt16BE(woff ? 12 : 4);
  const out = {};
  for (let i = 0; i < count; i++) {
    const at = (woff ? 44 : 12) + i * (woff ? 20 : 16);
    const tag = buf.toString('latin1', at, at + 4);
    const offset = buf.readUInt32BE(at + (woff ? 4 : 8));
    const length = buf.readUInt32BE(at + (woff ? 8 : 12));
    let data = buf.subarray(offset, offset + length);
    if (woff && length < buf.readUInt32BE(at + 12)) data = zlib.inflateSync(data);
    out[tag] = data;
  }
  return out;
}

// Character code → glyph number (the two common kinds of character map)
function glyphFinder(cmap) {
  const subs = [];
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = cmap.readUInt32BE(8 + i * 8);
    const format = cmap.readUInt16BE(at);
    if (format === 4 || format === 12) subs.push({ at, format });
  }
  const sub = subs.find((s) => s.format === 4) || subs[0];
  if (!sub) return () => 0;
  const t = cmap.subarray(sub.at);
  if (sub.format === 12)
    return (code) => {
      for (let i = 0; i < t.readUInt32BE(12); i++) {
        const g = 16 + i * 12;
        if (code >= t.readUInt32BE(g) && code <= t.readUInt32BE(g + 4)) return t.readUInt32BE(g + 8) + code - t.readUInt32BE(g);
      }
      return 0;
    };
  const segs = t.readUInt16BE(6) / 2;
  return (code) => {
    for (let i = 0; i < segs; i++) {
      if (code > t.readUInt16BE(14 + i * 2)) continue;
      const start = t.readUInt16BE(16 + segs * 2 + i * 2);
      if (code < start) return 0;
      const delta = t.readUInt16BE(16 + segs * 4 + i * 2);
      const rangeAt = 16 + segs * 6 + i * 2;
      const range = t.readUInt16BE(rangeAt);
      if (!range) return (code + delta) & 0xffff;
      const glyph = t.readUInt16BE(rangeAt + range + (code - start) * 2);
      return glyph ? (glyph + delta) & 0xffff : 0;
    }
    return 0;
  };
}

// A variable font gets wider as it gets bolder. This returns how much each glyph's width changes at a given weight
// (the fvar, avar and HVAR tables), or no change for an ordinary font.
function widthChange(t, weight) {
  const none = () => 0;
  const { fvar, avar, HVAR: hvar } = t;
  if (!weight || !fvar || !hvar) return none;
  const first = fvar.readUInt16BE(4),
    count = fvar.readUInt16BE(8),
    size = fvar.readUInt16BE(10);
  let axis = -1,
    coord = 0;
  for (let i = 0; i < count; i++) {
    const at = first + i * size;
    if (fvar.toString('latin1', at, at + 4) !== 'wght') continue;
    const [min, def, max] = [4, 8, 12].map((o) => fvar.readInt32BE(at + o) / 65536);
    const v = Math.min(max, Math.max(min, weight));
    axis = i;
    coord = v < def ? (v - def) / (def - min) : v > def ? (v - def) / (max - def) : 0;
  }
  if (axis < 0 || !coord) return none;
  if (avar) {
    // the font's own curve between weights
    let at = 8;
    for (let i = 0; i < count; i++) {
      const points = avar.readUInt16BE(at);
      if (i === axis)
        for (let p = 1; p < points; p++) {
          const [a, b, c, d] = [-4, -2, 0, 2].map((o) => avar.readInt16BE(at + 2 + p * 4 + o) / 16384);
          if (coord <= c) {
            coord = c === a ? d : b + ((coord - a) / (c - a)) * (d - b);
            break;
          }
        }
      at += 2 + points * 4;
    }
  }
  const store = hvar.readUInt32BE(4),
    map = hvar.readUInt32BE(8);
  const regions = store + hvar.readUInt32BE(store + 2),
    axes = hvar.readUInt16BE(regions);
  // how strongly each region of the design space applies at this weight
  const scalar = (r) => {
    let s = 1;
    for (let a = 0; a < axes; a++) {
      const [start, peak, end] = [0, 2, 4].map((o) => hvar.readInt16BE(regions + 4 + (r * axes + a) * 6 + o) / 16384);
      if (!peak) continue;
      const c = a === axis ? coord : 0;
      if (c === peak) continue;
      if (c <= start || c >= end) return 0;
      s *= c < peak ? (c - start) / (peak - start) : (end - c) / (end - peak);
    }
    return s;
  };
  return (glyph) => {
    let outer = 0,
      inner = glyph;
    if (map) {
      const format = hvar[map],
        entry = hvar[map + 1];
      const n = format ? hvar.readUInt32BE(map + 2) : hvar.readUInt16BE(map + 2);
      const bytes = ((entry & 0x30) >> 4) + 1,
        bits = (entry & 15) + 1;
      const value = hvar.readUIntBE(map + (format ? 6 : 4) + Math.min(glyph, n - 1) * bytes, bytes);
      outer = value >>> bits;
      inner = value & ((1 << bits) - 1);
    }
    const data = store + hvar.readUInt32BE(store + 8 + outer * 4);
    const words = hvar.readUInt16BE(data + 2),
      used = hvar.readUInt16BE(data + 4);
    const long = words & 0x8000,
      big = words & 0x7fff;
    const [wide, narrow] = long ? [4, 2] : [2, 1];
    let at = data + 6 + used * 2 + inner * (big * wide + (used - big) * narrow);
    let total = 0;
    for (let i = 0; i < used; i++) {
      const bytes = i < big ? wide : narrow;
      total += hvar.readIntBE(at, bytes) * scalar(hvar.readUInt16BE(data + 6 + i * 2));
      at += bytes;
    }
    return total;
  };
}

// { width, ascent, descent, gap, serif, fixed } as shares of the font size, or null when the file has no Latin letters
export function fontMetrics(buf, weight) {
  const t = tables(buf);
  if (!t.head || !t.hhea || !t.hmtx || !t.cmap) return null;
  const em = t.head.readUInt16BE(18);
  const glyph = glyphFinder(t.cmap);
  const metrics = t.hhea.readUInt16BE(34);
  const change = widthChange(t, weight);
  let sum = 0,
    total = 0;
  for (const [ch, n] of Object.entries(FREQ)) {
    const g = glyph(ch.charCodeAt(0));
    if (!g) return null;
    sum += (t.hmtx.readUInt16BE(Math.min(g, metrics - 1) * 4) + change(g)) * n;
    total += n;
  }
  const os2 = t['OS/2'];
  const typo = os2 && os2.length >= 74 && os2.readUInt16BE(62) & 128; // "use typographic metrics"
  const [ascent, descent, gap] = typo
    ? [os2.readInt16BE(68), os2.readInt16BE(70), os2.readInt16BE(72)]
    : [t.hhea.readInt16BE(4), t.hhea.readInt16BE(6), t.hhea.readInt16BE(8)];
  return {
    width: sum / total / em,
    ascent: ascent / em,
    descent: Math.abs(descent) / em,
    gap: gap / em,
    serif: !!os2 && os2[32] === 2 && os2[33] >= 2 && os2[33] <= 10, // PANOSE: a Latin text face with serifs
    fixed: !!t.post && t.post.readUInt32BE(12) !== 0,
  };
}

const pct = (n) => `${(n * 100).toFixed(2)}%`;
const clean = (s) => String(s).replace(/["\\;{}<>]/g, '');

// A file that covers many weights gets a stand-in for each band of them: [from, to, the weight measured]
const BANDS = [
  [1, 350, 300],
  [351, 450, 400],
  [451, 550, 500],
  [551, 650, 600],
  [651, 1000, 700],
];

// The @font-face rules that stand in for one font file. `metrics(weight)` gives the file's measurements at a weight.
export function standInFaces(font, metrics) {
  const family = clean(font.family);
  const weights = String(font.weight || 400)
    .split(/\s+/)
    .map(Number);
  const [low, high] = [weights[0] || 400, weights[1] || weights[0] || 400];
  const style = /^italic$/i.test(font.style || '') ? 'italic' : 'normal';
  const cuts =
    weights.length > 1
      ? BANDS.filter(([a, b]) => a <= high && b >= low).map(([a, b, at]) => ({
          weight: `${Math.max(a, low)} ${Math.min(b, high)}`,
          at: Math.min(high, Math.max(low, at)),
        }))
      : [{ weight: String(low), at: low }];
  return cuts.map(({ weight, at }) => {
    const m = metrics(at);
    const cut = at > 550 ? 'bold' : 'regular';
    const s = STAND_INS[m.serif ? 'serif' : 'sans'];
    const adjust = m.width / s.width[cut];
    const local = s[cut].map((n) => `local("${n}")`).join(', ');
    return `@font-face { font-family: "${standInName(family)}"; font-weight: ${weight}; font-style: ${style}; src: ${local}; size-adjust: ${pct(adjust)}; ascent-override: ${pct(m.ascent / adjust)}; descent-override: ${pct(m.descent / adjust)}; line-gap-override: ${pct(m.gap / adjust)}; }`;
  });
}

// Put the stand-in after each font name wherever the CSS uses it. `names` maps a family to its stand-in's name.
export function listStandIns(css, names) {
  return css.replace(/(@font-face\s*\{[^}]*\})|((?:font-family|--[\w-]*font[\w-]*|\bfont)\s*:)([^;{}]*)/gi, (all, face, prop, value) => {
    if (face) return face;
    let v = value;
    for (const [family, extra] of names) {
      const esc = family.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      v = v.replace(new RegExp(`(^|[,\\s])(["']?)${esc}\\2(?=\\s*(,|!|$))`, 'i'), (hit) => `${hit}, "${extra}"`);
    }
    return prop + v;
  });
}

// Adds stand-ins for the site's own web fonts to a staged build. Returns how many fonts got one.
export async function fontFallbacks(dist, fonts = []) {
  const names = new Map();
  const faces = [];
  for (const font of fonts) {
    try {
      const file = path.join(dist, 'fonts', path.basename(font.file));
      let buf = fs.readFileSync(file);
      if (buf.toString('latin1', 0, 4) === 'wOF2') buf = Buffer.from(await (await import('wawoff2')).default.decompress(buf));
      const m = fontMetrics(buf);
      if (!m || m.fixed) continue; // no Latin letters, or a typewriter font
      faces.push(...standInFaces(font, (weight) => fontMetrics(buf, weight)));
      const family = clean(font.family);
      names.set(family, standInName(family));
    } catch {
      /* a font that can't be read just has no stand-in */
    }
  }
  if (!names.size) return 0;
  const css = path.join(dist, 'css');
  for (const f of fs.existsSync(css) ? fs.readdirSync(css).filter((f) => f.endsWith('.css')) : []) {
    const before = fs.readFileSync(path.join(css, f), 'utf8');
    let after = listStandIns(before, names);
    if (f === 'theme.css') after = `${after}\n${[...new Set(faces)].join('\n')}\n`;
    if (after !== before) fs.writeFileSync(path.join(css, f), after);
  }
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const page of walk(dist).filter((f) => f.endsWith('.html'))) {
    const before = fs.readFileSync(page, 'utf8');
    const after = before.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, a, body, b) => a + listStandIns(body, names) + b);
    if (after !== before) fs.writeFileSync(page, after);
  }
  return names.size;
}
