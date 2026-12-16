// Web font services (Adobe Fonts, Google Fonts, Bunny Fonts): turn what the service gives you into an address,
// read the stylesheet to learn which families and weights it offers, and write the tags for the page head.

export const SERVICES = [
  { id: 'adobe', name: 'Adobe Fonts', hosts: ['use.typekit.net'] },
  { id: 'google', name: 'Google Fonts', hosts: ['fonts.googleapis.com'] },
  { id: 'bunny', name: 'Bunny Fonts', hosts: ['fonts.bunny.net'] },
];

export const serviceOf = (url) => {
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return SERVICES.find((x) => x.hosts.includes(host)) || null;
};

// Accepts a <link> tag, a <style>@import</style> block, a bare address, or several of those. Returns the stylesheet addresses.
export function findUrls(text) {
  const out = [];
  const add = (u) => {
    u = String(u || '')
      .replace(/&amp;/g, '&')
      .trim();
    if (/^\/\//.test(u)) u = 'https:' + u;
    if (/^https:\/\//i.test(u) && serviceOf(u) && !out.includes(u)) out.push(u);
  };
  const src = String(text || '');
  for (const m of src.matchAll(/<link\b[^>]*?\bhref\s*=\s*["']([^"']+)["']/gi)) add(m[1]);
  for (const m of src.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/gi)) add(m[1]);
  if (!out.length) for (const m of src.matchAll(/(?:https:)?\/\/[^\s"'<>)]+/gi)) add(m[0]);
  return out;
}

// "300 700" or "700" → [numbers]; keeps ranges as written for display
const weightOf = (w) => String(w || '400').trim();

// @font-face blocks → [{ family, weights: ['400','700'], styles: ['normal','italic'] }]
export function parseFaces(css) {
  const fams = new Map();
  for (const block of String(css || '').matchAll(/@font-face\s*{([^}]*)}/gi)) {
    const body = block[1];
    const get = (prop) => (body.match(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`, 'i')) || [])[1]?.trim();
    const family = (get('font-family') || '').replace(/^["']|["']$/g, '').trim();
    if (!family) continue;
    const f = fams.get(family) || fams.set(family, { family, weights: [], styles: [] }).get(family);
    const w = weightOf(get('font-weight'));
    const st = (get('font-style') || 'normal').toLowerCase();
    if (!f.weights.includes(w)) f.weights.push(w);
    if (!f.styles.includes(st)) f.styles.push(st);
  }
  for (const f of fams.values()) f.weights.sort((a, b) => parseInt(a) - parseInt(b));
  return [...fams.values()];
}

// Tags for the head of every page
export function fontServiceTags(list, esc = (x) => x) {
  const tags = [];
  const hosts = new Set();
  for (const f of list || []) {
    const svc = serviceOf(f.url);
    if (!svc || f.enabled === false) continue;
    if (svc.id === 'google') hosts.add('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>');
    if (svc.id === 'bunny') hosts.add('<link rel="preconnect" href="https://fonts.bunny.net" crossorigin>');
    tags.push(`<link rel="stylesheet" href="${esc(f.url)}">`);
  }
  return [...hosts, ...tags].join('\n');
}

// ---------------------------------------------------------------------------------------------------------------
// Google Fonts picker: the catalog, the stylesheet address for a choice, and the files for a local copy.

// The catalog Google publishes for its own site, trimmed to what the picker needs.
// → [{ family, c: category, w: ['400','700'], it: true|false, v: [min,max]|null, p: popularity rank }]
export function parseCatalog(text) {
  const raw = String(text || '');
  const data = JSON.parse(raw.slice(raw.indexOf('{')));
  return (data.familyMetadataList || [])
    .filter((x) => x.family && x.isOpenSource !== false)
    .map((x) => {
      const keys = Object.keys(x.fonts || {});
      const wght = (x.axes || []).find((a) => a.tag === 'wght');
      return {
        family: x.family,
        c: x.category || '',
        w: [...new Set(keys.map((k) => k.replace(/i$/, '')))].sort((a, b) => a - b),
        it: keys.some((k) => k.endsWith('i')),
        v: wght ? [Math.round(wght.min), Math.round(wght.max)] : null,
        p: x.popularity ?? 9999,
      };
    })
    .sort((a, b) => a.p - b.p);
}

export const FAMILY_NAME = /^[A-Za-z0-9][A-Za-z0-9 ]{0,59}$/;

// The css2 address for a family. weights: ['400','700']; variable: [min,max] asks for the whole range in one file.
export function googleCssUrl({ family, weights = ['400'], italic = false, variable = null }) {
  if (!FAMILY_NAME.test(family || '')) throw new Error('That font name has characters Google Fonts does not use.');
  const ws = [...new Set(weights.map(String).filter((w) => /^[1-9]00$/.test(w)))].sort((a, b) => a - b);
  const list = variable && ws.length > 1 ? [`${variable[0]}..${variable[1]}`] : ws.length ? ws : ['400'];
  const styles = italic ? [0, 1] : [0];
  const tuples = styles.flatMap((i) => list.map((w) => (italic ? `${i},${w}` : w)));
  const axis = italic ? 'ital,wght' : 'wght';
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:${axis}@${tuples.join(';')}&display=swap`;
}

// Google's stylesheet → one entry per @font-face: { subset, family, weight, style, url, range }
export function parseGoogleFaces(css) {
  const out = [];
  for (const m of String(css || '').matchAll(/(?:\/\*\s*(\[?[\w-]+\]?)\s*\*\/\s*)?@font-face\s*{([^}]*)}/gi)) {
    const body = m[2];
    const get = (prop) => (body.match(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`, 'i')) || [])[1]?.trim();
    const url = (body.match(/url\(\s*["']?(https:\/\/fonts\.gstatic\.com\/[^"')\s]+)["']?\s*\)/i) || [])[1];
    const family = (get('font-family') || '').replace(/^["']|["']$/g, '');
    if (!url || !family) continue;
    out.push({
      subset: (m[1] || 'latin').replace(/[^\w-]/g, '') || 'latin', // Google numbers the slices of CJK families: /* [0] */, /* [1] */ …
      family,
      weight: String(get('font-weight') || '400')
        .replace(/\s+/g, ' ')
        .trim(),
      style: (get('font-style') || 'normal').toLowerCase(),
      url,
      range: get('unicode-range') || '',
    });
  }
  return out;
}

// Which language pieces to keep: Latin and Latin Extended (English and most European languages), or everything.
export const keepSubset = (subset, all) => all || subset === 'latin' || subset === 'latin-ext';

// The file name a local copy is saved under, e.g. "lora-400-normal-latin.woff2"
export const localName = (f) =>
  `${f.family.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${f.weight.replace(/\s+/g, '-')}-${f.style}-${f.subset}.woff2`.replace(/-+/g, '-');

// Where Google keeps each family's license: a folder named after the family, under one of three license folders.
export const licenseCandidates = (family) => {
  const dir = family.toLowerCase().replace(/[^a-z0-9]/g, '');
  const base = 'https://raw.githubusercontent.com/google/fonts/main';
  return [
    { name: 'SIL Open Font License', file: 'OFL.txt', url: `${base}/ofl/${dir}/OFL.txt` },
    { name: 'Apache License 2.0', file: 'LICENSE.txt', url: `${base}/apache/${dir}/LICENSE.txt` },
    { name: 'Ubuntu Font Licence', file: 'UFL.txt', url: `${base}/ufl/${dir}/UFL.txt` },
  ];
};
