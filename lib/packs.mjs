// Template packs: templates made by other people (or by you) that live in the library folder, next to the add-ons,
// so app updates never touch them. A .kumipack is a zip with a small manifest:
//
//   kumipack.json                          { format: 1, name, author, version, license, tab, kumi }
//   templates/sites/<id>/...               a whole starter site (template.json, pages/, partials/, media/, settings.json ...)
//   templates/pages/<id>.json              a single page template
//   templates/sections/<id>.json           a section
//   templates/thumbs/<kind>/<id>.jpg       pictures for the template chooser
//   elements/, sources/                    reserved for add-ons. This version lists them but does not install them yet
//
// Templates are data, not code. A pack is treated as untrusted: names are checked before anything is unpacked, links are
// refused, and nothing is written outside the library's templates folder. `tab` puts the pack's templates on their own tab.
import { hasActiveCode } from './safe.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LIBRARY } from './home.mjs';
import { ROOT } from './render.mjs';
import { listZip, readZipText, extractZip } from './zip.mjs';

export const TEMPLATES_DIR = path.join(LIBRARY, 'templates');
const MAX_BYTES = 500 * 1024 ** 2;
const MAX_FILES = 5000;
const ID = /^[a-z0-9][\w-]{0,48}$/i;
const RESERVED_TABS = new Set(['all', 'built in', 'builtin', 'kumi']);
const KINDS = ['sites', 'pages', 'sections'];

const readJson = (f, d) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return d;
  }
};
const badName = (n) =>
  !n || n.startsWith('/') || n.includes('\\') || n.includes('\0') || /^[a-zA-Z]:/.test(n) || n.split('/').some((seg) => seg === '..');

const cleanTab = (t) =>
  String(t || '')
    .replace(/[<>"&]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);

const builtIn = (kind, id) =>
  kind === 'sites'
    ? fs.existsSync(path.join(ROOT, 'templates/sites', id))
    : kind === 'pages'
      ? fs.existsSync(path.join(ROOT, 'templates/pages', `${id}.json`))
      : readJson(path.join(ROOT, 'templates/sections.json'), []).some((s) => s.id === id);

// ---- what is installed ----

export const siteTemplateDir = (id) => {
  if (!/^[\w-]+$/.test(id || '')) return null;
  for (const d of [path.join(ROOT, 'templates/sites', id), path.join(TEMPLATES_DIR, 'sites', id)]) if (fs.existsSync(d)) return d;
  return null;
};
export const pageTemplate = (id) => {
  if (!/^[\w-]+$/.test(id || '')) return null;
  return (
    readJson(path.join(ROOT, 'templates/pages', `${id}.json`), null) || readJson(path.join(TEMPLATES_DIR, 'pages', `${id}.json`), null)
  );
};

const thumb = (kind, id) =>
  fs.existsSync(path.join(TEMPLATES_DIR, 'thumbs', kind, `${id}.jpg`)) ? `/template-thumbs/user/${kind}/${id}.jpg` : '';
const ls = (d, test) => (fs.existsSync(d) ? fs.readdirSync(d).filter(test) : []);

// Installed templates, shaped like the built-in ones plus `tab`, `author` and `installed`.
export function userTemplates() {
  const sites = ls(path.join(TEMPLATES_DIR, 'sites'), (d) => fs.existsSync(path.join(TEMPLATES_DIR, 'sites', d, 'template.json'))).map(
    (d) => ({
      ...readJson(path.join(TEMPLATES_DIR, 'sites', d, 'template.json'), {}),
      id: d,
      installed: true,
      thumb: thumb('sites', d),
      home: readJson(path.join(TEMPLATES_DIR, 'sites', d, 'pages/index.json'), { layout: [] }).layout,
    }),
  );
  const pages = ls(path.join(TEMPLATES_DIR, 'pages'), (f) => f.endsWith('.json')).map((f) => {
    const t = readJson(path.join(TEMPLATES_DIR, 'pages', f), {});
    const id = f.replace(/\.json$/, '');
    return {
      id,
      name: t.name || id,
      description: t.description,
      type: t.type || '',
      tags: t.tags || [],
      tab: t.tab || '',
      author: t.author || '',
      installed: true,
      thumb: thumb('pages', id),
      layout: t.layout,
    };
  });
  const sections = ls(path.join(TEMPLATES_DIR, 'sections'), (f) => f.endsWith('.json')).map((f) => {
    const id = f.replace(/\.json$/, '');
    return { ...readJson(path.join(TEMPLATES_DIR, 'sections', f), {}), id, installed: true, thumb: thumb('sections', id) };
  });
  return { sites, pages, sections };
}

// The tabs the chooser shows: each distinct `tab`, in the order first met.
export const tabsOf = (...lists) => [
  ...new Set(
    lists
      .flat()
      .map((t) => t.tab)
      .filter(Boolean),
  ),
];

export function removeTemplate(kind, id) {
  if (!KINDS.includes(kind) || !ID.test(id || '')) throw new Error('Unknown template.');
  const target = kind === 'sites' ? path.join(TEMPLATES_DIR, 'sites', id) : path.join(TEMPLATES_DIR, kind, `${id}.json`);
  if (!fs.existsSync(target)) throw new Error('That template is not installed.');
  fs.rmSync(target, { recursive: true, force: true });
  fs.rmSync(path.join(TEMPLATES_DIR, 'thumbs', kind, `${id}.jpg`), { force: true });
}

// ---- packs ----

// Look inside a pack without unpacking it. Throws for anything unsafe.
export async function inspectPack(file) {
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error("That file couldn't be found.");
  if (!/\.(kumipack|zip)$/i.test(file)) throw new Error('Choose a .kumipack file.');
  let entries;
  try {
    entries = await listZip(file);
  } catch (e) {
    if (/invalid relative path|absolute path/i.test(e.message))
      throw new Error("That file isn't safe to open: it has a path that leaves its folder.", { cause: e });
    throw new Error("That isn't a valid .kumipack file (it can't be opened as a zip).", { cause: e });
  }
  const names = entries.map((e) => e.name);
  if (!names.length) throw new Error('That file is empty.');
  if (names.length > MAX_FILES) throw new Error(`That file holds too many files (${names.length}).`);
  const bad = names.find(badName);
  if (bad) throw new Error(`That file isn't safe to open: it has the path "${bad.slice(0, 80)}".`);
  if (entries.some((e) => e.kind === 'link' || e.kind === 'other')) throw new Error("That file isn't safe to open: it contains links.");
  const bytes = entries.reduce((n, e) => n + e.size, 0);
  if (bytes > MAX_BYTES)
    throw new Error(`That file unpacks to more than ${MAX_BYTES / 1024 ** 2} MB, which is more than Kumi will install.`);
  let manifest;
  try {
    manifest = JSON.parse((await readZipText(file, 'kumipack.json')) || 'null');
  } catch {
    /* reported below */
  }
  if (!manifest || typeof manifest !== 'object') throw new Error("That file isn't a Kumi pack (kumipack.json is missing or unreadable).");

  const found = [];
  for (const n of names) {
    let m;
    if ((m = n.match(/^templates\/sites\/([^/]+)\/template\.json$/))) found.push({ kind: 'sites', id: m[1], entry: n });
    else if ((m = n.match(/^templates\/pages\/([^/]+)\.json$/))) found.push({ kind: 'pages', id: m[1], entry: n });
    else if ((m = n.match(/^templates\/sections\/([^/]+)\.json$/))) found.push({ kind: 'sections', id: m[1], entry: n });
  }
  const templates = [];
  const notes = [];
  for (const t of found) {
    if (!ID.test(t.id)) throw new Error(`“${t.id.slice(0, 40)}” can't be used as a template name (letters, numbers, - and _ only).`);
    let meta;
    try {
      meta = JSON.parse((await readZipText(file, t.entry, 1048576)) || '{}');
    } catch {
      meta = {};
    }
    templates.push({
      kind: t.kind,
      id: t.id,
      name: String(meta.name || t.id).slice(0, 80),
      description: String(meta.description || '').slice(0, 200),
    });
  }
  // things worth a look before installing
  const code = names.some((n) => /^templates\/sites\/[^/]+\/settings\.json$/.test(n));
  if (code) {
    for (const t of templates.filter((x) => x.kind === 'sites')) {
      const s = JSON.parse((await readZipText(file, `templates/sites/${t.id}/settings.json`, 1048576).catch(() => null)) || '{}');
      if ((s.headCode || '').trim() || (s.footCode || '').trim() || (s.snippets || []).length)
        notes.push(`“${t.name}” adds its own code to every page (head code, footer code or snippets). Read it before you publish.`);
      if (hasActiveCode(s.variables)) notes.push(`“${t.name}” has code in its site variables. Only install it if you trust who made it.`);
      if (s.statsCode) notes.push(`“${t.name}” comes with someone else’s statistics code. Change it in Site settings, under Statistics.`);
    }
  }
  // scripts typed into page content, which the checks above don't cover
  const holding = new Set();
  for (const n of names) {
    const m = n.match(
      /^templates\/(?:sites\/([^/]+)\/(?:pages|partials|blocks)\/[^/]+|sites\/([^/]+)\/menus|(?:pages|sections)\/([^/]+))\.json$/,
    );
    if (!m) continue;
    const id = m[1] || m[2] || m[3];
    if (holding.has(id)) continue;
    const text = await readZipText(file, n, 4 * 1048576).catch(() => null);
    let doc = null;
    try {
      doc = JSON.parse(text);
    } catch {
      /* not readable: it can't be shown on a page either */
    }
    if (hasActiveCode(doc) || String(doc?.scripts || '').trim()) holding.add(id);
  }
  // script files that a site template would put on the website as they are
  for (const n of names) {
    const m = n.match(/^templates\/sites\/([^/]+)\/(js\/.+\.m?js|static\/.+\.(m?js|html?|svg|php))$/i);
    if (m) holding.add(m[1]);
  }
  for (const t of templates.filter((x) => holding.has(x.id)))
    notes.push(`“${t.name}” has code in it (a script, an embedded frame or a javascript: link). Only install it if you trust who made it.`);
  const elements = names.filter((n) => /^elements\/[^/]+$/.test(n)).map((n) => n.slice(9));
  const sources = names.filter((n) => /^sources\/[^/]+$/.test(n)).map((n) => n.slice(8));
  if (elements.length || sources.length)
    notes.push('This pack also holds elements or sources. This version of Kumi installs templates only, so those are skipped.');
  const tab = cleanTab(manifest.tab);
  if (tab && RESERVED_TABS.has(tab.toLowerCase()))
    throw new Error(`“${tab}” is a name Kumi keeps for its own templates. Ask the author to pick another tab name.`);
  if (!templates.length && !elements.length && !sources.length) throw new Error('That pack has nothing in it Kumi can install.');
  return {
    name: String(manifest.name || path.basename(file).replace(/\.[^.]+$/, '')).slice(0, 80),
    author: String(manifest.author || '').slice(0, 80),
    version: String(manifest.version || '').slice(0, 20),
    license: String(manifest.license || '').slice(0, 80),
    kumi: String(manifest.kumi || '').slice(0, 20),
    tab,
    templates,
    elements,
    sources,
    notes,
    bytes,
  };
}

// Put a pack's templates in the library (a template with the same name from an earlier install is replaced).
export async function installPack(file) {
  const info = await inspectPack(file);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kumipack-'));
  try {
    await extractZip(file, tmp, { skip: (n) => n.startsWith('__MACOSX/') || n.endsWith('.DS_Store') });
    const real = fs.realpathSync(tmp);
    const check = (d) => {
      for (const f of fs.readdirSync(d)) {
        const p = path.join(d, f);
        const st = fs.lstatSync(p);
        if (st.isSymbolicLink() || (!st.isDirectory() && !st.isFile()))
          throw new Error('The pack contained a link, so it was not installed.');
        if (!fs.realpathSync(p).startsWith(real + path.sep))
          throw new Error('The pack tried to write outside its folder, so it was not installed.');
        if (st.isDirectory()) check(p);
      }
    };
    check(tmp);
    for (const t of info.templates)
      if (builtIn(t.kind, t.id)) throw new Error(`“${t.id}” is already one of Kumi's own templates. Ask the author to rename it.`);
    const stamp = {
      author: info.author,
      pack: info.name,
      packVersion: info.version,
      license: info.license,
      ...(info.tab ? { tab: info.tab } : {}),
    };
    for (const t of info.templates) {
      const th = path.join(tmp, 'templates/thumbs', t.kind, `${t.id}.jpg`);
      if (t.kind === 'sites') {
        const dest = path.join(TEMPLATES_DIR, 'sites', t.id);
        fs.rmSync(dest, { recursive: true, force: true });
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.cpSync(path.join(tmp, 'templates/sites', t.id), dest, { recursive: true });
        const tj = path.join(dest, 'template.json');
        fs.writeFileSync(tj, JSON.stringify({ ...readJson(tj, {}), id: t.id, ...stamp }, null, 2) + '\n');
      } else {
        const src = path.join(tmp, 'templates', t.kind, `${t.id}.json`);
        const dest = path.join(TEMPLATES_DIR, t.kind, `${t.id}.json`);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, JSON.stringify({ ...readJson(src, {}), id: t.id, ...stamp }, null, 2) + '\n');
      }
      if (fs.existsSync(th)) {
        fs.mkdirSync(path.join(TEMPLATES_DIR, 'thumbs', t.kind), { recursive: true });
        fs.copyFileSync(th, path.join(TEMPLATES_DIR, 'thumbs', t.kind, `${t.id}.jpg`));
      }
    }
    return { ...info, installed: info.templates.length };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
