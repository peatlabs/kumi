// Compiles a site folder into a static website.  Run directly (`npm run build`) or via the editor.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { restructure } from './lib/localrun.mjs';
import { ROOT, SITE, DIST, loadSite, renderPage, homeFileOf, folderSlugs, siteOverrideVars } from './lib/render.mjs';
import { useForBuild } from './lib/sites.mjs';
import { compileTheme } from './lib/styles.mjs';
import { buildDataScripts } from './lib/data.mjs';
import { optimize } from './lib/optimize.mjs';
import { speedFixes } from './lib/speed.mjs';
import { purgeUikitCss } from './lib/csspurge.mjs';
import { generateFavicons } from './lib/favicon.mjs';
import { generateShareCards } from './lib/sharecard.mjs';
import { trimUikit } from './lib/uikit-trim.mjs';
import { withUikitNotice } from './lib/uikit-notice.mjs';
import { loadLibrary } from './lib/plugins.mjs';
import * as hooks from './lib/hooks.mjs';
import { extraFiles, fromSiteTop, isNotFound, sitePath, oldHtmlSlugs } from './lib/seo.mjs';
import { checkLinks } from './lib/linkcheck.mjs';
import { inside } from './lib/paths.mjs';
import { processImages } from './lib/images.mjs';

// A copied or cloned site can carry links. Writing or deleting through one would change files elsewhere on this computer,
// so any link on the way from root to rel is removed (the link itself, never what it points at).
function dropLinks(root, rel) {
  let at = root;
  for (const part of rel.split(/[\\/]/).filter(Boolean)) {
    at = path.join(at, part);
    let st;
    try {
      st = fs.lstatSync(at);
    } catch {
      return;
    }
    if (st.isSymbolicLink()) return fs.unlinkSync(at);
  }
}

// Copy the freshly built files into the output folder. Only files Kumi wrote before are ever deleted,
// so the output can safely be a git repository or a folder with other files (.git, CNAME, ...).
function syncOutput(stage, out) {
  const walk = (d, base = '') =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), path.join(base, e.name)) : [path.join(base, e.name)]));
  const files = walk(stage);
  const mf = path.join(SITE, '.kumi', 'manifest.json');
  let old = [];
  try {
    old = JSON.parse(fs.readFileSync(mf, 'utf8')).files || [];
  } catch {
    /* first build: no manifest yet */
  }
  fs.mkdirSync(out, { recursive: true });
  // Old files go first. A file that only changed the case of its name is then written again under the new spelling.
  // The manifest may come from another computer, so its slashes are read either way.
  const keep = new Set(files.map((f) => f.split(path.sep).join('/')));
  for (const f of old) {
    const rel = String(f).replace(/\\/g, '/');
    const t = !keep.has(rel) && inside(out, rel); // a copied site's manifest must not reach outside the output folder
    if (t) {
      dropLinks(out, rel);
      fs.rmSync(t, { force: true });
    }
  }
  for (const f of files) {
    const to = path.join(out, f),
      from = path.join(stage, f);
    dropLinks(out, f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (!fs.existsSync(to) || !fs.readFileSync(to).equals(fs.readFileSync(from))) fs.copyFileSync(from, to); // unchanged files keep their timestamp
  }
  dropLinks(SITE, '.kumi/manifest.json');
  fs.mkdirSync(path.dirname(mf), { recursive: true });
  fs.writeFileSync(mf, JSON.stringify({ built: new Date().toISOString(), files: [...keep] }, null, 2));
  return files;
}

// Menus without the items that point at pages in `slugs` (works through dropdowns, whatever their depth).
export function dropLinksTo(node, slugs) {
  if (Array.isArray(node))
    return node
      .filter((i) => {
        if (!i || typeof i.href !== 'string' || /^(https?:|mailto:|tel:|\/\/)/.test(i.href)) return true;
        return !slugs.has(
          i.href
            .split(/[#?]/)[0]
            .replace(/^\/+|\/+$/g, '')
            .replace(/\.html$/, ''),
        );
      })
      .map((i) => dropLinksTo(i, slugs));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, dropLinksTo(v, slugs)]));
  return node;
}

// Remove the temporary build folder. A virus scanner on Windows can hold a file for a moment, so it tries again,
// and a folder that still can't be removed must not fail a finished build.
export function dropStage(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (e) {
    console.warn(`Couldn't remove the temporary folder ${dir}: ${e.message}`);
  }
}

// Symlinks, .DS_Store and .git are never copied into a build.
const plainFile = (src) => !fs.lstatSync(src).isSymbolicLink() && !['.DS_Store', '.git'].includes(path.basename(src));

// Build into a temporary folder. `quick` skips the slow steps (images, favicons, CSS trimming).
export async function stage(opts = {}) {
  if (!SITE) throw new Error('No site is open.');
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-build-'));
  try {
    return await stageInto(dist, opts);
  } catch (e) {
    dropStage(dist); // a failed build must not leave a copy of the site in the temp folder
    throw e;
  }
}
async function stageInto(dist, { quick = false } = {}) {
  fs.mkdirSync(path.join(dist, 'css'), { recursive: true });
  fs.mkdirSync(path.join(dist, 'js'), { recursive: true });

  const site = loadSite();
  const warnings = [];
  // Draft pages ("Don't publish this page") are left out of the build, and out of the menus, so nothing half-finished goes online.
  const drafts = site.pages.filter((p) => p.draft && p.slug !== 'index' && !isNotFound(p));
  if (drafts.length) {
    const gone = new Set(drafts.map((p) => p.slug));
    site.draftPages = drafts;
    site.pages = site.pages.filter((p) => !gone.has(p.slug));
    site.menus = dropLinksTo(site.menus, gone);
  }

  site.pages = hooks.run('build.pages', site.pages, { site }); // a plugin may add or drop pages (language versions, for one)

  fs.writeFileSync(path.join(dist, 'css/theme.css'), await compileTheme(site.settings, siteOverrideVars(site)));
  for (const f of ['uikit.min.js', 'uikit-icons.min.js'])
    fs.copyFileSync(path.join(ROOT, 'node_modules/uikit/dist/js', f), path.join(dist, 'js', f));
  if (fs.existsSync(path.join(SITE, 'media')))
    fs.cpSync(path.join(SITE, 'media'), path.join(dist, 'media'), { recursive: true, filter: plainFile });
  for (const d of ['css', 'js', 'fonts'])
    if (fs.existsSync(path.join(SITE, d))) fs.cpSync(path.join(SITE, d), path.join(dist, d), { recursive: true, filter: plainFile });
  if (fs.existsSync(path.join(SITE, 'static'))) fs.cpSync(path.join(SITE, 'static'), dist, { recursive: true, filter: plainFile });

  for (const [name, d] of Object.entries(buildDataScripts(SITE))) {
    fs.writeFileSync(path.join(dist, 'js', `data-${name}.js`), d.js);
    warnings.push(...d.warnings);
  }

  const written = [],
    rendered = [];
  const folders = folderSlugs(site.pages);
  for (const page of site.pages) {
    const slug = page.slug.replace(/^\/+|\/+$/g, '');
    const flat = site.settings.urlStyle === 'flat';
    const local = site.settings.urlStyle === 'local';
    const notFound = isNotFound(page); // the 404 page is always 404.html at the top, whatever the URL style
    const out =
      slug === 'index'
        ? `${homeFileOf(site.settings) || 'index'}.html`
        : notFound
          ? '404.html'
          : local
            ? `${slug}${folders.has(slug) ? '/index' : ''}.html`
            : flat
              ? `${slug}.html`
              : `${slug}/index.html`;
    const target = inside(dist, out);
    if (!target) {
      warnings.push(`${page.slug}: this page address points outside the site, so the page was left out.`);
      continue;
    }
    const depth = out.split('/').length - 1;
    const { html, warnings: w, lint } = renderPage(site, page, { root: '../'.repeat(depth) });
    rendered.push({ page, html, lint });
    if (page.review)
      warnings.push(`${page.slug}: this page is still an unedited starter template (open it, read it and edit it before you publish).`);
    warnings.push(...w.map((x) => `${page.slug}: ${x}`), ...lint.map((x) => `${page.slug} (accessibility): ${x}`));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, html);
    written.push(out);
  }
  const extra = site.settings.localRun ? {} : hooks.run('files.extra', extraFiles(site, warnings), { site, warnings });
  for (const [file, text] of Object.entries(extra)) {
    // sitemap, robots, redirects, security headers
    const target = inside(dist, file);
    if (written.includes(file) || !target) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    if (file.endsWith('.html')) written.push(file);
  }
  const home = homeFileOf(site.settings);
  if (home && home !== 'index' && !site.settings.localRun)
    warnings.push(
      `The home page is saved as ${home}.html, so there is no index.html. Most web servers will not show it at your site address.`,
    );
  if (quick) checkLinks(dist, warnings);
  warnings.push(...hooks.takeErrors());
  if (quick) return { dist, site, warnings, written, rendered, drafts };
  await generateFavicons(SITE, site.settings, dist, warnings);
  await generateShareCards(SITE, site, dist, warnings);
  const uikit = await trimUikit(dist, site.settings, warnings);
  const images = await processImages(dist, SITE, site.settings, warnings);
  checkLinks(dist, warnings); // after the image step, which renames and leaves out files
  const fixes = await speedFixes(dist, site.settings);
  fixes.css = purgeUikitCss(dist, site.settings);
  const speed = await optimize(dist, site.settings, warnings, { oldHtml: oldHtmlSlugs(site) });
  // with optimizing switched off the stylesheet was not bundled, so it gets UIkit's license line here
  const theme = path.join(dist, 'css/theme.css');
  if (site.settings.optimize === false && fs.existsSync(theme)) fs.writeFileSync(theme, withUikitNotice(fs.readFileSync(theme, 'utf8')));
  // last, because the steps above work with relative links: the server shows 404.html for any missing address,
  // however deep, so its links have to start at the top of the site
  const lost = path.join(dist, '404.html');
  if (site.settings.urlStyle !== 'local' && !site.settings.localRun && fs.existsSync(lost))
    fs.writeFileSync(lost, fromSiteTop(fs.readFileSync(lost, 'utf8'), sitePath(site.settings)));
  return { dist, site, warnings, written, rendered, uikit, speed, images, fixes, drafts };
}

export async function build() {
  const { dist, warnings, written, uikit, speed, images, fixes } = await stage();
  try {
    return await finish({ dist, warnings, written, uikit, speed, images, fixes });
  } finally {
    dropStage(dist);
  }
}
async function finish({ dist, warnings, written, uikit, speed, images, fixes }) {
  const sites = loadSite();
  if (sites.settings.localRun) {
    restructure(dist, sites.settings.homeFile, written);
    for (let i = 0; i < written.length; i++)
      written[i] = written[i] === `${sites.settings.homeFile}.html` ? written[i] : `content/${written[i]}`;
  }
  const files = syncOutput(dist, DIST);
  return { dist: DIST, pages: written, files: files.length, speed, uikit, images, fixes, warnings: [...new Set(warnings)] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null;
  Promise.resolve()
    .then(() => useForBuild(arg))
    .then(loadLibrary)
    .then(() => build())
    .then((r) => {
      console.log(`Built ${r.pages.length} page(s) → ${r.dist}`);
      r.warnings.forEach((w) => console.warn('warning:', w));
    })
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
