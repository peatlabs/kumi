// Sources: places content comes from, read when the site is built (and when the editor previews it).
// A source is { id, title, tokens(site), rows(site, name), names(site) }; every part is optional.
//   tokens(site)      → { key: value }   usable anywhere as {{id.key}}
//   names(site)       → [name, ...]      what rows() can be asked for (shown in element pickers)
//   rows(site, name)  → [{column: value}] data for elements such as a table or a list
// Built in: "block" (reusable pieces of text) and "table" (the CSV files in the site's data folder).
// More sources come from the add-on library (see lib/plugins.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { csvToObjects } from './data.mjs';
import { readJson, SITE } from './render.mjs';

export const SOURCES = {};

SOURCES.block = {
  title: 'Text blocks',
  // <site>/data/blocks.json: { "opening-hours": "Mon–Fri, 9–5", "legal": "<p>…</p>" }
  tokens: (site, dir = SITE) =>
    Object.fromEntries(Object.entries(readJson(path.join(dir, 'data/blocks.json'), {})).map(([k, v]) => [k, String(v)])),
  names: () => [],
};

SOURCES.table = {
  title: 'Data tables',
  names: (site, dir = SITE) => {
    const d = path.join(dir, 'data');
    return fs.existsSync(d)
      ? fs
          .readdirSync(d)
          .filter((f) => f.endsWith('.csv'))
          .map((f) => f.slice(0, -4))
          .sort()
      : [];
  },
  rows: (site, name, dir = SITE) => {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name || '')) return [];
    const f = path.join(dir, 'data', `${name}.csv`);
    return fs.existsSync(f) ? csvToObjects(fs.readFileSync(f, 'utf8')).rows : [];
  },
};

// {{id.key}} variables from every source, for one site.
export function sourceTokens(site) {
  const out = {};
  for (const [id, s] of Object.entries(SOURCES)) {
    if (!s.tokens) continue;
    try {
      for (const [k, v] of Object.entries(s.tokens(site) || {})) out[`${id}.${k}`] = v;
    } catch (e) {
      console.warn(`Source "${id}" failed: ${e.message}`);
    }
  }
  return out;
}
