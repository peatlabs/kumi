// Before publishing: find links, images and #anchors on the built pages that lead nowhere.
// Runs on the staged build, so it checks the files exactly as they will be uploaded. It only reports and changes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { safeDecode } from './paths.mjs';

const SKIP = /^(https?:|\/\/|mailto:|tel:|sms:|data:|javascript:|blob:)/i;
const walk = (d, base = '') =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]));

export function checkLinks(dist, warnings) {
  const all = walk(dist);
  const files = new Set(all);
  const pages = all.filter((f) => f.endsWith('.html'));
  const exists = (rel) => {
    const f = path.join(dist, rel);
    if (!f.startsWith(path.resolve(dist) + path.sep) && f !== path.resolve(dist)) return null;
    // by exact name: this computer may ignore capitals, the web server usually does not
    const name = path.relative(path.resolve(dist), f).split(path.sep).join('/');
    if (files.has(name)) return f;
    const idx = name ? `${name}/index.html` : 'index.html';
    return files.has(idx) ? path.join(dist, idx) : null;
  };
  const ids = new Map(); // page file → its ids, read when an anchor needs them
  const idsOf = (file) =>
    ids.get(file) ||
    ids.set(file, new Set([...fs.readFileSync(file, 'utf8').matchAll(/\s(?:id|name)="([^"]+)"/g)].map((m) => m[1]))).get(file);
  const seen = new Set();

  for (const page of pages) {
    const html = fs
      .readFileSync(path.join(dist, page), 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<script[\s\S]*?<\/script>/g, '');
    const here = path.posix.dirname(page);
    for (const m of html.matchAll(/<(a|img|source|video|audio|link)\b[^>]*?\s(href|src)="([^"]*)"/gi)) {
      let u = m[3].trim().replace(/&amp;/g, '&');
      if (!u || SKIP.test(u) || m[1].toLowerCase() === 'link') continue;
      const [rest, hash = ''] = u.split('#');
      const target = rest.split('?')[0];
      let file;
      if (!target) file = path.join(dist, page);
      else {
        const t = safeDecode(target);
        const rel = t.startsWith('/') ? t.slice(1) : path.posix.normalize(path.posix.join(here, t));
        file = exists(rel);
        if (!file && exists(`${rel}.html`)) {
          const key = `${page}|${u}`;
          if (!seen.has(key)) {
            seen.add(key);
            warnings.push(`${page}: link “${u}” only works on hosts that hide “.html”; link to the page itself so it works everywhere`);
          }
          continue;
        }
        if (!file) {
          const key = `${page}|${u}`;
          if (!seen.has(key)) {
            seen.add(key);
            warnings.push(`${page}: ${m[2] === 'href' ? 'link' : 'file'} “${u}” leads nowhere`);
          }
          continue;
        }
      }
      if (hash && file.endsWith('.html') && !idsOf(file).has(safeDecode(hash))) {
        const key = `${page}|${u}`;
        if (!seen.has(key)) {
          seen.add(key);
          warnings.push(`${page}: link “${u}” points to a section that doesn't exist`);
        }
      }
    }
  }
}
