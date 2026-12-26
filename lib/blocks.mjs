// Global blocks: named pieces of layout stored once (<site>/blocks/<id>.json) and placed on any number of pages
// with the Global element. Built into every page that uses them, so the site stays plain static files.
//   { id, name, layout: [...nodes], i18n?: { fr: { layout: [...] } } }     i18n is reserved for translations. Only layout is read today
import fs from 'node:fs';
import { toTrash } from './trash.mjs';
import { writeFileAtomic } from './atomic.mjs';
import path from 'node:path';

export const BLOCK_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const blockSlug = (name) =>
  String(name || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

const dirOf = (siteDir) => path.join(siteDir, 'blocks');
const readJson = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};

// { id: doc } for every block in the site folder. `migrate` brings old element settings up to date (same as pages).
export function loadBlocks(siteDir, migrate = (d) => d) {
  const out = {};
  const dir = dirOf(siteDir);
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const id = f.slice(0, -5);
    if (!BLOCK_ID.test(id)) continue;
    const d = readJson(path.join(dir, f));
    if (d) out[id] = { ...migrate({ layout: [], ...d }), id, name: d.name || id };
  }
  return out;
}

export const readBlock = (siteDir, id) => (BLOCK_ID.test(id) ? loadBlocks(siteDir)[id] || null : null);

export function writeBlock(siteDir, doc) {
  if (!BLOCK_ID.test(doc.id || '')) throw new Error('That block name can’t be used.');
  fs.mkdirSync(dirOf(siteDir), { recursive: true });
  writeFileAtomic(path.join(dirOf(siteDir), `${doc.id}.json`), JSON.stringify(doc, null, 2) + '\n');
}

export function deleteBlock(siteDir, id) {
  if (BLOCK_ID.test(id)) toTrash(siteDir, path.join(dirOf(siteDir), `${id}.json`));
}

// The layout to draw for a block. `lang` is empty until sites have languages; then a translation is used when there is one.
// Every layout a header, footer or block holds: the default one and each language's.
export const layoutsOf = (doc) => [doc?.layout || [], ...Object.values(doc?.i18n || {}).map((v) => v?.layout || [])];
export const blockLayout = (block, lang = '') => (lang && block?.i18n?.[lang]?.layout) || block?.layout || [];

// Every Global element in some layout: [{ node, id }]
function globalsIn(layout, out = []) {
  for (const n of layout || []) {
    if (n.type === 'global') out.push(n);
    globalsIn(n.children, out);
  }
  return out;
}

// Where each block is used: Map id → [labels], plus the ids that point at nothing.
// site = { pages: [{slug,title,layout}], header, footer, blocks }
export function blockUsage(site) {
  const uses = new Map(Object.keys(site.blocks || {}).map((id) => [id, []]));
  const missing = [];
  const scan = (label, layout) => {
    for (const n of globalsIn(layout)) {
      const id = n.props?.block || '';
      if (!id) {
        missing.push({ label, id: '' });
        continue;
      }
      if (uses.has(id)) uses.get(id).push(label);
      else missing.push({ label, id });
    }
  };
  for (const p of site.pages || []) scan(`the page “${p.title || p.slug}”`, p.layout);
  for (const l of layoutsOf(site.header)) scan('the header', l);
  for (const l of layoutsOf(site.footer)) scan('the footer', l);
  for (const [id, b] of Object.entries(site.blocks || {})) for (const l of layoutsOf(b)) scan(`the block “${b.name || id}”`, l);
  return { uses, missing };
}

// Would placing block `inner` inside block `outer` make a loop (outer → … → inner → … → outer)?
export function wouldLoop(blocks, outer, inner) {
  const seen = new Set();
  const walk = (id) => {
    if (id === outer) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return layoutsOf(blocks[id]).some((l) => globalsIn(l).some((n) => walk(n.props?.block)));
  };
  return walk(inner);
}

// The ids this layout uses that would make block `id` contain itself (empty list = fine).
export const loopsIn = (blocks, id, layout) =>
  globalsIn(layout)
    .map((n) => n.props?.block)
    .filter((b) => b && (b === id || wouldLoop(blocks, id, b)));
