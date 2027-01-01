// "Local run structure": a clean layout for a site that is opened straight from a folder, a drive or a share, with no web server.
//   Start Here.html              the home page, the only thing at the top
//   content/                     every other page, keeping its folders (tutorials/index.html, tutorials/setup.html ...)
//   content/site-assets/         css, js, fonts, media, downloads and everything else the pages use
// The site is built the normal way first, then moved into this shape and every relative link is rewritten to match,
// at whatever depth the page sits. Web-server files (_headers, robots.txt, sitemap.xml, redirects, 404) are dropped.
import fs from 'node:fs';
import path from 'node:path';

const WEB_ONLY = new Set(['_headers', '_redirects', 'robots.txt', 'sitemap.xml', '404.html', '.htaccess', 'CNAME', 'humans.txt']);
const SKIP = /^([a-z][a-z0-9+.-]*:|\/\/|#|\/)/i;

// pagePaths: every page file the build wrote, relative to the built site (the home page, name.html, folder/index.html ...)
export function restructure(dist, home, pagePaths = []) {
  const homeFile = `${home}.html`;
  for (const e of fs.readdirSync(dist, { withFileTypes: true }))
    if (WEB_ONLY.has(e.name)) fs.rmSync(path.join(dist, e.name), { recursive: true, force: true });
  // Without a list, every .html file at the top is a page (a flat site)
  const given = pagePaths.length
    ? pagePaths
    : fs
        .readdirSync(dist, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.html'))
        .map((e) => e.name);
  const pages = new Set(given.filter((p) => !WEB_ONLY.has(p)));
  if (!pages.has(homeFile) && !fs.existsSync(path.join(dist, homeFile))) throw new Error(`The home page file “${homeFile}” wasn't built.`);
  pages.add(homeFile);
  const pageDirs = new Set([...pages].filter((p) => p.includes('/')).map((p) => p.split('/')[0]));
  const left = fs.readdirSync(dist, { withFileTypes: true });
  // Top-level pages and the folders holding pages go to content/. Everything else is an asset and goes to content/site-assets/
  const isPage = (e) => (e.isFile() ? pages.has(e.name) : pageDirs.has(e.name));
  const assetNames = new Set(left.filter((e) => !isPage(e)).map((e) => e.name));

  // Gathered under a spare name first: the site may have its own page or folder called "content"
  const content = path.join(dist, '.kumi-content');
  const assets = path.join(content, 'site-assets');
  fs.mkdirSync(assets, { recursive: true });
  for (const n of assetNames) fs.renameSync(path.join(dist, n), path.join(assets, n));
  for (const e of left) if (isPage(e) && e.name !== homeFile) fs.renameSync(path.join(dist, e.name), path.join(content, e.name));
  fs.renameSync(content, path.join(dist, 'content'));

  // Where something that was at `old` (relative to the built site) is now, or null when it is not part of the move
  const placed = (old) => {
    if (old === homeFile) return homeFile;
    const first = old.split('/')[0];
    if (assetNames.has(first)) return `content/site-assets/${old}`;
    if (pages.has(old) || pageDirs.has(first)) return `content/${old}`;
    return null;
  };

  // Rewrites one reference found in the page that used to be at `from`
  const fixer = (from) => {
    const oldDir = path.posix.dirname(from);
    const newDir = path.posix.dirname(placed(from) || from);
    return (v) => {
      const raw = v.trim();
      if (!raw || SKIP.test(raw) || /^(data|mailto|tel|javascript):/i.test(raw)) return v;
      const at = raw.search(/[?#]/);
      const p = at < 0 ? raw : raw.slice(0, at);
      const rest = at < 0 ? '' : raw.slice(at);
      let name;
      try {
        name = decodeURIComponent(p);
      } catch {
        return v;
      }
      const target = path.posix.normalize(path.posix.join(oldDir, name));
      if (target === '.' || target.startsWith('..')) return v;
      const now = placed(target);
      if (!now) return v;
      const rel = path.posix.relative(newDir, now);
      const kept =
        name === p
          ? rel
          : rel
              .split('/')
              .map((s) => (s === '..' ? s : encodeURIComponent(s)))
              .join('/');
      return kept + rest;
    };
  };

  const rewrite = (html, fix) =>
    html
      .replace(/(\s(?:href|src|poster|action|data-src|data-poster)=)("([^"]*)"|'([^']*)')/gi, (all, pre, q, a, b) => {
        const val = a ?? b ?? '';
        const out = fix(val);
        return out === val ? all : `${pre}"${out.replace(/"/g, '&quot;')}"`;
      })
      .replace(/(\s(?:srcset|data-srcset)=)("([^"]*)"|'([^']*)')/gi, (all, pre, q, a, b) => {
        const val = a ?? b ?? '';
        const out = val
          .split(',')
          .map((c) => {
            const m = c.match(/^(\s*)(\S+)(.*)$/s);
            return m ? `${m[1]}${fix(m[2])}${m[3]}` : c;
          })
          .join(',');
        return out === val ? all : `${pre}"${out.replace(/"/g, '&quot;')}"`;
      })
      .replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (all, q, u) => {
        const out = fix(u);
        return out === u ? all : `url(${q}${out}${q})`;
      });

  for (const old of pages) {
    const f = path.join(dist, placed(old));
    if (!fs.existsSync(f)) continue;
    fs.writeFileSync(f, rewrite(fs.readFileSync(f, 'utf8'), fixer(old)));
  }
  return { home: homeFile };
}
