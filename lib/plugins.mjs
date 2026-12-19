// Add-ons: elements and sources that live in the library folder instead of the app, so they can be added,
// changed or removed without a new version of Kumi.
//
//   <Kumi data folder>/library/elements/*.mjs   an element, shaped like the built-in ones in lib/elements.mjs
//   <Kumi data folder>/library/sources/*.mjs    a source (see lib/sources.mjs)
// A file exports an object, or a function that receives the helpers (txt, sel, chk, tag, esc, cx, sources, ...) and returns one:
//   export default (kit) => ({ id: 'my_thing', title: 'My thing', fields: {...}, render: (p) => '...' })
//   <Kumi data folder>/library/plugins/<id>/     a plugin: plugin.json, an entry file, and optionally its own elements/ and sources/
// A plugin can also change what Kumi builds, through hooks (lib/hooks.mjs, docs/PLUGINS.md).
// Add-ons and plugins are code that runs on this computer with your permissions. Only the library folder is read, never a site's own folder.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { LIBRARY } from './home.mjs';
import { siteBase, pageUrl } from './seo.mjs';
import { hashOf } from './variants.mjs';
import { ELEMENTS } from './elements.mjs';
import { SOURCES } from './sources.mjs';
import * as fields from './fields.mjs';
import * as h from './h.mjs';
import * as hooks from './hooks.mjs';

const ID = /^[a-z][a-z0-9_]{1,30}$/;
const BUILT_IN_ELEMENTS = new Set(Object.keys(ELEMENTS));
const BUILT_IN_SOURCES = new Set(Object.keys(SOURCES));
const added = { elements: new Set(), sources: new Set() };
export const PLUGIN_API = 1; // the version of the hook contract; a plugin that asks for a higher one needs a newer Kumi
export const status = { folder: LIBRARY, elements: [], sources: [], plugins: [], errors: [] };

const KIT = Object.freeze({ ...fields, ...h, sources: SOURCES, siteBase, pageUrl, hashOf });

// Plugins that come with Kumi live next to the app; the user's own are in the library folder. A library plugin can't take a bundled one's id.
const BUNDLED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bundled-plugins');
const dirs = new Map(); // plugin id → its folder, for serving the editor files
export const pluginDir = (id) => dirs.get(id) || '';

function check(kind, def) {
  if (!def || typeof def !== 'object') throw new Error('must export an object (or a function that returns one)');
  if (!ID.test(def.id || '')) throw new Error('"id" must be lowercase letters, numbers and underscores, starting with a letter');
  if (!def.title) throw new Error('"title" is missing');
  if (kind === 'element') {
    if (BUILT_IN_ELEMENTS.has(def.id)) throw new Error(`"${def.id}" is already a built-in element`);
    if (typeof def.render !== 'function') throw new Error('"render" must be a function');
    if (def.fields && typeof def.fields !== 'object') throw new Error('"fields" must be an object');
  } else if (BUILT_IN_SOURCES.has(def.id)) throw new Error(`"${def.id}" is already a built-in source`);
}

async function loadKind(kind, dir = path.join(LIBRARY, `${kind}s`), owner = '') {
  if (!fs.existsSync(dir)) return { count: 0, ids: [] };
  const ids = [];
  const registry = kind === 'element' ? ELEMENTS : SOURCES;
  for (const f of fs
    .readdirSync(dir)
    .filter((x) => /\.m?js$/.test(x))
    .sort()) {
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
      status[`${kind}s`].push({ id, title: def.title, file: f, ...(owner ? { plugin: owner } : {}) });
      ids.push(id);
    } catch (e) {
      status.errors.push(`${owner ? `plugins/${owner}/` : ''}${kind}s/${f}: ${e.message}`);
    }
  }
  return { count: ids.length, ids };
}

const PLUGIN_ID = /^[a-z][a-z0-9-]{1,30}$/;

// One plugin folder: read plugin.json, run the entry file so it can register hooks, then load its elements and sources.
async function loadPlugin(folder, root, bundled) {
  const dir = path.join(root, folder);
  const info = {
    id: folder,
    folder,
    name: folder,
    version: '',
    description: '',
    enabled: true,
    bundled,
    ui: false,
    hooks: [],
    elements: [],
    sources: [],
  };
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(dir, 'plugin.json'), 'utf8'));
  } catch (e) {
    status.errors.push(`plugins/${folder}: plugin.json ${e.code === 'ENOENT' ? 'is missing' : 'can’t be read (' + e.message + ')'}`);
    return;
  }
  try {
    if (!PLUGIN_ID.test(manifest.id || '')) throw new Error('"id" must be lowercase letters, numbers and dashes');
    if (dirs.has(manifest.id)) throw new Error(`another plugin already uses the id “${manifest.id}”`);
    if (manifest.id !== folder) throw new Error(`the folder name must be the plugin's id (“${manifest.id}”)`);
    Object.assign(info, {
      id: manifest.id,
      name: manifest.name || manifest.id,
      version: String(manifest.version || ''),
      description: manifest.description || '',
    });
    if (fs.existsSync(path.join(dir, '.disabled')) || manifest.enabled === false) {
      info.enabled = false;
      status.plugins.push(info);
      return;
    }
    if (manifest.api != null && Number(manifest.api) > PLUGIN_API)
      throw new Error(`it needs a newer Kumi (plugin API ${manifest.api}, this Kumi has ${PLUGIN_API})`);
    dirs.set(manifest.id, dir);
    info.ui = fs.existsSync(path.join(dir, 'editor.js'));
    const entry = String(manifest.entry || 'index.mjs');
    if (entry.includes('..') || path.isAbsolute(entry)) throw new Error('"entry" must be a file inside the plugin folder');
    const file = path.join(dir, entry);
    if (fs.existsSync(file)) {
      const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
      const kumi = Object.freeze({
        id: manifest.id,
        version: info.version,
        kit: KIT,
        folder: dir,
        on: (name, fn) => hooks.register(manifest.id, name, fn),
      });
      if (typeof mod.default === 'function') await mod.default(kumi);
    }
    info.hooks = hooks.hooksOf(manifest.id);
    info.elements = (await loadKind('element', path.join(dir, 'elements'), manifest.id)).ids;
    info.sources = (await loadKind('source', path.join(dir, 'sources'), manifest.id)).ids;
    status.plugins.push(info);
  } catch (e) {
    hooks.clear(manifest.id || folder); // a plugin that failed to start leaves nothing behind
    if (dirs.get(manifest.id) === dir) dirs.delete(manifest.id);
    status.errors.push(`plugins/${folder}: ${e.message}`);
  }
}

// (Re)load everything in the library. Safe to call again while Kumi is running.
export async function loadLibrary() {
  for (const id of added.elements) delete ELEMENTS[id];
  for (const id of added.sources) delete SOURCES[id];
  added.elements.clear();
  added.sources.clear();
  status.elements = [];
  status.sources = [];
  status.plugins = [];
  status.errors = [];
  hooks.clear();
  await loadKind('source');
  await loadKind('element');
  dirs.clear();
  for (const [root, bundled] of [
    [BUNDLED, true],
    [path.join(LIBRARY, 'plugins'), false],
  ])
    if (fs.existsSync(root))
      for (const f of fs.readdirSync(root).sort())
        if (fs.statSync(path.join(root, f)).isDirectory() && !f.startsWith('.')) await loadPlugin(f, root, bundled);
  return status;
}
