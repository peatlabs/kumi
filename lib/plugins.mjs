// Add-ons: elements and sources that live in the library folder instead of the app, so they can be added,
// changed or removed without a new version of Kumi.
//
//   <Kumi data folder>/library/elements/*.mjs   an element, shaped like the built-in ones in lib/elements.mjs
//   <Kumi data folder>/library/sources/*.mjs    a source (see lib/sources.mjs)
// A file exports an object, or a function that receives the helpers (txt, sel, chk, tag, esc, cx, sources, ...) and returns one:
//   export default (kit) => ({ id: 'my_thing', title: 'My thing', fields: { text: kit.txt('Text') }, render: (p) => `<p>${kit.esc(p.text)}</p>` })
// Add-ons are code that runs on this computer with your permissions. Only the library folder is read, never a site's own folder.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { LIBRARY } from './home.mjs';
import { ELEMENTS } from './elements.mjs';
import { SOURCES } from './sources.mjs';
import * as fields from './fields.mjs';
import * as h from './h.mjs';


const ID = /^[a-z][a-z0-9_]{1,30}$/;
const BUILT_IN_ELEMENTS = new Set(Object.keys(ELEMENTS));
const BUILT_IN_SOURCES = new Set(Object.keys(SOURCES));
const added = { elements: new Set(), sources: new Set() };
export const status = { folder: LIBRARY, elements: [], sources: [], errors: [] };

const KIT = Object.freeze({ ...fields, ...h, sources: SOURCES });

function check(kind, def, file) {
  if (!def || typeof def !== 'object') throw new Error('must export an object (or a function that returns one)');
  if (!ID.test(def.id || '')) throw new Error('"id" must be lowercase letters, numbers and underscores, starting with a letter');
  if (!def.title) throw new Error('"title" is missing');
  if (kind === 'element') {
    if (BUILT_IN_ELEMENTS.has(def.id)) throw new Error(`"${def.id}" is already a built-in element`);
    if (typeof def.render !== 'function') throw new Error('"render" must be a function');
    if (def.fields && typeof def.fields !== 'object') throw new Error('"fields" must be an object');
  } else if (BUILT_IN_SOURCES.has(def.id)) throw new Error(`"${def.id}" is already a built-in source`);
}

async function loadKind(kind) {
  const dir = path.join(LIBRARY, `${kind}s`);
  if (!fs.existsSync(dir)) return;
  const registry = kind === 'element' ? ELEMENTS : SOURCES;
  for (const f of fs.readdirSync(dir).filter((x) => /\.m?js$/.test(x)).sort()) {
    try {
      // The query string makes a changed file load again instead of coming from Node's cache.
      const mod = await import(`${pathToFileURL(path.join(dir, f)).href}?t=${Date.now()}`);
      let def = mod.default;
      if (typeof def === 'function') def = def(KIT);
      check(kind, def, f);
      const { id } = def;
      if (registry[id] && !added[`${kind}s`].has(id)) throw new Error(`"${id}" is already taken`);
      registry[id] = kind === 'element' ? { group: 'add-ons', fields: {}, defaults: {}, ...def, addon: true } : def;
      added[`${kind}s`].add(id);
      status[`${kind}s`].push({ id, title: def.title, file: f });
    } catch (e) { status.errors.push(`${kind}s/${f}: ${e.message}`); }
  }
}

// (Re)load everything in the library. Safe to call again while Kumi is running.
export async function loadLibrary() {
  for (const id of added.elements) delete ELEMENTS[id];
  for (const id of added.sources) delete SOURCES[id];
  added.elements.clear(); added.sources.clear();
  status.elements = []; status.sources = []; status.errors = [];
  await loadKind('source');
  await loadKind('element');
  return status;
}
