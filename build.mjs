// Compiles site/ into a static website in dist/.  Run directly (`npm run build`) or via the editor.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, SITE, DIST, loadSite, renderPage } from './lib/render.mjs';
import { compileTheme } from './lib/styles.mjs';
import { buildDataScripts } from './lib/data.mjs';

export async function build() {
  const dist = DIST;
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(path.join(dist, 'css'), { recursive: true });
  fs.mkdirSync(path.join(dist, 'js'), { recursive: true });

  const site = loadSite();
  const warnings = [];

  fs.writeFileSync(path.join(dist, 'css/theme.css'), await compileTheme(site.settings));
  for (const f of ['uikit.min.js', 'uikit-icons.min.js']) fs.copyFileSync(path.join(ROOT, 'node_modules/uikit/dist/js', f), path.join(dist, 'js', f));
  if (fs.existsSync(path.join(SITE, 'media'))) fs.cpSync(path.join(SITE, 'media'), path.join(dist, 'media'), { recursive: true });
  for (const d of ['css', 'js', 'fonts']) if (fs.existsSync(path.join(SITE, d))) fs.cpSync(path.join(SITE, d), path.join(dist, d), { recursive: true });
  if (fs.existsSync(path.join(SITE, 'static'))) fs.cpSync(path.join(SITE, 'static'), dist, { recursive: true });

  for (const [name, d] of Object.entries(buildDataScripts(SITE))) {
    fs.writeFileSync(path.join(dist, 'js', `data-${name}.js`), d.js);
    warnings.push(...d.warnings);
  }

  const written = [];
  for (const page of site.pages) {
    const slug = page.slug.replace(/^\/+|\/+$/g, '');
    const flat = site.settings.urlStyle === 'flat';
    const depth = slug === 'index' ? 0 : flat ? slug.split('/').length - 1 : slug.split('/').length;
    const { html, warnings: w, lint } = renderPage(site, page, { root: '../'.repeat(depth) });
    warnings.push(...w.map((x) => `${page.slug}: ${x}`), ...lint.map((x) => `${page.slug} (accessibility): ${x}`));
    const out = slug === 'index' ? 'index.html' : flat ? `${slug}.html` : `${slug}/index.html`;
    fs.mkdirSync(path.dirname(path.join(dist, out)), { recursive: true });
    fs.writeFileSync(path.join(dist, out), html);
    written.push(out);
  }
  return { dist, pages: written, warnings: [...new Set(warnings)] };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  build().then((r) => {
    console.log(`Built ${r.pages.length} page(s) → ${r.dist}`);
    r.warnings.forEach((w) => console.warn('warning:', w));
  });
}
