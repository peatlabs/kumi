// "Local run structure": a clean layout for a site that is opened straight from a folder, a drive or a share, with no web server.
//   Start Here.html              the home page, the only thing at the top
//   content/                     every other page
//   content/site-assets/         css, js, fonts, media, downloads and everything else the pages use
// The site is built the normal way first (flat pages, everything side by side), then moved into this shape and every
// relative link is rewritten to match. Web-server files (_headers, robots.txt, sitemap.xml, redirects, 404) are dropped.
import fs from 'node:fs';
import path from 'node:path';

const WEB_ONLY = new Set(['_headers', '_redirects', 'robots.txt', 'sitemap.xml', '404.html', '.htaccess', 'CNAME', 'humans.txt']);
const SKIP = /^([a-z][a-z0-9+.-]*:|\/\/|#|\/)/i;

export function restructure(dist, home) {
  const homeFile = `${home}.html`;
  const top = fs.readdirSync(dist, { withFileTypes: true });
  for (const e of top) if (WEB_ONLY.has(e.name)) fs.rmSync(path.join(dist, e.name), { recursive: true, force: true });
  const left = fs.readdirSync(dist, { withFileTypes: true });
  const pageNames = new Set(left.filter((e) => e.isFile() && e.name.endsWith('.html')).map((e) => e.name));
  const assetNames = new Set(left.filter((e) => !(e.isFile() && e.name.endsWith('.html'))).map((e) => e.name));
  if (!pageNames.has(homeFile)) throw new Error(`The home page file “${homeFile}” wasn't built.`);

  const content = path.join(dist, 'content');
  const assets = path.join(content, 'site-assets');
  fs.mkdirSync(assets, { recursive: true });
  for (const n of assetNames) fs.renameSync(path.join(dist, n), path.join(assets, n));
  for (const n of pageNames) if (n !== homeFile) fs.renameSync(path.join(dist, n), path.join(content, n));

  // Rewrite one relative reference. fromRoot: the page lives at the top (the home page); otherwise in content/.
  const fix = (v, fromRoot) => {
    const raw = v.trim();
    if (!raw || SKIP.test(raw) || /^(data|mailto|tel|javascript):/i.test(raw)) return v;
    const clean = raw.replace(/^\.\//, '');
    const at = clean.search(/[?#]/);
    const p = at < 0 ? clean : clean.slice(0, at);
    let name;
    try {
      name = decodeURIComponent(p);
    } catch {
      return v;
    }
    const first = name.split('/')[0];
    if (name === homeFile) return fromRoot ? clean : `../${clean}`;
    if (assetNames.has(first)) return `${fromRoot ? 'content/site-assets/' : 'site-assets/'}${clean}`;
    if (pageNames.has(name)) return fromRoot ? `content/${clean}` : clean;
    return v;
  };
  const rewrite = (html, fromRoot) =>
    html
      .replace(/(\s(?:href|src|poster|action|data-src|data-poster)=)("([^"]*)"|'([^']*)')/gi, (all, pre, q, a, b) => {
        const val = a ?? b ?? '';
        const out = fix(val, fromRoot);
        return out === val ? all : `${pre}"${out.replace(/"/g, '&quot;')}"`;
      })
      .replace(/(\s(?:srcset|data-srcset)=)("([^"]*)"|'([^']*)')/gi, (all, pre, q, a, b) => {
        const val = a ?? b ?? '';
        const out = val
          .split(',')
          .map((c) => {
            const m = c.match(/^(\s*)(\S+)(.*)$/s);
            return m ? `${m[1]}${fix(m[2], fromRoot)}${m[3]}` : c;
          })
          .join(',');
        return out === val ? all : `${pre}"${out.replace(/"/g, '&quot;')}"`;
      })
      .replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (all, q, u) => {
        const out = fix(u, fromRoot);
        return out === u ? all : `url(${q}${out}${q})`;
      });

  const homePath = path.join(dist, homeFile);
  const stay = fs.existsSync(homePath) ? homePath : path.join(content, homeFile);
  fs.writeFileSync(stay, rewrite(fs.readFileSync(stay, 'utf8'), true));
  for (const n of fs.readdirSync(content)) {
    if (!n.endsWith('.html')) continue;
    const f = path.join(content, n);
    fs.writeFileSync(f, rewrite(fs.readFileSync(f, 'utf8'), false));
  }
  return { home: homeFile };
}
