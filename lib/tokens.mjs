// {{tokens}}: which ones exist, where each is used, and which uses point at nothing.
// Read from the saved files, so it works on what is on disk (not on unsaved edits).
import { sourceTokens } from './sources.mjs';

const TOKEN = /\{\{\s*([\w.-]+)\s*\}\}/g;
const BUILT_IN = ['year', 'site.title', 'page.title', 'tags'];

// Every token name in a chunk of data, with how many times it appears
function scanText(text) {
  const found = new Map();
  for (const m of String(text).matchAll(TOKEN)) found.set(m[1], (found.get(m[1]) || 0) + 1);
  return found;
}

export function scanTokens(site) {
  const s = site.settings || {};
  const { variables = {}, ...rest } = s;
  const places = [
    ...site.pages.map((p) => ({ label: p.title || p.slug, text: JSON.stringify(p) })),
    { label: 'Header', text: JSON.stringify(site.header || {}) },
    { label: 'Footer', text: JSON.stringify(site.footer || {}) },
    { label: 'Menus', text: JSON.stringify(site.menus || {}) },
    { label: 'Site settings', text: JSON.stringify(rest) },
  ];
  // A token can use another token's value? No: values are inserted as written, so the values are not scanned.
  const used = new Map(); // name -> { count, where: Set }
  for (const pl of places)
    for (const [name, n] of scanText(pl.text)) {
      const u = used.get(name) || used.set(name, { count: 0, where: [] }).get(name);
      u.count += n;
      if (!u.where.includes(pl.label)) u.where.push(pl.label);
    }
  const src = sourceTokens(site);
  const info = (name) => used.get(name) || { count: 0, where: [] };
  const builtinValues = {
    year: String(new Date().getFullYear()),
    'site.title': s.title || '',
    'page.title': 'The page’s own title',
    tags: 'The tags of the item it is in',
  };
  const known = new Set([...BUILT_IN, ...Object.keys(variables), ...Object.keys(src)]);
  return {
    builtin: BUILT_IN.map((name) => ({ name, value: builtinValues[name], ...info(name) })),
    user: Object.keys(variables).map((name) => ({ name, value: String(variables[name] ?? ''), ...info(name) })),
    sources: Object.keys(src).map((name) => ({ name, value: String(src[name] ?? ''), ...info(name) })),
    unknown: [...used].filter(([name]) => !known.has(name)).map(([name, u]) => ({ name, ...u })),
  };
}
