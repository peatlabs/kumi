import fs from 'node:fs';
import { DEEPLINK_JS } from './deeplink.mjs';
import { MOTION_JS } from './motion.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ELEMENTS } from './elements.mjs';
import { esc, tag } from './h.mjs';
import { isPngFavicon, faviconTags } from './favicon.mjs';
import { SOURCES, sourceTokens } from './sources.mjs';
import { headTags } from './seo.mjs';

const INLINE_TYPES = new Set(['headline', 'text', 'site_title', 'table_builder']);   // the pencil edits these in place
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The active site: SITE is its source folder (pages/, partials/, settings.json, media/ ...) and DIST is where it is built.
// Both are live bindings; setSite() switches them while Kumi is running (see lib/sites.mjs).
export let SITE = '';
export let DIST = '';
export const setSite = (source, output) => {
  SITE = path.resolve(source);
  DIST = path.resolve(output || path.join(SITE, 'dist'));
};

export const clearSite = () => { SITE = ''; DIST = ''; };   // nothing open (e.g. the open site was removed from the list)

export const listDir = (sub, re) => {
  const d = path.join(SITE, sub);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => re.test(f)).sort() : [];
};

export const readJson = (f, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return fallback;
  }
};
export const writeJson = (f, data) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(data, null, 2) + '\n');
};


// Older pages stored an element's own "position" choice (switcher nav side, overlay text position) under the key "position",
// which is also the generic CSS Position setting. Move those values to their own keys when a document is read.
const OWN_POSITION = { switcher: ['nav_position', ['top', 'left', 'right']], overlay: ['overlay_position', ['cover', 'top', 'bottom', 'left', 'right']], overlay_slider: ['overlay_position', ['top', 'center', 'bottom', 'cover']] };
export function migrateNodes(list) {
  for (const n of list || []) {
    const m = OWN_POSITION[n.type], pr = n.props;
    if (m && pr && typeof pr.position === 'string' && m[1].includes(pr.position)) { if (pr[m[0]] == null) pr[m[0]] = pr.position; delete pr.position; }
    migrateNodes(n.children);
  }
  return list;
}
export const migrateDoc = (doc) => { if (doc && Array.isArray(doc.layout)) migrateNodes(doc.layout); return doc; };

export function loadSite() {
  const pagesDir = path.join(SITE, 'pages');
  const pages = fs.existsSync(pagesDir)
    ? fs.readdirSync(pagesDir).filter((f) => f.endsWith('.json')).map((f) => migrateDoc(readJson(path.join(pagesDir, f))))
    : [];
  return {
    settings: readJson(path.join(SITE, 'settings.json'), { title: 'My Site', lang: 'en', variables: {}, theme: {} }),
    menus: readJson(path.join(SITE, 'menus.json'), {}),
    header: migrateDoc(readJson(path.join(SITE, 'partials/header.json'), { layout: [] })),
    footer: migrateDoc(readJson(path.join(SITE, 'partials/footer.json'), { layout: [] })),
    pages: pages.sort((a, b) => (a.slug === 'index' ? -1 : b.slug === 'index' ? 1 : a.slug.localeCompare(b.slug))),
  };
}

// {{ variable }} substitution inside any string prop.
function resolveVars(value, vars, warn) {
  if (typeof value === 'string') {
    return value.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, k) => {
      if (k in vars) return String(vars[k]);
      warn(`Unknown variable {{${k}}}`);
      return '';
    });
  }
  return value;
}

export function pageHref(slug, ctx) {
  if (ctx.editor) return `#pb-nav:${slug}`;
  const s = slug.replace(/^\/+|\/+$/g, '');
  if (!s || s === 'index') return ctx.flat ? `${ctx.root}index.html` : ctx.root || './';
  if (ctx.flat) return `${ctx.root}${s}.html`;
  return `${ctx.root}${s}/${ctx.prettyUrls ? '' : 'index.html'}`;
}

// Build the render context for one page.
export function makeContext(site, page, { editor = false, root = '' } = {}) {
  const warnings = [];
  const vars = {
    year: new Date().getFullYear(),
    'site.title': site.settings.title,
    'page.title': page?.title ?? '',
    ...sourceTokens(site),
    ...(site.settings.variables || {}),
  };
  const ctx = {
    editor,
    root: editor ? '/' : root,
    prettyUrls: !!site.settings.prettyUrls,
    flat: site.settings.urlStyle === 'flat',
    warnings,
    page,
    site,
    vars,

    // Link / media URL resolver. "/about" → page link, "media/x.jpg" → relative to site root.
    url(u) {
      if (!u) return '';
      u = String(u).trim();
      if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u)) return u;
      const [p, hash = ''] = u.split('#');
      if (p.startsWith('/')) return pageHref(p, ctx) + (hash ? '#' + hash : '');
      return ctx.root + p.replace(/^\.?\//, '');
    },

    // Data from a source, for elements that list or tabulate it: ctx.rows('table', 'prices') → [{column: value}]
    rows(source, name) {
      try { return SOURCES[source]?.rows?.(site, name) || []; } catch (e) { warnings.push(`Source "${source}": ${e.message}`); return []; }
    },

    props(node) {
      const def = ELEMENTS[node.type] || {};
      const p = { ...(def.defaults || {}), ...(node.props || {}) };
      for (const k of Object.keys(p)) p[k] = resolveVars(p[k], vars, (w) => warnings.push(`${node.type}: ${w}`));
      return p;
    },

    items(node) {
      return (node.children || []).filter((c) => !c.props?.hidden).map((c) => ({ ...ctx.props(c), _node: c }));
    },

    // Render the children of an item node (items that act as containers, e.g. switcher panels)
    itemChildren(item) {
      return ctx.children(item._node);
    },

    children(node) {
      return (node.children || []).map((c) => ctx.render(c)).join('\n');
    },

    render(node) {
      const def = ELEMENTS[node.type];
      if (!def || !def.render || node.props?.hidden) return '';
      let html;
      try { html = def.render(ctx.props(node), ctx, node); } catch (e) {   // one broken element (or add-on) must not stop the page
        warnings.push(`${def.title || node.type}: ${e.message}`);
        html = ctx.editor ? `<div class="uk-alert uk-alert-danger">${esc(def.title || node.type)} could not be drawn: ${esc(e.message)}</div>` : '';
      }
      if (ctx.editor && !ctx.noIds) html = html.replace(/^(\s*<[a-zA-Z][a-zA-Z0-9]*)/, `$1 data-pb-id="${node.id}" data-pb-label="${String(node.props?.name || def.title || node.type).replace(/"/g, '')}"${INLINE_TYPES.has(node.type) ? ' data-pb-inline' : ''}`);
      return html;
    },

    menu(name, kind) {
      const items = site.menus[name] || [];
      const active = (href) => page && href && href.replace(/^\//, '') === (page.slug === 'index' ? '' : page.slug);
      const a = (i) => tag('a', { href: ctx.url(i.href || '#') }, esc(i.label));
      const li = (i, sub) => `<li${active(i.href) ? ' class="uk-active"' : ''}>${a(i)}${sub || ''}</li>`;

      if (kind === 'navbar') {
        const lis = items.map((i) => {
          if (!i.children?.length) return li(i);
          const sub = `<div class="uk-navbar-dropdown"><ul class="uk-nav uk-navbar-dropdown-nav">${i.children.map((c) => li(c)).join('')}</ul></div>`;
          return li(i, sub);
        });
        return `<ul class="uk-navbar-nav">${lis.join('')}</ul>`;
      }
      if (kind.startsWith('nav')) {
        const mod = kind === 'nav-primary' ? 'uk-nav-primary' : 'uk-nav-default';
        const lis = items.map((i) => {
          if (!i.children?.length) return li(i);
          return `<li class="uk-parent${active(i.href) ? ' uk-active' : ''}">${a(i)}<ul class="uk-nav-sub">${i.children.map((c) => li(c)).join('')}</ul></li>`;
        });
        return `<ul class="uk-nav ${mod}" uk-nav>${lis.join('')}</ul>`;
      }
      // subnav variants
      const mod = kind === 'subnav-divider' ? ' uk-subnav-divider' : kind === 'subnav-pill' ? ' uk-subnav-pill' : '';
      return `<ul class="uk-subnav${mod} uk-margin-remove-bottom">${items.map((i) => li(i)).join('')}</ul>`;
    },
  };
  return ctx;
}

const renderLayout = (layout, ctx) => (layout || []).map((n) => ctx.render(n)).join('\n');

// Basic accessibility checks on the final HTML of a page.
export function lintHtml(html) {
  const out = [];
  const body = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const imgs = [...body.matchAll(/<img\b[^>]*>/g)].filter((m) => !/\salt=/.test(m[0]));
  if (imgs.length) out.push(`${imgs.length} image(s) without alt text`);
  const levels = [...body.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  const h1s = levels.filter((l) => l === 1).length;
  if (h1s === 0) out.push('No <h1> on the page');
  if (h1s > 1) out.push(`${h1s} <h1> headings (use one)`);
  for (let i = 1; i < levels.length; i++) if (levels[i] > levels[i - 1] + 1) { out.push(`Heading level skips from h${levels[i - 1]} to h${levels[i]}`); break; }
  const empty = [...body.matchAll(/<a\b[^>]*>\s*<\/a>/g)].filter((m) => !/aria-label=/.test(m[0]));
  if (empty.length) out.push(`${empty.length} empty link(s) with no accessible name`);
  const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (dup.length) out.push(`Duplicate id(s): ${[...new Set(dup)].join(', ')}`);
  return out;
}

// Full HTML document for a page.
export function renderPage(site, page, opts = {}) {
  const ctx = makeContext(site, page, opts);
  const s = site.settings;
  const root = ctx.root;
  const showHeader = page.showHeader !== false;
  const showFooter = page.showFooter !== false;
  const dark = s.mode === 'dark';

  // In the editor the shared header/footer are read-only while a page is open (hover shows a pencil that opens them);
  // while the header/footer itself is open its elements are editable like any other.
  const own = ctx.editor && page.slug === '__header', ownFooter = ctx.editor && page.slug === '__footer';
  const shared = (kind, layout) => {
    const editable = !ctx.editor || (kind === 'header' ? own : ownFooter);
    ctx.noIds = !editable;
    const inner = renderLayout(layout, ctx);
    ctx.noIds = false;
    return `<${kind} class="tm-${kind}"${editable ? '' : ` data-pb-shared="${kind}" data-pb-label="${kind === 'header' ? 'Header' : 'Footer'}"`}>${inner}</${kind}>`;
  };
  const body = [
    `<a class="tm-skip" href="#main">Skip to main content</a>`,
    showHeader ? shared('header', site.header.layout) : '',
    `<main id="main" class="tm-main">${renderLayout(page.layout, ctx)}</main>`,
    showFooter ? shared('footer', site.footer.layout) : '',
  ].join('\n');

  // Links typed by hand in text ("/about") become the page's real address, so they work whatever the URL style or host.
  const slugs = new Set(site.pages.map((x) => x.slug));
  const pagesBody = body.replace(/(<a\b[^>]*?\shref=")(\/[^"#?]*)([#?][^"]*)?"/g, (all, pre, p, rest = '') => {
    const slug = p.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '') || 'index';
    return slugs.has(slug) ? `${pre}${esc(pageHref(slug, ctx))}${rest}"` : all;
  });

  const css = ['css/theme.css', ...listDir('css', /\.css$/i).map((f) => `css/${f}`)];
  const pageScripts = String(page.scripts || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const fontPreload = (s.fonts || []).filter((f) => f.preload).map((f) => `<link rel="preload" href="${root}fonts/${esc(f.file)}" as="font" crossorigin>`).join('\n');

  // Scripts & tracking snippets from Site settings. Never injected into the editor preview.
  const snippets = ctx.editor ? [] : (s.snippets || []).filter((x) => x.enabled !== false && String(x.code || '').trim());
  const headSnippets = snippets.filter((x) => x.location === 'head').map((x) => `<!-- ${esc(x.name || 'snippet')} -->\n${x.code}`).join('\n');
  const bodySnippets = snippets.filter((x) => x.location !== 'head').map((x) => `<!-- ${esc(x.name || 'snippet')} -->\n${x.code}`).join('\n');

  const title = page.pageTitle || (page.slug === 'index' || !page.title ? s.title : `${page.title} – ${s.title}`);
  const html = `<!DOCTYPE html>
<html lang="${esc(s.lang || 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${page.description ? `<meta name="description" content="${esc(page.description)}">\n` : ''}${ctx.editor ? '' : headTags(site, page, title, ctx.warnings) + '\n'}${dark ? '<meta name="color-scheme" content="dark">\n' : ''}${isPngFavicon(s) && !ctx.editor ? faviconTags(root) + '\n' : s.favicon ? `<link rel="icon" href="${esc(ctx.url(s.favicon))}">\n` : ''}${fontPreload ? fontPreload + '\n' : ''}${s.smoothScroll !== false ? '<style>html{scroll-behavior:smooth}@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}</style>\n' : ''}${css.map((c) => `<link rel="stylesheet" href="${root}${c}">`).join('\n')}
${headSnippets}
${s.headCode || ''}
</head>
<body class="${dark ? 'uk-light' : ''}">
${pagesBody}
<script src="${root}js/uikit.min.js"></script>
<script src="${root}js/uikit-icons.min.js"></script>
${ctx.hasMotion && !ctx.editor ? `<script data-kumi>${MOTION_JS}</script>\n` : ''}${ctx.hasDeepLinks && !ctx.editor ? `<script data-kumi>${DEEPLINK_JS}</script>\n` : ''}${pageScripts.map((x) => `<script src="${esc(ctx.url(x))}"></script>`).join('\n')}
${bodySnippets}
${s.footCode || ''}
</body>
</html>
`;
  return { html, warnings: [...new Set(ctx.warnings)], lint: lintHtml(html) };
}
