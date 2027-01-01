import fs from 'node:fs';
import { writeFileAtomic } from './atomic.mjs';
import { DEEPLINK_JS, SWITCHER_SELECT_JS } from './deeplink.mjs';
import { MOTION_JS } from './motion.mjs';
import { VIDEO_JS } from './videoembed.mjs';
import { FORM_JS } from './formjs.mjs';
import { HOTSPOT_JS } from './hotspotjs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ELEMENTS } from './elements.mjs';
import { esc } from './h.mjs';
import { customCss, overrideClass, addRootClass } from './fields.mjs';
import { overrideVars } from '../editor/overrides.js';
import { renderMenu } from './menus.mjs';
import { isPngFavicon, faviconTags } from './favicon.mjs';
import { SOURCES, sourceTokens } from './sources.mjs';
import { headTags } from './seo.mjs';
import { countScript, countClicks, statsCode } from './stats.mjs';
import { unsafeUrl, cleanProps } from './safe.mjs';
import { fontServiceTags } from './fontservice.mjs';
import { loadBlocks, blockLayout } from './blocks.mjs';
import { fillTokens, pageTitleText } from '../editor/title-format.js'; // shared with the editor, so both agree
import { normalizeTags, tagMark, expandTags } from '../editor/tags.js';
import * as hooks from './hooks.mjs';

const INLINE_TYPES = new Set(['headline', 'text', 'site_title', 'table_builder']); // the pencil edits these in place
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The active site: SITE is its source folder (pages/, partials/, settings.json, media/ ...) and DIST is where it is built.
// Both are live bindings. setSite() switches them while Kumi is running (see lib/sites.mjs).
export let SITE = '';
export let DIST = '';
export const setSite = (source, output) => {
  SITE = path.resolve(source);
  DIST = path.resolve(output || path.join(SITE, 'dist'));
};

export const clearSite = () => {
  SITE = '';
  DIST = '';
}; // nothing open (e.g. the open site was removed from the list)

export const listDir = (sub, re) => {
  const d = path.join(SITE, sub);
  return fs.existsSync(d)
    ? fs
        .readdirSync(d)
        .filter((f) => re.test(f))
        .sort()
    : [];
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
  writeFileAtomic(f, JSON.stringify(data, null, 2) + '\n');
};

// Older pages stored an element's own "position" choice (switcher nav side, overlay text position) under the key "position",
// which is also the generic CSS Position setting. Move those values to their own keys when a document is read.
const OWN_POSITION = {
  switcher: ['nav_position', ['top', 'left', 'right']],
  overlay: ['overlay_position', ['cover', 'top', 'bottom', 'left', 'right']],
  overlay_slider: ['overlay_position', ['top', 'center', 'bottom', 'cover']],
};
function migrateNodes(list) {
  for (const n of list || []) {
    // Sublayout became a row of columns nested in a column
    if (n.type === 'sublayout') {
      const pr = n.props || {};
      n.type = 'row';
      n.props = {
        column_gap: pr.gap || '',
        divider: pr.divider,
        match: pr.match,
        alignment: pr.alignment,
        anchor: pr.anchor,
        class: pr.class,
        name: pr.name,
      };
      for (const c of n.children || []) if (c.type === 'sublayout_item') c.type = 'column';
    }
    const m = OWN_POSITION[n.type],
      pr = n.props;
    if (m && pr && typeof pr.position === 'string' && m[1].includes(pr.position)) {
      if (pr[m[0]] == null) pr[m[0]] = pr.position;
      delete pr.position;
    }
    // one `margin` became separate space above / below. The old value is the space below
    if (pr && pr.margin !== undefined) {
      if (pr.margin_bottom === undefined) pr.margin_bottom = pr.margin;
      delete pr.margin;
    }
    // Text's own max width became the shared Max width / Box alignment
    if (n.type === 'text' && pr && pr.max_width !== undefined) {
      if (pr.max_width && pr.box_width == null) {
        pr.box_width = pr.max_width;
        if (pr.max_width_align) pr.box_align = pr.max_width_align;
      }
      delete pr.max_width;
      delete pr.max_width_align;
    }
    // the single "Visibility" choice became the "Hide on" checkboxes
    if (pr && pr.visibility !== undefined) {
      const m = {
        'uk-visible@m': ['phone', 'tablet_portrait'],
        'uk-hidden@m': ['tablet_landscape', 'desktop'],
        'uk-visible@l': ['phone', 'tablet_portrait', 'tablet_landscape'],
        'uk-hidden@l': ['desktop'],
      }[pr.visibility];
      if (m && pr.hide_on == null) pr.hide_on = m;
      if (m || !pr.visibility) delete pr.visibility;
    }
    migrateNodes(n.children);
  }
  return list;
}
// Saved presets hold single nodes, not whole pages
export const migratePresets = (list) => (list || []).map((x) => (x?.node ? (migrateNodes([x.node]), x) : x));
export const migrateDoc = (doc) => {
  if (doc && Array.isArray(doc.layout)) migrateNodes(doc.layout);
  return doc;
};

export function loadSite() {
  const pagesDir = path.join(SITE, 'pages');
  const pageDocs = fs.existsSync(pagesDir)
    ? fs
        .readdirSync(pagesDir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => ({ f, doc: migrateDoc(readJson(path.join(pagesDir, f))) }))
    : [];
  // A page file that is cut short or damaged is left out (and named in site.damaged) instead of stopping the whole site.
  // an address with "." or ".." parts would put the page's file outside the built site
  const usable = (doc) => doc && typeof doc.slug === 'string' && !/(^|[/\\])\.\.?([/\\]|$)/.test(doc.slug);
  const damaged = pageDocs.filter((x) => !usable(x.doc)).map((x) => `pages/${x.f}`);
  const pages = pageDocs.filter((x) => usable(x.doc)).map((x) => x.doc);
  const settings = readJson(path.join(SITE, 'settings.json'), { title: 'My Site', lang: 'en', variables: {}, theme: {} });
  if (settings.localRun) {
    // Local run structure: plain files side by side while building (moved into place afterward), a named home page, no web-server extras
    settings.urlStyle = 'local'; // pages that have pages under them are folder/index.html, the rest name.html
    settings.prettyUrls = false;
    settings.homeFile = homeFileOf(settings) || 'Start_Here';
  }
  return hooks.run('site.loaded', {
    settings,
    menus: readJson(path.join(SITE, 'menus.json'), {}),
    credits: readJson(path.join(SITE, 'credits.json'), {}),
    header: migrateDoc(readJson(path.join(SITE, 'partials/header.json'), { layout: [] })),
    footer: migrateDoc(readJson(path.join(SITE, 'partials/footer.json'), { layout: [] })),
    blocks: loadBlocks(SITE, migrateDoc),
    tags: normalizeTags(readJson(path.join(SITE, 'tags.json'), {})),
    damaged,
    pages: pages.sort((a, b) => (a.slug === 'index' ? -1 : b.slug === 'index' ? 1 : a.slug.localeCompare(b.slug))),
  });
}

// {{ variable }} substitution inside any string prop.
function resolveVars(value, vars, warn) {
  if (typeof value === 'string') {
    return value.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, k) => {
      if (k in vars) return String(vars[k]);
      warn(`Unknown token {{${k}}}`);
      return '';
    });
  }
  return value;
}

// The home page's file name when the site sets one (for sites opened from a folder, e.g. "Double Click First", saved as Double_Click_First.html); '' means index.
export const homeFileOf = (settings) =>
  String(settings?.homeFile || '')
    .trim()
    .replace(/\.html?$/i, '')
    .replace(/[\\/:*?"<>|\0]/g, '')
    .replace(/^[.\s]+|\s+$/g, '')
    .replace(/\s+/g, '_') // spaces become underscores, so the file name never needs %20 in an address
    .slice(0, 80);

// Slugs that have pages under them ("tutorials" when "tutorials/setup" exists): in the local layout these are folder/index.html.
export const folderSlugs = (pages) => {
  const all = new Set(pages.map((p) => p.slug));
  const out = new Set();
  for (const slug of all)
    for (let i = slug.indexOf('/'); i > 0; i = slug.indexOf('/', i + 1)) if (all.has(slug.slice(0, i))) out.add(slug.slice(0, i));
  return out;
};

export function pageHref(slug, ctx) {
  if (ctx.editor) return `#pb-nav:${slug}`;
  const s = slug.replace(/^\/+|\/+$/g, '');
  if ((!s || s === 'index') && ctx.homeFile) return `${ctx.root}${encodeURIComponent(ctx.homeFile)}.html`;
  if (!s || s === 'index') return ctx.flat ? `${ctx.root}index.html` : ctx.root || './';
  if (ctx.local) return `${ctx.root}${s}${ctx.folders?.has(s) ? '/index' : ''}.html`;
  if (ctx.flat) return `${ctx.root}${s}.html`;
  return `${ctx.root}${s}/${ctx.prettyUrls ? '' : 'index.html'}`;
}

// Build the render context for one page.
function makeContext(site, page, { editor = false, root = '' } = {}) {
  const warnings = [];
  const vars = hooks.run(
    'page.vars',
    {
      year: new Date().getFullYear(),
      'site.title': site.settings.title,
      'page.title': page?.title ?? '',
      ...sourceTokens(site),
      ...(site.settings.variables || {}),
    },
    { site, page, editor },
  );
  const menus = hooks.run('page.menus', site.menus, { site, page, editor });
  const ctx = {
    editor,
    menus, // the menus for this page (a language version has its own)
    root: editor ? '/' : root,
    prettyUrls: !!site.settings.prettyUrls,
    flat: site.settings.urlStyle === 'flat',
    local: site.settings.urlStyle === 'local',
    folders: site.settings.urlStyle === 'local' ? folderSlugs(site.pages) : null,
    homeFile: homeFileOf(site.settings),
    warnings,
    page,
    site,
    vars,
    tagNames: new Map(), // slug → the spelling an item used, for {{tags}}
    lang: page?.lang || '', // reserved: the language being built (blocks, menus and tokens will have translations later)

    // Text of a file inside the site folder (never outside it, never through a symlink), or null.
    readSiteFile(rel) {
      try {
        const base = fs.realpathSync(SITE);
        const f = fs.realpathSync(path.resolve(base, String(rel).replace(/^\/+/, '')));
        if (!f.startsWith(base + path.sep) || fs.statSync(f).size > 512 * 1024) return null;
        return fs.readFileSync(f, 'utf8');
      } catch {
        return null;
      }
    },

    // Link / media URL resolver. "/about" → page link, "media/x.jpg" → relative to site root.
    url(u) {
      if (!u) return '';
      u = String(u).trim();
      if (unsafeUrl(u)) {
        warnings.push('A link or file address that would run code was left out');
        return '#';
      }
      if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u)) return u;
      const [, p, query, hash] = /^([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/.exec(u);
      const tail = (query || '') + (hash && hash.length > 1 ? hash : '');
      if (p.startsWith('/')) {
        // "/about" is a page. A path with a file type, or into one of the file folders, is a file.
        const slug = p.replace(/^\/+|\/+$/g, '');
        const file = !site.pages.some((x) => x.slug === slug) && (/^(media|fonts|css|js)\//.test(slug) || /\.[a-z0-9]{1,8}$/i.test(slug));
        return (file ? ctx.root + slug : pageHref(p, ctx)) + tail;
      }
      return ctx.root + p.replace(/^\.?\//, '') + (query || '') + (hash || '');
    },

    // Data from a source, for elements that list or tabulate it: ctx.rows('table', 'prices') → [{column: value}]
    rows(source, name) {
      try {
        return SOURCES[source]?.rows?.(site, name) || [];
      } catch (e) {
        warnings.push(`Source "${source}": ${e.message}`);
        return [];
      }
    },

    props(node) {
      const def = ELEMENTS[node.type] || {};
      const p = { ...(def.defaults || {}), ...(node.props || {}) };
      // an item that has tags can show them anywhere in its text with {{tags}}
      const v = def.fields?.tags && !('tags' in vars) ? { ...vars, tags: tagMark(p.tags, ctx.tagNames) } : vars;
      for (const k of Object.keys(p)) p[k] = resolveVars(p[k], v, (w) => warnings.push(`${node.type}: ${w}`));
      return cleanProps(def, p, (w) => warnings.push(`${node.type}: ${w}`));
    },

    items(node) {
      return (node.children || []).filter((c) => !c.props?.hidden).map((c) => ({ ...ctx.props(c), _node: c }));
    },

    // Render the children of an item node (items that act as containers, e.g. switcher panels)
    itemChildren(item) {
      ctx.colDepth = (ctx.colDepth || 0) + 1; // a Row inside an item is a plain grid, without a container of its own
      const out = ctx.children(item._node);
      ctx.colDepth--;
      return out;
    },

    children(node) {
      return (node.children || []).map((c) => ctx.render(c)).join('\n');
    },

    // The content of a global block, drawn in place. A block that contains itself (directly or through another) is skipped.
    block(id) {
      const b = site.blocks?.[id];
      if (!b) return null;
      const stack = (ctx.blockStack ||= []);
      if (stack.includes(id)) {
        warnings.push(`The block “${b.name || id}” contains itself.`);
        return '';
      }
      stack.push(id);
      const was = ctx.noIds;
      const depth = ctx.colDepth;
      ctx.colDepth = 0; // a block's rows keep their own width setting even when the Global element sits in a column
      if (ctx.editor) ctx.noIds = true; // the block is edited in its own window, not inside the page
      try {
        const html = (blockLayout(b, ctx.lang) || []).map((n) => ctx.render(n)).join('\n');
        return ctx.editor || stack.length > 1 ? html : ownIds(html, (ctx.blockIds ||= new Map()));
      } finally {
        ctx.noIds = was;
        ctx.colDepth = depth;
        stack.pop();
      }
    },

    render(node) {
      const def = ELEMENTS[node.type];
      if (!def || !def.render || node.props?.hidden) return '';
      let html;
      try {
        html = def.render(ctx.props(node), ctx, node);
      } catch (e) {
        // one broken element (or add-on) must not stop the page
        warnings.push(`${def.title || node.type}: ${e.message}`);
        html = ctx.editor
          ? `<div class="uk-alert uk-alert-danger">${esc(def.title || node.type)} could not be drawn: ${esc(e.message)}</div>`
          : '';
      }
      html = expandTags(html, site.tags, ctx.tagNames);
      if (node.props?.ov_on) {
        // An image's border goes on the frame or the picture itself, so it follows their rounded corners
        const at = node.type === 'image' ? html.search(/<div[^>]*\sclass="(?:[^"]* )?tm-frame[ "]|<(?:img|svg)\b/) : 0;
        const from = Math.max(at, 0);
        html = html.slice(0, from) + addRootClass(html.slice(from), overrideClass(node.type, ctx.props(node)));
      }
      // Start hidden: the page opens with this element hidden (the editor only marks it, so it can still be edited)
      if (node.props?.start_hidden)
        html = html.replace(/^(\s*<[a-zA-Z][a-zA-Z0-9]*)/, `$1${ctx.editor ? '' : ' hidden'} data-start-hidden`);
      if (ctx.editor && !ctx.noIds)
        html = html.replace(
          /^(\s*<[a-zA-Z][a-zA-Z0-9]*)/,
          `$1 data-pb-id="${node.id}" data-pb-type="${node.type}" data-pb-label="${String(node.props?.name || def.title || node.type).replace(/"/g, '')}"${INLINE_TYPES.has(node.type) ? ' data-pb-inline' : ''}`,
        );
      return html;
    },

    menu(name, kind, extra = []) {
      return renderMenu(ctx, [...(menus[name] || []), ...extra], kind, page);
    },
  };
  return ctx;
}

// A block placed twice on a page would repeat its ids, and the second button would then open the first box. From the
// second placing on, each repeated id gets a number, and the links to it inside that copy are changed to match.
function ownIds(html, seen) {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const renamed = new Map();
  for (const id of ids) {
    const n = (seen.get(id) || 0) + 1;
    seen.set(id, n);
    if (n > 1) renamed.set(id, `${id}-${n}`);
  }
  if (!renamed.size) return html;
  return html.replace(/<[a-zA-Z][^>]*>/g, (tagText) =>
    tagText.replace(
      /(\s(id|for|list|data-kumi-sw|data-hs-dot|data-hs-next|data-hs-prev|aria-controls|aria-labelledby|aria-describedby|href|uk-toggle|uk-tab|uk-switcher|data-uk-toggle)=")([^"]*)"/g,
      (m, start, name, value) => {
        if (name === 'id' || name === 'for' || name === 'list' || name === 'data-kumi-sw' || name.startsWith('data-hs-'))
          return `${start}${renamed.get(value) || value}"`;
        if (name.startsWith('aria-'))
          return `${start}${value
            .split(' ')
            .map((v) => renamed.get(v) || v)
            .join(' ')}"`;
        return `${start}${value.replace(/#([\w-]+)/g, (x, id) => (renamed.has(id) ? `#${renamed.get(id)}` : x))}"`;
      },
    ),
  );
}

const renderLayout = (layout, ctx) => (layout || []).map((n) => ctx.render(n)).join('\n');

// Basic accessibility checks on the final HTML of a page.
function lintHtml(html) {
  const out = [];
  const body = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const imgs = [...body.matchAll(/<img\b[^>]*>/g)].filter((m) => !/\salt=/.test(m[0]));
  if (imgs.length) out.push(`${imgs.length} image(s) without alt text`);
  const levels = [...body.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  const h1s = levels.filter((l) => l === 1).length;
  if (h1s === 0) out.push('No <h1> on the page');
  if (h1s > 1) out.push(`${h1s} <h1> headings (use one)`);
  for (let i = 1; i < levels.length; i++)
    if (levels[i] > levels[i - 1] + 1) {
      out.push(`Heading level skips from h${levels[i - 1]} to h${levels[i]}`);
      break;
    }
  const empty = [...body.matchAll(/<a\b[^>]*>\s*<\/a>/g)].filter((m) => !/aria-label=/.test(m[0]));
  if (empty.length) out.push(`${empty.length} empty link(s) with no accessible name`);
  const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (dup.length) out.push(`Duplicate id(s): ${[...new Set(dup)].join(', ')}`);
  return out;
}

// Site color variables any element's style overrides link to. The theme stylesheet defines a custom property for each.
export function siteOverrideVars(site) {
  const out = new Set();
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach((y) => walk(y));
    if (typeof x.type === 'string' && x.props?.ov_on) for (const v of overrideVars(x.type, x.props)) out.add(v);
    for (const [k, v] of Object.entries(x)) if (k !== 'settings') walk(v);
  };
  walk(site);
  return [...out].sort();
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
  const own = ctx.editor && page.slug === '__header',
    ownFooter = ctx.editor && page.slug === '__footer';
  const shared = (kind, layout) => {
    const editable = !ctx.editor || (kind === 'header' ? own : ownFooter);
    ctx.noIds = !editable;
    ctx.shared = kind;
    const inner = renderLayout(layout, ctx);
    ctx.shared = false;
    ctx.noIds = false;
    return `<${kind} class="tm-${kind}"${editable ? '' : ` data-pb-shared="${kind}" data-pb-label="${kind === 'header' ? 'Header' : 'Footer'}"`}>${inner}</${kind}>`;
  };
  customCss.rules = new Map();
  const body = [
    `<a class="tm-skip" href="#main">Skip to main content</a>`,
    showHeader && !ownFooter ? shared('header', blockLayout(site.header, ctx.lang)) : '',
    own || ownFooter ? '' : `<main id="main" class="tm-main">${renderLayout(page.layout, ctx)}</main>`,
    showFooter && !own ? shared('footer', blockLayout(site.footer, ctx.lang)) : '',
  ].join('\n');

  // The editor's preview swaps this one in place, so it has a name there
  const customStyle = customCss.rules.size
    ? `<style${ctx.editor ? ' id="kumi-page-css"' : ''}>${[...customCss.rules.values()].join('')}</style>\n`
    : '';
  customCss.rules = null;

  // Links typed by hand in text ("/about") become the page's real address, so they work whatever the URL style or host.
  const slugs = new Set(site.pages.map((x) => x.slug));
  const pagesBody = body.replace(/(<a\b[^>]*?\shref=")(\/[^"#?]*)([#?][^"]*)?"/g, (all, pre, p, rest = '') => {
    const slug = p.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '') || 'index';
    return slugs.has(slug) ? `${pre}${esc(pageHref(slug, ctx))}${rest}"` : all;
  });

  const css = ['css/theme.css', ...listDir('css', /\.css$/i).map((f) => `css/${f}`)];
  const pageScripts = String(page.scripts || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  const fontServices = fontServiceTags(s.fontServices, esc);
  const fontPreload = (s.fonts || [])
    .filter((f) => f.preload)
    .map((f) => `<link rel="preload" href="${root}fonts/${esc(f.file)}" as="font" crossorigin>`)
    .join('\n');

  // Scripts & tracking snippets from Site settings. Never injected into the editor preview.
  const snippets = ctx.editor ? [] : (s.snippets || []).filter((x) => x.enabled !== false && String(x.code || '').trim());
  const headSnippets = snippets
    .filter((x) => x.location === 'head')
    .map((x) => `<!-- ${esc(x.name || 'snippet')} -->\n${x.code}`)
    .join('\n');
  const bodySnippets = snippets
    .filter((x) => x.location !== 'head')
    .map((x) => `<!-- ${esc(x.name || 'snippet')} -->\n${x.code}`)
    .join('\n');

  // Tokens ({{company}}, {{site.title}} ...) work in the title and in the meta description and share fields
  const warnToken = (k) => ctx.warnings.push(`${page.slug}: Unknown token {{${k}}}`);
  const fill = (v) => (typeof v === 'string' && v.includes('{{') ? fillTokens(v, ctx.vars, { onUnknown: warnToken }) : v);
  const title = pageTitleText(page, s, ctx.vars, { onUnknown: warnToken });
  page = { ...page, description: fill(page.description), shareTitle: fill(page.shareTitle), shareDescription: fill(page.shareDescription) };
  const pageLang = hooks.run('page.lang', page.lang || s.lang || 'en', { site, page });
  const extraHead = hooks.run('page.head', '', { site, page, editor: !!ctx.editor });
  const html0 = `<!DOCTYPE html>
<html lang="${esc(pageLang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${page.description ? `<meta name="description" content="${esc(page.description)}">\n` : ''}${ctx.editor ? '' : headTags(site, page, title, ctx.warnings) + '\n'}${extraHead ? extraHead + '\n' : ''}${dark ? '<meta name="color-scheme" content="dark">\n' : ''}${isPngFavicon(s) && !ctx.editor ? faviconTags(root) + '\n' : s.favicon ? `<link rel="icon" href="${esc(ctx.url(s.favicon))}">\n` : ''}${fontPreload ? fontPreload + '\n' : ''}${s.smoothScroll !== false ? '<style>html{scroll-behavior:smooth}@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}</style>\n' : ''}${css.map((c) => `<link rel="stylesheet" href="${root}${c}">`).join('\n')}
${fontServices ? fontServices + '\n' : ''}${customStyle}
${!ctx.editor && /uk-navbar-dropdown|uk-offcanvas|uk-drop(down)?\b/.test(pagesBody) ? '<noscript><style>.uk-navbar-dropdown:not(.uk-drop),[uk-dropdown]:not(.uk-drop),[uk-drop]:not(.uk-drop),[uk-offcanvas]:not(.uk-offcanvas){display:block}</style></noscript>' : ''}
${headSnippets}
${s.headCode || ''}
</head>
<body class="${dark ? 'uk-light' : ''}">
${pagesBody}
<script src="${root}js/uikit.min.js"></script>
<script src="${root}js/uikit-icons.min.js"></script>
${ctx.hasHotspotCards ? `<script data-kumi>${HOTSPOT_JS}</script>\n` : ''}${ctx.hasMotion && !ctx.editor ? `<script data-kumi>${MOTION_JS}</script>\n` : ''}${ctx.hasVideoFacade && !ctx.editor ? `<script data-kumi>${VIDEO_JS}</script>\n` : ''}${ctx.hasForm && !ctx.editor ? `<script data-kumi>${FORM_JS}</script>\n` : ''}${ctx.hasDeepLinks && !ctx.editor ? `<script data-kumi>${DEEPLINK_JS}</script>\n` : ''}${ctx.hasSwitcherSelect && !ctx.editor ? `<script data-kumi>${SWITCHER_SELECT_JS}</script>\n` : ''}${pageScripts.map((x) => `<script src="${esc(ctx.url(x))}"></script>`).join('\n')}
${ctx.editor ? '' : countScript(s)}
${bodySnippets}
${s.footCode || ''}
</body>
</html>
`;
  const counted = !ctx.editor && statsCode(s) && s.statsClicks !== false ? countClicks(html0) : html0;
  const html = hooks.run('page.html', counted, { site, page, editor: !!ctx.editor });
  return { html, warnings: [...new Set(ctx.warnings)], lint: lintHtml(html) };
}
