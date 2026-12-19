// Hooks: the places where a plugin can change what Kumi builds. A plugin registers a function for a named hook; Kumi passes the
// current value through every function for that hook (a "filter"), in the order the plugins were loaded. A function may change the
// value in place or return a replacement; returning nothing leaves it as it was. Hooks are synchronous, because pages are drawn
// synchronously, and one broken plugin never stops a build: its error is recorded and the value goes on to the next one.
// The list below is the whole contract. Plugins should do nothing unless the site has switched them on in its own settings.

export const HOOKS = {
  'site.loaded':
    'The site just read from its folder: { settings, pages, menus, header, footer, blocks, tags }. Add or change pages, menus or settings. Value: the site.',
  'build.pages':
    'The pages about to be built, drafts already left out. Return the list to build (add language versions, drop pages). Context: { site }.',
  'page.vars': 'The {{token}} values for one page, as an object. Context: { site, page, editor }.',
  'page.menus': 'The menus (name → items) one page is drawn with. Context: { site, page, editor }.',
  'page.lang': 'The language code of one page (the <html lang> value). Context: { site, page }.',
  'page.head': 'Extra tags for one page’s <head>, as HTML text. Context: { site, page, editor }.',
  'page.html': 'The finished HTML of one page, last thing before it is written. Context: { site, page, editor }.',
  'preflight.checks':
    'The groups of checks shown in Preflight: [{ id, title, items: [{ id, level, title, detail, fix }] }]. Add a group. Context: { site, pages, siteDir }.',
  'doc.save':
    'A page, header, footer or block is about to be saved (the document, as the editor or the connector sent it). Context: { kind, slug, lang, by: "you"|"claude", pages() }.',
  'state.pages': 'The page list sent to the editor: [{ slug, title, pageType, draft, lang, group }]. Add fields. Context: { site }.',
  'files.extra':
    'The extra files of a build (sitemap.xml, robots.txt, redirects …) as { "path": "text" }. Add, change or remove files. Context: { site, warnings }.',
};

const table = new Map(); // hook name → [{ plugin, fn }]
const errors = new Set();

export function register(plugin, name, fn) {
  if (!HOOKS[name]) throw new Error(`There is no hook called “${name}”. See docs/PLUGINS.md for the list.`);
  if (typeof fn !== 'function') throw new Error(`The “${name}” hook needs a function.`);
  if (!table.has(name)) table.set(name, []);
  table.get(name).push({ plugin, fn });
}

// Forget everything one plugin (or, with no name, every plugin) registered.
export function clear(plugin) {
  for (const [name, list] of table) {
    const keep = plugin ? list.filter((h) => h.plugin !== plugin) : [];
    if (keep.length) table.set(name, keep);
    else table.delete(name);
  }
}

export const hasHooks = (name) => (table.get(name) || []).length > 0;
export const hooksOf = (plugin) => [...table].filter(([, list]) => list.some((h) => h.plugin === plugin)).map(([name]) => name);

// Pass a value through the hook. With no plugin loaded this returns the value untouched, at no cost.
export function run(name, value, ctx = {}) {
  const list = table.get(name);
  if (!list) return value;
  let v = value;
  for (const { plugin, fn } of list) {
    try {
      const r = fn(v, ctx);
      if (r && typeof r.then === 'function') throw new Error('a hook must answer straight away (not return a promise)');
      if (r !== undefined) v = r;
    } catch (e) {
      errors.add(`Plugin “${plugin}”, ${name}: ${e.message}`);
    }
  }
  return v;
}

// Errors collected while hooks ran (each one once). The build turns them into warnings.
export function takeErrors() {
  const out = [...errors];
  errors.clear();
  return out;
}
