// Post-processing of a staged build: bundle and minify CSS and scripts, hash their file names, trim the HTML,
// optionally write an .htaccess, and warn about external resources and very large images.
// Settings: optimize (false to skip), inlineCss, htaccess, externalOk.
import fs from 'node:fs';
import path from 'node:path';
import { statsCode } from './stats.mjs';
import crypto from 'node:crypto';
import { transform } from 'esbuild';
import { redirectRules, oldHtmlRules, sitePath, securityHeaders } from './seo.mjs';
import { withUikitNotice } from './uikit-notice.mjs';

const walk = (d, base = '') =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]));
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
const isRemote = (u) => /^(https?:)?\/\//i.test(u);
const stripMaps = (s) => s.replace(/\n?\/[*/][#@]\s*sourceMappingURL=[^\n*]*(\*\/)?\s*$/g, '');

async function minCss(code) {
  return (await transform(code, { loader: 'css', minify: true, legalComments: 'none' })).code;
}
async function minJs(code, file) {
  if (/\.min\.js$/.test(file)) return stripMaps(code); // already minified
  return stripMaps((await transform(code, { loader: 'js', minify: true, legalComments: 'none' })).code);
}

// The stylesheet put inside a page: its url()s were written from css/, so they are rewritten to work from the page.
// null when it has an @import, which only works reliably from a file.
export function inlineCss(css, cssFile, page) {
  if (/@import\b/i.test(css)) return null;
  const from = path.posix.dirname(cssFile),
    to = path.posix.dirname(page);
  return css
    .replace(/^@charset [^;]+;\s*/i, '')
    .replace(/url\(\s*(["']?)(?![a-z][a-z0-9+.-]*:|[/#?])([^"')]+)\1\s*\)/gi, (_, q, u) => {
      const [, file, tail] = /^([^?#]*)(.*)$/.exec(u.trim());
      return `url(${q}${path.posix.relative(to, path.posix.join(from, file))}${tail}${q})`;
    })
    .replace(/<\/(?=style)/gi, '<\\/');
}

export async function optimize(dist, settings, warnings, { oldHtml = [] } = {}) {
  const on = settings.optimize !== false;
  const files = walk(dist);
  const pages = files.filter((f) => f.endsWith('.html'));
  const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
  const stats = { before: 0, after: 0 };
  let html = Object.fromEntries(pages.map((f) => [f, read(f)]));

  if (on) {
    const bundled = new Set();
    const bundles = new Map(); // key → bundle path
    const rel = (from, to) => path.posix.relative(path.posix.dirname(from) || '.', to) || to;
    const resolve = (from, href) => path.posix.normalize(path.posix.join(path.posix.dirname(from), href.split('?')[0]));

    async function bundle(key, list, ext) {
      if (bundles.has(key)) return bundles.get(key);
      const parts = [];
      for (const f of list) {
        const src = read(f);
        stats.before += Buffer.byteLength(src);
        parts.push(ext === 'css' ? await minCss(src) : (await minJs(src, f)).replace(/;?\s*$/, ';'));
      }
      let body = parts.join('\n');
      if (list.includes('css/theme.css')) body = withUikitNotice(body); // the UIkit stylesheet: keep its license line
      const name = `${ext}/${ext === 'css' ? 'site' : key.startsWith('core') ? 'core' : 'page'}.${hash(body)}.${ext}`;
      fs.writeFileSync(path.join(dist, name), body);
      stats.after += Buffer.byteLength(body);
      list.forEach((f) => bundled.add(f));
      bundles.set(key, name);
      return name;
    }

    for (const page of pages) {
      let h = html[page];
      // CSS: every local stylesheet in css/ becomes one file
      const cssTags = [...h.matchAll(/<link rel="stylesheet" href="([^"]+)">\n?/g)].filter(
        (m) => !isRemote(m[1]) && path.posix.dirname(resolve(page, m[1])) === 'css',
      );
      if (cssTags.length) {
        const list = cssTags.map((m) => resolve(page, m[1]));
        const name = await bundle(`css:${list.join('|')}`, list, 'css');
        let first = true;
        for (const m of cssTags) h = h.replace(m[0], first ? ((first = false), `<link rel="stylesheet" href="${rel(page, name)}">\n`) : '');
      }
      // JS: consecutive local scripts in js/ → UIkit core (shared by all pages) + this page's own scripts
      const jsTags = [...h.matchAll(/<script src="([^"]+)"><\/script>\n?/g)].filter(
        (m) => !isRemote(m[1]) && path.posix.dirname(resolve(page, m[1])) === 'js',
      );
      const core = jsTags.filter((m) => /uikit(-icons)?\.min\.js$/.test(m[1]));
      const own = jsTags.filter((m) => !core.includes(m));
      for (const [grp, kind] of [
        [core, 'core'],
        [own, 'page'],
      ]) {
        if (!grp.length) continue;
        const list = grp.map((m) => resolve(page, m[1]));
        const name = await bundle(`${kind}:${list.join('|')}`, list, 'js');
        let first = true;
        for (const m of grp) h = h.replace(m[0], first ? ((first = false), `<script src="${rel(page, name)}"></script>\n`) : '');
      }
      html[page] = h;
    }
    // Optional: the combined stylesheet goes inside each page, so the browser can draw it without a second request.
    // Not for a run-from-disk build, which moves pages into another folder afterwards.
    if (settings.inlineCss && !settings.localRun) {
      for (const [key, name] of bundles) {
        if (!key.startsWith('css:')) continue;
        const css = read(name);
        for (const page of pages) {
          const tag = `<link rel="stylesheet" href="${rel(page, name)}">`;
          const inline = html[page].includes(tag) && inlineCss(css, name, page);
          if (inline) html[page] = html[page].replace(tag, () => `<style>${inline.trim()}</style>`);
        }
        if (!Object.values(html).some((h) => h.includes(path.posix.basename(name)))) fs.rmSync(path.join(dist, name), { force: true });
      }
    }
    // remove the originals, unless something still points at them
    const all = Object.values(html).join('\n');
    for (const f of bundled) if (!all.includes(f) && !all.includes(path.posix.basename(f))) fs.rmSync(path.join(dist, f), { force: true });

    // HTML: comments and whitespace (text inside <pre>, <textarea>, <script>, <style> is left alone)
    for (const page of pages) {
      const keep = [];
      let h = html[page].replace(/<(pre|textarea|script|style)\b[\s\S]*?<\/\1>/gi, (m) => `\u0000${keep.push(m) - 1}\u0000`);
      h = h
        .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
        .replace(/[ \t]*\n[ \t\n]*/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
      // eslint-disable-next-line no-control-regex -- NUL marks the blocks set aside above
      html[page] = h.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]) + '\n';
      stats.before += Buffer.byteLength(read(page));
      stats.after += Buffer.byteLength(html[page]);
    }
  }
  for (const page of pages) fs.writeFileSync(path.join(dist, page), html[page]);

  if (on && settings.htaccess) {
    const notFound = fs.existsSync(path.join(dist, '404.html'))
      ? `# Show the site's own page for an address that doesn't exist.\nErrorDocument 404 ${sitePath(settings)}404.html\n`
      : '';
    fs.writeFileSync(
      path.join(dist, '.htaccess'),
      `# Written by Kumi (Site settings → Server). Compression, caching and tidy-ups for Apache servers.
# Never show a list of files for a folder that has no index page.
Options -Indexes
${notFound}${redirectRules(settings)}${oldHtmlRules(settings, oldHtml)}# Never serve hidden files or leftovers such as .bak, .old, .sql and .log.
<FilesMatch "(^\\.|~$|\\.(bak|old|orig|swp|sql|log)$)">
  <IfModule mod_authz_core.c>
    Require all denied
  </IfModule>
  <IfModule !mod_authz_core.c>
    Order allow,deny
    Deny from all
  </IfModule>
</FilesMatch>
<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css application/javascript text/javascript application/json image/svg+xml
</IfModule>
<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresDefault "access plus 1 week"
  ExpiresByType text/html "access plus 5 minutes"
  ExpiresByType font/woff2 "access plus 1 year"
  <FilesMatch "\\.[0-9a-f]{8}\\.(css|js)$">
    ExpiresDefault "access plus 1 year"
  </FilesMatch>
</IfModule>
<IfModule mod_headers.c>
${securityHeaders(settings)
  .map(([k, v]) => `  Header always set ${k} "${v}"`)
  .join('\n')}
  <FilesMatch "\\.[0-9a-f]{8}\\.(css|js)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
</IfModule>
`,
    );
  }

  // report
  const allowed = String(settings.externalOk || '')
    .split(/[\s,]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (statsCode(settings)) allowed.push('gc.zgo.at'); // Kumi adds that one itself, for the statistics
  const okHost = (u) => {
    try {
      const h = new URL(u.startsWith('//') ? `https:${u}` : u).hostname.toLowerCase();
      return allowed.some((a) => h === a || h.endsWith(`.${a}`));
    } catch {
      return true;
    }
  };
  const ext = new Map();
  const note = (u, where) => {
    if (!okHost(u)) (ext.get(u) || ext.set(u, new Set()).get(u)).add(where);
  };
  for (const f of walk(dist)) {
    if (!/\.(html|css)$/.test(f)) continue;
    const src = fs
      .readFileSync(path.join(dist, f), 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    if (f.endsWith('.html')) {
      for (const m of src.matchAll(/<(script|img|iframe|source|video|audio|embed|track)\b[^>]*?\s(?:src|poster)=["']([^"']+)["']/gi))
        if (isRemote(m[2])) note(m[2], f);
      for (const m of src.matchAll(/<link\b[^>]*>/gi)) {
        const rel = /\brel=["']([^"']+)["']/i.exec(m[0])?.[1] || '',
          href = /\bhref=["']([^"']+)["']/i.exec(m[0])?.[1] || '';
        if (isRemote(href) && /stylesheet|preload|prefetch|preconnect|dns-prefetch|icon|manifest/i.test(rel)) note(href, f);
      }
    }
    for (const m of src.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')\s]+)/gi)) note(m[1], f);
    for (const m of src.matchAll(/@import\s+(?:url\()?["']?((?:https?:)?\/\/[^"')\s;]+)/gi)) note(m[1], f);
  }
  for (const [u, where] of ext)
    warnings.push(
      `External resource ${u} (in ${[...where].slice(0, 3).join(', ')}). Remove it, or add its host to “Allowed external hosts” in Site settings if it is on purpose.`,
    );
  for (const f of walk(dist)) {
    if (!/^media\/.*\.(png|jpe?g|gif|bmp|tiff?)$/i.test(f)) continue;
    const kb = fs.statSync(path.join(dist, f)).size / 1024;
    if (kb > 400) warnings.push(`Large image ${f} (${Math.round(kb)} KB). A WebP or smaller version would load faster.`);
  }
  return { enabled: on, saved: stats.before - stats.after, before: stats.before, after: stats.after, external: [...ext.keys()] };
}
