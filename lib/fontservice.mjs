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
