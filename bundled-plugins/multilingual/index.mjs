// Multiple languages for a site. Each language version is its own page; pages that translate each other share a "group".
// Addresses use language folders (fr/about) through the ordinary page address, so nothing special is needed to publish them.
// Nothing changes for a site until a language is added in Site settings → Languages.
import { languagesOf, isMulti, pageLang, defaultCode, dirOf, nameOf, translationsOf } from './editor/shared.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export default (kumi) => {
  const { pageUrl, siteBase } = kumi.kit;

  kumi.on('page.lang', (code, { site, page }) => (isMulti(site.settings) ? pageLang(page, site.settings) : code));

  // Right-to-left languages
  kumi.on('page.html', (html, { site, page }) => {
    if (!isMulti(site.settings)) return html;
    const code = pageLang(page, site.settings);
    return dirOf(code) === 'rtl' ? html.replace(/<html lang="([^"]*)"/, '<html lang="$1" dir="rtl"') : html;
  });

  // {{lang}}, {{lang.name}}, {{lang.dir}} in any text
  kumi.on('page.vars', (vars, { site, page }) => {
    if (!isMulti(site.settings)) return vars;
    const code = pageLang(page || {}, site.settings);
    return { ...vars, lang: code, 'lang.name': nameOf(code, site.settings), 'lang.dir': dirOf(code) };
  });

  // A menu named "main.fr" replaces the menu "main" on French pages
  kumi.on('page.menus', (menus, { site, page }) => {
    if (!isMulti(site.settings) || !page) return menus;
    const code = pageLang(page, site.settings);
    if (code === defaultCode(site.settings)) return menus;
    const out = { ...menus };
    for (const [name, items] of Object.entries(menus)) if (name.endsWith(`.${code}`)) out[name.slice(0, -code.length - 1)] = items;
    return out;
  });

  // <link rel="alternate" hreflang> on every page that has translations, including itself, and x-default for the default language
  kumi.on('page.head', (tags, { site, page, editor }) => {
    if (editor || !page || !isMulti(site.settings) || !page.group || !siteBase(site.settings)) return tags;
    const tr = translationsOf(site.pages, page, site.settings);
    const codes = Object.keys(tr);
    if (codes.length < 2) return tags;
    const link = (hreflang, p) => `<link rel="alternate" hreflang="${esc(hreflang)}" href="${esc(pageUrl(site, p))}">`;
    const d = defaultCode(site.settings);
    const lines = codes.map((c) => link(c, tr[c]));
    if (tr[d]) lines.push(link('x-default', tr[d]));
    return `${tags}${tags ? '\n' : ''}${lines.join('\n')}`;
  });

  // The same alternates in sitemap.xml
  kumi.on('files.extra', (files, { site }) => {
    const xml = files['sitemap.xml'];
    if (!xml || !isMulti(site.settings)) return files;
    const byUrl = new Map(site.pages.map((p) => [pageUrl(site, p), p]));
    const d = defaultCode(site.settings);
    const withAlt = xml.replace(/<url><loc>([^<]*)<\/loc><\/url>/g, (all, loc) => {
      const raw = loc.replace(/&amp;/g, '&');
      const p = byUrl.get(raw);
      if (!p?.group) return all;
      const tr = translationsOf(site.pages, p, site.settings);
      const codes = Object.keys(tr);
      if (codes.length < 2) return all;
      const alt = (h, q) => `<xhtml:link rel="alternate" hreflang="${esc(h)}" href="${esc(pageUrl(site, q))}"/>`;
      const links = codes.map((c) => alt(c, tr[c])).concat(tr[d] ? [alt('x-default', tr[d])] : []);
      return `<url><loc>${loc}</loc>${links.join('')}</url>`;
    });
    files['sitemap.xml'] = withAlt.replace(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    );
    return files;
  });

  // Preflight: pages missing a language version, mixed-up groups, addresses outside the language folder, untranslated header and footer
  kumi.on('preflight.checks', (groups, { site, pages }) => {
    const s = site.settings;
    if (!isMulti(s)) return groups;
    const langs = languagesOf(s);
    const d = defaultCode(s);
    const items = [];
    const add = (level, id, title, detail, fix) => items.push({ id, level, title, ...(detail ? { detail } : {}), ...(fix ? { fix } : {}) });
    const list = (xs) => xs.slice(0, 6).join(', ') + (xs.length > 6 ? ` and ${xs.length - 6} more` : '');
    const label = (p) => `“${p.title || p.slug}”`;
    const live = pages.filter((p) => !p.draft && p.slug !== '404' && p.pageType !== 'thanks');
    const known = new Set(langs.map((l) => l.code));

    const stray = live.filter((p) => p.lang && !known.has(p.lang));
    if (stray.length)
      add(
        'bad',
        'ml-unknown',
        `${stray.length} page${stray.length > 1 ? 's use' : ' uses'} a language that is not set up`,
        `${list(stray.map(label))}. They are built in the default language.`,
        { type: 'page', slug: stray[0].slug },
      );

    for (const l of langs.filter((x) => !x.isDefault)) {
      const missing = live.filter((p) => pageLang(p, s) === d && !translationsOf(live, p, s)[l.code]);
      if (!missing.length) continue;
      add(
        'warn',
        `ml-missing-${l.code}`,
        `${missing.length} page${missing.length > 1 ? 's have' : ' has'} no ${l.name} version`,
        list(missing.map(label)),
        { type: 'page', slug: missing[0].slug },
      );
    }
    const twins = new Map();
    for (const p of live) if (p.group) twins.set(`${p.group}|${pageLang(p, s)}`, [...(twins.get(`${p.group}|${pageLang(p, s)}`) || []), p]);
    const doubled = [...twins.values()].filter((x) => x.length > 1);
    if (doubled.length)
      add(
        'bad',
        'ml-double',
        'Two pages in one language are tied together as translations',
        list(doubled.map((x) => x.map(label).join(' and '))),
        { type: 'page', slug: doubled[0][0].slug },
      );
    const outside = live.filter((p) => pageLang(p, s) !== d && p.slug !== pageLang(p, s) && !p.slug.startsWith(`${pageLang(p, s)}/`));
    if (outside.length)
      add(
        'warn',
        'ml-folder',
        `${outside.length} page${outside.length > 1 ? 's are' : ' is'} not in the language folder`,
        `${list(outside.map(label))}. Their addresses don’t start with the language code, so they are easy to confuse with the default language.`,
        { type: 'page', slug: outside[0].slug },
      );
    if (!siteBase(s))
      add('warn', 'ml-address', 'hreflang tags need the site address', 'Set it in Site settings → Pages and addresses.', {
        type: 'settings',
        tab: 'pages',
      });
    for (const [what, doc] of [
      ['header', site.header],
      ['footer', site.footer],
    ]) {
      const have = Object.keys(doc?.i18n || {});
      const lacking = langs.filter((l) => !l.isDefault && have.length && !have.includes(l.code));
      if (lacking.length)
        add(
          'warn',
          `ml-${what}`,
          `The ${what} has no ${list(lacking.map((l) => l.name))} version`,
          `Pages in that language show the default ${what}.`,
        );
    }
    if (!items.length) add('ok', 'ml-ok', 'Every page has a version in each language');
    return [...groups, { id: 'languages', title: 'Languages', items }];
  });
};
