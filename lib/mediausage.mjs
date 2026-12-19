// Where is a media file used? Looks through pages, header, footer, menus and settings for its path.
import fs from 'node:fs';
import path from 'node:path';

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SETTING_NAMES = { logo: 'Site logo', favicon: 'Favicon', shareImage: 'Share image' };

export function mediaUsage(siteDir, name) {
  // the path as written in the site files, with a boundary so photo.jpg is not found inside my-photo.jpg
  const re = new RegExp(`(^|[^\\w.-])${escRe('media/' + name)}(?![\\w-]|\\.[a-z0-9])`, 'i');
  const out = [];
  const read = (f) => {
    try {
      return JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch {
      return null;
    }
  };
  const has = (v) => re.test(typeof v === 'string' ? v : JSON.stringify(v));

  const pagesDir = path.join(siteDir, 'pages');
  if (fs.existsSync(pagesDir)) {
    for (const f of fs
      .readdirSync(pagesDir)
      .filter((x) => x.endsWith('.json'))
      .sort()) {
      const d = read(path.join(pagesDir, f));
      if (!d) continue;
      const label = d.title || d.slug || f.replace(/\.json$/, '').replace(/__/g, '/');
      const slug = d.slug || f.replace(/\.json$/, '').replace(/__/g, '/');
      if (has(d.shareImage)) out.push(`Share image of the page “${label}”`);
      if (has(d.layout || d.children || d.sections || d.tree)) out.push(`Page “${label}”`);
      void slug;
    }
  }
  for (const [file, label] of [
    ['header', 'The header'],
    ['footer', 'The footer'],
  ]) {
    const d = read(path.join(siteDir, 'partials', `${file}.json`));
    if (d && has(d)) out.push(label);
  }
  const bdir = path.join(siteDir, 'blocks');
  if (fs.existsSync(bdir))
    for (const f of fs.readdirSync(bdir).filter((x) => x.endsWith('.json'))) {
      const d = read(path.join(bdir, f));
      if (d && (has(d.layout) || has(d.i18n))) out.push(`The block “${d.name || f.slice(0, -5)}”`);
    }
  const menus = read(path.join(siteDir, 'menus.json'));
  if (menus && has(menus)) out.push('A menu');
  const st = read(path.join(siteDir, 'settings.json'));
  if (st) {
    for (const [k, v] of Object.entries(st))
      if (has(v)) out.push(SETTING_NAMES[k] ? `${SETTING_NAMES[k]} in Site settings` : `Site settings (${k})`);
  }
  return [...new Set(out)];
}
