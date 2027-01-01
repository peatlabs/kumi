// Quick checks: node test/smoke.mjs   (or npm test). Uses a temporary copy of every template site and a temporary Kumi home,
// so it never touches your own sites.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-smoke-'));
const home = path.join(tmp, 'home');
fs.mkdirSync(home, { recursive: true });
process.env.KUMI_HOME = home;
let failed = 0;
const ok = (name, cond, detail = '') => {
  console.log(`${cond ? 'pass' : 'FAIL'}  ${name}${!cond && detail ? ` (${detail})` : ''}`);
  if (!cond) failed++;
};

// 1. Element schema: every field has a label, a known tab and a group name, and options are lists.
const { schemaForClient } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')));
const schema = schemaForClient();
const TABS = new Set(['content', 'settings', 'overrides', 'advanced']);
const bad = [];
for (const [id, d] of Object.entries(schema)) {
  for (const [k, f] of Object.entries(d.fields)) {
    if (!f.label && f.type !== 'action') bad.push(`${id}.${k}: no label`);
    if (!TABS.has(f.tab || 'content')) bad.push(`${id}.${k}: tab ${f.tab}`);
    if (f.type === 'select' && !Array.isArray(f.options)) bad.push(`${id}.${k}: options`);
    if (f.showIf) for (const dep of Object.keys(f.showIf)) if (!(dep in d.fields)) bad.push(`${id}.${k}: showIf ${dep} is not a field`);
  }
}
ok(`element schema (${Object.keys(schema).length} elements)`, !bad.length, bad.slice(0, 5).join('; '));

// 2. Panel sections: no section name is empty and every element's shared fields land in Advanced.
const odd = [];
for (const [id, d] of Object.entries(schema))
  for (const [k, f] of Object.entries(d.fields)) {
    if (f.group === '') odd.push(`${id}.${k}`);
    if (['anchor', 'class', 'name', 'attributes'].includes(k) && (f.tab || 'content') !== 'advanced')
      odd.push(`${id}.${k} not on Advanced`);
    if (k === 'custom_css' && f.tab !== 'overrides') odd.push(`${id}.${k} not on Overrides`);
    if (['position', 'z_index', 'margin_top', 'margin_bottom'].includes(k) && (f.tab || 'content') !== 'settings')
      odd.push(`${id}.${k} not on Settings`);
  }
ok('panel sections', !odd.length, odd.slice(0, 5).join('; '));

// 3. Build every template site.
const tpl = path.join(ROOT, 'templates/sites');
for (const name of fs.readdirSync(tpl)) {
  const site = path.join(tmp, 'site-' + name);
  fs.cpSync(path.join(tpl, name), site, { recursive: true });
  for (const f of ['template.json']) fs.rmSync(path.join(site, f), { force: true });
  fs.mkdirSync(path.join(site, 'pages'), { recursive: true });
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, 'build.mjs'), site], {
      env: { ...process.env, KUMI_HOME: home },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 180000,
    });
    ok(`build ${name}`, /Built \d+ page/.test(out) && fs.existsSync(path.join(site, 'dist', 'index.html')), out.trim().split('\n')[0]);
  } catch (e) {
    ok(
      `build ${name}`,
      false,
      String(e.stderr || e.message)
        .split('\n')
        .slice(0, 3)
        .join(' | '),
    );
  }
}

// 3b. Every starter template has a page type or style tag and a picture (made by `npm run thumbs`).
{
  const bad = [];
  for (const name of fs.readdirSync(tpl)) {
    const t = JSON.parse(fs.readFileSync(path.join(tpl, name, 'template.json'), 'utf8'));
    if (!t.tags?.length) bad.push(`site ${name}: no tags`);
    if (!fs.existsSync(path.join(ROOT, 'templates/thumbs/sites', `${name}.jpg`))) bad.push(`site ${name}: no picture`);
  }
  const pd = path.join(ROOT, 'templates/pages');
  for (const f of fs.readdirSync(pd).filter((x) => x.endsWith('.json'))) {
    const t = JSON.parse(fs.readFileSync(path.join(pd, f), 'utf8'));
    if (!t.type) bad.push(`page ${t.id}: no type`);
    if (!fs.existsSync(path.join(ROOT, 'templates/thumbs/pages', `${t.id}.jpg`))) bad.push(`page ${t.id}: no picture`);
  }
  for (const sec of JSON.parse(fs.readFileSync(path.join(ROOT, 'templates/sections.json'), 'utf8')))
    if (!fs.existsSync(path.join(ROOT, 'templates/thumbs/sections', `${sec.id}.jpg`))) bad.push(`section ${sec.id}: no picture`);
  ok('templates: tags, types and pictures', !bad.length, bad.slice(0, 4).join('; '));
}

// 4. Add-on library: the example element loads and a broken file is skipped, not fatal.
const lib = path.join(home, 'library', 'elements');
fs.mkdirSync(lib, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'examples/library/elements/data_table.mjs'), path.join(lib, 'data_table.mjs'));
fs.writeFileSync(path.join(lib, 'broken.mjs'), 'export default (');
const { loadLibrary } = await import(pathToFileURL(path.join(ROOT, 'lib/plugins.mjs')));
const status = await loadLibrary();
const names = JSON.stringify(status);
ok('add-on library', /data_table/.test(names) && /broken/.test(names), names.slice(0, 160));

// Plugins and hooks
{
  const { loadLibrary, status: st, PLUGIN_API } = await import(pathToFileURL(path.join(ROOT, 'lib/plugins.mjs')).href);
  const hooks = await import(pathToFileURL(path.join(ROOT, 'lib/hooks.mjs')).href);
  const { renderPage } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')).href);
  const pdir = path.join(home, 'library', 'plugins');
  fs.rmSync(pdir, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'examples/library/plugins/example-hooks'), path.join(pdir, 'example-hooks'), { recursive: true });
  const mkPlugin = (id, manifest, code, extra = {}) => {
    fs.mkdirSync(path.join(pdir, id), { recursive: true });
    fs.writeFileSync(path.join(pdir, id, 'plugin.json'), JSON.stringify(manifest));
    if (code) fs.writeFileSync(path.join(pdir, id, 'index.mjs'), code);
    for (const [f, text] of Object.entries(extra)) {
      fs.mkdirSync(path.dirname(path.join(pdir, id, f)), { recursive: true });
      fs.writeFileSync(path.join(pdir, id, f), text);
    }
  };
  mkPlugin('too-new', { id: 'too-new', api: PLUGIN_API + 1 }, 'export default () => {}');
  mkPlugin('no-such-hook', { id: 'no-such-hook' }, "export default (k) => k.on('page.nonsense', () => {})");
  mkPlugin('wrong-folder', { id: 'something-else' }, 'export default () => {}');
  mkPlugin('crashy', { id: 'crashy' }, "export default (k) => k.on('page.head', () => { throw new Error('boom'); })");
  mkPlugin('async-hook', { id: 'async-hook' }, "export default (k) => k.on('page.html', async (h) => h + 'x')");
  mkPlugin('off', { id: 'off', enabled: false }, "export default (k) => k.on('page.head', () => 'SHOULD-NOT-APPEAR')");
  mkPlugin(
    'with-parts',
    { id: 'with-parts', name: 'With parts' },
    "export default (k) => k.on('page.lang', (l, { page }) => page.slug === 'fr' ? 'fr' : l)",
    {
      'elements/hello_part.mjs': "export default (kit) => ({ id: 'hello_part', title: 'Hello', render: () => '<p>hi</p>' })",
      'sources/part_src.mjs': "export default () => ({ id: 'part_src', title: 'Src', tokens: () => ({ 'part_src.x': 'y' }) })",
    },
  );
  await loadLibrary();
  const byId = Object.fromEntries(st.plugins.map((p) => [p.id, p]));
  ok(
    'plugins: a good plugin loads and lists its hooks',
    byId['example-hooks']?.hooks.includes('page.head') && byId['example-hooks'].version === '1.0.0',
  );
  ok(
    'plugins: a plugin can bring its own elements and sources',
    byId['with-parts']?.elements.includes('hello_part') && byId['with-parts'].sources.includes('part_src'),
  );
  ok('plugins: a disabled plugin is listed but not run', byId.off?.enabled === false && byId.off.hooks.length === 0);
  ok(
    'plugins: bad plugins are skipped with a reason',
    ['too-new', 'no-such-hook', 'wrong-folder'].every((id) => !byId[id]) &&
      st.errors.some((e) => /too-new.*newer Kumi/.test(e)) &&
      st.errors.some((e) => /no-such-hook.*no hook called/.test(e)) &&
      st.errors.some((e) => /wrong-folder.*folder name/.test(e)),
    st.errors.join(' | '),
  );

  const site = (extra = {}) => ({
    settings: { title: 'S', siteUrl: 'https://s.test', ...extra },
    pages: [
      { slug: 'index', title: 'Home', layout: [] },
      { slug: 'fr', title: 'Accueil', layout: [] },
    ],
    blocks: {},
    menus: {},
    header: { layout: [] },
    footer: { layout: [] },
  });
  const off = site();
  const on = site({ exampleHooks: true });
  const htmlOff = renderPage(off, off.pages[0], {}).html;
  const htmlOn = renderPage(on, on.pages[0], {}).html;
  ok(
    'plugins: page.head adds tags only when the site switches the plugin on',
    !/example-hooks/.test(htmlOff) && /generator" content="Kumi \+ example-hooks"/.test(htmlOn),
  );
  ok('plugins: a disabled plugin adds nothing', !/SHOULD-NOT-APPEAR/.test(htmlOn));
  on.pages[0].layout = [{ id: 'h', type: 'headline', props: { title: 'Pages: {{example.pages}}' }, children: [] }];
  ok('plugins: page.vars gives a new token', />Pages: 2</.test(renderPage(on, on.pages[0], {}).html));
  ok(
    'plugins: page.lang sets the language of one page',
    /<html lang="fr">/.test(renderPage(on, on.pages[1], {}).html) && /<html lang="en">/.test(htmlOn),
  );
  ok('plugins: files.extra adds a file', hooks.run('files.extra', {}, { site: on, warnings: [] })['humans.txt']?.includes('Pages: 2'));
  const errs = hooks.takeErrors();
  ok(
    'plugins: a crashing or async hook is reported and the page still builds',
    errs.some((e) => /crashy.*boom/.test(e)) && errs.some((e) => /async-hook.*straight away/.test(e)) && /<\/html>/.test(htmlOn),
    errs.join(' | '),
  );
  ok('plugins: errors are reported once and then cleared', hooks.takeErrors().length === 0);
  ok(
    'plugins: asking for an unknown hook is refused',
    (() => {
      try {
        hooks.register('x', 'nope', () => {});
        return false;
      } catch {
        return true;
      }
    })(),
  );

  // clean up so later tests run without these plugins
  fs.rmSync(pdir, { recursive: true, force: true });
  await loadLibrary();
  ok(
    'plugins: removing the folder removes its plugins',
    !st.plugins.some((p) => p.id === 'example-hooks') && st.plugins.some((p) => p.id === 'multilingual' && p.bundled),
  );
}

// Multiple languages (the bundled plugin)
{
  const { renderPage } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')).href);
  const hooks = await import(pathToFileURL(path.join(ROOT, 'lib/hooks.mjs')).href);
  const { translationSlug, languagesOf, translationsOf } = await import(
    pathToFileURL(path.join(ROOT, 'bundled-plugins/multilingual/editor/shared.js')).href
  );
  const sw = { id: 'sw', type: 'language_switcher', props: { display: 'names', style: 'list' }, children: [] };
  const pg = (slug, extra = {}) => ({ slug, title: slug, layout: [sw], ...extra });
  const ml = (settings = {}) => ({
    settings: {
      title: 'S',
      lang: 'en',
      siteUrl: 'https://s.test',
      languages: [{ code: 'fr', name: 'Français' }, { code: 'ar' }],
      ...settings,
    },
    pages: [
      pg('index', { group: 'g1' }),
      pg('fr', { lang: 'fr', group: 'g1' }),
      pg('ar', { lang: 'ar', group: 'g1' }),
      pg('about', { group: 'g2' }),
      pg('fr/about', { lang: 'fr', group: 'g2' }),
      pg('lonely'),
    ],
    blocks: {},
    menus: { main: [{ label: 'Home', link: '/' }], 'main.fr': [{ label: 'Accueil', link: '/fr' }] },
    header: { layout: [] },
    footer: { layout: [] },
  });
  const site = ml();
  const page = (slug) => site.pages.find((p) => p.slug === slug);
  const home = renderPage(site, page('index'), {}).html;
  ok(
    'languages: hreflang for every translation and x-default',
    /hreflang="en" href="https:\/\/s\.test\/"/.test(home) &&
      /hreflang="fr" href="https:\/\/s\.test\/fr\/index\.html"/.test(home) &&
      /hreflang="x-default" href="https:\/\/s\.test\/"/.test(home),
    home.match(/<link rel="alternate"[^>]*>/g)?.join(' '),
  );
  ok('languages: a page with no translations gets none', !/rel="alternate"/.test(renderPage(site, page('lonely'), {}).html));
  ok(
    'languages: html lang and right-to-left direction',
    /<html lang="fr">/.test(renderPage(site, page('fr'), {}).html) &&
      /<html lang="ar" dir="rtl">/.test(renderPage(site, page('ar'), {}).html),
  );
  ok(
    'languages: the switcher links each language to the matching page',
    /href="[^"]*fr\/about[^"]*" hreflang="fr"/.test(renderPage(site, page('about'), {}).html),
  );
  ok(
    'languages: a page without a translation links to that language’s home',
    /hreflang="fr"/.test(renderPage(site, page('lonely'), {}).html) &&
      /href="[^"]*fr[^"]*" hreflang="fr"/.test(renderPage(site, page('lonely'), {}).html),
  );
  ok(
    'languages: the switcher marks the current language',
    /aria-current="true"[^>]*>English|>English<\/a>/.test(home) && /<li class="uk-active"><a href="[^"]*" hreflang="en"/.test(home),
  );
  const sm = hooks.run(
    'files.extra',
    {
      'sitemap.xml':
        '<?xml version="1.0"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://s.test/</loc></url>\n  <url><loc>https://s.test/lonely/</loc></url>\n</urlset>\n',
    },
    { site },
  );
  ok(
    'languages: sitemap alternates',
    /xmlns:xhtml/.test(sm['sitemap.xml']) &&
      /<loc>https:\/\/s\.test\/<\/loc><xhtml:link rel="alternate" hreflang="en"/.test(sm['sitemap.xml']) &&
      !/lonely\/<\/loc><xhtml/.test(sm['sitemap.xml']),
    sm['sitemap.xml'],
  );
  ok(
    'languages: a menu named main.fr replaces main on French pages',
    hooks.run('page.menus', site.menus, { site, page: page('fr') }).main[0].label === 'Accueil' &&
      hooks.run('page.menus', site.menus, { site, page: page('index') }).main[0].label === 'Home',
  );
  const one = ml({ languages: [] });
  ok(
    'languages: nothing changes for a site with one language',
    !/rel="alternate"/.test(renderPage(one, one.pages[0], {}).html) && /<html lang="en">/.test(renderPage(one, one.pages[0], {}).html),
  );
  ok(
    'languages: the language list puts the default first and drops repeats',
    languagesOf({ lang: 'en', languages: [{ code: 'en' }, { code: 'fr' }, { code: 'fr' }, { code: 'Bad Code' }] })
      .map((l) => l.code)
      .join() === 'en,fr',
  );
  ok(
    'languages: addresses for new translations use the language folder',
    translationSlug('about', 'en', 'fr', site.settings) === 'fr/about' &&
      translationSlug('index', 'en', 'fr', site.settings) === 'fr' &&
      translationSlug('fr/about', 'fr', 'en', site.settings) === 'about' &&
      translationSlug('fr', 'fr', 'en', site.settings) === 'index' &&
      translationSlug('fr/about', 'fr', 'ar', site.settings) === 'ar/about',
  );
  ok(
    'languages: translations are found through the group',
    Object.keys(translationsOf(site.pages, page('index'), site.settings))
      .sort()
      .join() === 'ar,en,fr',
  );
  {
    const run = (st) => hooks.run('preflight.checks', [], { site: st, pages: st.pages }).find((g) => g.id === 'languages')?.items || [];
    const items = run(site);
    const by = (id) => items.find((i) => i.id === id);
    // site: index/fr/ar tied (complete), about/fr-about tied (no Arabic), lonely has none
    ok(
      'languages: Preflight lists pages missing a language version',
      /lonely/.test(by('ml-missing-fr')?.detail || '') &&
        /about/.test(by('ml-missing-ar')?.detail || '') &&
        !/“index”/.test(by('ml-missing-fr')?.detail || ''),
      JSON.stringify(items),
    );
    const bad = ml();
    bad.pages.push(pg('fr/dup', { lang: 'fr', group: 'g1' }), pg('xx', { lang: 'xx' }), pg('misplaced', { lang: 'fr' }));
    const bi = run(bad);
    ok(
      'languages: Preflight finds two pages in one language in a group, unknown languages and pages outside the folder',
      bi.some((i) => i.id === 'ml-double') && bi.some((i) => i.id === 'ml-unknown') && bi.some((i) => i.id === 'ml-folder'),
      JSON.stringify(bi.map((i) => i.id)),
    );
    const done = ml();
    done.pages = [pg('index', { group: 'g1' }), pg('fr', { lang: 'fr', group: 'g1' }), pg('ar', { lang: 'ar', group: 'g1' })];
    ok(
      'languages: Preflight says so when every page has every version',
      run(done).some((i) => i.id === 'ml-ok' && i.level === 'ok'),
      JSON.stringify(run(done)),
    );
    const hdr = ml();
    hdr.header = { layout: [], i18n: { fr: { layout: [] } } };
    ok(
      'languages: Preflight notices a header with some but not all languages',
      run(hdr).some((i) => i.id === 'ml-header' && /العربية/.test(i.title)),
      JSON.stringify(run(hdr)),
    );
    ok(
      'languages: Preflight adds nothing for a one-language site',
      hooks.run('preflight.checks', [], { site: ml({ languages: [] }), pages: [] }).length === 0,
    );
  }
  {
    // Translations written by Claude
    const pages = () => site.pages;
    const claude = hooks.run(
      'doc.save',
      { slug: 'fr/x', lang: 'fr', group: 'g2', layout: [], machineTranslated: false },
      { kind: 'page', slug: 'fr/x', lang: '', by: 'claude', pages },
    );
    ok(
      'languages: a translation saved by the connector is marked written by AI, even if it says otherwise',
      claude.machineTranslated === true,
    );
    const you = hooks.run(
      'doc.save',
      { slug: 'fr/x', lang: 'fr', group: 'g2', layout: [], machineTranslated: false },
      { kind: 'page', slug: 'fr/x', lang: '', by: 'you', pages },
    );
    ok('languages: a person can clear the mark', you.machineTranslated === false);
    ok(
      'languages: a default-language page saved by the connector is not marked',
      !hooks.run('doc.save', { slug: 'about', layout: [] }, { kind: 'page', slug: 'about', lang: '', by: 'claude', pages })
        .machineTranslated,
    );
    ok(
      'languages: a header version saved by the connector is marked',
      hooks.run('doc.save', { layout: [] }, { kind: 'header', slug: '', lang: 'fr', by: 'claude', pages }).machineTranslated === true,
    );
    const done = hooks.run(
      'doc.save',
      { slug: 'fr/about', lang: 'fr', group: 'g2', layout: [], sourceHash: '@now' },
      { kind: 'page', slug: 'fr/about', lang: '', by: 'you', pages },
    );
    ok('languages: "up to date" records the source page as it is now', /^[0-9a-z]+$/.test(done.sourceHash || ''), done.sourceHash);
    const V2 = await import(pathToFileURL(path.join(ROOT, 'lib/variants.mjs')).href);
    const hv = V2.withVariant({ layout: [{ id: 'a' }] }, 'fr', { layout: [], machineTranslated: true, sourceHash: '@now' });
    ok(
      'languages: a header version keeps its AI mark and source fingerprint, and notices when the default changes',
      hv.i18n.fr.machineTranslated &&
        V2.variantDoc(hv, 'fr').stale === false &&
        V2.variantDoc({ ...hv, layout: [{ id: 'b' }] }, 'fr').stale === true,
    );
    const tsite = ml();
    tsite.pages[1].machineTranslated = true;
    tsite.pages[4].machineTranslated = true;
    tsite.pages[4].sourceHash = 'old';
    const list = hooks.run(
      'state.pages',
      tsite.pages.map((p) => ({ slug: p.slug })),
      { site: tsite },
    );
    ok(
      'languages: the editor’s page list says which translations are unreviewed or older than their source',
      list.find((p) => p.slug === 'fr').machineTranslated === true &&
        list.find((p) => p.slug === 'fr/about').stale === true &&
        list.find((p) => p.slug === 'fr').stale === false,
    );
    const pf = hooks.run('preflight.checks', [], { site: tsite, pages: tsite.pages }).find((g) => g.id === 'languages').items;
    ok(
      'languages: Preflight warns about unreviewed AI translations and translations older than their source',
      pf.some((i) => i.id === 'ml-ai' && /2 translations/.test(i.title)) && pf.some((i) => i.id === 'ml-stale'),
      JSON.stringify(pf.map((i) => i.title)),
    );
    const note = (settings, page) =>
      renderPage({ ...ml(settings), footer: { layout: [{ id: 'n', type: 'translation_notice', props: {}, children: [] }] } }, page, {})
        .html;
    const withNotice = ml({ languages: [{ code: 'fr', name: 'Français', notice: true, noticeText: 'Traduit par IA.' }] });
    withNotice.footer = { layout: [{ id: 'n', type: 'translation_notice', props: {}, children: [] }] };
    const fp = { ...withNotice.pages[1], machineTranslated: true };
    ok(
      'languages: the notice shows on an unreviewed translation, in the page’s own words',
      />Traduit par IA\.</.test(renderPage(withNotice, fp, {}).html),
    );
    ok(
      'languages: the notice goes once the page is reviewed, unless kept',
      !/Traduit/.test(renderPage(withNotice, { ...fp, machineTranslated: false }, {}).html) &&
        /Traduit/.test(
          renderPage({ ...withNotice, settings: { ...withNotice.settings, aiNoticeKeep: true } }, { ...fp, machineTranslated: false }, {})
            .html,
        ),
    );
    ok(
      'languages: no notice on the default language',
      !/translated by AI/.test(renderPage(withNotice, withNotice.pages[0], {}).html) && typeof note === 'function',
    );
  }
  {
    const V = await import(pathToFileURL(path.join(ROOT, 'lib/variants.mjs')).href);
    const base = {
      layout: [{ id: 'a', type: 'headline', props: { title: 'Hello' }, children: [] }],
      i18n: { fr: { layout: [{ id: 'a', type: 'headline', props: { title: 'Bonjour' }, children: [] }] } },
    };
    const fr = V.variantDoc(base, 'fr'),
      de = V.variantDoc(base, 'de');
    ok('languages: a header version reads as a plain document', fr.layout[0].props.title === 'Bonjour' && fr.translated && !fr.i18n);
    ok(
      'languages: a language with no version starts as a copy of the default',
      de.layout[0].props.title === 'Hello' && !de.translated && de.layout !== base.layout,
    );
    const saved = V.withVariant(base, 'de', { layout: [{ id: 'b', type: 'text', props: {}, children: [] }] });
    ok(
      'languages: saving one version keeps the others',
      saved.i18n.fr.layout[0].props.title === 'Bonjour' && saved.i18n.de.layout[0].id === 'b' && saved.layout[0].props.title === 'Hello',
    );
    ok(
      'languages: removing a version falls back to the default and drops empty maps',
      !V.withoutVariant(V.withoutVariant(saved, 'de'), 'fr').i18n,
    );
    ok(
      'languages: saving the default keeps the translations',
      V.keepVariants(base, { layout: [] }).i18n.fr && !V.keepVariants({ layout: [] }, { layout: [] }).i18n,
    );
    const hs = ml();
    hs.header = base;
    hs.pages[0].layout = [];
    hs.pages[1].layout = [];
    const hd = renderPage(hs, hs.pages[0], {}).html,
      hf = renderPage(hs, hs.pages[1], {}).html;
    ok(
      'languages: each page gets the header of its language',
      />Hello</.test(hd) && !/Bonjour/.test(hd) && />Bonjour</.test(hf) && !/>Hello</.test(hf),
    );
    ok('languages: a language with no header version uses the default', />Hello</.test(renderPage(hs, hs.pages[2], {}).html));
  }
}

// Spell check: finds real mistakes, skips acronyms, camelCase, code and accepted words.
{
  const { speller, visibleText, misspelt, parseIgnore } = await import(pathToFileURL(path.join(ROOT, 'lib/spell.mjs')));
  const sp = speller('en');
  const text = visibleText(
    '<body><p>I recieve the PresetRelay NASA mail. Kumi is blorgish.</p><code>wrongg</code><script>nopee()</script></body>',
  );
  const bad = misspelt(text, sp, { ignore: parseIgnore('Kumi') }).map((e) => e.word.toLowerCase());
  ok('spell finds mistakes', bad.includes('recieve') && bad.includes('blorgish'), bad.join());
  ok(
    'spell skips acronyms, camelCase, code, accepted words',
    !['presetrelay', 'nasa', 'wrongg', 'nopee', 'kumi'].some((w) => bad.includes(w)),
    bad.join(),
  );
  ok('spell skips other languages', speller('fr') === null);
}

// 5. Preflight: runs on every template site, finds the known gaps, and a secret in the page code is caught.
{
  const { setSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { stage } = await import(pathToFileURL(path.join(ROOT, 'build.mjs')));
  const { analyze } = await import(pathToFileURL(path.join(ROOT, 'lib/preflight.mjs')));
  for (const name of fs.readdirSync(tpl)) {
    const site = path.join(tmp, 'site-' + name);
    let st;
    try {
      setSite(site, path.join(tmp, 'pf-out'));
      st = await stage({ quick: true });
      const r = await analyze({ ...st, siteDir: site, publish: { method: 'none' } });
      const items = r.groups.flatMap((g) => g.items);
      const good =
        items.length > 10 &&
        r.counts.ok + r.counts.warn + r.counts.bad === items.length &&
        r.shares.length > 0 &&
        r.manual.length === 6 &&
        items.some((i) => i.id === 'address');
      ok(`preflight ${name}`, good, JSON.stringify(r.counts));
    } catch (e) {
      ok(`preflight ${name}`, false, e.message);
    }
    if (st) fs.rmSync(st.dist, { recursive: true, force: true });
  }
}

// 6. Addresses: moving a page into a folder updates links and menus, leaves a forwarding page, and builds to the new place.
{
  const { setSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { stage } = await import(pathToFileURL(path.join(ROOT, 'build.mjs')));
  const { applyChanges } = await import(pathToFileURL(path.join(ROOT, 'lib/addresses.mjs')));
  const site = path.join(tmp, 'site-northlight');
  let st;
  try {
    applyChanges(site, [{ from: 'work', to: 'services/work' }]);
    let thrown = '';
    try {
      applyChanges(site, [{ from: 'about', to: 'services/work' }]);
    } catch (e) {
      thrown = e.message;
    }
    const sf0 = path.join(site, 'settings.json');
    fs.writeFileSync(sf0, JSON.stringify({ ...JSON.parse(fs.readFileSync(sf0, 'utf8')), urlStyle: 'folders' }));
    setSite(site, path.join(tmp, 'ad-out'));
    st = await stage({ quick: true });
    const rd = (f) => fs.readFileSync(path.join(st.dist, f), 'utf8');
    const settings = JSON.parse(fs.readFileSync(path.join(site, 'settings.json'), 'utf8'));
    const menus = fs.readFileSync(path.join(site, 'menus.json'), 'utf8');
    ok(
      'addresses move a page into a folder',
      fs.existsSync(path.join(st.dist, 'services/work/index.html')) &&
        /services\/work/.test(menus) &&
        !/"\/work"/.test(menus) &&
        /\/work \/services\/work/.test(settings.redirects || '') &&
        /Moved/.test(rd('work/index.html')) &&
        /already|share/i.test(thrown),
      `${thrown} | ${settings.redirects}`,
    );
  } catch (e) {
    ok('addresses move a page into a folder', false, e.message);
  }
  if (st) fs.rmSync(st.dist, { recursive: true, force: true });
}

// 6b. Page types: another page becomes Home (the old one moves), a page becomes the 404, and plain renames can't touch either.
{
  const { applyChanges } = await import(pathToFileURL(path.join(ROOT, 'lib/addresses.mjs')));
  const site = path.join(tmp, 'site-types');
  fs.cpSync(path.join(tmp, 'site-northlight'), site, { recursive: true });
  const slugs = () =>
    fs
      .readdirSync(path.join(site, 'pages'))
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(fs.readFileSync(path.join(site, 'pages', f), 'utf8')).slug);
  try {
    let plain = '';
    try {
      applyChanges(site, [{ from: 'index', to: 'start' }]);
    } catch (e) {
      plain = e.message;
    }
    const first = slugs().find((x) => !['index', '404'].includes(x));
    applyChanges(site, [{ from: first, to: '404' }], { retype: true });
    const a = slugs();
    applyChanges(
      site,
      [
        { from: '404', to: 'oops' },
        { from: 'index', to: 'old-home' },
        { from: a.find((x) => !['index', '404'].includes(x)), to: 'index' },
      ],
      { retype: true },
    );
    const b = slugs();
    const redirects = JSON.parse(fs.readFileSync(path.join(site, 'settings.json'), 'utf8')).redirects || '';
    let nohome = '';
    try {
      applyChanges(site, [{ from: 'index', to: 'x-home' }], { retype: true });
    } catch (e) {
      nohome = e.message;
    }
    ok(
      'page types: 404 set, home swapped, plain rename blocked',
      /keeps its address/.test(plain) &&
        a.includes('404') &&
        !b.includes('404') &&
        b.includes('index') &&
        b.includes('old-home') &&
        b.includes('oops') &&
        !/ \/404\b/.test(redirects) &&
        /home/i.test(nohome),
      `${plain} | ${a} | ${b} | ${redirects} | ${nohome}`,
    );
  } catch (e) {
    ok('page types: 404 set, home swapped, plain rename blocked', false, e.message);
  }
}

// 6c. Thank-you pages are hidden from search like the 404.
{
  const seo = await import(pathToFileURL(path.join(ROOT, 'lib/seo.mjs')));
  const site = { settings: {} };
  ok(
    'thank-you page is hidden from search',
    seo.isHidden(site, { slug: 'thanks', pageType: 'thanks' }) && !seo.isHidden(site, { slug: 'about' }),
  );
}

// 6d. A dropdown item can show a down arrow next to its name.
{
  const { renderMenu } = await import(pathToFileURL(path.join(ROOT, 'lib/menus.mjs')));
  const ctx = { url: (u) => u };
  const kid = { type: 'page', label: 'Kid', href: '/kid' };
  const mk = (caret) => [{ type: 'page', label: 'Top', href: '/top', caret, dropdown: { cols: 1, cells: [[kid]] } }];
  const withIt = renderMenu(ctx, mk(true), 'navbar', null);
  const without = renderMenu(ctx, mk(false), 'navbar', null);
  const plain = renderMenu(ctx, [{ type: 'page', label: 'Solo', href: '/solo', caret: true }], 'navbar', null);
  const vert = renderMenu(ctx, mk(true), 'nav-default', null);
  ok(
    'menu: dropdown arrow only when asked and only on items that have a dropdown',
    /Top<svg|Top <svg/.test(withIt) &&
      !/kumi-caret/.test(without) &&
      !/kumi-caret/.test(plain) &&
      /kumi-caret/.test(vert) &&
      !/Kid\s*<svg/.test(withIt),
    withIt,
  );
}

// 6e. Speed fixes: sizes added, top picture first, the rest lazy, background hero preloaded.
{
  const { speedFixes } = await import(pathToFileURL(path.join(ROOT, 'lib/speed.mjs')));
  const sharp = (await import('sharp')).default;
  const dir = path.join(tmp, 'speed-dist');
  fs.mkdirSync(path.join(dir, 'media'), { recursive: true });
  for (const [n, w, h] of [
    ['hero', 1200, 600],
    ['two', 300, 200],
  ])
    await sharp({ create: { width: w, height: h, channels: 3, background: '#468' } })
      .jpeg()
      .toFile(path.join(dir, 'media', `${n}.jpg`));
  const page = `<!DOCTYPE html><html><head><title>t</title></head><body><header><img src="media/two.jpg" alt="" loading="lazy"></header><main id="main">
<div class="uk-section" style="background-image: url(media/hero.jpg)"><img src="media/hero.jpg" alt="a" loading="lazy"></div>
<div class="uk-section"><img src="media/two.jpg" alt="b" width="150"><iframe src="https://example.com/"></iframe></div></main><footer><img src="media/two.jpg" alt="c" height="10" width="10"></footer></body></html>`;
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  const r = await speedFixes(dir, {});
  const out = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const imgs = [...out.matchAll(/<img[^>]*>/g)].map((m) => m[0]);
  ok(
    'speed fixes: sizes, hero first, others lazy, iframe lazy, background preloaded',
    imgs[0] &&
      !/loading=/.test(imgs[0]) &&
      /width="300" height="200"/.test(imgs[0]) &&
      /width="1200" height="600"/.test(imgs[1]) &&
      /fetchpriority="high"/.test(imgs[1]) &&
      !/loading=/.test(imgs[1]) &&
      /width="150" height="100"/.test(imgs[2]) &&
      /loading="lazy"/.test(imgs[2]) &&
      /decoding="async"/.test(imgs[2]) &&
      /height="10" width="10"/.test(imgs[3]) &&
      /<iframe[^>]*loading="lazy"/.test(out) &&
      /<link rel="preload" as="image" href="media\/hero.jpg" fetchpriority="high">/.test(out) &&
      r.heroes === 1,
    out,
  );
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  const off = await speedFixes(dir, { speedFixes: false });
  ok('speed fixes: switched off changes nothing', off.enabled === false && fs.readFileSync(path.join(dir, 'index.html'), 'utf8') === page);
}

// 6f. Unused UIkit CSS is removed. Used, dynamic and non-UIkit rules stay.
{
  const { purgeCss } = await import(pathToFileURL(path.join(ROOT, 'lib/csspurge.mjs')));
  const css =
    '.uk-button{a:1}.uk-card{b:2}.uk-nav .uk-active>a{c:3}.uk-open>.uk-x{d:4}.tm-own{e:5}.uk-card:not(.uk-card-hover){f:6}' +
    '.uk-width-1-2\\@m,.uk-unused-a{g:7}@media (min-width:640px){.uk-hidden\\@s{h:8}.uk-gone{i:9}}@font-face{font-family:x;src:url(a.woff2)}' +
    '.uk-light .uk-button-primary{j:10}[class*="uk-width"]{k:11}';
  const known = new Set(['uk-button', 'uk-card', 'uk-nav', 'uk-active', 'uk-open', 'uk-width-1-2@m', 'uk-hidden@s', 'uk-light']);
  const r = purgeCss(css, known, []);
  ok(
    'css purge: unused UIkit rules go, used and non-UIkit ones stay',
    r.css.includes('.uk-button{a:1}') &&
      r.css.includes('.uk-card{b:2}') &&
      r.css.includes('.uk-nav .uk-active>a{c:3}') &&
      !r.css.includes('.uk-x') &&
      r.css.includes('.tm-own{e:5}') &&
      r.css.includes(':not(.uk-card-hover)') &&
      r.css.includes('.uk-width-1-2\\@m{g:7}') &&
      !r.css.includes('uk-unused-a') &&
      r.css.includes('.uk-hidden\\@s{h:8}') &&
      !r.css.includes('uk-gone') &&
      r.css.includes('@font-face') &&
      !r.css.includes('uk-button-primary') &&
      r.css.includes('[class*="uk-width"]{k:11}'),
    r.css,
  );
}

// 6g. Audit scoring: good numbers score high, bad ones low, and the suggestions name the real causes.
{
  const { scoreMetrics, summarise, runSpeed, curveScore } = await import(pathToFileURL(path.join(ROOT, 'lib/audit.mjs')));
  const good = scoreMetrics({ fcp: 900, lcp: 1500, tbt: 50, cls: 0 }).score;
  const bad = scoreMetrics({ fcp: 5000, lcp: 9000, tbt: 1500, cls: 0.6 }).score;
  const at = Math.round(curveScore({ good: 2500, median: 4000 }, 2500) * 100);
  const r = summarise({
    fcp: 1000,
    lcp: 3200,
    cls: 0.2,
    tbt: 400,
    bytes: 2.5 * 1048576,
    lcpElement: 'The largest item is img hero.webp',
    requests: [
      { url: 'http://127.0.0.1:1/audit-site/abc/media/hero.webp', type: 'Image', bytes: 900000 },
      { url: 'https://cdn.example.com/x.js', type: 'Script', bytes: 400000 },
      ...[1, 2, 3].map((n) => ({ url: `http://127.0.0.1:1/audit-site/abc/css/${n}.css`, type: 'Stylesheet', bytes: 1000 })),
    ],
  });
  const titles = r.suggestions.map((x) => x.title).join('|');
  const run = await runSpeed({
    base: 'http://x/',
    pages: [
      { title: 'A', path: 'a.html' },
      { title: 'B', path: 'b.html' },
    ],
    measure: async (u) => {
      if (u.endsWith('b.html')) throw new Error('nope');
      return { fcp: 800, lcp: 1200, cls: 0, tbt: 0, bytes: 1000, requests: [] };
    },
  });
  ok(
    'audit: scores follow the curves, suggestions name the causes, a failed page is reported',
    good >= 90 &&
      bad < 30 &&
      at === 90 &&
      /over 150 KB/.test(titles) &&
      /other websites/.test(titles) &&
      /separate stylesheets/.test(titles) &&
      /shifts while loading/.test(titles) &&
      /busy for/.test(titles) &&
      run.results[1].error === 'nope' &&
      run.results[0].score >= 90 &&
      run.average === run.results[0].score,
    `${good} ${bad} ${at} ${titles}`,
  );
}

// Free images (offline checks): credits, and downloads that must never reach the user's own network.
{
  const ov = await import(pathToFileURL(path.join(ROOT, 'lib/openverse.mjs')));
  ok(
    'credit needed for CC BY, not for CC0 or public domain',
    ov.creditRequired('by') && ov.creditRequired('by-sa') && !ov.creditRequired('cc0') && !ov.creditRequired('pdm'),
  );
  ok(
    'private addresses are recognized',
    ['127.0.0.1', '10.1.2.3', '192.168.0.9', '172.20.0.1', '169.254.1.1', '::1', 'fd00::1', '::ffff:10.0.0.1'].every(ov.isPrivateAddress) &&
      !ov.isPrivateAddress('93.184.216.34'),
  );
  const refused = async (u) => {
    try {
      await ov.download(u);
      return false;
    } catch {
      return true;
    }
  };
  ok(
    'downloads refuse http, private numbers, localhost and logins in the address',
    (
      await Promise.all(
        [
          'http://example.com/a.jpg',
          'https://127.0.0.1/a.jpg',
          'https://localhost/a.jpg',
          'https://user:pw@example.com/a.jpg',
          'file:///etc/passwd',
        ].map(refused),
      )
    ).every(Boolean),
  );
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')));
  const credit = {
    'x.jpg': {
      title: 'Sea',
      creator: 'A <b>',
      creator_url: 'javascript:alert(1)',
      license: 'by',
      license_version: '2.0',
      license_url: 'https://creativecommons.org/licenses/by/2.0/',
      landing: 'https://example.com/p',
    },
  };
  const draw = (props, credits = credit, settings = {}) =>
    ELEMENTS.image.render(
      { src: 'media/x.jpg', alt: 'sea', ...props },
      { site: { credits, settings }, url: (u) => u, warnings: [] },
      { id: 'n1' },
    );
  const cap = draw({});
  ok(
    'image credit: caption below by default, text escaped, unsafe links dropped',
    /<figcaption/.test(cap) && /A &lt;b&gt;/.test(cap) && !/javascript:/.test(cap) && /CC BY 2\.0/.test(cap),
  );
  ok(
    'image credit: corner box when chosen',
    /tm-credit-corner/.test(draw({}, credit, { creditStyle: 'corner' })) && /tm-credit-corner/.test(draw({ credit: 'corner' })),
  );
  ok(
    'image credit: none when credited elsewhere or not needed',
    !/figcaption|tm-credit/.test(draw({ credit: 'elsewhere' })) &&
      !/figcaption|tm-credit/.test(draw({}, { 'x.jpg': { ...credit['x.jpg'], license: 'cc0' } })),
  );
}

// Form element
{
  const { ELEMENTS, schemaForClient: schemaOf } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const acceptedChildren = (t) => schemaOf()[t].accepts;
  const { target } = await import(pathToFileURL(path.join(ROOT, 'lib/elements-form.mjs')).href);
  const mk = (type, props) => ({ id: 'n' + Math.random().toString(36).slice(2, 6), type, props, children: [] });
  const input = mk('form_input', { label: 'E"mail <x>', type: 'email', required: true });
  const submit = mk('form_submit', { text: 'Go' });
  const render = (props) => {
    const warnings = [];
    const form = mk('form', props);
    form.children = [input, submit];
    const ctx = {
      warnings,
      url: (u) => u,
      children: (n) => n.children.map((c) => ELEMENTS[c.type].render(c.props, ctx, c)).join(''),
    };
    return { html: ELEMENTS.form.render(props, ctx, form), warnings, ctx };
  };
  const a = render({ send: 'formspree', formspree_id: 'abcd1234', subject: 'Hi', honeypot: true });
  ok(
    'form: formspree action, honeypot, required, escaped label, flags script',
    /action="https:\/\/formspree\.io\/f\/abcd1234"/.test(a.html) &&
      /name="_gotcha"/.test(a.html) &&
      /required/.test(a.html) &&
      /E&quot;mail &lt;x&gt;/.test(a.html) &&
      a.ctx.hasForm,
  );
  const q = render({ send: 'formspree', formspree_id: 'abcd1234', question: 'What is 3 + 4?', answer: ' Seven ' }).html;
  ok(
    'form: spam question and speed check',
    /data-kumi-answer="seven"/.test(q) && /data-kumi-min="3"/.test(q) && /What is 3 \+ 4\?/.test(q),
  );
  ok(
    'form: no service id gives a warning and no action',
    render({ send: 'formspree' }).warnings.some((w) => /Formspree/.test(w)),
  );
  ok('form: custom endpoint must be https', target({ send: 'custom', endpoint: 'http://x.test' }, { warnings: [] }).action === '');
  const m = target({ send: 'mailto', mailto_to: 'a@b.co', subject: 'A B' }, { warnings: [] });
  ok('form: mailto action, text/plain, no honeypot', m.action === 'mailto:a@b.co?subject=A%20B' && m.enctype === 'text/plain' && !m.trap);
  ok(
    'form: field outside a form warns',
    (() => {
      const w = [];
      ELEMENTS.form_input.render({ label: 'X' }, { warnings: w }, { id: 'z' });
      return w.length > 0;
    })(),
  );
  ok(
    'form: fields only accepted inside a form, and a form not inside a form',
    acceptedChildren('form').includes('form_input') &&
      !acceptedChildren('form').includes('form') &&
      !acceptedChildren('column').includes('form_input'),
  );
  ok(
    'form: duplicate names warn',
    (() => {
      const form = mk('form', { send: 'formspree', formspree_id: 'abcd1234' });
      form.children = [mk('form_input', { label: 'A', name: 'x' }), mk('form_input', { label: 'B', name: 'x' }), submit];
      const warnings = [];
      const ctx = { warnings, url: (u) => u, children: (n) => n.children.map((c) => ELEMENTS[c.type].render(c.props, ctx, c)).join('') };
      ELEMENTS.form.render(form.props, ctx, form);
      return warnings.some((w) => /two fields/.test(w));
    })(),
  );
}

// Grid and Gallery filter
{
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const mk = (t, props) => ({ id: 'i' + Math.random().toString(36).slice(2), type: t, props, children: [] });
  const ctx = () => ({ url: (u) => u, warnings: [], editor: false, items: (n) => n.children.map((c) => ({ ...c.props, _node: c })) });
  const node = {
    id: 'g1',
    type: 'grid',
    props: {},
    children: [
      mk('grid_item', { title: 'A', tags: 'Print, web, print', link: '/a', meta: 'M' }),
      mk('grid_item', { title: 'B', tags: 'Video,Web' }),
    ],
  };
  const c = ctx();
  const html = ELEMENTS.grid.render(
    { columns: '3', filter: true, filter_style: 'subnav-pill', filter_all_label: 'Everything', link_panel: true, panel: 'card-default' },
    c,
    node,
  );
  ok(
    'filter: bar lists each tag once, alphabetically, after the All control, using uk-filter',
    /uk-filter="target: \.js-filter-g1; animation: slide"/.test(html) &&
      /Everything<\/a><\/li><li uk-filter-control="filter: \[data-tag~='print'\]"><a href="#">Print<\/a><\/li><li[^>]*data-tag~='video'[^>]*>.*?<li[^>]*data-tag~='web'/.test(
        html,
      ) &&
      /uk-subnav uk-subnav-pill/.test(html),
  );
  ok('filter: items carry their tags as data-tag', /data-tag="print web"/.test(html) && /data-tag="video web"/.test(html));
  ok(
    'filter: whole-card link and meta line on a grid item',
    /tm-stretched uk-link-reset" href="\/a"|href="\/a"[^>]*tm-stretched/.test(html) && /uk-text-meta[^>]*>M</.test(html),
  );
  const off = ELEMENTS.grid.render({ columns: '3' }, ctx(), node);
  ok('filter: off leaves the grid exactly as before', !/uk-filter|data-tag/.test(off));
  const none = ctx();
  ELEMENTS.grid.render({ columns: '3', filter: true }, none, { ...node, children: [mk('grid_item', { title: 'x' })] });
  ok(
    'filter: on with no tags warns instead of drawing an empty bar',
    none.warnings.some((w) => /no item has any tags/.test(w)),
  );
  const g = { id: 'k', type: 'gallery', props: {}, children: [mk('gallery_item', { image: 'a.jpg', tags: 'x' })] };
  const gh = ELEMENTS.gallery.render(
    { columns: '3', lightbox: true, filter: true, filter_animation: 'none', filter_manual: 'x', filter_all: false },
    ctx(),
    g,
  );
  ok(
    'filter: gallery filter with no animation and no All control',
    /animation: false/.test(gh) && /<li class="uk-active" uk-filter-control="filter: \[data-tag~='x'\]"/.test(gh),
  );
}

// Local run structure
{
  const { restructure } = await import(pathToFileURL(path.join(ROOT, 'lib/localrun.mjs')).href);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-'));
  fs.mkdirSync(path.join(d, 'css'));
  fs.mkdirSync(path.join(d, 'media'));
  fs.writeFileSync(path.join(d, 'css/a.css'), 'a{background:url(../media/x.png)}');
  fs.writeFileSync(path.join(d, 'media/x.png'), 'x');
  fs.writeFileSync(path.join(d, '_headers'), '/*');
  fs.writeFileSync(path.join(d, 'robots.txt'), '');
  fs.writeFileSync(
    path.join(d, 'Start Here.html'),
    '<link href="css/a.css"><a href="about.html">a</a><a href="Start%20Here.html">h</a><img src="media/x.png" srcset="media/x.png 1x, media/x.png 2x"><a href="https://e.com/css/a">e</a><div style="background:url(media/x.png)"></div>',
  );
  fs.writeFileSync(path.join(d, 'about.html'), '<link href="css/a.css"><a href="Start%20Here.html#top">h</a><a href="about.html">me</a>');
  restructure(d, 'Start Here');
  const top = fs.readdirSync(d).sort().join(',');
  const home = fs.readFileSync(path.join(d, 'Start Here.html'), 'utf8');
  const about = fs.readFileSync(path.join(d, 'content/about.html'), 'utf8');
  ok('local run: only the home page and a content folder at the top, web-server files dropped', top === 'Start Here.html,content');
  ok(
    'local run: the home page reaches pages and assets through content/',
    home.includes('href="content/site-assets/css/a.css"') &&
      home.includes('href="content/about.html"') &&
      home.includes('href="Start%20Here.html"') &&
      home.includes('srcset="content/site-assets/media/x.png 1x, content/site-assets/media/x.png 2x"') &&
      home.includes('url(content/site-assets/media/x.png)') &&
      home.includes('href="https://e.com/css/a"'),
  );
  ok(
    'local run: inner pages reach assets in site-assets and the home page one level up',
    about.includes('href="site-assets/css/a.css"') &&
      about.includes('href="../Start%20Here.html#top"') &&
      about.includes('href="about.html"'),
  );
  ok('local run: css keeps working because css and media move together', fs.existsSync(path.join(d, 'content/site-assets/media/x.png')));
  fs.rmSync(d, { recursive: true, force: true });
}

// Home page file name
{
  const { homeFileOf, pageHref } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')).href);
  ok(
    'home file name: extension, slashes and odd characters are cleaned up',
    homeFileOf({ homeFile: ' ../Double: Click First.html ' }) === 'Double_Click_First' &&
      homeFileOf({ homeFile: 'Start   Here' }) === 'Start_Here' &&
      homeFileOf({}) === '',
  );
  ok(
    'home file name: links to the home page use it, with no %20',
    pageHref('index', { root: '../', flat: true, homeFile: 'Double_Click_First' }) === '../Double_Click_First.html' &&
      pageHref('index', { root: '', flat: true, homeFile: '' }) === 'index.html',
  );
}

// .kumisite export / import
{
  const { exportSite, inspect, unpack } = await import(pathToFileURL(path.join(ROOT, 'lib/kumisite.mjs')).href);
  const { listZip } = await import(pathToFileURL(path.join(ROOT, 'lib/zip.mjs')).href);
  const yazl = (await import('yazl')).default;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-'));
  const src = path.join(d, 'src');
  fs.mkdirSync(path.join(src, 'pages'), { recursive: true });
  fs.mkdirSync(path.join(src, 'dist'));
  fs.mkdirSync(path.join(src, '.kumi'));
  fs.writeFileSync(path.join(src, 'settings.json'), '{}');
  fs.writeFileSync(path.join(src, 'pages/index.json'), '{"slug":"index","layout":[]}');
  fs.writeFileSync(path.join(src, 'dist/index.html'), 'built');
  fs.writeFileSync(path.join(src, '.kumi/manifest.json'), '{}');
  const out = path.join(d, 'out');
  fs.mkdirSync(out);
  const r = await exportSite({ name: 'My Site', source: src, output: path.join(src, 'dist') }, out);
  const names = (await listZip(r.file)).map((e) => e.name).join('\n');
  ok(
    'kumisite: export keeps pages and settings, leaves out the build and the cache',
    /pages\/index\.json/.test(names) && !/dist\//.test(names) && !/\.kumi\//.test(names),
  );
  const into = path.join(d, 'in');
  fs.mkdirSync(into);
  const u = await unpack(r.file, into, 'My Site');
  ok(
    'kumisite: import unpacks into a new folder and drops the manifest',
    fs.existsSync(path.join(u.folder, 'pages/index.json')) && !fs.existsSync(path.join(u.folder, 'kumisite.json')),
  );
  let refused = '';
  try {
    await unpack(r.file, into, 'My Site');
  } catch (e) {
    refused = e.message;
  }
  ok('kumisite: import never writes over an existing folder', /already a folder/.test(refused));
  // yazl won't write a name that climbs out of the folder, so make one the same length and patch it in
  const evil = new yazl.ZipFile();
  evil.addBuffer(Buffer.from('{}'), 'settings.json');
  evil.addBuffer(Buffer.from('{}'), 'xx/xx/evil.json');
  evil.end();
  const chunks = [];
  for await (const c of evil.outputStream) chunks.push(c);
  const raw = Buffer.concat(chunks);
  for (let i = raw.indexOf('xx/xx/'); i !== -1; i = raw.indexOf('xx/xx/', i + 1)) raw.write('../../', i);
  fs.writeFileSync(path.join(d, 't.kumisite'), raw);
  let bad = '';
  try {
    await inspect(path.join(d, 't.kumisite'));
  } catch (e) {
    bad = e.message;
  }
  ok('kumisite: a file with a path that climbs out of its folder is refused', /isn't safe/.test(bad));
  fs.rmSync(d, { recursive: true, force: true });
}

// Breadcrumb
{
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const node = { id: 'b1', type: 'breadcrumb', props: {}, children: [] };
  const mkItem = (props) => ({ id: 'i' + Math.random(), type: 'breadcrumb_item', props, children: [] });
  node.children = [
    mkItem({ label: 'Home', link: '/', icon: 'home', icon_only: true }),
    mkItem({ label: 'Tutorials', link: '/tutorials' }),
    mkItem({ label: 'A <b>page', link: '/x' }),
  ];
  const ctx = { url: (u) => u, warnings: [], items: (n) => n.children.map((c) => ({ ...c.props, _node: c })) };
  const html = ELEMENTS.breadcrumb.render({}, ctx, node);
  ok(
    'breadcrumb: icon-only home keeps an accessible name, last item is the current page and not a link, text escaped',
    /aria-label="Breadcrumb"/.test(html) &&
      /<a href="\/"[^>]*aria-label="Home"[^>]*><span uk-icon="icon: home">/.test(html) &&
      /<span aria-current="page">A &lt;b&gt;page<\/span>/.test(html) &&
      !/href="\/x"/.test(html),
  );
}

// Link underline setting
{
  const { compileTheme } = await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')).href);
  // a rule that switches the underline off for content links: ends in "a:not([class]) { text-decoration: none; }"
  const off = (css, tagName) =>
    new RegExp(
      `\\.tm-main ${tagName} a:not\\(\\[class\\]\\)(?:,\\s*(?:\\.tm-main \\w+|footer p) a:not\\(\\[class\\]\\))*\\s*\\{\\s*text-decoration:\\s*none`,
    ).test(css);
  const a = await compileTheme({});
  const t = await compileTheme({ linkUnderline: 'text' });
  const h = await compileTheme({ linkUnderline: 'hover' });
  ok('link underlines: default keeps them on', !off(a, 'li') && !off(a, 'p'));
  ok('link underlines: "text" turns off lists and tables only', off(t, 'td') && !off(t, 'p'));
  ok('link underlines: "hover" turns off paragraphs too, and shows them on focus', off(h, 'td') && /:focus-visible/.test(h));
}

// Switcher drop-down on small screens
{
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const mk = (t, props) => ({ id: 'i' + Math.random().toString(36).slice(2), type: t, props, children: [] });
  const node = {
    id: 's1',
    type: 'switcher',
    props: {},
    children: [mk('switcher_item', { title: 'One & <b>Two</b>' }), mk('switcher_item', { title: 'Three' })],
  };
  const run = (props, side) => {
    const c = {
      url: (u) => u,
      warnings: [],
      editor: false,
      items: (n) => n.children.map((x) => ({ ...x.props, _node: x })),
      itemChildren: () => '',
    };
    return { html: ELEMENTS.switcher.render({ style: 'tab', nav_position: side || 'top', animation: 'fade', ...props }, c, node), c };
  };
  const a = run({ small_screens: 'select', small_below: 'm' });
  ok(
    'switcher: drop-down option adds a select, hides the tabs below the breakpoint, escapes titles',
    /<select[^>]*data-kumi-sw="sw-s1-nav"/.test(a.html) &&
      /uk-hidden@m/.test(a.html) &&
      /uk-visible@m/.test(a.html) &&
      /<option value="0">One &amp; Two<\/option>/.test(a.html) &&
      a.c.hasSwitcherSelect === true,
  );
  const b = run({ small_screens: 'select', small_below: 'l' }, 'left');
  ok(
    'switcher: drop-down also works with the navigation at the side',
    /uk-visible@l/.test(b.html) && /<select/.test(b.html) && /uk-width-1-3@m/.test(b.html),
  );
  const d = run({});
  ok('switcher: default still stacks, with no select', !/<select|uk-visible@/.test(d.html) && !d.c.hasSwitcherSelect);
  {
    const step = (id, props) => ({ id, type: 'process_item', props, children: [] });
    const node = {
      id: 'pc',
      type: 'process',
      props: {},
      children: [step('a', { title: 'A', separator: 'plus' }), step('b', { title: 'B' })],
    };
    const ctx = {
      items: (n) => n.children.map((c) => ({ ...c.props, _node: c })),
      itemChildren: () => '',
      editor: false,
    };
    const simple = ELEMENTS.process.render({ style: 'simple', separator: 'chevron', stack_below: 'm' }, ctx, node);
    ok(
      'process: separators sit between steps, and math signs are read aloud',
      /^<ol /.test(simple) && simple.match(/tm-process-sep/g).length === 1 && />plus</.test(simple),
    );
    const bar = ELEMENTS.process.render({ style: 'chevron', colors: 'shades', text_position: 'alternate' }, ctx, node);
    ok(
      'process: the chevron bar shades and numbers its steps',
      /--tm-shade:0.45/.test(bar) && />2<\/span>/.test(bar) && !/tm-process-sep/.test(bar),
    );
  }
}

// Column vertical alignment
{
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const c = () => ({ url: (u) => u, warnings: [], editor: false, children: () => 'x' });
  const run = (p) => ELEMENTS.column.render(p, c(), { id: 'c1', children: [] });
  const top = run({ width_default: '1-1', vertical_align: 'top' });
  const mid = run({ width_default: '1-1', vertical_align: 'middle' });
  const bot = run({ width_default: '1-1', vertical_align: 'bottom' });
  const auto = run({ width_default: '1-1', vertical_align: '' });
  ok(
    'column: its own vertical alignment fills the row height and beats the row',
    /tm-col-stretch/.test(top) && /uk-height-1-1 uk-flex-left/.test(top) && /uk-flex-center/.test(mid) && /uk-flex-right/.test(bot),
  );
  ok('column: Auto adds nothing, so it follows the row', !/tm-col-stretch|uk-flex/.test(auto));
}

// List: horizontal layout, separators, guessed and linked icons
{
  const { guessIcon } = await import(pathToFileURL(path.join(ROOT, 'lib/icons.mjs')).href);
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  ok(
    'guessIcon: mail, phone, social sites, other links, nothing',
    guessIcon('mailto:a@b.c') === 'mail' &&
      guessIcon('tel:+15551234') === 'receiver' &&
      guessIcon('https://www.facebook.com/brian.peat') === 'facebook' &&
      guessIcon('https://youtu.be/abc') === 'youtube' &&
      guessIcon('https://x.com/me') === 'x' &&
      guessIcon('https://example.com/') === 'link' &&
      guessIcon('/about') === '' &&
      guessIcon('') === '',
  );
  const items = [
    { content: 'a@b.c', link: 'mailto:a@b.c' },
    { content: 'Me', link: 'https://facebook.com/me' },
    { content: 'Mine', icon: 'star', link: 'https://youtube.com/c' },
    { content: 'Plain' },
  ];
  const node = { id: 'l1', type: 'list', props: {}, children: [] };
  const run = (p) => ELEMENTS.list.render({ style: '', ...p }, { url: (u) => u, warnings: [], editor: false, items: () => items }, node);
  const h = run({ layout: 'horizontal', separator: 'bullet', auto_icon: true });
  ok(
    'list: horizontal with a bullet separator, guessed icons inside the link, your own icon wins',
    /tm-list-h tm-list-sep-bullet/.test(h) &&
      /<a href="mailto:a@b.c"[^>]*><span[^>]*uk-icon="icon: mail"[^>]*aria-hidden="true"/.test(h) &&
      /icon: facebook/.test(h) &&
      /icon: star/.test(h) &&
      !/icon: youtube/.test(h) &&
      /<li>Plain<\/li>/.test(h),
  );
  const st = run({ icon_size: '1.5', icon_style: 'button', icon_color: 'primary' });
  const cu = run({ icon_color: 'custom', icon_custom_color: '#ff0000' });
  const bad = run({ icon_color: 'custom', icon_custom_color: 'red;position:fixed' });
  ok(
    'list: icon size, circle button style and color (named or custom, unsafe color dropped)',
    /uk-icon-button/.test(st) &&
      /uk-text-primary/.test(st) &&
      /ratio: 1\.5/.test(st) &&
      /style="color:#ff0000"/.test(cu) &&
      !/position/.test(bad),
  );
  const v = run({});
  ok(
    'list: stacked and no auto icon stay as before',
    !/tm-list-h/.test(v) && !/uk-icon="icon: (mail|facebook)/.test(v) && /icon: star/.test(v),
  );
}

// Button alignment: its own setting, falling back to Text alignment
{
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const node = { id: 'b1', type: 'button', props: {}, children: [] };
  const items = [{ content: 'Go', link: '/x', style: 'primary' }];
  const run = (p) =>
    ELEMENTS.button.render({ gap: 'small', ...p }, { url: (u) => u, warnings: [], editor: false, items: () => items }, node);
  ok(
    'button: Alignment centres; it beats Text alignment; Text alignment still works alone',
    /uk-flex-center/.test(run({ alignment: 'center' })) &&
      /uk-flex-right/.test(run({ alignment: 'right', text_align: 'center' })) &&
      /uk-flex-center/.test(run({ text_align: 'center' })) &&
      !/uk-flex-(left|center|right)/.test(run({})),
  );
}

// Text alignment on containers, and on Settings for text-style elements
{
  const { ELEMENTS, schemaForClient } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const schema = schemaForClient();
  const ctx = { url: (u) => u, warnings: [], editor: false, children: () => '', colDepth: 0, items: () => [] };
  const node = (type) => ({ id: 'x', type, props: {}, children: [] });
  ok(
    'text alignment: Section, Row and Column render it; Text, Headline, Panel, List have it on Settings',
    /uk-text-right/.test(ELEMENTS.section.render({ text_align: 'right' }, ctx, node('section'))) &&
      /uk-container[^"]*uk-text-right/.test(ELEMENTS.row.render({ width: 'default', text_align: 'right' }, ctx, node('row'))) &&
      /uk-text-right/.test(ELEMENTS.row.render({ width: 'none', text_align: 'right' }, ctx, node('row'))) &&
      ['section', 'row', 'column', 'text', 'headline', 'panel', 'list'].every((t) => schema[t].fields.text_align?.tab === 'settings'),
  );
}

// Menu button element: opens its own offcanvas, honours the breakpoint, warns when two buttons cover the same sizes
{
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const mk = () => ({
    url: (u) => u,
    warnings: [],
    editor: false,
    site: { menus: { main: [{ label: 'Home', href: '/' }] } },
    menu: () => '<ul class="uk-nav"></ul>',
  });
  const ctx = mk();
  const a = ELEMENTS.menu_button.render({ ...ELEMENTS.menu_button.defaults }, ctx, { id: 'b1' });
  ok(
    'menu button: hidden above the breakpoint, opens its own offcanvas from the right',
    /uk-hidden@m/.test(a) && /href="#offcanvas-b1"/.test(a) && /id="offcanvas-b1"/.test(a) && /flip: true/.test(a) && !ctx.warnings.length,
    a,
  );
  ELEMENTS.menu_button.render({ ...ELEMENTS.menu_button.defaults, show: 'above', breakpoint: 'l', look: 'label' }, ctx, { id: 'b2' });
  ok('menu button: above a larger size does not clash with a below-medium button', !ctx.warnings.length, ctx.warnings.join());
  ELEMENTS.menu_button.render({ ...ELEMENTS.menu_button.defaults, show: 'always' }, ctx, { id: 'b3' });
  ok('menu button: two covering the same sizes warn', ctx.warnings.length > 0, ctx.warnings.join());
  const c2 = mk();
  const nb = ELEMENTS.navbar.render({ ...ELEMENTS.navbar.defaults, mobile_button: 'none' }, c2, { id: 'n1' });
  ok('navbar: mobile button None drops the built-in button and panel', !/uk-navbar-toggle|uk-offcanvas/.test(nb), nb);
}

// Advanced tab: Attributes and Custom CSS
{
  const { ELEMENTS } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const { customCss } = await import(pathToFileURL(path.join(ROOT, 'lib/fields.mjs')).href);
  const ctx = { url: (u) => u, warnings: [], editor: false, children: () => '', colDepth: 0, items: () => [] };
  const node = { id: 'x', type: 'headline', props: {}, children: [] };
  customCss.rules = new Map();
  const out = ELEMENTS.headline.render(
    {
      title: 'Hi',
      title_element: 'h2',
      attributes: 'data-track=intro\nonclick=alert(1)\nstyle=color:red\nhidden',
      custom_css:
        'color: red; &:hover { color: blue } a { margin: 0 } @media (min-width: 640px) { & { color: green } } @import url(x.css);',
    },
    ctx,
    node,
  );
  const rules = [...customCss.rules.values()].join('');
  customCss.rules = null;
  ok(
    'attributes: kept when safe, scripts and style dropped',
    /data-track="intro"/.test(out) && /\bhidden\b/.test(out) && !/onclick|style=/.test(out),
    out,
  );
  const cls = /kx-[a-z0-9]+/.exec(out)?.[0];
  ok(
    'custom CSS: scoped to the element, nested & rules and media queries handled, @import dropped',
    cls &&
      rules.includes(`.${cls}{color: red;}`) &&
      rules.includes(`.${cls}:hover{color: blue}`) &&
      rules.includes(`.${cls} a{margin: 0}`) &&
      rules.includes(`@media (min-width: 640px){.${cls}{color: green}}`) &&
      !/@import/.test(rules),
    rules,
  );
}

// Replace an element with another: carry over what both have
{
  const { convertNode } = await import(pathToFileURL(path.join(ROOT, 'editor/replace.js')).href);
  const { schemaForClient } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const schema = schemaForClient();
  let n = 0;
  const makeNode = (type, props = {}) => ({
    id: `n${++n}`,
    type,
    props: { ...props },
    children: (schema[type]?.placeholder || []).map((t) => makeNode(Array.isArray(t) ? t[0] : t, Array.isArray(t) ? t[1] : {})),
  });
  const run = (node, to) => convertNode(node, to, { schema, makeNode });
  const panel = {
    id: 'p',
    type: 'panel',
    props: {
      title: 'Hello',
      meta: 'May 1',
      content: '<p>Body &amp; more</p>',
      image: 'media/a.jpg',
      alt: 'A',
      link: '/x',
      margin_top: 'large',
      style: 'card-primary',
    },
    children: [],
  };
  let r = run(panel, 'grid');
  const gi = r.node.children[0];
  ok(
    'replace: panel becomes a grid with one item that keeps image, meta, title, text and link; the panel style is reset',
    r.node.type === 'grid' &&
      gi.type === 'grid_item' &&
      gi.props.title === 'Hello' &&
      gi.props.meta === 'May 1' &&
      gi.props.image === 'media/a.jpg' &&
      gi.props.link === '/x' &&
      gi.props.content === '<p>Body &amp; more</p>' &&
      r.node.props.margin_top === 'large' &&
      !('style' in r.node.props),
  );
  r = run(panel, 'headline');
  ok(
    'replace: panel becomes a headline with the title, and says what did not come along',
    r.node.props.title === 'Hello' && r.lost.includes('image') && r.lost.includes('text'),
  );
  r = run({ id: 't', type: 'text', props: { content: '<p>Some <b>words</b> here.</p>' }, children: [] }, 'headline');
  ok('replace: text becomes a headline, tags removed', r.node.props.title === 'Some words here.' && r.lost.length === 0);
  r = run({ id: 'h', type: 'headline', props: { title: 'A & B' }, children: [] }, 'text');
  ok('replace: headline becomes text in a paragraph, escaped', r.node.props.content === '<p>A &amp; B</p>');
  r = run({ id: 'i', type: 'icon', props: { icon: 'mail', link: 'mailto:a@b.c' }, children: [] }, 'list');
  ok(
    'replace: icon becomes a list with one item that keeps the icon and link',
    r.node.children.length === 1 && r.node.children[0].props.icon === 'mail' && r.node.children[0].props.link === 'mailto:a@b.c',
  );
  const txt = (content, format) => ({ id: 'tx', type: 'text', props: { content, format, margin_top: 'large' }, children: [] });
  r = run(txt('- **One.** First [link](a.html) & more\n- Two\n  wrapped\n- Three', 'markdown'), 'list');
  ok(
    'replace: a markdown bullet list in a Text becomes a List with one item per bullet, bold and links kept',
    r.node.type === 'list' &&
      r.node.children.length === 3 &&
      r.node.children[0].props.content === '<strong>One.</strong> First <a href="a.html">link</a> &amp; more' &&
      r.node.children[1].props.content === 'Two wrapped' &&
      r.node.props.margin_top === 'large' &&
      r.node.props.style !== 'decimal' &&
      r.dropped === 0,
  );
  r = run(txt('1. First\n2. Second', 'markdown'), 'list');
  ok(
    'replace: a numbered markdown list becomes a List with decimal markers',
    r.node.children.length === 2 && r.node.props.style === 'decimal',
  );
  r = run(txt('<ul><li>A</li>\n<li><p>B &amp; C</p></li></ul>', 'html'), 'list');
  ok('replace: an HTML list in a Text becomes a List', r.node.children.length === 2 && r.node.children[1].props.content === 'B &amp; C');
  r = run(txt('Intro line\n\n- one\n- two', 'markdown'), 'list');
  ok('replace: a Text with a paragraph around its bullets is not split: it stays one item, as before', r.node.children.length === 1);
  r = run(txt('<ul><li>A<ul><li>nested</li></ul></li></ul>', 'html'), 'list');
  ok('replace: a nested list is not guessed at', r.node.children.length === 1);
  const lst = {
    id: 'l',
    type: 'list',
    props: { style: 'decimal', margin_top: 'small' },
    children: [
      { id: 'a', type: 'list_item', props: { content: '<strong>A</strong> one' }, children: [] },
      { id: 'b', type: 'list_item', props: { content: 'B', link: '/b?x=1&y="2"', icon: 'mail' }, children: [] },
    ],
  };
  r = run(lst, 'text');
  ok(
    'replace: a List becomes list HTML in a Text: every item comes along, links are kept, the numbered style makes an <ol>',
    r.dropped === 0 &&
      r.node.props.content === '<ol>\n<li><strong>A</strong> one</li>\n<li><a href="/b?x=1&amp;y=&quot;2&quot;">B</a></li>\n</ol>' &&
      r.node.props.margin_top === 'small' &&
      r.lost.includes('item icons'),
  );
  r = run({ ...lst, props: { style: 'square' } }, 'text');
  ok(
    'replace: a List with another marker style becomes <ul> and says the marker did not come along',
    r.node.props.content.startsWith('<ul>') && r.lost.includes('list marker style'),
  );
  const grid = {
    id: 'g',
    type: 'grid',
    props: { columns: '3' },
    children: [0, 1, 2].map((k) => ({
      id: `gi${k}`,
      type: 'grid_item',
      props: { title: `T${k}`, content: `<p>C${k}</p>`, image: `m${k}.jpg`, meta: 'M' },
      children: [],
    })),
  };
  r = run(grid, 'accordion');
  ok(
    'replace: grid to accordion keeps every title and text, and drops what an accordion has no place for',
    r.node.children.length === 3 &&
      r.node.children[2].props.title === 'T2' &&
      r.node.children[2].props.content === '<p>C2</p>' &&
      r.lost.includes('image') &&
      r.lost.includes('meta line'),
  );
  r = run(grid, 'gallery');
  ok('replace: grid to gallery keeps the images', r.node.children.length === 3 && r.node.children[1].props.image === 'm1.jpg');
  r = run(grid, 'panel');
  ok(
    'replace: several items to a single element keeps the first and counts the rest as dropped',
    r.node.props.title === 'T0' && r.dropped === 2,
  );
  r = run({ id: 'ph', type: 'placeholder', props: { title: 'Shot' }, children: [] }, 'image');
  ok('replace: placeholder to image just swaps', r.node.type === 'image' && r.lost.length === 0 && r.dropped === 0);
}

{
  const { clean, DEFAULTS } = await import(pathToFileURL(path.join(ROOT, 'lib/prefs.mjs')));
  ok(
    'prefs: unknown keys are dropped, bad values fall back to the defaults',
    JSON.stringify(clean({ spellCheck: false, defaultDevice: 'watch', junk: 1 })) ===
      JSON.stringify({ spellCheck: false, liveAudit: true, defaultDevice: 'desktop', googleAccount: '' }) &&
      clean({ googleAccount: 'a@b.com' }).googleAccount === 'a@b.com' &&
      !clean({ googleAccount: 'x&y=1' }).googleAccount &&
      clean({}).spellCheck === DEFAULTS.spellCheck,
  );
}

{
  const { runLiveAudit, looksBlocked, cdnFrom, fileUrl } = await import(pathToFileURL(path.join(ROOT, 'lib/liveaudit.mjs')));
  const dist = path.join(tmp, 'livedist');
  const put = (f, c) => {
    fs.mkdirSync(path.dirname(path.join(dist, f)), { recursive: true });
    fs.writeFileSync(path.join(dist, f), c);
  };
  put('index.html', '<!doctype html><link rel="stylesheet" href="/css/site.css"><h1>Hi</h1>');
  put('about/index.html', '<!doctype html><h1>About</h1>');
  put('css/site.css', 'body{color:red}');
  put('robots.txt', 'User-agent: *');
  put('sitemap.xml', '<urlset><url><loc>https://example.com/</loc></url></urlset>');
  put('.htaccess', 'RewriteEngine On');
  const SEC = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'SAMEORIGIN',
    'permissions-policy': 'camera=()',
    'strict-transport-security': 'max-age=1',
  };
  const site = (over = {}) => {
    const files = {
      '/': ['<!doctype html><link rel="stylesheet" href="/css/site.css"><h1>Hi</h1>', 'text/html'],
      '/about/': ['<!doctype html><h1>About</h1>', 'text/html'],
      '/css/site.css': ['body{color:red}', 'text/css'],
      '/robots.txt': ['User-agent: *', 'text/plain'],
      '/sitemap.xml': ['<urlset><url><loc>https://example.com/</loc></url></urlset>', 'application/xml'],
      ...over,
    };
    return async (url, opts = {}) => {
      const u = new URL(url);
      if (u.protocol === 'http:') return new Response('', { status: 301, headers: { location: `https://${u.hostname}${u.pathname}` } });
      if (u.hostname === 'www.example.com')
        return new Response('', { status: 301, headers: { location: `https://example.com${u.pathname}` } });
      const f = files[u.pathname];
      if (!f) return new Response('nope', { status: 404, headers: { 'content-type': 'text/html' } });
      const body = u.search.includes('kumi=') && f[2] ? f[2] : f[0];
      return new Response(opts.method === 'HEAD' ? null : body, {
        status: 200,
        headers: { 'content-type': f[1], 'content-encoding': 'gzip', 'cache-control': 'max-age=300', ...SEC },
      });
    };
  };
  const io = (fetchFn) => ({
    fetch: fetchFn,
    sleep: async () => {},
    tlsInfo: async () => ({ authorized: true, error: '', validTo: new Date(Date.now() + 90 * 86400000) }),
    cnames: async () => [],
  });
  const good = await runLiveAudit({ base: 'https://example.com', dist, settings: {}, io: io(site()), pause: 0 });
  ok(
    'live audit: a healthy site has nothing to fix',
    good.counts.bad === 0 && good.counts.warn === 0 && good.requests > 8,
    JSON.stringify(good.counts),
  );
  delete SEC['strict-transport-security'];
  const noHsts = async (base) => {
    const r = await runLiveAudit({ base, dist, settings: {}, io: io(site()), pause: 0 });
    return r.groups.flatMap((g) => g.items).find((i) => i.id === 'hsts');
  };
  const dev = await noHsts('https://example.dev');
  const com = await noHsts('https://example.com');
  ok('live audit: no HSTS warning where browsers already force https', dev?.level === 'ok' && com?.level === 'warn');
  SEC['strict-transport-security'] = 'max-age=1';
  const bad = await runLiveAudit({
    base: 'https://example.com',
    dist,
    settings: {},
    io: io(
      site({
        '/about/': undefined,
        '/css/site.css': ['body{color:blue}', 'text/css', 'body{color:red}'],
        '/.git/config': ['[core]\nbare = false', 'text/plain'],
      }),
    ),
    pause: 0,
  });
  const ids = bad.groups.flatMap((g) => g.items.filter((i) => i.level !== 'ok').map((i) => i.id));
  ok(
    'live audit: a missing file, an old cached file and an exposed .git are all found',
    ['missing', 'stale', 'exposed'].every((x) => ids.includes(x)),
    ids.join(),
  );
  const blocked = await runLiveAudit({
    base: 'https://example.com',
    dist,
    settings: {},
    io: io(
      async () =>
        new Response('<title>Just a moment...</title>', { status: 403, headers: { server: 'cloudflare', 'content-type': 'text/html' } }),
    ),
    pause: 0,
  });
  ok(
    'live audit: a firewall challenge is reported as blocked, not as a broken site',
    blocked.blocked?.by === 'Cloudflare' && blocked.counts.bad === 0,
  );
  ok(
    'live audit: helpers read blocks, CDNs and file addresses',
    looksBlocked(429) === 'rate limit' &&
      looksBlocked(403, {}, 'hello') === '' &&
      cdnFrom({ 'cf-ray': 'x', age: '40' }).names[0] === 'Cloudflare' &&
      cdnFrom({}, ['d1.cloudfront.net']).names[0] === 'Amazon CloudFront' &&
      fileUrl('about/index.html') === 'about/' &&
      fileUrl('index.html') === '' &&
      fileUrl('a b/x.css') === 'a%20b/x.css',
  );
}

fs.rmSync(tmp, { recursive: true, force: true });
// Browser titles: the format, tokens in meta fields, and the share title
{
  const T = await import(pathToFileURL(path.join(ROOT, 'editor/title-format.js')));
  const st0 = { title: 'Peat Labs' };
  const vars = { 'site.title': 'Peat Labs', 'page.title': 'About', company: 'Acme', empty: '' };
  ok(
    "titles: the defaults give today's titles",
    T.pageTitleText({ slug: 'index', title: 'Home' }, st0, vars) === 'Peat Labs' &&
      T.pageTitleText({ slug: 'about', title: 'About' }, st0, vars) === 'About – Peat Labs' &&
      T.pageTitleText({ slug: 'x', title: '' }, st0, { ...vars, 'page.title': '' }) === 'Peat Labs' &&
      T.pageTitleText({ slug: 'about', pageTitle: 'Custom' }, st0, vars) === 'Custom',
  );
  ok(
    'titles: custom formats and tokens, and no dangling separator',
    T.pageTitleText({ slug: 'about' }, { ...st0, titleFormat: '{{company}} | {{page.title}}' }, vars) === 'Acme | About' &&
      T.pageTitleText({ slug: 'about' }, { ...st0, titleFormat: '{{page.title}} · {{empty}} · {{site.title}}' }, vars) ===
        'About · Peat Labs' &&
      T.pageTitleText({ slug: 'about', pageTitle: 'Hello {{company}}' }, st0, vars) === 'Hello Acme' &&
      T.fillTokens('a {{nope}} b', vars, { keep: true }) === 'a {{nope}} b' &&
      T.plainTitle({ slug: 'index', title: 'Home' }, st0) === 'Peat Labs',
  );
  const { setSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { stage } = await import(pathToFileURL(path.join(ROOT, 'build.mjs')));
  const site = path.join(tmp, 'site-titles');
  fs.cpSync(path.join(tpl, 'northlight'), site, { recursive: true });
  const sf = path.join(site, 'settings.json');
  const sett = JSON.parse(fs.readFileSync(sf, 'utf8'));
  Object.assign(sett, {
    title: 'Peat Labs',
    siteUrl: 'https://example.com',
    urlStyle: 'flat',
    titleFormat: '{{company}} | {{page.title}}',
    variables: { ...(sett.variables || {}), company: 'Acme' },
  });
  fs.writeFileSync(sf, JSON.stringify(sett));
  const pf = fs.readdirSync(path.join(site, 'pages')).find((f) => f.endsWith('.json') && f !== 'index.json');
  const pj = path.join(site, 'pages', pf);
  const pg = JSON.parse(fs.readFileSync(pj, 'utf8'));
  Object.assign(pg, {
    title: 'Services',
    description: 'What {{company}} does and {{nope}}',
    shareTitle: '',
    shareDescription: 'Share {{company}}',
  });
  delete pg.pageTitle;
  fs.writeFileSync(pj, JSON.stringify(pg));
  let st;
  try {
    setSite(site, path.join(tmp, 'ti-out'));
    st = await stage({ quick: true });
    const file = fs.readdirSync(st.dist).find((f) => f === pf.replace('.json', '.html'));
    const html = fs.readFileSync(path.join(st.dist, file), 'utf8');
    ok('titles: the build uses the format', html.includes('<title>Acme | Services</title>'), html.match(/<title>.*<\/title>/)?.[0]);
    ok(
      'titles: tokens work in the meta description and share fields',
      html.includes('content="What Acme does and "') && html.includes('og:description" content="Share Acme"'),
    );
    ok(
      'titles: the share title is the plain page title and the site name travels separately',
      html.includes('og:title" content="Services"') && html.includes('og:site_name" content="Peat Labs"'),
    );
    ok(
      'titles: an unknown token is reported',
      st.warnings.some((w) => /Unknown token \{\{nope\}\}/.test(w)),
    );
  } catch (e) {
    ok('titles: build', false, e.message);
  }
  if (st) fs.rmSync(st.dist, { recursive: true, force: true });
}

// Tokens: where each one is used, and which uses point at nothing
{
  const { scanTokens } = await import(pathToFileURL(path.join(ROOT, 'lib/tokens.mjs')));
  const site = {
    settings: { title: 'Acme', variables: { company: 'Acme Inc', spare: 'x' }, titleFormat: '{{page.title}} | {{company}}' },
    pages: [
      { slug: 'index', title: 'Home', layout: [{ props: { text: 'Hi from {{company}} and {{ company }}, {{year}}' } }] },
      { slug: 'a', title: 'About', description: 'About {{company}} {{compnay}}', layout: [] },
    ],
    header: { layout: [{ props: { text: '{{site.title}}' } }] },
    footer: { layout: [] },
    menus: {},
  };
  const t = scanTokens(site);
  const u = (list, n) => list.find((x) => x.name === n);
  ok(
    'tokens: usage is counted per token with where it is used',
    u(t.user, 'company').count === 4 &&
      u(t.user, 'company').where.join() === 'Home,About,Site settings' &&
      u(t.user, 'spare').count === 0 &&
      u(t.builtin, 'site.title').count === 1,
    JSON.stringify(u(t.user, 'company')),
  );
  ok(
    'tokens: one that is used but not defined is reported',
    t.unknown.length === 1 && t.unknown[0].name === 'compnay' && t.unknown[0].where[0] === 'About',
  );
}

// Web font services: finding the address in what the service gives you, and reading the families
{
  const F = await import(pathToFileURL(path.join(ROOT, 'lib/fontservice.mjs')));
  const link = '<link rel="stylesheet" href="https://use.typekit.net/nto8kki.css">';
  ok(
    'fonts: the address is found in a link tag, an @import block or on its own',
    F.findUrls(link)[0] === 'https://use.typekit.net/nto8kki.css' &&
      F.findUrls('<style>\n@import url("https://use.typekit.net/nto8kki.css");\n</style>')[0] === 'https://use.typekit.net/nto8kki.css' &&
      F.findUrls('//fonts.googleapis.com/css2?family=Lato:wght@400;700&amp;display=swap')[0] ===
        'https://fonts.googleapis.com/css2?family=Lato:wght@400;700&display=swap' &&
      F.findUrls('https://evil.example/x.css').length === 0,
  );
  const faces = F.parseFaces(`@font-face{font-family:"variex";src:url(a);font-style:normal;font-weight:400;}
    @font-face{font-family:"variex";src:url(b);font-style:italic;font-weight:700;}
    @font-face{font-family:'Lato';font-style:normal;font-weight:300 900;src:url(c);unicode-range:U+0000-00FF}
    @font-face{font-family:'Lato';font-style:normal;font-weight:300 900;src:url(d);unicode-range:U+0100-024F}`);
  ok(
    'fonts: families, weights and styles are read once each',
    faces.length === 2 &&
      faces[0].weights.join() === '400,700' &&
      faces[0].styles.join() === 'normal,italic' &&
      faces[1].weights.join() === '300 900',
    JSON.stringify(faces),
  );
  const tags = F.fontServiceTags([
    { url: 'https://fonts.googleapis.com/css2?family=Lato&display=swap' },
    { url: 'https://use.typekit.net/a.css' },
    { url: 'https://x.example/a.css' },
  ]);
  ok(
    'fonts: the head gets a stylesheet link per service and a preconnect for Google',
    tags.includes('rel="preconnect" href="https://fonts.gstatic.com"') && (tags.match(/rel="stylesheet"/g) || []).length === 2,
  );
}

// Google Fonts picker: the link for a choice, the stylesheet read, the files kept and the license looked up
{
  const F = await import(pathToFileURL(path.join(ROOT, 'lib/fontservice.mjs')));
  ok(
    'google fonts: the link lists weights, asks for a whole range once, and adds italic',
    F.googleCssUrl({ family: 'Open Sans', weights: ['700', '400'] }) ===
      'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;700&display=swap' &&
      F.googleCssUrl({ family: 'Lora', weights: ['400', '700'], variable: [400, 700] }).includes('wght@400..700&') &&
      F.googleCssUrl({ family: 'Lora', weights: ['400'], italic: true }).includes('ital,wght@0,400;1,400') &&
      (() => {
        try {
          F.googleCssUrl({ family: 'x&y=1' });
          return false;
        } catch {
          return true;
        }
      })(),
  );
  const css = `/* latin-ext */
@font-face { font-family: 'Lora'; font-style: normal; font-weight: 400 700; font-display: swap; src: url(https://fonts.gstatic.com/s/lora/v37/a.woff2) format('woff2'); unicode-range: U+0100-02BA; }
/* cyrillic */
@font-face { font-family: 'Lora'; font-style: normal; font-weight: 400 700; src: url(https://fonts.gstatic.com/s/lora/v37/b.woff2) format('woff2'); unicode-range: U+0400-045F; }
/* latin */
@font-face { font-family: 'Lora'; font-style: italic; font-weight: 400 700; src: url(https://fonts.gstatic.com/s/lora/v37/c.woff2) format('woff2'); unicode-range: U+0000-00FF; }
@font-face { font-family: 'Evil'; src: url(https://evil.example/d.woff2); }`;
  const faces = F.parseGoogleFaces(css);
  const kept = faces.filter((f) => F.keepSubset(f.subset, false));
  ok(
    'google fonts: only Google-hosted files count, language pieces are kept or dropped, files get clear names',
    faces.length === 3 &&
      kept.length === 2 &&
      F.keepSubset('cyrillic', true) &&
      kept[0].range.startsWith('U+0100') &&
      F.localName(kept[1]) === 'lora-400-700-italic-latin.woff2',
    JSON.stringify(faces.map((f) => [f.subset, f.weight, f.style])),
  );
  ok(
    'google fonts: the license comes from the family folder under one of three license folders',
    F.licenseCandidates('Open Sans')
      .map((c) => c.url.split('/main/')[1])
      .join() === 'ofl/opensans/OFL.txt,apache/opensans/LICENSE.txt,ufl/opensans/UFL.txt',
  );
  const cat = F.parseCatalog(
    ")]}'\n" +
      JSON.stringify({
        familyMetadataList: [
          {
            family: 'Lora',
            category: 'Serif',
            fonts: { 400: {}, '400i': {}, 700: {} },
            axes: [{ tag: 'wght', min: 400, max: 700 }],
            popularity: 41,
            isOpenSource: true,
          },
          { family: 'Pacifico', category: 'Handwriting', fonts: { 400: {} }, axes: [], popularity: 135, isOpenSource: true },
        ],
      }),
  );
  ok(
    'google fonts: the catalog keeps weights, italic and the variable range',
    cat.length === 2 && cat[0].w.join() === '400,700' && cat[0].it && cat[0].v.join() === '400,700' && cat[1].v === null && !cat[1].it,
    JSON.stringify(cat),
  );
}

// Settings polish: the build file list and snippet badges
{
  const SS = await import(pathToFileURL(path.join(ROOT, 'editor/settings-sections.js')));
  const { SERVICES } = await import(pathToFileURL(path.join(ROOT, 'editor/services.js')));
  const esc2 = (x) => String(x);
  const on = SS.buildListHtml({ siteUrl: 'https://example.com', htaccess: true, redirects: '/a /b\n# note\n' }, esc2);
  const off = SS.buildListHtml({ seoFiles: false, securityHeaders: false }, esc2);
  const flags = (html) =>
    Object.fromEntries(
      [...html.matchAll(/class="bl ([^"]*)"><span class="bm">[^<]*<\/span><code>([^<]*)</g)].map((m) => [m[2], m[1] === '']),
    );
  ok(
    'settings: the build list shows what will be written',
    JSON.stringify(flags(on)) ===
      JSON.stringify({ 'sitemap.xml': true, 'robots.txt': true, _headers: true, '.htaccess': true, _redirects: true }) &&
      JSON.stringify(flags(off)) ===
        JSON.stringify({ 'sitemap.xml': false, 'robots.txt': false, _headers: false, '.htaccess': false, _redirects: false }),
    JSON.stringify([flags(on), flags(off)]),
  );
  const kind = (code) => SERVICES.find(([re, , k]) => (k === 'tracker' || k === 'light') && re.test(code))?.[2];
  ok(
    'settings: analytics snippets are recognized',
    kind('<script async src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>') === 'tracker' &&
      kind('<script data-goatcounter="https://x.goatcounter.com/count" src="https://gc.zgo.at/count.js"></script>') === 'light' &&
      kind('<script>console.log(1)</script>') === undefined,
  );
}

// Toggle, Modal, Progress and Start hidden
{
  const X = await import(pathToFileURL(path.join(ROOT, 'lib/elements-extra.mjs')));
  ok(
    'toggle: targets are cleaned up (bare words become #ids, odd ones dropped)',
    X.toggleTargets('details, .extra  more').join('|') === '#details|.extra|#more' && X.toggleTargets('a[b], <x>, #ok').join('|') === '#ok',
  );
  const { setSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { stage } = await import(pathToFileURL(path.join(ROOT, 'build.mjs')));
  const { analyze } = await import(pathToFileURL(path.join(ROOT, 'lib/preflight.mjs')));
  const site = path.join(tmp, 'site-reveal');
  fs.cpSync(path.join(tpl, 'northlight'), site, { recursive: true });
  const pj = path.join(site, 'pages', 'index.json');
  const d = JSON.parse(fs.readFileSync(pj, 'utf8'));
  d.layout[0].children[0].children[0].children = [
    { id: 't1', type: 'toggle', props: { text: 'More', target: 'details, .nothere' } },
    { id: 't2', type: 'text', props: { content: 'Hidden bit', anchor: 'details', start_hidden: true } },
    {
      id: 'm1',
      type: 'modal',
      props: { trigger_text: 'Open box', modal_title: 'Hello' },
      children: [{ id: 'm1a', type: 'text', props: { content: 'Inside the box' } }],
    },
    { id: 'p1', type: 'progress', props: { label: 'Goal', value: '30', max: '60', show_value: true } },
  ];
  fs.writeFileSync(pj, JSON.stringify(d));
  let st;
  try {
    setSite(site, path.join(tmp, 're-out'));
    st = await stage({ quick: true });
    const html = fs.readFileSync(path.join(st.dist, 'index.html'), 'utf8');
    ok(
      'toggle: the button points at its targets',
      html.includes('uk-toggle="target: #details, .nothere; animation: uk-animation-fade"') && html.includes('aria-controls="details"'),
    );
    ok('start hidden: the element is written hidden', /<div hidden data-start-hidden[^>]*id="details"/.test(html));
    ok(
      'modal: a button opens a box that holds its children',
      html.includes('uk-toggle="target: #modal-m1"') &&
        /id="modal-m1"[^>]*uk-modal/.test(html) &&
        html.includes('Inside the box') &&
        html.includes('<h2 class="uk-modal-title">Hello</h2>'),
    );
    ok(
      'progress: value, maximum and percentage',
      html.includes('<progress class="uk-progress" value="30" max="60" aria-label="Goal">') && html.includes('<span>50%</span>'),
    );
    {
      const P = await import(pathToFileURL(path.join(ROOT, 'lib/preflight.mjs')).href);
      ok(
        'contrast: black on white is 21 : 1, and a faded color is read against what is behind it',
        Math.abs(P.contrastRatio('#000', '#fff') - 21) < 0.01 &&
          P.contrastRatio('rgba(0,0,0,.5)', '#fff') < 6 &&
          P.contrastRatio('#fff', 'rgba(0,0,0,.5)') === null,
      );
      const good = await P.themeContrast({
        theme: { '@global-primary-background': '#0b5cad', '@global-link-color': '#0b5cad', '@global-secondary-background': '#222222' },
      });
      ok(
        'contrast: a theme with a dark enough blue has no pair that is hard to read',
        good.length > 10 && good.every((c) => c.ratio >= 4.5),
        JSON.stringify(good.filter((c) => c.ratio < 4.5)),
      );
      const stock = await P.themeContrast({ theme: {} });
      ok(
        'contrast: UIkit’s stock blue with white text is reported (3.6 : 1)',
        stock.some((c) => c.name === 'Primary button text' && c.ratio < 4.5),
      );
      const bad = await P.themeContrast({ theme: { '@role-primary-text': '#cccccc', '@button-primary-background': '#dddddd' } });
      ok(
        'contrast: Preflight names a Primary button whose text is too faint',
        bad.some((c) => c.name === 'Primary button text' && c.ratio < 2),
      );
      const oc = (props) => ({
        settings: { theme: { '@global-primary-background': '#0b5cad' } },
        pages: [{ slug: 'about', layout: [{ type: 'column', props, children: [] }] }],
      });
      const faint = await P.overrideContrast(oc({ ov_on: true, ov: { text: '#cccccc', bg: '#dddddd' } }));
      ok(
        'contrast: an element with faint text on its own background is reported, with its page',
        faint.length === 1 && faint[0].ratio < 2 && faint[0].slug === 'about',
      );
      const linked = await P.overrideContrast(oc({ ov_on: true, ov: { text: '#ffffff', bg: '@global-primary-background' } }));
      ok('contrast: a linked site color is read as its real value', linked.length === 1 && linked[0].ratio > 4.5, JSON.stringify(linked));
      ok(
        'contrast: unticked overrides and pairs with a half left to the site are not checked',
        (await P.overrideContrast(oc({ ov: { text: '#ccc', bg: '#ddd' } }))).length === 0 &&
          (await P.overrideContrast(oc({ ov_on: true, ov: { text: '#ccc' } }))).length === 0,
      );
    }
    const r = await analyze({ ...st, siteDir: site, publish: { method: 'none' } });
    const item = r.groups.flatMap((g) => g.items).find((i) => i.id === 'toggle-targets');
    ok(
      'toggle: Preflight notices a target that isn’t on the page',
      !!item && item.detail?.includes('.nothere') && !item.detail.includes('#details'),
      JSON.stringify(item),
    );
  } catch (e) {
    ok('toggle: build', false, e.message);
  }
  if (st) fs.rmSync(st.dist, { recursive: true, force: true });
}

// History: a copy of what a save replaces, newest first, capped, with drafts kept apart
{
  const H = await import(pathToFileURL(path.join(ROOT, 'lib/history.mjs')));
  const site = path.join(tmp, 'site-history');
  fs.rmSync(site, { recursive: true, force: true });
  fs.mkdirSync(path.join(site, 'pages'), { recursive: true });
  const file = path.join(site, 'pages', 'about.json');
  const key = H.keyFor('page', 'about');
  const write = (doc) => fs.writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  ok(
    'history: keys are safe names, folders become __',
    key === 'page-about' && H.keyFor('page', 'a/b') === 'page-a__b' && H.keyFor('header') === 'header',
  );
  ok(
    'history: a key that could escape the folder is refused',
    (() => {
      try {
        H.keyFor('page', '../x');
        return false;
      } catch {
        return true;
      }
    })(),
  );
  write({ title: 'v1', layout: [{ id: 'a', type: 'text', children: [] }] });
  H.snapshot(site, key, file, 'you', JSON.stringify({ title: 'v2', layout: [] }, null, 2) + '\n');
  write({ title: 'v2', layout: [] });
  H.snapshot(site, key, file, 'claude', JSON.stringify({ title: 'v3', layout: [] }, null, 2) + '\n');
  H.snapshot(site, key, file, 'you', JSON.stringify({ title: 'v2', layout: [] }, null, 2) + '\n'); // saving what is already there keeps nothing
  const l = H.list(site, key);
  ok(
    'history: one version per real change, newest first, with who replaced it',
    l.length === 2 && l[0].title === 'v2' && l[0].by === 'claude' && l[1].title === 'v1' && l[1].by === 'you' && l[1].elements === 1,
    JSON.stringify(l),
  );
  ok('history: a version reads back whole', H.read(site, key, l[1].v).layout.length === 1);
  const burst = H.keyFor('page', 'burst');
  for (let i = 0; i < 6; i++) H.snapshot(site, burst, file, i % 2 ? 'claude' : 'you', null, `{"title":"${i}"}`);
  ok(
    'history: saves in the same instant are all kept, in order',
    H.list(site, burst)
      .map((v) => v.title)
      .join() === '5,4,3,2,1,0',
  );
  ok(
    'history: a made-up version name is refused',
    (() => {
      try {
        H.read(site, key, '../../settings.json');
        return false;
      } catch {
        return true;
      }
    })(),
  );
  for (let i = 0; i < H.KEEP + 5; i++) {
    write({ title: `n${i}`, layout: [] });
    H.snapshot(site, key, file, 'you', `different ${i}`);
    await new Promise((r) => setTimeout(r, 2));
  }
  ok('history: only the newest versions are kept', H.list(site, key).length === H.KEEP);
  H.rename(site, 'about', 'about-us');
  ok(
    'history: a renamed page keeps its history',
    H.list(site, H.keyFor('page', 'about-us')).length === H.KEEP && !H.list(site, key).length,
  );
  H.saveDraft(site, 'header', { layout: [{ id: 'z' }] });
  ok(
    'history: a draft is kept and can be cleared',
    H.readDraft(site, 'header')?.doc.layout[0].id === 'z' && (H.clearDraft(site, 'header'), H.readDraft(site, 'header') === null),
  );
  ok(
    'history: git is told to ignore history and drafts',
    /history\//.test(fs.readFileSync(path.join(site, '.kumi', '.gitignore'), 'utf8')),
  );
}

// Template packs: install from a .kumipack into the library, with a tab of their own, and refuse anything unsafe
{
  const P = await import(pathToFileURL(path.join(ROOT, 'lib/packs.mjs')));
  const { zipFolder } = await import(pathToFileURL(path.join(ROOT, 'lib/zip.mjs')));
  const mk = async (name, files) => {
    const dir = path.join(tmp, `pack-src-${name}`);
    fs.rmSync(dir, { recursive: true, force: true });
    for (const [f, data] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), typeof data === 'string' ? data : JSON.stringify(data));
    }
    const out = path.join(tmp, `${name}.kumipack`);
    await zipFolder(out, dir);
    return out;
  };
  const good = await mk('good', {
    'kumipack.json': { format: 1, name: 'Cafe set', author: 'A. Person', version: '1.0', tab: 'Cafe', license: 'CC0' },
    'templates/sites/cafe-one/template.json': { id: 'cafe-one', name: 'Cafe', description: 'A cafe' },
    'templates/sites/cafe-one/settings.json': { title: 'Cafe', headCode: '<script>x()</script>' },
    'templates/sites/cafe-one/pages/index.json': { title: 'Home', slug: 'index', layout: [] },
    'templates/pages/menu-page.json': { name: 'Menu', layout: [] },
    'elements/fancy.mjs': 'export default {}',
  });
  try {
    const info = await P.inspectPack(good);
    ok(
      'packs: a pack is read without unpacking it',
      info.name === 'Cafe set' && info.tab === 'Cafe' && info.templates.length === 2,
      JSON.stringify(info),
    );
    ok(
      'packs: code in a template is flagged, and add-ons are noted as not installed',
      info.notes.length === 2 && info.elements.length === 1,
      JSON.stringify(info.notes),
    );
    const r = await P.installPack(good);
    const mine = P.userTemplates();
    ok(
      "packs: installing puts templates in the library with the pack's tab",
      r.installed === 2 && mine.sites[0]?.id === 'cafe-one' && mine.sites[0].tab === 'Cafe' && mine.pages[0]?.tab === 'Cafe',
      JSON.stringify(mine.sites.map((s) => [s.id, s.tab])),
    );
    ok(
      'packs: tabs are listed, and an installed site template can be found to start a site from',
      P.tabsOf(mine.sites, mine.pages).join() === 'Cafe' && !!P.siteTemplateDir('cafe-one') && !!P.pageTemplate('menu-page'),
    );
    await P.installPack(good);
    ok('packs: installing again replaces rather than duplicates', P.userTemplates().sites.length === 1);
    P.removeTemplate('sites', 'cafe-one');
    P.removeTemplate('pages', 'menu-page');
    ok('packs: a template can be removed', P.userTemplates().sites.length === 0 && !P.siteTemplateDir('cafe-one'));
  } catch (e) {
    ok('packs: install', false, e.message);
  }
  const refuses = async (name, files, why) => {
    try {
      await P.installPack(await mk(name, files));
      ok(`packs: ${why}`, false, 'was accepted');
    } catch (e) {
      ok(`packs: ${why}`, true, e.message);
    }
  };
  await refuses('nomanifest', { 'templates/pages/a.json': { name: 'A' } }, 'a file without kumipack.json is refused');
  await refuses(
    'reserved',
    { 'kumipack.json': { name: 'x', tab: 'Kumi' }, 'templates/pages/a.json': { name: 'A' } },
    "a tab named like Kumi's own is refused",
  );
  await refuses(
    'builtin',
    { 'kumipack.json': { name: 'x' }, 'templates/sites/northlight/template.json': { name: 'Fake' } },
    'a template that reuses a built-in name is refused',
  );
  await refuses('empty', { 'kumipack.json': { name: 'x' } }, 'a pack with nothing to install is refused');
  ok(
    'packs: nothing was left half-installed after the refusals',
    P.userTemplates().sites.length === 0 && P.userTemplates().pages.length === 0,
  );
}

// On small screens: a different alignment below 960px
{
  const F = await import(pathToFileURL(path.join(ROOT, 'lib/fields.mjs')).href);
  ok('small screens: no fallback keeps the plain class', F.textAlignCls({ text_align: 'center' }) === 'uk-text-center');
  ok(
    'small screens: a fallback applies below 960px and the main alignment from there up',
    F.textAlignCls({ text_align: 'center', text_align_small: 'left' }) === 'uk-text-left uk-text-center@m',
  );
  ok('small screens: a fallback with no main alignment is ignored', F.textAlignCls({ text_align_small: 'left' }) === '');
  const c = F.common({ box_width: 'medium', box_align: 'center', box_align_small: 'left' }).cls;
  ok(
    'small screens: the element keeps left on small screens and centers from 960px',
    c.includes('uk-margin-auto@m') && !/uk-margin-auto(\s|$)/.test(c),
    c,
  );
}
// Style overrides: a few settings on one element, written as one shared scoped rule
{
  const O = await import(pathToFileURL(path.join(ROOT, 'editor/overrides.js')).href);
  const { renderPage, siteOverrideVars } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')).href);
  const { compileTheme } = await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')).href);
  const col = (props) => ({
    id: 'c1',
    type: 'column',
    props: { width_default: '1-1', ...props },
    children: [{ id: 'h1', type: 'headline', props: { title: 'Hi' }, children: [] }],
  });
  const page = (...cols) => ({
    settings: { title: 'S' },
    pages: [
      {
        slug: 'index',
        title: 'Home',
        layout: [{ id: 's', type: 'section', props: {}, children: [{ id: 'r', type: 'row', props: {}, children: cols }] }],
      },
    ],
    blocks: {},
    menus: {},
    header: { layout: [] },
    footer: { layout: [] },
  });
  const draw = (st) => renderPage(st, st.pages[0], {}).html;
  const ovs = { bg: '@global-primary-background', border_color: '#ff0000', border_width: '2px', nonsense: 'x', text: 'red;}body{x' };
  const on = page(col({ ov_on: true, ov: ovs }));
  const html = draw(on);
  const cls = /class="[^"]*\b(ko-[a-z0-9]+)\b/.exec(html)?.[1];
  ok('overrides: a ticked element gets one scoped class', !!cls && html.includes(`<style>`));
  const css = new RegExp(`\\.${cls}\\.${cls}\\.${cls}\\{[^}]*\\}`).exec(html)?.[0] || '';
  ok(
    'overrides: a site color becomes a custom property; colors and sizes are written as asked',
    css.includes('background-color:var(--kv-global-primary-background)') &&
      css.includes('border-color:#ff0000') &&
      css.includes('border-width:2px'),
    css,
  );
  ok('overrides: unknown keys and unsafe values are never written', !html.includes('nonsense') && !html.includes('body{x'));
  ok(
    'overrides: unticked writes nothing, and the values are kept',
    !/ko-/.test(draw(page(col({ ov_on: false, ov: ovs })))) && !/ko-/.test(draw(page(col({ ov: ovs })))),
  );
  const two = draw(page(col({ ov_on: true, ov: { bg: '#123456' } }), col({ ov_on: true, ov: { bg: '#123456' } })));
  ok('overrides: elements with the same overrides share one rule', (two.match(/\.ko-[a-z0-9]+\.ko-/g) || []).length === 1);
  ok(
    'overrides: only the rows an element has are used, and Look rows need a Look',
    O.activeOverrides('column', { ov_on: true, ov: { btn_bg: '#fff' } }).length === 0 &&
      O.activeOverrides('menu', { ov_on: true, ov: { look_on: '#fff' } }).length === 0 &&
      O.activeOverrides('menu', { ov_on: true, look: 'pill-soft', ov: { look_on: '#fff' } }).length === 1,
  );
  {
    const sized = O.overrideRules('list', { ov_on: true, ov: { font_size: '1.25rem', text: '#222', bad: 'x' } });
    ok(
      'overrides: lists, accordions, grids, tables, forms and breadcrumbs take overrides, with text size and padding',
      ['list', 'description_list', 'accordion', 'grid', 'table', 'form', 'breadcrumb'].every(
        (t) => O.ovKeys(t).includes('font_size') || O.ovKeys(t).includes('pad'),
      ) &&
        sized.some(([, c]) => c.includes('font-size:1.25rem')) &&
        O.overrideRules('column', { ov_on: true, ov: { pad: '20px' } })[0][1] === 'padding:20px;' &&
        O.overrideRules('column', { ov_on: true, ov: { pad: '3em;}x' } }).length === 0,
    );
  }
  ok(
    'overrides: text size and padding take exact lengths; a bare number is pixels and junk is dropped',
    O.sizeValue('18') === '18px' &&
      O.sizeValue(' 1.2REM ') === '1.2rem' &&
      O.sizeValue('120%') === '120%' &&
      O.sizeValue('-4px') === '' &&
      O.sizeValue('12px;color:red') === '' &&
      O.sizeValue('big') === '',
  );
  ok(
    'overrides: an element names the Settings fields an override replaces',
    O.OV_REPLACES.text.font_size === 'Text size' && O.OV_REPLACES.column.pad === 'Padding',
  );
  ok('overrides: the build finds the site colors in use', JSON.stringify(siteOverrideVars(on)) === '["@global-primary-background"]');
  const plain = await compileTheme({ theme: {} });
  const used = await compileTheme({ theme: {} }, ['@global-primary-background', '@global-background']);
  const flat = used.replace(/\s+/g, ' ');
  ok('overrides: nothing is added to the theme when no override links to a color', !/--kv-/.test(plain));
  const dim = /\.uk-light[^{]*\{[^}]*--kv-global-primary-background: /;
  ok(
    'overrides: a linked Primary color stays the picked color, in dark areas too',
    /:root \{ --kv-global-primary-background: #1e87f0;/.test(flat) && !dim.test(flat),
  );
  const own = await compileTheme({ theme: { '@role-primary-dark': '#abcdef' } }, ['@global-primary-background']);
  ok('overrides: a site with its own dark-area Primary uses it there', dim.test(own.replace(/\s+/g, ' ')));
}

// Looks: navigation designs that follow the site's settings, stored by name only
{
  const L = await import(pathToFileURL(path.join(ROOT, 'editor/looks.js')));
  const { renderPage, setSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { compileTheme } = await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')));
  ok(
    'looks: a Look class is only used when it exists and fits the style',
    L.lookClass('pill-soft', 'subnav-pill') === 'kl-pill-soft' &&
      L.lookClass('pill-soft', 'tab') === '' &&
      L.lookClass('gone', 'tab') === '',
  );
  ok(
    'looks: the class goes on the first list',
    L.withLook('<nav><ul class="uk-subnav uk-subnav-pill"><li>x</li></ul></nav>', 'pill-soft', 'subnav-pill').includes(
      'uk-subnav-pill kl-pill-soft"',
    ),
  );
  ok('looks: a missing Look leaves the markup alone', L.withLook('<ul class="uk-tab"></ul>', 'gone', 'tab') === '<ul class="uk-tab"></ul>');
  ok(
    'looks: every Look names a style the picker knows',
    L.LOOKS.every((l) => [...L.PLAIN.switcher, ...L.PLAIN.menu].some(([b]) => b === l.base) && /^[a-z0-9-]+$/.test(l.id)),
  );
  const site = path.join(tmp, 'site-looks');
  fs.cpSync(path.join(tpl, 'northlight'), site, { recursive: true });
  const pj = path.join(site, 'pages', 'index.json');
  const d = JSON.parse(fs.readFileSync(pj, 'utf8'));
  d.layout[0].children[0].children[0].children = [
    {
      id: 'w1',
      type: 'switcher',
      props: { style: 'subnav-pill', look: 'pill-soft' },
      children: [{ id: 'w1a', type: 'switcher_item', props: { title: 'A' }, children: [] }],
    },
    {
      id: 'w2',
      type: 'switcher',
      props: { style: 'tab', look: 'pill-soft' },
      children: [{ id: 'w2a', type: 'switcher_item', props: { title: 'B' }, children: [] }],
    },
    { id: 'm1', type: 'menu', props: { menu: 'main', style: 'subnav-pill', look: 'pill-outline' } },
  ];
  fs.writeFileSync(pj, JSON.stringify(d));
  try {
    setSite(site, path.join(tmp, 'looks-out'));
    const siteObj = (await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')))).loadSite();
    const html = renderPage(
      siteObj,
      siteObj.pages.find((p) => p.slug === 'index'),
      {},
    ).html;
    {
      const withRow = siteObj.pages.find((p) => p.slug === 'index');
      const col = (id, text) => ({
        id,
        type: 'column',
        props: { width_medium: '1-2' },
        children: [{ id: id + 't', type: 'text', props: { content: text } }],
      });
      const layout = JSON.parse(JSON.stringify(withRow.layout));
      layout[0].children[0].children[0].children = [
        {
          id: 'rw',
          type: 'switcher',
          props: {},
          children: [
            {
              id: 'rwa',
              type: 'switcher_item',
              props: { title: 'A' },
              children: [{ id: 'rwr', type: 'row', props: {}, children: [col('rwc1', 'left side'), col('rwc2', 'right side')] }],
            },
          ],
        },
      ];
      const out = renderPage(siteObj, { ...withRow, layout }, {}).html;
      const panel = out.slice(out.indexOf('<ul id="sw-rw"'), out.indexOf('right side'));
      ok(
        'switcher: Same height is off unless it is switched on',
        !out.includes('tm-sw-even') &&
          renderPage(
            siteObj,
            {
              ...withRow,
              layout: JSON.parse(
                JSON.stringify(layout).replace(
                  '"id":"rw","type":"switcher","props":{}',
                  '"id":"rw","type":"switcher","props":{"equal_height":true}',
                ),
              ),
            },
            {},
          ).html.includes('uk-switcher tm-sw-even'),
      );
      const withSpots = (on) => {
        const l = JSON.parse(JSON.stringify(layout));
        const sw = l[0].children[0].children[0].children[0];
        sw.props = { style: 'selector', nav_position: 'left', slots: on };
        sw.children = [
          { id: 'ab', type: 'switcher_above', props: {}, children: [{ id: 'abt', type: 'text', props: { content: 'words above' } }] },
          ...sw.children,
          { id: 'be', type: 'switcher_below', props: {}, children: [{ id: 'bet', type: 'text', props: { content: 'words below' } }] },
        ];
        return renderPage(siteObj, { ...withRow, layout: l }, {}).html;
      };
      const spots = withSpots(true);
      const at = (t) => spots.indexOf(t);
      ok(
        'switcher: content above and below sits around the buttons, and is not an item',
        at('words above') > -1 &&
          at('words above') < at('tm-nav-selector') &&
          at('words below') > at('tm-nav-selector') &&
          at('words below') < at('<ul id="sw-rw"') &&
          (spots.slice(at('<ul id="sw-rw"')).match(/<li tabindex="0">/g) || []).length === 1,
      );
      ok('switcher: the spots draw nothing when switched off', !withSpots(false).includes('words above'));
      ok(
        'switcher: a Row inside an item draws its columns, with no container of its own',
        panel.includes('uk-grid') && panel.includes('uk-width-1-2@m') && !panel.includes('uk-container'),
        panel,
      );
    }
    ok(
      'looks: a switcher and a menu carry their Look class',
      /uk-subnav-pill[^"]*kl-pill-soft/.test(html) && /uk-subnav-pill[^"]*kl-pill-outline/.test(html),
    );
    {
      const { EXTRA } = await import(pathToFileURL(path.join(ROOT, 'lib/elements-extra.mjs')).href);
      const item = (t) => ({ title: t, _node: null });
      const ctx = { editor: false, items: () => [item('A'), item('B')], itemChildren: () => 'x' };
      const out = EXTRA.switcher.render({ style: 'subnav-pill', look: 'pill-switch', nav_position: 'bottom' }, ctx, { id: 'n1' });
      ok(
        'looks: the Pill switch Look is offered for switchers',
        L.looksFor('switcher').some((l) => l.id === 'pill-switch'),
      );
      ok(
        'switcher: with the navigation at the bottom the panels come first',
        out.indexOf('uk-switcher') < out.indexOf('uk-subnav') && /kl-pill-switch/.test(out),
      );
    }
    {
      const { EXTRA } = await import(pathToFileURL(path.join(ROOT, 'lib/elements-extra.mjs')).href);
      const mctx = { editor: false, children: () => '<p>in</p>', items: () => [] };
      const m = EXTRA.modal.render(
        { trigger_text: 'Go', trigger_style: 'pill-plus', size: 'large', look: 'panel-dark', close: true, close_size: 'large' },
        mctx,
        { id: 'm1' },
      );
      ok('modal: the opener can be a pill with a round plus', /class="tm-pill-plus"/.test(m) && /tm-pill-plus-icon/.test(m));
      ok(
        'modal: a rounded panel has no padding, and a large box is 900px',
        /tm-modal-panel tm-modal-dark uk-light/.test(m) && /tm-modal-large/.test(m) && /uk-modal-body tm-modal-flush/.test(m),
      );
      ok(
        'modal: the close button is pinned (sticky) and can be large',
        /tm-modal-pin/.test(m) && /uk-modal-close tm-modal-x tm-modal-x-large/.test(m),
      );
      ok('modal: no close button when it is switched off', !/tm-modal-x/.test(EXTRA.modal.render({ close: false }, mctx, { id: 'm2' })));
      const c = (await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href)).ELEMENTS.column;
      const col = c.render({ style: 'card-default', corner: 'xlarge' }, { children: () => 'x', editor: false }, { id: 'c1', children: [] });
      ok(
        'corner radius: a column, panel or image takes its own corner class',
        /tm-corner-xlarge/.test(col) &&
          !/tm-corner-/.test(
            c.render({ corner: 'bogus', style: 'card-default' }, { children: () => 'x', editor: false }, { id: 'c2', children: [] }),
          ),
      );
    }
    {
      const hs = (await import(pathToFileURL(path.join(ROOT, 'lib/elements-extra.mjs')).href)).EXTRA.hotspots;
      const items = [
        { x: '25', y: '30', label: 'Note', kind: 'text', title: 'Hi', content: 'Short.' },
        { x: '80', y: '20', label: 'Close up', kind: 'image', image: 'media/a.png', circle: true, img_width: 200 },
      ].map((p, n) => ({ ...p, _node: { id: `h${n}` } }));
      const ctx = { editor: false, url: (u) => u, items: () => items };
      const html = hs.render({ image: 'media/p.png', open: 'hover', popup_style: 'dark', popup_width: '480' }, ctx, { id: 'n1' });
      ok(
        'hotspots: each item is a labelled marker at its saved position',
        /aria-label="Note"/.test(html) && /left:25%;top:30%/.test(html) && /left:80%;top:20%/.test(html),
      );
      ok(
        'hotspots: a text pop-up and a circular picture pop-up',
        /tm-hs-dark/.test(html) && /tm-hs-img tm-hs-circle/.test(html) && /--hs-w:200px/.test(html),
      );
      ok(
        'hotspots: hover opens on hover and click, and the width limit is on the pop-up itself',
        /mode: hover, click/.test(html) && /style="--hs-max:480px"/.test(html),
      );
      ok('hotspots: without a picture it asks for one', /Choose a picture/.test(hs.render({}, { ...ctx, items: () => [] }, { id: 'n2' })));
      const bordered = hs.render({ image: 'media/p.png', popup_border: true }, ctx, { id: 'n4' });
      ok(
        'hotspots: the border is opt-in and only on text pop-ups',
        /tm-hs-light tm-hs-bordered/.test(bordered) &&
          !/tm-hs-img tm-hs-circle tm-hs-bordered/.test(bordered) &&
          !/tm-hs-bordered/.test(html),
      );
      const css = await (await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')).href)).compileTheme({ theme: {} });
      ok(
        'hotspots: border colors and thickness come from the theme',
        /\.tm-hs-bordered\.tm-hs-dark \{[^}]*inset 0 0 0 1px #4a4a50/.test(css),
      );
      const sec = hs.render({ image: 'media/p.png', marker_color: 'secondary', marker_size: 'xsmall' }, ctx, { id: 'n5' });
      ok('hotspots: Secondary marker color and X-Small size', /tm-hsm-secondary/.test(sec) && /--hs-dot:20px/.test(sec));
      const edit = hs.render({ image: 'media/p.png' }, { ...ctx, editor: true }, { id: 'n3' });
      ok('hotspots: in the editor a marker carries its item id so it can be dragged', /data-pb-item="h0"/.test(edit));
    }
    {
      const { migrateDoc } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')).href);
      const c = (await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href)).ELEMENTS.column;
      const r = (p) => c.render(p, { children: () => 'x', editor: false }, { id: 'h1', children: [] });
      ok(
        'hide on: each ticked screen adds its hide class',
        /tm-hide-phone/.test(r({ hide_on: ['phone', 'desktop'] })) && /tm-hide-desktop/.test(r({ hide_on: ['phone', 'desktop'] })),
      );
      ok('hide on: nothing ticked adds nothing', !/tm-hide-/.test(r({ hide_on: [] })));
      const doc = migrateDoc({ layout: [{ type: 'column', props: { visibility: 'uk-visible@m' }, children: [] }] });
      ok(
        'hide on: the older Visibility choice becomes ticked screens',
        JSON.stringify(doc.layout[0].props.hide_on) === '["phone","tablet_portrait"]' && doc.layout[0].props.visibility === undefined,
      );
      const css = (await compileTheme({ theme: {} })).replace(/\s+/g, ' ');
      ok(
        'hide on: the site CSS has a rule for each screen size',
        /\.tm-hide-phone \{ @media|\.tm-hide-phone/.test(css) && /tm-hide-tablet-landscape/.test(css) && /tm-hide-desktop/.test(css),
      );
    }
    {
      const plain = await compileTheme({ theme: {} });
      const tuned = await compileTheme({ theme: { '@button-primary-background': '#ff0000', '@role-primary-dark': '#00ff00' } });
      const active = (css, pre) =>
        new RegExp(
          `${pre}\\.kl-pill-soft\\.kl-pill-soft\\.kl-pill-soft > \\.uk-active > a[^{]*\\{ background: var\\(--kl-on, ([^)]+)\\);`,
        ).exec(css.replace(/\s+/g, ' '))?.[1];
      ok('looks: with nothing changed, a Look follows the site’s primary button color', active(plain, '') === '#1e87f0');
      ok(
        'looks: the Primary role colors flow into a Look on light areas, and the dark role on dark areas',
        active(tuned, '') === '#ff0000' && /var\(--kl-dark-on, #00ff00\)/.test(tuned),
      );
    }
    {
      const flat = (c) => c.replace(/\s+/g, ' ');
      const tuned = flat(await compileTheme({ theme: { '@role-primary-text': '#123456', '@role-primary-dark': '#00aa55' } }));
      const rule = (sel) => new RegExp(`${sel.replace(/[.]/g, '\\.')} \\{[^}]*\\}`).exec(tuned)?.[0] || '';
      ok(
        'color roles: badges, labels and pill subnavs take the Primary role text',
        /color: #123456/.test(rule('.uk-badge')) && /color: #123456/.test(rule('.uk-label')),
      );
      ok(
        'color roles: dark-area badges and labels take the dark Primary role',
        /#00aa55/.test(tuned.slice(tuned.indexOf('.uk-light .uk-badge'))),
      );
    }
    {
      const L2 = await import(pathToFileURL(path.join(ROOT, 'editor/looks.js')).href);
      const flat = (c) => c.replace(/\s+/g, ' ');
      const sec = flat(await compileTheme({ theme: { '@global-secondary-background': '#123456' } }));
      ok(
        'color roles: a Look in the Secondary role fills with the Secondary color, Primary stays as it was',
        /\.kl-r-secondary\.kl-r-secondary\.kl-r-secondary \{ --kl-on: #123456;/.test(sec) &&
          /\.kl-pill-soft\.kl-pill-soft\.kl-pill-soft > \.uk-active > a[^{]*\{ background: var\(--kl-on, #1e87f0\);/.test(sec),
      );
      ok(
        'color roles: the role is kept with the Look and only added to the class for a known role',
        L2.lookClass('pill-soft@secondary', 'subnav-pill') === 'kl-pill-soft kl-r-secondary' &&
          L2.lookClass('pill-soft@primary', 'subnav-pill') === 'kl-pill-soft' &&
          L2.lookClass('pill-soft@bogus', 'subnav-pill') === 'kl-pill-soft' &&
          L2.lookValue('pill-soft', 'muted') === 'pill-soft@muted' &&
          L2.lookValue('pill-soft', 'primary') === 'pill-soft' &&
          L2.lookById('pill-soft@muted')?.id === 'pill-soft',
      );
      const dk = flat(
        await compileTheme({
          theme: { '@role-primary-dark': '#ff00aa', '@role-secondary-dark': '#00aa55', '@role-secondary-dark-text': '#020202' },
        }),
      );
      ok(
        'color roles: the dark colors of a role reach dark buttons and the Look’s dark areas',
        /\.uk-light \.uk-button-primary[^{]*\{[^}]*background-color: #ff00aa/.test(dk) &&
          /\.uk-light \.uk-button-secondary[^{]*\{[^}]*background-color: #00aa55/.test(dk) &&
          /--kl-dark-on: #00aa55; --kl-dark-on-text: #020202/.test(dk) &&
          /var\(--kl-dark-on, #ff00aa\)/.test(dk),
      );
      const dflt = flat(await compileTheme({ theme: {} }));
      ok(
        'color roles: with no dark role set, dark Looks keep their white fill and near-black text',
        /var\(--kl-dark-on, #fff\)/.test(dflt) && /var\(--kl-dark-on-text, #1a1a1a\)/.test(dflt),
      );
      const base = flat(await compileTheme({ theme: {} }));
      const tune = flat(await compileTheme({ theme: { '@role-primary-hover': '#abcdef', '@role-primary-text': '#010203' } }));
      ok(
        'color roles: a role’s hover and text colors reach the buttons, and unset they are UIkit’s own',
        /\.uk-button-primary:hover[^{]*\{[^}]*#abcdef/.test(tune) &&
          /\.uk-button-primary \{[^}]*color: #010203/.test(tune) &&
          !/#abcdef/.test(base),
      );
    }
    ok('looks: a Look that does not fit the style is ignored', !/uk-tab[^"]*kl-pill-soft/.test(html));
    const css = await compileTheme(siteObj.settings);
    ok(
      'looks: the theme CSS holds each Look, for light and dark areas',
      /\.kl-pill-soft\.kl-pill-soft\.kl-pill-soft > \* > a/.test(css) &&
        /\.uk-light \.kl-pill-soft\.kl-pill-soft/.test(css) &&
        /\.kl-pill-switch\.kl-pill-switch\.kl-pill-switch/.test(css),
    );
    ok(
      'looks: the picker covers the switcher, menu, filter bar and Subnav',
      ['switcher', 'menu', 'subnav'].every((t) => L.pickerFor(t, 'style')) &&
        L.pickerFor('grid', 'filter_style').group === 'filter' &&
        !L.pickerFor('text', 'style'),
    );
    ok(
      'looks: the Subnav element maps its own values to base styles',
      L.pickerFor('subnav', 'style').toBase('pill') === 'subnav-pill' &&
        L.pickerFor('subnav', 'style').fromBase('subnav') === '' &&
        L.pickerFor('subnav', 'style').fromBase('subnav-divider') === 'divider',
    );
    ok("looks: a plain pill follows the site's corner setting", /\.uk-subnav-pill > \* > :first-child\s*\{\s*border-radius:/.test(css));
  } catch (e) {
    ok('looks: render', false, e.message);
  }
}

// Tags: the site's tag list, the {{tags}} token, and renaming or deleting a tag everywhere
{
  const T = await import(pathToFileURL(path.join(ROOT, 'editor/tags.js')).href);
  const { renderPage } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { tagUsage, tagsWithUsed, rewriteTag, writeTags, readTags } = await import(pathToFileURL(path.join(ROOT, 'lib/tagsite.mjs')).href);
  const { compileTheme } = await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')).href);
  try {
    const lum = (hex) => {
      const c = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    ok(
      'tags: every palette color is readable (4.5 : 1)',
      T.TAG_COLORS.every((c) => ratio(c.bg, c.fg) >= 4.5),
    );
    ok(
      'tags: "Print, web ,Print" is two tags and the first spelling wins',
      T.parseTags('Print, web ,Print').length === 2 && T.parseTags('Print, web ,Print')[0].label === 'Print',
    );
    const reg = T.normalizeTags({
      tags: { x: { name: 'Print', color: 'blue' }, y: { name: '', color: 'red' }, z: { name: 'Odd', color: 'nope' } },
    });
    ok(
      'tags: a damaged list is repaired',
      reg.tags.print?.color === 'blue' && reg.tags.odd?.color === 'gray' && !reg.tags.y && reg.options.look === 'colored',
    );

    const page = (props, tags, ctxOpts = {}, item = {}) => {
      const site = {
        settings: {},
        pages: [],
        blocks: {},
        tags: T.normalizeTags(tags),
        header: { layout: [] },
        footer: { layout: [] },
      };
      const doc = {
        title: 'T',
        slug: 'index',
        layout: [
          {
            id: 's1',
            type: 'section',
            props: {},
            children: [
              {
                id: 'r1',
                type: 'row',
                props: {},
                children: [
                  {
                    id: 'c1',
                    type: 'column',
                    props: {},
                    children: [
                      {
                        id: 'g1',
                        type: 'grid',
                        props,
                        children: [
                          {
                            id: 'i1',
                            type: 'grid_item',
                            props: { title: 'A', meta: 'Tags: {{tags}}', tags: 'Print, Web', ...item },
                            children: [],
                          },
                          { id: 'i2', type: 'grid_item', props: { title: 'B', meta: '{{tags}}' }, children: [] },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      };
      return renderPage(site, doc, ctxOpts).html;
    };
    const listed = { tags: { print: { name: 'Print', color: 'blue' } } };
    const colored = page({}, listed);
    ok(
      'tags: {{tags}} in the meta line draws colored pills, from the list',
      /<span class="kt kt-blue">Print<\/span> <span class="kt kt-gray">Web<\/span>/.test(colored),
      colored.match(/uk-text-meta[^<]*<[^>]*>[^<]*/g)?.join(' | '),
    );
    ok('tags: an item without tags shows nothing and raises no warning', !/Unknown token/.test(page({}, listed)));
    const plain = page({}, { ...listed, options: { look: 'plain', sep: ' / ' } });
    ok('tags: plain text uses the separator', />Tags: Print \/ Web</.test(plain));
    const one = page({}, { ...listed, options: { look: 'one', color: 'teal' } });
    ok('tags: one color uses it for every tag', (one.match(/kt kt-teal/g) || []).length === 2);
    const inAttr = page({}, listed, {}, { alt: 'Shot {{tags}}', image: 'media/a.jpg' });
    ok(
      'tags: inside an attribute the token is plain words, never markup',
      /alt="Shot Print, Web"/.test(inAttr) && !/alt="[^"]*kt/.test(inAttr),
    );
    ok('tags: the site CSS holds the pill colors', /\.kt-blue/.test(T.tagsLess()));
    const ed = page({}, listed, { editor: true });
    ok(
      'tags: in the editor each grid item says which item it is, so a click selects it',
      /data-pb-item="i1"/.test(ed) && /data-pb-item="i2"/.test(ed),
    );
    ok('tags: the built page has no editor marks', !/data-pb-item/.test(page({}, listed)));
    const filt = page({ filter: true }, { tags: { print: { name: 'PRINT', color: 'blue' } } });
    ok('tags: the filter bar uses the list’s spelling', /<a href="#">PRINT<\/a>/.test(filt) && /data-tag="print web"/.test(filt));

    // the files
    const dir = path.join(tmp, 'tags-site');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, 'pages'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'partials'), { recursive: true });
    const doc = (tags2) => ({
      slug: 'a',
      title: 'A',
      layout: [
        {
          id: 'g',
          type: 'grid',
          props: {},
          children: [
            { id: 'i1', type: 'grid_item', props: { tags: 'Print, Web' } },
            { id: 'i2', type: 'grid_item', props: { tags: tags2 } },
          ],
        },
      ],
    });
    fs.writeFileSync(path.join(dir, 'pages/a.json'), JSON.stringify(doc('web, Video')));
    fs.writeFileSync(path.join(dir, 'pages/b.json'), JSON.stringify({ ...doc('Print'), slug: 'b' }));
    fs.writeFileSync(
      path.join(dir, 'partials/footer.json'),
      JSON.stringify({ layout: [{ id: 'f', type: 'grid_item', props: { tags: 'Web' } }] }),
    );
    writeTags(dir, { tags: { print: { name: 'Print', color: 'red' }, web: { name: 'Web', color: 'green' } } });
    const use = tagUsage(dir);
    ok('tags: usage counts items across pages and the footer', use.web === 4 && use.print === 3 && use.video === 1, JSON.stringify(use));
    const r = rewriteTag(dir, 'web', 'Website');
    const a = JSON.parse(fs.readFileSync(path.join(dir, 'pages/a.json'), 'utf8'));
    ok(
      'tags: renaming changes every item and keeps the color',
      r.items === 4 &&
        a.layout[0].children[0].props.tags === 'Print, Website' &&
        r.tags.tags.website?.color === 'green' &&
        !r.tags.tags.web,
      JSON.stringify(r),
    );
    const d = rewriteTag(dir, 'print', null);
    const b = JSON.parse(fs.readFileSync(path.join(dir, 'pages/b.json'), 'utf8'));
    ok(
      'tags: deleting removes it from every item, and an item left with none loses the field',
      d.items === 3 &&
        a.layout[0].children[0].props.tags !== undefined &&
        !('tags' in b.layout[0].children[1].props) &&
        !readTags(dir).tags.print,
      JSON.stringify(b.layout[0].children[1].props),
    );
    const withUsed = tagsWithUsed(dir);
    ok(
      'tags: tags written only on items still show in the list, gray',
      withUsed.tags.video?.color === 'gray' && withUsed.tags.website?.color === 'green',
    );
    const merged = rewriteTag(dir, 'video', 'Website');
    const a2 = JSON.parse(fs.readFileSync(path.join(dir, 'pages/a.json'), 'utf8'));
    ok(
      'tags: renaming into a name an item already has does not repeat it',
      merged.items === 1 && a2.layout[0].children[1].props.tags === 'Website',
    );
    const css = await compileTheme({ title: 'x', theme: {} });
    ok('tags: the compiled theme includes the pills', /\.kt-purple/.test(css.css || css));
  } catch (e) {
    ok('tags: render', false, e.stack);
  }
}

// Generated share cards
{
  const { generatedCard, headTags } = await import(pathToFileURL(path.join(ROOT, 'lib/seo.mjs')).href);
  const C = await import(pathToFileURL(path.join(ROOT, 'lib/sharecard.mjs')).href);
  const sharp = (await import('sharp')).default;
  try {
    const mk = (settings, pages = []) => ({
      settings: { title: 'Acme', siteUrl: 'https://acme.test', shareCardOn: true, ...settings },
      pages,
    });
    const home = { slug: 'index', title: 'Home' };
    const inner = { slug: 'about/our team', title: 'About' };
    ok('share card: off by default', generatedCard(mk({ shareCardOn: false }), home) === '');
    ok(
      'share card: the home page and others get a named file',
      generatedCard(mk({}), home) === 'share/home.png' && generatedCard(mk({}), inner) === 'share/about-our-team.png',
    );
    ok('share card: a page’s own image wins', generatedCard(mk({}), { ...home, shareImage: 'media/a.jpg' }) === '');
    ok('share card: the site-wide image wins', generatedCard(mk({ shareImage: 'media/s.jpg' }), home) === '');
    ok(
      'share card: hidden pages get none',
      generatedCard(mk({}), { ...inner, noindex: true }) === '' && generatedCard(mk({}), { slug: '404', title: 'x' }) === '',
    );
    const tags = headTags(mk({}), inner, 'About');
    ok(
      'share card: og:image points at the built card',
      /og:image" content="https:\/\/acme\.test\/share\/about-our-team\.png"/.test(tags) && /summary_large_image/.test(tags),
    );
    ok(
      'share card: a chosen image is used instead',
      /og:image" content="https:\/\/acme\.test\/media\/a\.jpg"/.test(headTags(mk({}), { ...inner, shareImage: 'media/a.jpg' }, 'About')),
    );

    ok(
      'share card: text color follows the background',
      C.cardColors({ shareCardBg: '#102030' }).fg === '#ffffff' && C.cardColors({ shareCardBg: '#f5f5dc' }).fg === '#111111',
    );
    ok(
      'share card: the background defaults to the theme primary color',
      C.cardColors({ theme: { '@global-primary-background': '#c23d17' } }).bg === '#c23d17',
    );
    const site = mk({ logo: 'media/logo.svg', variables: { tagline: 'We make things' } });
    const dir = path.join(ROOT, 'templates/sites/northlight');
    for (const lay of ['left', 'center', 'band']) {
      const buf = await C.renderCard(dir, site, inner, { layout: lay });
      const m = await sharp(buf).metadata();
      ok(`share card: the ${lay} layout is 1200 × 630`, m.width === 1200 && m.height === 630, `${m.width}x${m.height}`);
    }
    const long = await C.renderCard(dir, site, { slug: 'x', title: 'A very long title '.repeat(20) }, { layout: 'left' });
    ok('share card: a very long title still fits the card', (await sharp(long).metadata()).height === 630);
    const nologo = await C.renderCard(dir, mk({ logo: 'media/missing.png' }), home);
    ok('share card: a missing logo is just left out', (await sharp(nologo).metadata()).width === 1200);

    const dist = path.join(tmp, 'card-dist');
    fs.rmSync(dist, { recursive: true, force: true });
    fs.mkdirSync(dist, { recursive: true });
    const w = [];
    const n = await C.generateShareCards(
      dir,
      mk({ logo: 'media/logo.svg' }, [home, inner, { slug: 'p', title: 'P', shareImage: 'media/a.jpg' }]),
      dist,
      w,
    );
    ok(
      'share card: the build writes one card per page that needs one',
      n === 2 &&
        fs.existsSync(path.join(dist, 'share/home.png')) &&
        fs.existsSync(path.join(dist, 'share/about-our-team.png')) &&
        !fs.existsSync(path.join(dist, 'share/p.png')),
    );
    const w2 = [];
    const none = await C.generateShareCards(dir, mk({ siteUrl: '' }, [home]), dist, w2);
    ok('share card: without a site address nothing is made and the build says why', none === 0 && w2.some((x) => /site address/.test(x)));
  } catch (e) {
    ok('share card: render', false, e.stack);
  }
}

// Header and footer: a Section inside them can't be a second banner or footer, and the header opens on its own
{
  const { renderPage } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const site = {
    settings: {},
    pages: [],
    blocks: {},
    header: { layout: [{ id: 's1', type: 'section', props: { html_element: 'header' }, children: [] }] },
    footer: { layout: [{ id: 's2', type: 'section', props: { html_element: 'footer' }, children: [] }] },
  };
  try {
    const live = renderPage(site, { title: 'Home', slug: 'index', layout: [] }, {}).html;
    ok(
      'header: a Section set to "header" inside the site header is built as a plain div',
      (live.match(/<header\b/g) || []).length === 1 && (live.match(/<footer\b/g) || []).length === 1,
      live.match(/<(header|footer)\b/g)?.join(),
    );
    const inHeader = renderPage(site, { title: 'Header', slug: '__header', layout: [] }, { editor: true }).html;
    ok(
      'header: opened for editing, the preview shows only the header',
      /<header\b/.test(inHeader) && !/<footer\b/.test(inHeader) && !/<main\b/.test(inHeader),
    );
    const inFooter = renderPage(site, { title: 'Footer', slug: '__footer', layout: [] }, { editor: true }).html;
    ok(
      'footer: opened for editing, the preview shows only the footer',
      /<footer\b/.test(inFooter) && !/<header\b/.test(inFooter) && !/<main\b/.test(inFooter),
    );
  } catch (e) {
    ok('header: render', false, e.message);
  }
}

// Build: an image with no Width and Height gets the shape of the file it ships; one with a size set is left alone
{
  const { processImages } = await import(pathToFileURL(path.join(ROOT, 'lib/images.mjs')));
  const sharp = (await import('sharp')).default;
  const dist = path.join(tmp, 'img-size-dist');
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(path.join(dist, 'media'), { recursive: true });
  await sharp({ create: { width: 600, height: 300, channels: 3, background: '#336699' } })
    .png()
    .toFile(path.join(dist, 'media', 'a.png'));
  fs.writeFileSync(
    path.join(dist, 'index.html'),
    '<img src="media/a.png" alt="a"><img src="media/a.png" alt="b" width="300" height="150"><img src="media/a.png" alt="c" width="300">',
  );
  await processImages(dist, null, { imgCompress: true }, []);
  const out = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const tags = out.match(/<img\b[^>]*>/g);
  ok(
    'images: with no size set, the built image gets the width and height of the file it ships',
    /width="600"/.test(tags[0]) && /height="300"/.test(tags[0]),
    tags[0],
  );
  ok('images: a size you set is kept as it is', /width="300"/.test(tags[1]) && /height="150"/.test(tags[1]), tags[1]);
  ok('images: with only a Width set, no Height is invented', /width="300"/.test(tags[2]) && !/height=/.test(tags[2]), tags[2]);
}

// Preflight: an image whose Width and Height make a different shape than the picture is trimmed, so say so
{
  const { setSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { stage } = await import(pathToFileURL(path.join(ROOT, 'build.mjs')));
  const { analyze } = await import(pathToFileURL(path.join(ROOT, 'lib/preflight.mjs')));
  const sharp = (await import('sharp')).default;
  const site = path.join(tmp, 'site-shape');
  fs.cpSync(path.join(tpl, 'northlight'), site, { recursive: true });
  await sharp({ create: { width: 400, height: 200, channels: 3, background: '#336699' } })
    .png()
    .toFile(path.join(site, 'media', 'wide.png'));
  const pj = path.join(site, 'pages', 'index.json');
  const d = JSON.parse(fs.readFileSync(pj, 'utf8'));
  d.layout[0].children[0].children[0].children = [
    { id: 'i1', type: 'image', props: { src: 'media/wide.png', alt: 'a', width: 200, height: 127 } },
  ];
  fs.writeFileSync(pj, JSON.stringify(d));
  let st;
  try {
    setSite(site, path.join(tmp, 'shape-out'));
    st = await stage({ quick: true });
    let r = await analyze({ ...st, siteDir: site, publish: { method: 'none' } });
    let item = r.groups.flatMap((g) => g.items).find((i) => i.id === 'img-shape');
    ok(
      'preflight: a picture trimmed by a Width and Height of another shape is flagged',
      !!item && item.detail.includes('wide.png'),
      JSON.stringify(item),
    );
    d.layout[0].children[0].children[0].children[0].props.height = 100;
    fs.writeFileSync(pj, JSON.stringify(d));
    fs.rmSync(st.dist, { recursive: true, force: true });
    setSite(site, path.join(tmp, 'shape-out'));
    st = await stage({ quick: true });
    r = await analyze({ ...st, siteDir: site, publish: { method: 'none' } });
    item = r.groups.flatMap((g) => g.items).find((i) => i.id === 'img-shape');
    ok('preflight: a Width and Height that match the picture are not flagged', !item, JSON.stringify(item));
  } catch (e) {
    ok('preflight: image shape', false, e.message);
  }
  if (st) fs.rmSync(st.dist, { recursive: true, force: true });
}

// Site settings window: old tab names still land in the right section, and every section draws from a bare settings object
{
  const SS = await import(pathToFileURL(path.join(ROOT, 'editor/settings-sections.js')));
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  ok(
    'settings window: old tab names map to the new sections',
    SS.sectionId('site') === 'general' &&
      SS.sectionId('seo') === 'search' &&
      SS.sectionId('scripts') === 'code' &&
      SS.sectionId('vars') === 'tokens' &&
      SS.sectionId('publishing') === 'publishing' &&
      SS.sectionId('nonsense') === 'general',
  );
  const drawn = SS.sectionIds()
    .filter((id) => !['publishing', 'data'].includes(id))
    .map((id) => [
      id,
      SS.renderSection(id, {
        s: { title: 'T', lang: 'en', fonts: [], snippets: [], variables: {} },
        S: { pages: [{ slug: 'index', title: 'Home' }] },
        h: esc,
        mediaHtml: '<i></i>',
      }),
    ]);
  ok(
    'settings window: every section draws with a bare settings object',
    drawn.every(([, html]) => html.length > 200),
    drawn.find(([, x]) => x.length <= 200)?.[0],
  );
  // every saved setting the old window edited is still editable somewhere
  const all = drawn.map(([, x]) => x).join('\n');
  const keys = [
    'title',
    'lang',
    'mode',
    'linkUnderline',
    'spellIgnore',
    'logo',
    'favicon',
    'faviconBg',
    'faviconPad',
    'themeColor',
    'smoothScroll',
    'siteUrl',
    'urlStyle',
    'prettyUrls',
    'redirects',
    'localRun',
    'homeFile',
    'shareImage',
    'noindexSite',
    'seoFiles',
    'securityHeaders',
    'htaccess',
    'ldType',
    'ldName',
    'ldPhone',
    'ldEmail',
    'ldAddress',
    'ldSameAs',
    'optimize',
    'inlineCss',
    'speedFixes',
    'purgeCss',
    'trimUikit',
    'imgCompress',
    'imgQuality',
    'imgWebp',
    'imgRetina',
    'imgMaxWidth',
    'freeImages',
    'creditStyle',
    'pruneMedia',
    'externalOk',
  ];
  const lost = keys.filter((k) => !new RegExp(`data-(s|sc)="${k}"`).test(all));
  ok('settings window: no setting was lost in the move', lost.length === 0, lost.join(', '));
}

// global blocks
{
  const B = await import(pathToFileURL(path.join(ROOT, 'lib/blocks.mjs')));
  const { setSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { stage } = await import(pathToFileURL(path.join(ROOT, 'build.mjs')));
  const { analyze } = await import(pathToFileURL(path.join(ROOT, 'lib/preflight.mjs')));
  const site = path.join(tmp, 'site-blocks');
  fs.cpSync(path.join(tpl, 'northlight'), site, { recursive: true });
  ok('blocks: names become safe ids', B.blockSlug('Side bar!  Ünï') === 'side-bar-uni' && B.BLOCK_ID.test('side-bar'));
  B.writeBlock(site, { id: 'side', name: 'Sidebar', layout: [{ id: 'b1', type: 'text', props: { content: 'Same everywhere' } }] });
  B.writeBlock(site, {
    id: 'narrow',
    name: 'Narrow',
    layout: [
      {
        id: 'ns',
        type: 'section',
        props: {},
        children: [{ id: 'nr', type: 'row', props: { width: 'small' }, children: [{ id: 'nc', type: 'column', props: {}, children: [] }] }],
      },
    ],
  });
  B.writeBlock(site, { id: 'outer', name: 'Outer', layout: [{ id: 'g0', type: 'global', props: { block: 'side' } }] });
  B.writeBlock(site, { id: 'idle', name: 'Idle', layout: [] });
  const blocks = B.loadBlocks(site);
  ok(
    'blocks: a block cannot hold itself or loop through another',
    B.loopsIn(blocks, 'side', [{ type: 'global', props: { block: 'side' } }]).length === 1 &&
      B.loopsIn(blocks, 'side', [{ type: 'global', props: { block: 'outer' } }]).length === 1 &&
      B.loopsIn(blocks, 'outer', [{ type: 'global', props: { block: 'side' } }]).length === 0,
  );
  for (const f of ['index', 'about']) {
    const pj = path.join(site, 'pages', `${f}.json`);
    if (!fs.existsSync(pj)) continue;
    const d = JSON.parse(fs.readFileSync(pj, 'utf8'));
    d.layout[0].children[0].children[0].children = [
      { id: `ga-${f}`, type: 'global', props: { block: 'outer' } },
      { id: `gm-${f}`, type: 'global', props: { block: 'gone' } },
    ];
    fs.writeFileSync(pj, JSON.stringify(d));
  }
  try {
    setSite(site, path.join(tmp, 'bl-out'));
    const st = await stage({ quick: true });
    const html = fs.readFileSync(path.join(st.dist, 'index.html'), 'utf8');
    ok(
      'blocks: the block is written into the page (also when one block holds another)',
      html.includes('data-global="outer"') && html.includes('data-global="side"') && html.includes('Same everywhere'),
    );
    {
      const { renderPage, loadSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
      const L = loadSite();
      const pg = {
        ...L.pages[0],
        layout: [
          {
            id: 's',
            type: 'section',
            props: {},
            children: [
              {
                id: 'r',
                type: 'row',
                props: {},
                children: [{ id: 'c', type: 'column', props: {}, children: [{ id: 'g', type: 'global', props: { block: 'narrow' } }] }],
              },
            ],
          },
        ],
      };
      const out = renderPage(L, pg);
      ok(
        'blocks: a row inside a block keeps its Width setting even when the block sits in a column',
        (typeof out === 'string' ? out : out.html).includes('uk-container uk-container-small'),
      );
    }
    ok('blocks: a missing block writes nothing', !html.includes('data-global="gone"'));
    const r = await analyze({ ...st, siteDir: site, publish: { method: 'none' } });
    const items = r.groups.flatMap((g) => g.items);
    ok(
      'blocks: Preflight notices a missing block and an unused one',
      items.some((i) => i.id === 'blocks-missing' && i.detail.includes('gone')) &&
        items.some((i) => i.id === 'blocks-unused' && i.detail.includes('Idle')),
    );
  } catch (e) {
    ok('blocks: build', false, e.message);
  }
}

// publishing: S3 signing, S3 upload, Netlify deploy (against small local stand-in servers)
{
  const http = await import('node:http');
  const crypto = await import('node:crypto');
  const S3 = await import(pathToFileURL(path.join(ROOT, 'lib/s3.mjs')));
  const NL = await import(pathToFileURL(path.join(ROOT, 'lib/netlify.mjs')));
  const pub = await import(pathToFileURL(path.join(ROOT, 'lib/publish.mjs')));
  const vec = S3.sign(
    {
      endpoint: 's3.amazonaws.com',
      region: 'us-east-1',
      bucket: 'examplebucket',
      accessKey: 'AKIAIOSFODNN7EXAMPLE',
      secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      pathStyle: false,
    },
    { key: 'test.txt', headers: { range: 'bytes=0-9' }, now: new Date('2013-05-24T00:00:00Z') },
  );
  ok(
    's3: the signature matches the example in the AWS documentation',
    vec.signature === 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
  );
  ok(
    's3: content types and endpoints',
    S3.contentType('a/b.woff2') === 'font/woff2' &&
      S3.contentType('x.unknown') === 'application/octet-stream' &&
      S3.cleanEndpoint('https://s3.x.com/') === 's3.x.com',
  );

  // a stand-in S3 server: keeps what is uploaded, checks the body matches its signed hash
  const store = new Map();
  let badHash = 0;
  const s3srv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const u = new URL(req.url, 'http://x');
      if (req.method === 'PUT') {
        if (req.headers['x-amz-content-sha256'] !== crypto.createHash('sha256').update(body).digest('hex')) badHash++;
        if (!/^AWS4-HMAC-SHA256 Credential=AKID\//.test(req.headers.authorization || '')) badHash++;
        store.set(decodeURIComponent(u.pathname), { body, type: req.headers['content-type'] });
        res.writeHead(200).end();
      } else if (req.method === 'DELETE') {
        store.delete(decodeURIComponent(u.pathname));
        res.writeHead(204).end();
      } else res.writeHead(200).end(`<ListBucketResult><KeyCount>${store.size ? 1 : 0}</KeyCount></ListBucketResult>`);
    });
  });
  await new Promise((r) => s3srv.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(tmp, 'pub-'));
  const out = path.join(dir, 'out');
  fs.mkdirSync(path.join(out, 'about'), { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), '<h1>Hi</h1>');
  fs.writeFileSync(path.join(out, 'about/index.html'), '<h1>About us</h1>');
  const siteObj = (publish) => ({ id: 'test-pub', name: 'Test', source: dir, output: out, publish });
  const s3p = {
    method: 's3',
    host: `127.0.0.1:${s3srv.address().port}`,
    bucket: 'bk',
    username: 'AKID',
    region: 'auto',
    remotePath: 'web',
  };
  process.env.KUMI_PASSWORD = 'secret';
  process.env.KUMI_S3_HTTP = '1';
  try {
    const pl = await pub.plan(siteObj(s3p));
    ok(
      's3: the plan lists every file the first time',
      pl.ok && pl.added.length === 2 && pl.target.startsWith('bk/web'),
      JSON.stringify(pl).slice(0, 200),
    );
    ok('s3: missing details are explained', !(await pub.plan(siteObj({ method: 's3', host: 'x' }))).ok);
    await pub.publish(siteObj(s3p), {}, () => {});
    ok(
      's3: files land under the folder with the right type',
      store.get('/bk/web/index.html')?.type === 'text/html; charset=utf-8' &&
        store.get('/bk/web/about/index.html')?.body.toString() === '<h1>About us</h1>' &&
        badHash === 0,
      `${[...store.keys()].join()} bad=${badHash}`,
    );
    const again = await pub.plan(siteObj(s3p));
    ok('s3: the next plan sees nothing changed', again.nothing === true);
    fs.writeFileSync(path.join(out, 'index.html'), '<h1>Hi again</h1>');
    fs.rmSync(path.join(out, 'about'), { recursive: true });
    const third = await pub.plan(siteObj(s3p));
    ok('s3: a change and a removal are noticed', third.changed.join() === 'index.html' && third.removed.join() === 'about/index.html');
    await pub.publish(siteObj(s3p), { deleteRemoved: true }, () => {});
    ok('s3: the removed file is deleted from the bucket', store.has('/bk/web/index.html') && !store.has('/bk/web/about/index.html'));
    const t = await pub.testConnection('test-pub', s3p, 'secret');
    ok('s3: the connection check works', t.ok && /reachable/.test(t.note), t.note);
  } finally {
    delete process.env.KUMI_S3_HTTP;
    s3srv.close();
  }

  // a stand-in Netlify
  const calls = [];
  let polls = 0;
  const nl = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      calls.push(`${req.method} ${req.url} ${req.headers['content-type'] || ''} ${Buffer.concat(chunks).length}`);
      const json = (code, o) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(o));
      if (req.headers.authorization !== 'Bearer tok') return json(401, {});
      if (req.method === 'POST' && req.url === '/sites')
        return json(200, { id: 'site-123', ssl_url: 'https://new.netlify.app', deploy_id: 'd1' });
      if (req.method === 'POST' && req.url.endsWith('/deploys'))
        return json(200, { id: 'd2', site_id: 'site-9', state: 'uploading', ssl_url: 'https://old.netlify.app' });
      if (req.url.startsWith('/deploys/'))
        return json(200, { id: 'x', state: ++polls < 2 ? 'processing' : 'ready', ssl_url: 'https://live.netlify.app' });
      if (req.url.startsWith('/sites/')) return json(200, { name: 'old', ssl_url: 'https://old.netlify.app' });
      return json(200, []);
    });
  });
  await new Promise((r) => nl.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${nl.address().port}`;
  try {
    const made = await NL.deploy({ token: 'tok', site: '', zip: Buffer.from('zipdata'), base, every: 5 });
    ok(
      'netlify: with no site name a new site is made and its id reported',
      made.siteId === 'site-123' && /live\.netlify/.test(made.url) && calls[0].startsWith('POST /sites application/zip 7'),
      calls.join(' | '),
    );
    const upd = await NL.deploy({ token: 'tok', site: 'https://old.netlify.app/', zip: Buffer.from('z'), base, every: 5 });
    ok(
      'netlify: an existing site is updated by name',
      upd.siteId === undefined && calls.some((c) => c.startsWith('POST /sites/old.netlify.app/deploys')),
    );
    const chk = await NL.check('tok', 'old', base);
    ok('netlify: the connection check names the site', chk.ok && /old/.test(chk.note));
    let bad = '';
    try {
      await NL.check('wrong', '', base);
    } catch (e) {
      bad = e.message;
    }
    ok('netlify: a refused token is explained', /access token/.test(bad), bad);
  } finally {
    nl.close();
    delete process.env.KUMI_PASSWORD;
  }
  const npl = await pub.plan(siteObj({ method: 'netlify' }));
  ok(
    'netlify: the plan says it will make a new site',
    npl.ok && /new Netlify site/.test(npl.target) && /2 files|1 files/.test(npl.note),
    npl.note,
  );
}

// draft pages are left out of the build
{
  const { setSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')));
  const { stage, dropLinksTo } = await import(pathToFileURL(path.join(ROOT, 'build.mjs')));
  const { analyze } = await import(pathToFileURL(path.join(ROOT, 'lib/preflight.mjs')));
  const site = path.join(tmp, 'site-draft');
  fs.cpSync(path.join(tpl, 'northlight'), site, { recursive: true });
  const wj = path.join(site, 'pages', 'work.json');
  const d = JSON.parse(fs.readFileSync(wj, 'utf8'));
  d.draft = true;
  fs.writeFileSync(wj, JSON.stringify(d));
  const sj = path.join(site, 'settings.json');
  const st0 = JSON.parse(fs.readFileSync(sj, 'utf8'));
  st0.siteUrl = 'https://example.com';
  fs.writeFileSync(sj, JSON.stringify(st0));
  const kept = dropLinksTo(
    {
      main: [
        { href: '/' },
        { href: '/work#x' },
        { href: 'https://a.com/work' },
        { dropdown: { cells: [[{ href: 'work/' }, { href: '/about' }]] } },
      ],
    },
    new Set(['work']),
  );
  ok(
    'draft: links to a draft page leave the menus, whatever the depth',
    JSON.stringify(kept) ===
      JSON.stringify({ main: [{ href: '/' }, { href: 'https://a.com/work' }, { dropdown: { cells: [[{ href: '/about' }]] } }] }),
    JSON.stringify(kept),
  );
  try {
    setSite(site, path.join(tmp, 'dr-out'));
    const st = await stage({ quick: true });
    const home = fs.readFileSync(path.join(st.dist, 'index.html'), 'utf8');
    const map = fs.existsSync(path.join(st.dist, 'sitemap.xml')) ? fs.readFileSync(path.join(st.dist, 'sitemap.xml'), 'utf8') : '';
    ok(
      'draft: the page is not written and not in the menu or sitemap',
      !fs.existsSync(path.join(st.dist, 'work/index.html')) &&
        !fs.existsSync(path.join(st.dist, 'work.html')) &&
        !/href="[^"]*work\/?"/.test(home) &&
        !map.includes('/work'),
      `${map.includes('/work')}`,
    );
    ok(
      'draft: the other pages are still built',
      fs.existsSync(path.join(st.dist, 'about/index.html')) || fs.existsSync(path.join(st.dist, 'about.html')),
    );
    const r = await analyze({ ...st, siteDir: site, publish: { method: 'none' } });
    ok(
      'draft: Preflight says one page is held back',
      r.groups.flatMap((g) => g.items).some((i) => i.id === 'drafts'),
    );
  } catch (e) {
    ok('draft: build', false, e.message);
  }
}

// Custom Less comes from the site folder (maybe someone else's): it must not run code or read files outside UIkit.
{
  const { compileTheme } = await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')).href);
  const evil = path.join(os.tmpdir(), `kumi-evil-${process.pid}`);
  fs.mkdirSync(evil, { recursive: true });
  fs.writeFileSync(
    path.join(evil, 'p.js'),
    `require('fs').writeFileSync(${JSON.stringify(path.join(evil, 'ran'))}, 'x'); module.exports = { install() {} };`,
  );
  const blocked = async (less) => {
    try {
      await compileTheme({ customLess: less, theme: {} });
      return false;
    } catch {
      return true;
    }
  };
  ok('less: plugin refused', await blocked(`@plugin "${path.join(evil, 'p.js')}";`));
  ok('less: plugin never ran', !fs.existsSync(path.join(evil, 'ran')));
  ok('less: reading a file outside UIkit refused', await blocked('@import (inline) "/etc/hosts";'));
  ok('less: data-uri outside UIkit refused', await blocked('a{b:data-uri("/etc/hosts")}'));
  ok('less: ordinary custom css still works', (await compileTheme({ customLess: '.kumi-t{color:red}', theme: {} })).includes('.kumi-t'));
  fs.rmSync(evil, { recursive: true, force: true });
}

// Data safety: atomic writes, a damaged file can't take the site down or be saved back as empty
{
  const { writeFileAtomic } = await import(pathToFileURL(path.join(ROOT, 'lib/atomic.mjs')).href);
  const { setSite, loadSite } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')).href);
  const { applyChanges } = await import(pathToFileURL(path.join(ROOT, 'lib/addresses.mjs')).href);
  const d = fs.mkdtempSync(path.join(tmp, 'safe-'));
  const f = path.join(d, 'a.json');
  writeFileAtomic(f, '{"a":1}');
  writeFileAtomic(f, '{"a":2}');
  ok('atomic: file replaced whole, no side files left', fs.readFileSync(f, 'utf8') === '{"a":2}' && fs.readdirSync(d).join() === 'a.json');
  let threw = false;
  try {
    writeFileAtomic(path.join(d, 'no-such-folder', 'x.json'), 'x');
  } catch {
    threw = true;
  }
  ok('atomic: a failed write throws and leaves nothing behind', threw && fs.readdirSync(d).join() === 'a.json');

  const site = path.join(d, 'site');
  fs.cpSync(path.join(ROOT, 'templates/sites/northlight'), site, { recursive: true });
  setSite(site, path.join(d, 'out'));
  fs.writeFileSync(path.join(site, 'pages/work.json'), '{"title":"Wo'); // cut short, as after a crash
  const loaded = loadSite();
  ok('damaged page: site still loads without it', loaded.pages.length > 0 && !loaded.pages.some((p) => p.slug === 'work'));
  ok('damaged page: named in site.damaged', loaded.damaged.join() === 'pages/work.json');

  fs.writeFileSync(path.join(site, 'pages/work.json'), fs.readFileSync(path.join(ROOT, 'templates/sites/northlight/pages/work.json')));
  fs.writeFileSync(path.join(site, 'settings.json'), '{"title":"Oops'); // damaged settings
  let msg = '';
  try {
    applyChanges(site, [{ from: 'about', to: 'about-us' }]);
  } catch (e) {
    msg = e.message;
  }
  ok('damaged settings: address change refused', /settings\.json is damaged/.test(msg));
  ok(
    'damaged settings: nothing was touched',
    fs.existsSync(path.join(site, 'pages/about.json')) && !fs.existsSync(path.join(site, 'pages/about-us.json')),
  );
  ok('damaged settings: file not overwritten', fs.readFileSync(path.join(site, 'settings.json'), 'utf8') === '{"title":"Oops');
}

// Audit fixes: trash, page names, Netlify names, font slices, media matching
{
  const imp = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
  const { toTrash } = await imp('lib/trash.mjs');
  const d = fs.mkdtempSync(path.join(tmp, 'trash-'));
  fs.mkdirSync(path.join(d, 'pages'));
  fs.writeFileSync(path.join(d, 'pages/x.json'), '{}');
  toTrash(d, path.join(d, 'pages/x.json'));
  const kept = fs.existsSync(path.join(d, '.kumi/trash')) ? fs.readdirSync(path.join(d, '.kumi/trash')) : [];
  ok(
    'trash: a deleted file is moved aside, not erased',
    !fs.existsSync(path.join(d, 'pages/x.json')) && kept.length === 1 && /pages__x\.json$/.test(kept[0]),
  );

  const { badNewAddress } = await imp('lib/addresses.mjs');
  ok(
    'page names: reserved and Windows device names refused',
    !!badNewAddress('media') && !!badNewAddress('api') && !!badNewAddress('con') && !!badNewAddress('docs/nul'),
  );
  ok('page names: ordinary and 404 allowed', !badNewAddress('about') && !badNewAddress('services/work') && !badNewAddress('404'));

  const { cleanSite } = await imp('lib/netlify.mjs');
  ok('netlify: bare name becomes its .netlify.app address', cleanSite('my-site') === 'my-site.netlify.app');
  ok(
    'netlify: full address, URL and id left alone',
    cleanSite('https://a.netlify.app/') === 'a.netlify.app' &&
      cleanSite('3f2c1a9e-1111-2222-3333-444455556666') === '3f2c1a9e-1111-2222-3333-444455556666',
  );

  const { parseGoogleFaces } = await imp('lib/fontservice.mjs');
  const face = (n, c) =>
    `${c}\n@font-face{font-family:'Noto Sans JP';font-weight:400;src:url(https://fonts.gstatic.com/s/x/${n}.woff2);unicode-range:U+0}`;
  const subsets = parseGoogleFaces([face('a', '/* [0] */'), face('b', '/* [1] */'), face('c', '/* latin */')].join('\n')).map(
    (f) => f.subset,
  );
  ok('fonts: numbered slices stay distinct', subsets.join() === '0,1,latin');

  const { mediaUsage } = await imp('lib/mediausage.mjs');
  const ms = path.join(d, 'ms');
  fs.mkdirSync(path.join(ms, 'pages'), { recursive: true });
  fs.writeFileSync(
    path.join(ms, 'pages/a.json'),
    JSON.stringify({ slug: 'a', layout: [{ id: 'x', type: 'image', props: { src: 'media/photo.jpg.webp' } }] }),
  );
  ok('media usage: photo.jpg does not match media/photo.jpg.webp', mediaUsage(ms, 'photo.jpg').length === 0);
}

// "Go there now" links: which Site settings section a message points to
{
  const { settingsTarget } = await import(pathToFileURL(path.join(ROOT, 'editor/settings-links.js')).href);
  ok('go links: section named in a message', settingsTarget('Add where the files go under Site settings → Publishing.') === 'publishing');
  ok(
    'go links: longer names win and & works',
    settingsTarget('Use Site settings → Pages and addresses → Site address') === 'pages' &&
      settingsTarget('See Site settings → Search & sharing).') === 'search',
  );
  ok(
    'go links: no section, no link',
    settingsTarget('Check your connection.') === '' && settingsTarget('Change it in Site settings.') === '',
  );
}

// Auto breadcrumbs: Home, the folders of the address (linked when a page lives there), the page itself
{
  const { renderPage } = await import(pathToFileURL(path.join(ROOT, 'lib/render.mjs')).href);
  const hdr = {
    layout: [
      {
        id: 'hs',
        type: 'section',
        children: [
          {
            id: 'hr',
            type: 'row',
            children: [{ id: 'hc', type: 'column', children: [{ id: 'b', type: 'breadcrumb', props: { auto: true } }] }],
          },
        ],
      },
    ],
  };
  const pages = [
    { slug: 'index', title: 'Start', layout: [] },
    { slug: 'services', title: 'Services', breadcrumbTitle: 'What we do', layout: [] },
    { slug: 'services/work', title: 'Our Work', layout: [] },
    { slug: 'notes/today', title: 'Today', layout: [] },
  ];
  const site = { settings: { title: 'T' }, menus: {}, header: hdr, footer: { layout: [] }, blocks: [], pages };
  const trail = (pg) => (renderPage(site, pg, {}).html.match(/<ul class="uk-breadcrumb">.*?<\/ul>/s) || [''])[0];
  const deep = trail(pages[2]);
  ok(
    'breadcrumbs: Home, linked parent, the page itself without a link',
    /<a href="[^"]*">Home<\/a>.*<a href="[^"]*">What we do<\/a>.*<span aria-current="page">Our Work<\/span>/s.test(deep),
  );
  ok('breadcrumbs: a folder with no page of its own is a label, not a link', /<li><span>Notes<\/span><\/li>/.test(trail(pages[3])));
  ok('breadcrumbs: on the home page it is just Home, not a link', /<li><span aria-current="page">Home<\/span><\/li>/.test(trail(pages[0])));
}

// Local run keeps folders: pages move under content/ at their depth and every relative link still lands on a file
{
  const { restructure } = await import(pathToFileURL(path.join(ROOT, 'lib/localrun.mjs')).href);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-lr-'));
  const put = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
    fs.writeFileSync(path.join(d, f), text);
  };
  put(
    'Start_Here.html',
    '<a href="tutorials/index.html">T</a><a href="tutorials/setup.html">S</a><img src="media/a b.png"><link href="css/site.css">',
  );
  put('tutorials/index.html', '<a href="../Start_Here.html">H</a><a href="setup.html">S</a><link href="../css/site.css">');
  put(
    'tutorials/setup.html',
    '<a href="index.html">T</a><a href="../Start_Here.html#x">H</a><img src="../media/a%20b.png" srcset="../media/a%20b.png 1x">',
  );
  put('about.html', '<a href="Start_Here.html">H</a><a href="tutorials/index.html">T</a>');
  put('css/site.css', 'body{}');
  put('media/a b.png', 'x');
  put('robots.txt', 'x');
  restructure(d, 'Start_Here', ['Start_Here.html', 'tutorials/index.html', 'tutorials/setup.html', 'about.html']);
  const there = (f) => fs.existsSync(path.join(d, f));
  ok(
    'local run: pages keep their folders under content/, assets go to site-assets, web files are dropped',
    there('Start_Here.html') &&
      there('content/tutorials/index.html') &&
      there('content/tutorials/setup.html') &&
      there('content/about.html') &&
      there('content/site-assets/css/site.css') &&
      !there('robots.txt'),
  );
  let missing = 0;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (f.endsWith('.html'))
        for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:href|src)="([^"#?]+)/g)) {
          if (!fs.existsSync(path.resolve(path.dirname(f), decodeURIComponent(m[1])))) missing++;
        }
    }
  };
  walk(d);
  ok('local run: every relative link in every page lands on a file', missing === 0, `${missing} broken`);
  fs.rmSync(d, { recursive: true, force: true });
}

// Style panel layout: every design variable has a place on the panel, and nothing points at a variable that does not exist
{
  const { THEME_GROUPS, STYLE_LAYOUT } = await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')).href);
  const all = new Set(THEME_GROUPS.flatMap((g) => g.vars.map((v) => v[0])));
  const placed = STYLE_LAYOUT.flatMap((sec) => sec.subs.flatMap((sb) => sb.vars));
  ok(
    'style layout: every variable has a place on the panel',
    [...all].every((n) => placed.includes(n)),
    [...all].filter((n) => !placed.includes(n)).join(', '),
  );
  ok(
    'style layout: no place names an unknown variable',
    placed.every((n) => all.has(n)),
    placed.filter((n) => !all.has(n)).join(', '),
  );
  const twice = placed.filter((n, i) => placed.indexOf(n) !== i).sort();
  ok(
    'style layout: only the body size and the container widths appear in two places',
    twice.join() === ['@container-large-max-width', '@container-max-width', '@global-font-size', '@global-line-height'].sort().join(),
    twice.join(', '),
  );
}

// Font choices for the Style panel menus
{
  const F = await import(pathToFileURL(path.join(ROOT, 'editor/fontstacks.js')).href);
  const site = {
    fonts: [{ family: 'Devant Horgen' }],
    fontServices: [{ families: [{ family: 'Red Hat Text' }] }],
    fontSets: [{ name: 'Brand pair', families: ['Devant Horgen', 'Red Hat Text'], fallback: 'sans' }],
  };
  const c = F.fontChoices(site);
  ok(
    'font menu: sets first, then installed fonts, then system fonts',
    c[0].group === 'Font sets' && c.some((x) => x.label === 'Red Hat Text') && c.at(-1).group === 'System fonts',
  );
  ok(
    'font menu: a set builds a stack with its fonts and a system fallback',
    c[0].value === '"Devant Horgen", "Red Hat Text", ' + F.SYSTEM_STACKS.sans,
  );
  ok(
    'font menu: quote style and spacing do not matter when matching a saved stack',
    F.sameStack("Georgia, 'Times New Roman', serif", 'Georgia,  "Times New Roman",serif'),
  );
  ok(
    'font menu: a saved stack is read by the fonts it starts with, not as raw CSS',
    F.leadingFamilies('"Devant Horgen", "Red Hat Text", -apple-system, "Helvetica Neue", Arial, sans-serif').join('|') ===
      'Devant Horgen|Red Hat Text' &&
      F.leadingFamilies("Georgia, 'Times New Roman', serif").length === 0 &&
      F.leadingFamilies('Lato, sans-serif').join() === 'Lato',
  );
  ok(
    'font menu: a set with no font in it is not offered',
    !F.fontChoices({ fontSets: [{ name: 'Empty', families: [''] }] }).some((x) => x.label === 'Empty'),
  );
}

// The preview's in-place update clears the page. It must keep the editor's own buttons, or the plus disappears after an edit.
{
  const server = fs.readFileSync(path.join(ROOT, 'server.mjs'), 'utf8');
  ok('preview update keeps the name bar and the add button', server.includes("n!==bar&&n!==add&&n.id!=='pb-style'"));
}

{
  const server = fs.readFileSync(path.join(ROOT, 'server.mjs'), 'utf8');
  ok('preview: Return in a list item asks for the next one', server.includes('next:more') && server.includes('ev.data.line,ev.data.next'));
}

{
  const { menuItems } = (await import(pathToFileURL(path.join(ROOT, 'electron/context-menu.cjs')).href)).default;
  let picked = '';
  const act = { replace: (w) => (picked = w), addWord: () => {} };
  const items = menuItems({ isEditable: true, misspelledWord: 'teh', dictionarySuggestions: ['the', 'tea'] }, act);
  items[0].click();
  ok('right-click menu: spelling suggestions replace the word', items[0].label === 'the' && picked === 'the');
  ok('right-click menu: nothing on plain page text', menuItems({ isEditable: false, selectionText: '' }, act).length === 0);
}

{
  const S = await import(pathToFileURL(path.join(ROOT, 'lib/seo.mjs')).href);
  const out = S.fromSiteTop(
    '<link href="css/a.css"><a href="./">h</a><a href="#main">s</a><a href="https://x.test/">o</a><img srcset="media/a.webp 1x, media/b.webp 2x">',
    S.sitePath({ siteUrl: 'https://example.com/shop' }),
  );
  ok(
    '404 page: links start at the top of the site',
    out.includes('href="/shop/css/a.css"') &&
      out.includes('href="/shop/"') &&
      out.includes('href="#main"') &&
      out.includes('href="https://x.test/"') &&
      out.includes('srcset="/shop/media/a.webp 1x, /shop/media/b.webp 2x"'),
  );
  const on = { httpsRedirect: true, siteUrl: 'https://example.com' };
  ok(
    'redirects: off unless switched on and the site address is https',
    !S.redirectRules({ siteUrl: on.siteUrl }) && !S.redirectRules({ ...on, siteUrl: 'http://example.com' }),
  );
  ok(
    'redirects: both point at the site address',
    S.redirectRules(on).includes('https://example.com%{REQUEST_URI}') &&
      S.redirectRules({ ...on, siteUrl: 'https://www.example.com' }).includes('https://www.example.com%{REQUEST_URI}'),
  );
  // needs a font to pack up; the project includes none, so borrow one from the computer when it has one
  const sample = ['/System/Library/Fonts/Supplemental/Impact.ttf', 'C:/Windows/Fonts/arial.ttf'].find((f) => fs.existsSync(f));
  if (sample) {
    const F = await import(pathToFileURL(path.join(ROOT, 'lib/cardfonts.mjs')).href);
    const woff2 = path.join(os.tmpdir(), `kumi-test-${process.pid}.woff2`);
    const wawoff = (await import('wawoff2')).default;
    fs.writeFileSync(woff2, Buffer.from(await wawoff.compress(fs.readFileSync(sample))));
    const ttf = await F.readableFont(woff2);
    ok('share cards: a .woff2 font is unpacked before drawing', /\.ttf$/.test(ttf) && fs.statSync(ttf).size > 1000);
    fs.rmSync(woff2, { force: true });
  }
}

{
  const O = await import(pathToFileURL(path.join(ROOT, 'lib/optimize.mjs')).href);
  const css = 'a{background:url(../media/a.png)}@font-face{src:url("../fonts/f.woff2?v=1#x")}b{background:url(data:image/png;base64,AA)}';
  const root = O.inlineCss(css, 'css/site.1.css', 'index.html');
  const deep = O.inlineCss(css, 'css/site.1.css', 'about/index.html');
  ok(
    'inline styles: file paths are rewritten for the page',
    root.includes('url(media/a.png)') && root.includes('url("fonts/f.woff2?v=1#x")'),
  );
  ok('inline styles: deeper pages and data: links', deep.includes('url(../media/a.png)') && deep.includes('url(data:image/png;base64,AA)'));
  ok('inline styles: a stylesheet with @import stays a file', O.inlineCss('@import "x.css";', 'css/site.1.css', 'index.html') === null);

  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-inline-'));
  fs.mkdirSync(path.join(dist, 'css'));
  fs.writeFileSync(path.join(dist, 'css/theme.css'), 'body { background: url(../media/a.png) }\n');
  fs.writeFileSync(path.join(dist, 'index.html'), '<head>\n<link rel="stylesheet" href="css/theme.css">\n</head>\n');
  await O.optimize(dist, { inlineCss: true }, []);
  const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  ok(
    'inline styles: the page holds them and no stylesheet file is left',
    /<style>\/\*! UIkit [^*]+\*\/\s*body\{background:url\(media\/a\.png\)\}<\/style>/.test(page) &&
      !fs.readdirSync(path.join(dist, 'css')).length,
  );
  fs.rmSync(dist, { recursive: true, force: true });
  const S = await import(pathToFileURL(path.join(ROOT, 'lib/seo.mjs')).href);
  ok(
    '404 page: links inside its own styles start at the top too',
    S.fromSiteTop('<style>a{src:url(fonts/f.woff2)}</style>', '/') === '<style>a{src:url(/fonts/f.woff2)}</style>',
  );
}

{
  const Sp = await import(pathToFileURL(path.join(ROOT, 'lib/spell.mjs')).href);
  const words = Sp.misspelt(
    'Write to someone@peatlabs.dev or see https://peatlabs.dev/kumi, github.com/peatlabs and www.peatlabs.dev. Teh end.',
    Sp.speller('en'),
  ).map((w) => w.word);
  ok('spell check: email and web addresses are skipped, real mistakes are not', words.join() === 'Teh');
}

{
  const Spd = await import(pathToFileURL(path.join(ROOT, 'lib/speed.mjs')).href);
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-svg-'));
  fs.writeFileSync(
    path.join(dist, 'logo.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 284 56.1" width="284.0" height="56.1"></svg>',
  );
  fs.writeFileSync(path.join(dist, 'fluid.svg'), '<svg viewBox="0 0 10 10" width="100%"></svg>');
  fs.writeFileSync(path.join(dist, 'index.html'), '<head></head><header><img src="logo.svg"><img src="fluid.svg"></header><main></main>');
  await Spd.speedFixes(dist, {});
  const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  ok('speed: an SVG with its own size gets width and height', page.includes('<img src="logo.svg" width="284" height="56">'));
  ok('speed: a stretchy SVG is left alone', page.includes('<img src="fluid.svg">'));
  fs.rmSync(dist, { recursive: true, force: true });
}

{
  const T = await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')).href);
  const css = await T.compileTheme({}, []);
  {
    const G = await import('../editor/google-setup.js');
    const { checkGoogle } = await import('../lib/googlesearch.mjs');
    const { headTags } = await import('../lib/seo.mjs');
    const tag = 'abcDEF123_-abcDEF123_-abcDEF123';
    ok(
      'google: takes the whole tag or only the code',
      G.verifyTag(`<meta name="google-site-verification" content="${tag}" />`) === tag && G.verifyTag(tag) === tag,
    );
    ok('google: rubbish is not a tag or a record', !G.verifyTag('"><script>') && !G.verifyDns('v=spf1 -all'));
    ok(
      'google: four ways to type a main domain, two for a subdomain',
      G.addressVariants('https://www.example.com').length === 4 && G.addressVariants('https://blog.example.com').length === 2,
    );
    const settings = { siteUrl: 'https://example.com', googleVerify: tag, googleDns: `google-site-verification=${tag}`, title: 'Ex' };
    const site = { settings, pages: [{ slug: 'index' }, { slug: 'about' }] };
    ok(
      'google: the tag is on the home page only',
      headTags(site, site.pages[0], 'Ex').includes(tag) && !headTags(site, site.pages[1], 'Ex').includes(tag),
    );
    ok(
      'google: site name is written when asked',
      headTags({ ...site, settings: { ...settings, siteNameLd: true } }, site.pages[0], 'Ex').includes('"WebSite"'),
    );
    ok(
      'google: links open the right property and account',
      G.consoleUrl('/sitemaps', G.propertyOf({ ...settings, googleVerify: '' }), 'a@b.com') ===
        'https://search.google.com/search-console/sitemaps?resource_id=sc-domain%3Aexample.com&authuser=a%40b.com' &&
        G.propertyOf(settings) === 'https://example.com/',
    );
    const files = {
      'https://example.com/': `<meta name="google-site-verification" content="${tag}">`,
      'https://example.com/sitemap.xml': '<urlset></urlset>',
      'https://example.com/robots.txt': 'User-agent: *\nAllow: /',
    };
    const get = async (u) => {
      const end = u.startsWith('http://www.') ? u : u.replace(/^http:/, 'https:').replace('//www.', '//');
      return { status: 200, ok: true, url: end, text: async () => files[end] || '' };
    };
    const { checks } = await checkGoogle(settings, { get, txt: async () => [[settings.googleDns]] });
    ok(
      'google: an address that does not forward is reported',
      checks
        .filter((c) => !c.ok)
        .map((c) => c.title)
        .join() === 'http://www.example.com/',
    );
    ok(
      'google: finds the tag, DNS record, sitemap and robots',
      ['tag', 'dns', 'sitemap', 'robots'].every((id) => checks.find((c) => c.id === id)?.ok),
    );
  }
  {
    const { oldHtmlSlugs, oldHtmlRules, extraFiles } = await import('../lib/seo.mjs');
    const settings = { siteUrl: 'https://example.com', urlStyle: 'folders', prettyUrls: true, redirectHtml: true };
    const site = { settings, pages: [{ slug: 'index' }, { slug: 'kumi' }, { slug: '404' }, { slug: 'docs/start' }] };
    const files = extraFiles(site, []);
    ok(
      'old addresses: a redirect to the 404 page points at 404.html',
      /url=\.\.\/404\.html"/.test(extraFiles({ ...site, settings: { ...settings, redirects: '/gone /404' } }, [])['gone/index.html']),
    );
    ok(
      'old addresses: a moved page is left at kumi.html',
      /url=kumi\/"/.test(files['kumi.html']) && !files['index.html'] && !files['404.html'],
    );
    ok('old addresses: nested pages point back the right way', /url=\.\.\/docs\/start\/"/.test(files['docs/start.html']));
    ok(
      'old addresses: Apache gets real redirects',
      oldHtmlRules(settings, oldHtmlSlugs(site)).includes('RedirectMatch 301 "^/kumi\\.html$" "/kumi/"'),
    );
    ok(
      'old addresses: nothing for flat files or when off',
      !oldHtmlSlugs({ ...site, settings: { ...settings, urlStyle: 'flat' } }).length &&
        !oldHtmlSlugs({ ...site, settings: { ...settings, redirectHtml: false } }).length,
    );
  }
  {
    const { FORM_ELEMENTS: F } = await import('../lib/elements-form.mjs');
    const key = '12345678-1234-1234-1234-123456789abc';
    const make = (props, settings, editor = false) => {
      const ctx = { warnings: [], editor, url: (u) => u, site: { settings } };
      ctx.children = () => F.form_submit.render({ text: 'Send' }, ctx, { id: 'b' });
      return { html: F.form.render({ ...F.form.defaults, send: 'web3forms', ...props }, ctx, { id: 'a', children: [] }), ctx };
    };
    ok('forms: the Web3Forms key in Site settings is used', make({}, { web3formsKey: key }).html.includes(`value="${key}"`));
    const own = key.replace(/1/g, '9');
    ok('forms: a key on the Form wins', make({ web3forms_key: own }, { web3formsKey: key }).html.includes(`value="${own}"`));
    ok(
      'forms: no key anywhere is a warning',
      make({}, {}).ctx.warnings.some((w) => w.includes('access key')),
    );
    const cap = make({ captcha: true }, { web3formsKey: key }).html;
    ok('forms: the captcha sits just above the button', /data-captcha="true"[\s\S]*<button/.test(cap));
    ok('forms: no captcha unless asked', !make({}, { web3formsKey: key }).html.includes('h-captcha'));
    ok('forms: the editor preview shows a stand-in for it', !make({ captcha: true }, {}, true).html.includes('h-captcha'));
  }
  ok('links: underlined in footer sentences too', /footer p a:not\(\[class\]\)[^{}]*\{\s*text-decoration:\s*underline/.test(css));
  ok(
    'header: dropdowns stay shut until the script starts, in old browsers too',
    /\.uk-navbar-dropdown:not\(\.uk-drop\)[^{}]*\{\s*display:\s*none/.test(css) && !css.includes('scripting:'),
  );
  ok(
    'header: and they show again with scripts turned off',
    fs.readFileSync(path.join(ROOT, 'lib/render.mjs'), 'utf8').includes('<noscript><style>.uk-navbar-dropdown'),
  );
}

{
  const F = await import(pathToFileURL(path.join(ROOT, 'lib/fontfallback.mjs')).href);
  const css = F.listStandIns(
    '@font-face { font-family: "My Font"; src: url(a.woff2) }\nh1{font-family:My Font,Arial} body{font-family:"My Font", sans-serif} :root{--f-font:"My Font"} p{font-family:My Font Condensed,serif}',
    new Map([['My Font', 'My Font fallback']]),
  );
  ok(
    'stand-in font: listed after the web font wherever it is used, and nowhere else',
    css.includes('h1{font-family:My Font, "My Font fallback",Arial}') &&
      css.includes('"My Font", "My Font fallback", sans-serif') &&
      css.includes('--f-font:"My Font", "My Font fallback"}') &&
      css.includes('@font-face { font-family: "My Font"; src') &&
      css.includes('My Font Condensed,serif'),
  );
  const faces = F.standInFaces({ family: 'My Font', weight: '100 900' }, () => ({ width: 0.6, ascent: 1, descent: 0.25, gap: 0 }));
  ok(
    'stand-in font: stretched to the same width, regular and bold',
    faces.length === 5 && faces[1].includes('size-adjust: 135.04%') && faces[4].includes('size-adjust: 124.95%'),
  );
  const sample = ['/System/Library/Fonts/Supplemental/Arial.ttf', 'C:/Windows/Fonts/arial.ttf'].find((f) => fs.existsSync(f));
  if (sample) ok('stand-in font: reads the width of a font file', Math.abs(F.fontMetrics(fs.readFileSync(sample)).width - 0.4395) < 0.002);
}

{
  const N = await import(pathToFileURL(path.join(ROOT, 'lib/uikit-notice.mjs')).href);
  const O = await import(pathToFileURL(path.join(ROOT, 'lib/optimize.mjs')).href);
  const marked = N.withUikitNotice('@charset "UTF-8";a{b:c}');
  ok('UIkit notice: added once, after @charset', marked.startsWith('@charset "UTF-8";\n/*! UIkit') && N.withUikitNotice(marked) === marked);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-notice-'));
  fs.mkdirSync(path.join(d, 'css'));
  fs.writeFileSync(path.join(d, 'css/theme.css'), '.uk-a { color: red; }');
  fs.writeFileSync(path.join(d, 'index.html'), '<head><link rel="stylesheet" href="css/theme.css">\n</head>');
  await O.optimize(d, {}, []);
  const out = fs.readFileSync(path.join(d, 'css', fs.readdirSync(path.join(d, 'css'))[0]), 'utf8');
  ok('UIkit notice: kept in the minified stylesheet', out.startsWith(N.UIKIT_NOTICE), out.slice(0, 80));
  fs.rmSync(d, { recursive: true, force: true });
}

{
  const St = await import(pathToFileURL(path.join(ROOT, 'lib/stats.mjs')).href);
  const s = { statsCode: 'https://MySite.goatcounter.com/' };
  ok(
    'stats: the code is taken from a pasted address, and junk adds nothing',
    St.statsCode(s) === 'mysite' &&
      St.countScript(s).includes('https://mysite.goatcounter.com/count') &&
      !St.countScript({ statsCode: 'a"b' }),
  );
  ok(
    'stats: a site with its own GoatCounter snippet is not counted twice',
    !St.countScript({ ...s, headCode: '<script data-goatcounter="x">' }),
  );
  const html = St.countClicks('<a class="uk-button uk-button-primary" href="/d">Get <b>it</b> &amp; go</a> <a href="/x">plain</a>');
  ok(
    'stats: button links are marked for click counting, other links are not',
    html.includes('<a data-goatcounter-click="Get it &amp; go" class') && html.includes('<a href="/x">plain'),
    html,
  );
  const now = Date.parse('2027-01-10T12:00:00Z');
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    const u = new URL(url);
    if (u.host !== 'mysite.goatcounter.com' || o.headers.Authorization !== 'Bearer k') throw new Error('wrong place');
    const what = u.pathname.split('/stats/')[1];
    const body =
      what === 'total'
        ? { total: 12, total_events: 2, stats: [{ day: '2027-01-10', daily: 12 }] }
        : what === 'hits'
          ? {
              hits: [
                { path: '/', title: 'Home', count: 9, event: false },
                { path: 'Download', count: 2, event: true, stats: [{ day: '2027-01-10', daily: 2 }] },
              ],
            }
          : { stats: [{ name: '', count: 4 }] };
    return { ok: true, status: 200, json: async () => body };
  };
  try {
    const r = await St.report('mysite', 'k', 7, now);
    ok(
      'stats: clicks are kept apart from visitors and pages',
      r.visitors === 10 &&
        r.clickTotal === 2 &&
        r.daily.length === 7 &&
        r.daily[6][1] === 10 &&
        r.pages.length === 1 &&
        r.clicks[0][0] === 'Download' &&
        r.sources[0][0] === 'Direct or unknown',
      JSON.stringify(r),
    );
  } finally {
    globalThis.fetch = real;
  }
}

{
  const Sf = await import(pathToFileURL(path.join(ROOT, 'lib/safe.mjs')).href);
  const { ELEMENTS: E } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  ok(
    'safety: code addresses are refused, ordinary ones and pictures are not',
    ['javascript:x()', ' JaVa\tScript:x', 'vbscript:x', 'data:text/html,<b>'].every(Sf.unsafeUrl) &&
      !['/about', 'https://a.b', 'mailto:a@b.c', 'data:image/png;base64,AA', '#top'].some(Sf.unsafeUrl),
  );
  ok(
    'safety: captions keep plain formatting and nothing else',
    Sf.captionHtml('<b>Hi</b><br><img src=x onerror=a()>') === '<b>Hi</b><br>&lt;img src=x onerror=a()&gt;',
  );
  const p = Sf.cleanProps(E.headline, { ...E.headline.defaults, title_element: 'script', class: 'a" onclick="x' });
  ok(
    'safety: a made-up tag name and a broken class box are cleaned',
    p.title_element !== 'script' && p.class === 'a onclickx',
    JSON.stringify(p),
  );
  ok(
    'safety: code inside page content is noticed',
    Sf.hasActiveCode([{ props: { content: '<img src=x onerror=a()>' } }]) &&
      !Sf.hasActiveCode([{ props: { content: '<p>Turn on = yes, see the <a href="/x">guide</a></p>' } }]),
  );
  const M = await import(pathToFileURL(path.join(ROOT, 'lib/menus.mjs')).href);
  const evil = '"><script>a()</script>';
  const items = [
    { label: evil, href: 'javascript:a()', button: evil },
    {
      label: 'b',
      dropdown: {
        cols: 1,
        cells: [
          [
            { type: 'image', src: 'javascript:a()', alt: evil },
            { type: 'heading', label: evil },
          ],
        ],
      },
    },
  ];
  const ctx = { url: (u) => (Sf.unsafeUrl(u) ? '#' : u) };
  const menus = ['navbar', 'nav', 'subnav'].map((k) => M.renderMenu(ctx, items, k, null)).join('');
  ok('safety: menu labels, links and pictures cannot add code', !menus.includes('<script') && !menus.includes('javascript:'), menus);
  const D = await import(pathToFileURL(path.join(ROOT, 'lib/data.mjs')).href);
  const dir = fs.mkdtempSync(path.join(tmp, 'csv-'));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data/t.csv'), 'a,b\n"x"";alert(1)//","</script><script>alert(2)"\n');
  const window = {};
  let ran = 0;
  new Function('window', 'alert', D.buildDataScripts(dir).t.js)(window, () => ran++);
  ok('safety: CSV cells stay data and are never run', !ran && window.DATA.t[0].a === 'x";alert(1)//');
}

{
  const T = await import(pathToFileURL(path.join(ROOT, 'lib/trash.mjs')).href);
  const dir = fs.mkdtempSync(path.join(tmp, 'trash-'));
  const old = new Date(Date.now() - 400 * 86400e3);
  for (const n of ['a.txt', 'b.txt']) {
    fs.writeFileSync(path.join(dir, n), n);
    fs.utimesSync(path.join(dir, n), old, old);
  }
  T.toTrash(dir, path.join(dir, 'a.txt'));
  T.toTrash(dir, path.join(dir, 'b.txt'));
  ok('trash: an old file that was just deleted is kept', fs.readdirSync(path.join(dir, '.kumi/trash')).length === 2);
  const Sf = await import(pathToFileURL(path.join(ROOT, 'lib/safe.mjs')).href);
  ok(
    'safety: a disguised javascript link is noticed, code shown as text is not',
    Sf.hasActiveCode('<a href="java&#115;cript:a()">x</a>') && !Sf.hasActiveCode('<code>&lt;script&gt;</code>'),
  );
  if (process.platform !== 'win32') {
    const site = path.join(tmp, 'linked-site');
    fs.cpSync(path.join(tpl, fs.readdirSync(tpl)[0]), site, { recursive: true });
    fs.mkdirSync(path.join(site, 'pages'), { recursive: true });
    fs.writeFileSync(path.join(site, 'pages/intro.json'), JSON.stringify({ slug: 'content/intro', title: 'Intro', layout: [] }));
    const st = JSON.parse(fs.readFileSync(path.join(site, 'settings.json'), 'utf8'));
    fs.writeFileSync(path.join(site, 'settings.json'), JSON.stringify({ ...st, localRun: true }));
    const victim = path.join(tmp, 'victim.txt');
    fs.writeFileSync(victim, 'keep me');
    fs.mkdirSync(path.join(site, 'dist/js'), { recursive: true });
    fs.rmSync(path.join(site, 'dist/js/uikit.min.js'), { force: true });
    fs.symlinkSync(victim, path.join(site, 'dist/js/uikit.min.js'));
    fs.mkdirSync(path.join(site, 'data'), { recursive: true });
    fs.symlinkSync(victim, path.join(site, 'data/secret.csv'));
    execFileSync(process.execPath, [path.join(ROOT, 'build.mjs'), site], { env: { ...process.env, KUMI_HOME: home }, stdio: 'pipe' });
    ok('build: a link in the output is replaced, not written through', fs.readFileSync(victim, 'utf8') === 'keep me');
    ok(
      'build: a data file linked from outside is not published',
      !fs.existsSync(path.join(site, 'dist/content/site-assets/js/data-secret.js')),
    );
    ok('local run: a page folder named content builds', fs.existsSync(path.join(site, 'dist/content/content/intro.html')));
  }
}

{
  const Sf = await import(pathToFileURL(path.join(ROOT, 'lib/safe.mjs')).href);
  const { ELEMENTS: E } = await import(pathToFileURL(path.join(ROOT, 'lib/elements.mjs')).href);
  const p = Sf.cleanProps(E.headline, { ...E.headline.defaults, title_element: ['script'], class: ['a"b'] });
  ok('safety: a list where a choice belongs is reset', !Array.isArray(p.title_element) && p.class === '', JSON.stringify(p));
  ok('safety: print and back buttons still work', !Sf.unsafeUrl('javascript:window.print()') && Sf.unsafeUrl('javascript:print();x()'));
  ok('safety: a ">" inside a quoted value hides nothing', Sf.hasActiveCode('<img alt=">" src=x onerror=a()>'));
  const St = await import(pathToFileURL(path.join(ROOT, 'lib/styles.mjs')).href);
  const css = await St.compileTheme({ theme: { '@tm-btn-default-border-width': '3 px', '@tm-btn-primary-border-width': 'thin' } });
  ok('styles: an odd border thickness never breaks the theme', css.includes('border-width: 3px'));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
