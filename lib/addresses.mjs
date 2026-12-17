// Page addresses: rename pages (including moving them into folders, "services/branding") and keep everything that
// points at them working: links in pages, header, footer, menus and settings, plus a forwarding page at each old address.
import fs from 'node:fs';
import { writeFileAtomic } from './atomic.mjs';
import { rename as renameHistory } from './history.mjs';
import path from 'node:path';

const RESERVED = new Set(['media', 'css', 'js', 'fonts', 'static', 'node_modules', 'dist', 'index', 'api', 'live', 'vendor']);
// Names Windows reserves for devices (a file called con.json can't be made there)
const DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;

// Why a NEW page can't have this address, or '' when it can (used when a page is first created)
export function badNewAddress(slug) {
  if (slug === '404') return '';
  const first = String(slug).split('/')[0];
  if (RESERVED.has(first) && slug !== 'index') return `“${first}” is used for the site's own files. Pick another name.`;
  if (
    String(slug)
      .split('/')
      .some((part) => DEVICE.test(part))
  )
    return 'That name is reserved by Windows. Pick another name.';
  return '';
}
const cleanSlug = (s) =>
  String(s || '')
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.html$/, '');
export const SLUG_OK = /^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\/[a-z0-9]+(?:[-_][a-z0-9]+)*)*$/;
const fileOf = (slug) => `${slug.replace(/\//g, '__')}.json`;

export function validate(pages, changes, { retype = false } = {}) {
  const next = new Map(pages.map((p) => [p.slug, p.slug]));
  for (const c of changes) {
    if (!next.has(c.from)) throw new Error(`There is no page “${c.from}”.`);
    if (!retype && (c.from === 'index' || c.from === '404')) {
      if (c.to !== c.from) throw new Error(`The ${c.from === 'index' ? 'home' : '404'} page keeps its address.`);
    }
    next.set(c.from, c.to);
  }
  const seen = new Map();
  for (const [from, to] of next) {
    if (from !== to && !(retype && to === 'index')) {
      if (!SLUG_OK.test(to))
        throw new Error(`“${to}” isn't a valid address. Use lowercase letters, numbers and hyphens, with / between folders.`);
      if (badNewAddress(to)) throw new Error(badNewAddress(to));
    }
    if (seen.has(to)) throw new Error(`Two pages would share the address “${to}”.`);
    seen.set(to, from);
  }
  if (!seen.has('index')) throw new Error('The site needs a home page.');
  return next;
}

// Rewrites "/old" style page links inside any string, leaving other URLs alone.
const rewriter = (map) => (s) =>
  s.replace(/(^|[("'\s=])\/([a-z0-9][a-z0-9/_-]*)(?=$|[)"'\s#?<])/g, (m, pre, p) =>
    map.has(p) ? `${pre}/${map.get(p) === 'index' ? '' : map.get(p)}` : m,
  );
function walk(v, fn, key) {
  if (typeof v === 'string')
    return key === 'redirects'
      ? v
          .split('\n')
          .map((l) => {
            const [a, ...r] = l.trim().split(/\s+/);
            return r.length ? `${a} ${fn(r.join(' '))}` : l;
          })
          .join('\n')
      : fn(v);
  if (Array.isArray(v)) return v.map((x) => walk(x, fn));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, fn, k)]));
  return v;
}

export function applyChanges(siteDir, changes, { redirect = true, retype = false } = {}) {
  const dir = path.join(siteDir, 'pages');
  const read = (f, d) => {
    try {
      return JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch {
      return d;
    }
  };
  const write = (f, d) => {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    writeFileAtomic(f, JSON.stringify(d, null, 2) + '\n');
  };
  // Check every file this will rewrite can be read first, so a damaged one stops the rename before anything changes
  // (otherwise it would be saved back as an empty file).
  for (const rel of ['settings.json', 'menus.json', 'partials/header.json', 'partials/footer.json']) {
    const f = path.join(siteDir, rel);
    if (fs.existsSync(f)) {
      try {
        JSON.parse(fs.readFileSync(f, 'utf8'));
      } catch {
        throw new Error(
          `${rel} is damaged, so the address change was stopped before anything was touched. Fix or restore that file and try again.`,
        );
      }
    }
  }
  const docs = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => ({ file: f, doc: read(path.join(dir, f), null) }))
        .filter((d) => d.doc)
    : [];
  changes = changes.map((c) => ({ from: cleanSlug(c.from), to: cleanSlug(c.to) })).filter((c) => c.from !== c.to);
  if (!changes.length) return { changed: 0, map: {} };
  validate(
    docs.map((d) => d.doc),
    changes,
    { retype },
  );
  const map = new Map(changes.map((c) => [c.from, c.to]));
  const fix = rewriter(map);

  // Pages: rewrite links, set the new slug, write under the new file name, then remove files no page uses any more.
  const keep = new Set();
  for (const { doc } of docs) {
    const slug = map.get(doc.slug) ?? doc.slug;
    const out = walk({ ...doc, slug }, fix);
    out.slug = slug;
    write(path.join(dir, fileOf(slug)), out);
    keep.add(fileOf(slug));
  }
  for (const { file } of docs) if (!keep.has(file)) fs.rmSync(path.join(dir, file), { force: true });
  for (const c of changes) renameHistory(siteDir, c.from, c.to); // a page keeps its history under the new address

  const blockFiles = fs.existsSync(path.join(siteDir, 'blocks'))
    ? fs
        .readdirSync(path.join(siteDir, 'blocks'))
        .filter((f) => f.endsWith('.json'))
        .map((f) => `blocks/${f}`)
    : [];
  for (const rel of ['partials/header.json', 'partials/footer.json', 'menus.json', ...blockFiles]) {
    const f = path.join(siteDir, rel);
    if (fs.existsSync(f)) write(f, walk(read(f, {}), fix));
  }
  const sf = path.join(siteDir, 'settings.json');
  let settings = walk(read(sf, {}), fix);
  const live = new Set(docs.map((d) => map.get(d.doc.slug) ?? d.doc.slug));
  const lines = String(settings.redirects || '')
    .split('\n')
    .filter((l) => l.trim());
  const kept = lines.filter((l) => !live.has(cleanSlug(l.trim().split(/\s+/)[0]))); // a redirect from an address a page now uses would be ignored anyway
  if (redirect)
    for (const c of changes)
      if (c.from !== 'index' && c.from !== '404' && c.to !== '404' && !kept.some((l) => cleanSlug(l.trim().split(/\s+/)[0]) === c.from))
        kept.push(`/${c.from} /${c.to === 'index' ? '' : c.to}`);
  if (kept.join('\n') !== lines.join('\n')) settings = { ...settings, redirects: kept.join('\n') };
  write(sf, settings);
  return { changed: changes.length, map: Object.fromEntries(map) };
}
