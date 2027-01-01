// Preflight: everything worth checking before a site goes live, read from a staged build (nothing is written to the output).
// analyze() is pure: it takes what stage() returned plus the publish settings, and returns groups of checks.
//   level: 'ok' (passed) · 'warn' (look at it) · 'bad' (fix before going live)
//   fix:   where the editor should take you: page, settings, style, a11y or newpage
import { countScript } from './stats.mjs';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { siteBase, isNotFound, isHidden } from './seo.mjs';
import { blockUsage } from './blocks.mjs';
import * as hooks from './hooks.mjs';
import { speller, visibleText, misspelt, parseIgnore } from './spell.mjs';
import { SERVICES } from '../editor/services.js';
import { compileThemeWithValues } from './styles.mjs';
import { activeOverrides, isVarRef, OV_FOR } from '../editor/overrides.js';

const walk = (d, base = '') =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]));
const strip = (html) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
const text = (html) =>
  strip(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const prop = (html, name) =>
  (html.match(new RegExp(`<meta[^>]+property=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i')) || [])[1] || '';
const meta = (html, name) => (html.match(new RegExp(`<meta[^>]+name=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i')) || [])[1] || '';
const decode = (s) =>
  String(s)
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
const list = (xs, n = 4) => xs.slice(0, n).join(', ') + (xs.length > n ? ` and ${xs.length - n} more` : '');
const label = (page) => (page.slug === 'index' ? 'Home' : page.title || page.slug);

// Contrast between two colors as WCAG measures it. Colors come back from the theme compiler as #hex or rgb()/rgba().
const toRgba = (c) => {
  c = String(c || '')
    .trim()
    .toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(c);
  if (m) return [...m[1]].map((x) => parseInt(x + x, 16)).concat(1);
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(c);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(m[2] ? parseInt(m[2], 16) / 255 : 1);
  m = /^rgba?\(([^)]+)\)$/.exec(c);
  if (m) {
    const n = m[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map(parseFloat);
    if (n.length >= 3 && n.slice(0, 3).every(Number.isFinite)) return [n[0], n[1], n[2], n[3] ?? 1];
  }
  return null;
};
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const lin = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export function contrastRatio(fg, bg) {
  const b = toRgba(bg);
  let f = toRgba(fg);
  if (!f || !b || b[3] < 1) return null;
  if (f[3] < 1)
    f = f
      .slice(0, 3)
      .map((v, i) => v * f[3] + b[i] * (1 - f[3]))
      .concat(1);
  const [hi, lo] = [lum(f), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// The color pairs the site's theme decides: [what it is, text variable, background variable]
const THEME_PAIRS = [
  ['Body text on the page', '@global-color', '@global-background'],
  ['Muted text on the page', '@global-muted-color', '@global-background'],
  ['Link text on the page', '@base-link-color', '@global-background'],
  ['Primary button text', '@button-primary-color', '@button-primary-background'],
  ['Primary button text when hovered', '@button-primary-hover-color', '@button-primary-hover-background'],
  ['Primary button text when pressed', '@button-primary-active-color', '@button-primary-active-background'],
  ['Secondary button text', '@button-secondary-color', '@button-secondary-background'],
  ['Secondary button text when hovered', '@button-secondary-hover-color', '@button-secondary-hover-background'],
  ['Secondary button text when pressed', '@button-secondary-active-color', '@button-secondary-active-background'],
  ['Body text in dark areas', '@inverse-global-color', '@page-background'],
  ['Muted text in dark areas', '@inverse-global-muted-color', '@page-background'],
  ['Primary button text in dark areas', '@inverse-button-primary-color', '@inverse-button-primary-background'],
  ['Primary button text in dark areas when hovered', '@inverse-button-primary-hover-color', '@inverse-button-primary-hover-background'],
  ['Primary button text in dark areas when pressed', '@inverse-button-primary-active-color', '@inverse-button-primary-active-background'],
  ['Secondary button text in dark areas', '@inverse-button-secondary-color', '@inverse-button-secondary-background'],
  [
    'Secondary button text in dark areas when hovered',
    '@inverse-button-secondary-hover-color',
    '@inverse-button-secondary-hover-background',
  ],
  [
    'Secondary button text in dark areas when pressed',
    '@inverse-button-secondary-active-color',
    '@inverse-button-secondary-active-background',
  ],
];
export const themeContrast = async (settings) => {
  const { values } = await compileThemeWithValues(
    settings,
    THEME_PAIRS.flatMap((p) => [p[1], p[2]]),
  );
  return THEME_PAIRS.flatMap(([name, fg, bg]) => {
    const ratio = contrastRatio(values[fg], values[bg]);
    return ratio == null ? [] : [{ name, ratio }];
  });
};

// Elements that set their own colors (the Overrides tab): where both halves of a pair are set on the same element,
// check them. Pairs with a half left to the site are not guessed at, since what they sit on depends on the section around them.
const OV_PAIRS = [
  ['text', 'bg', 'Text'],
  ['btn_text', 'btn_bg', 'Button text'],
];
export const overrideContrast = async (site) => {
  const found = [];
  const walkNode = (x, slug) => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach((y) => walkNode(y, slug));
    if (typeof x.slug === 'string' && x.layout) slug = x.slug;
    if (typeof x.type === 'string' && x.props?.ov_on && OV_FOR[x.type]) {
      const ov = Object.fromEntries(activeOverrides(x.type, x.props).map(([k]) => [k, x.props.ov[k]]));
      for (const [fg, bg, what] of OV_PAIRS)
        if (ov[fg] && ov[bg]) found.push({ name: `${what} on a ${x.type}`, fg: ov[fg], bg: ov[bg], slug });
      if (ov.btn_text && ov.btn_hover) found.push({ name: 'Button text on hover', fg: ov.btn_text, bg: ov.btn_hover, slug });
    }
    for (const [k, v] of Object.entries(x)) if (k !== 'settings') walkNode(v, slug);
  };
  walkNode(site, null);
  if (!found.length) return [];
  const vars = [...new Set(found.flatMap((f) => [f.fg, f.bg]).filter(isVarRef))];
  const values = vars.length ? (await compileThemeWithValues(site.settings, vars)).values : {};
  const css = (v) => (isVarRef(v) ? values[v] : v);
  return found.flatMap((f) => {
    const ratio = contrastRatio(css(f.fg), css(f.bg));
    return ratio == null ? [] : [{ name: f.name, ratio, slug: f.slug }];
  });
};

async function imageSize(siteDir, rel) {
  try {
    const m = await sharp(path.join(siteDir, rel)).metadata();
    return { w: m.width, h: m.height };
  } catch {
    return null;
  }
}

export const MANUAL = [
  [
    'domain',
    'The domain points at your host, and the site opens over https',
    'Open the real address in a private window. Look for the padlock.',
  ],
  [
    'redirect',
    'http:// and www redirect to the one address you use',
    "Done at the host, so Kumi can't see it. Without it search engines may count two copies of the site.",
  ],
  ['phone', 'Looked at on a phone and in a second browser', 'Menus, forms and videos are where it usually breaks.'],
  ['forms', 'Any contact form or checkout sent a real test message', 'Check it arrives, and that the thank-you page appears.'],
  ['backup', 'The source folder is backed up', 'Time Machine, a git repository or a copy elsewhere. The built output is not a backup.'],
  ['search', 'Site added to Google Search Console and the sitemap submitted', "Optional, but it shows you what Google can and can't read."],
];

export async function analyze({ dist, site, warnings, rendered, siteDir, publish, prefs = {}, drafts = [], muted = {} }) {
  const s = site.settings;
  const pages = rendered.map((r) => ({ ...r, indexable: !isHidden(site, r.page) }));
  const real = pages.filter((p) => !isNotFound(p.page));
  const groups = [];
  const G = (id, title) => {
    const g = { id, title, items: [] };
    groups.push(g);
    // `mute`: a key that lets this reminder be switched off. It names what the reminder is about, so a change brings it back.
    return (level, itemId, t, detail, fix, mute) =>
      g.items.push({
        id: itemId,
        level: mute && muted[mute] ? 'ok' : level,
        title: t,
        ...(detail ? { detail } : {}),
        ...(fix ? { fix } : {}),
        ...(mute ? { mute, ...(muted[mute] ? { muted: true } : {}) } : {}),
      });
  };

  // Colors: the theme's text and button colors against the colors they sit on
  const colors = G('colors', 'Colors');
  try {
    const weak = (await themeContrast(s)).filter((c) => c.ratio < 4.5);
    if (weak.length)
      colors(
        'warn',
        'contrast',
        `${weak.length === 1 ? 'A color pair is' : `${weak.length} color pairs are`} hard to read`,
        `${list(
          weak.map((c) => `${c.name} (${c.ratio.toFixed(1)} : 1)`),
          3,
        )}. Text needs at least 4.5 : 1 to be comfortable to read.`,
        { type: 'style' },
      );
    else colors('ok', 'contrast', 'Text and button colors are easy to read');
  } catch {
    /* the theme could not be read; the build itself reports that */
  }
  try {
    const weak = (await overrideContrast(site)).filter((c) => c.ratio < 4.5);
    if (weak.length)
      colors(
        'warn',
        'ov-contrast',
        `${weak.length === 1 ? 'An element sets colors that are' : `${weak.length} elements set colors that are`} hard to read`,
        `${list(
          weak.map((c) => `${c.name} (${c.ratio.toFixed(1)} : 1)`),
          3,
        )}. Set in an element's Overrides tab.`,
        weak[0].slug ? { type: 'page', slug: weak[0].slug } : { type: 'style' },
      );
  } catch {
    /* overrides could not be read */
  }

  // Search
  const search = G('search', 'Search');
  const base = siteBase(s);
  if (!base)
    search('bad', 'address', "The site address isn't set", 'Needed for canonical links, the sitemap and share cards.', {
      type: 'settings',
      tab: 'pages',
    });
  else if (!/^https:/i.test(base))
    search('bad', 'address', "The site address isn't https", `${base} should start with https://`, { type: 'settings', tab: 'pages' });
  else if (/localhost|127\.0\.0\.1|\.local\b|\.test\b/i.test(base))
    search('bad', 'address', 'The site address is a local one', base, { type: 'settings', tab: 'pages' });
  else search('ok', 'address', 'Site address is set and uses https');

  if (s.noindexSite)
    search(
      'bad',
      'hidden',
      'The whole site is hidden from search engines',
      'Turn off "Hide the whole site from search engines" when you are ready.',
      { type: 'settings', tab: 'search' },
    );
  else {
    const home = pages.find((p) => p.page.slug === 'index');
    const hiddenPages = real.filter((p) => !p.indexable).map((p) => label(p.page));
    if (home && !home.indexable)
      search('bad', 'hidden', 'The home page is hidden from search engines', '', { type: 'page', slug: 'index' });
    else if (hiddenPages.length)
      search(
        'warn',
        'hidden',
        `${hiddenPages.length} page${hiddenPages.length > 1 ? 's are' : ' is'} hidden from search`,
        list(hiddenPages),
        { type: 'page', slug: real.find((p) => !p.indexable).page.slug },
      );
    else search('ok', 'hidden', 'Nothing is hidden from search by mistake');
  }

  const seen = real.filter((p) => p.indexable);
  const noDesc = seen.filter((p) => !meta(p.html, 'description').trim());
  if (noDesc.length)
    search(
      'bad',
      'desc',
      `${noDesc.length} page${noDesc.length > 1 ? 's have' : ' has'} no description`,
      `${list(noDesc.map((p) => label(p.page)))}. Search results will show random text from the page.`,
      { type: 'page', slug: noDesc[0].page.slug },
    );
  else {
    const off = seen.filter((p) => {
      const n = decode(meta(p.html, 'description')).length;
      return n < 50 || n > 160;
    });
    if (off.length)
      search(
        'warn',
        'desc',
        `${off.length} description${off.length > 1 ? 's are' : ' is'} too short or too long`,
        `${list(off.map((p) => label(p.page)))}. Around 70 to 160 characters reads best.`,
        { type: 'page', slug: off[0].page.slug },
      );
    else search('ok', 'desc', 'Every page has a description of a good length');
  }
  const titleOf = (p) => decode((p.html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '').trim();
  const longT = seen.filter((p) => titleOf(p).length > 60 || !titleOf(p));
  const dupT = new Map();
  for (const p of seen) (dupT.get(titleOf(p)) || dupT.set(titleOf(p), []).get(titleOf(p))).push(p);
  const dups = [...dupT.values()].filter((x) => x.length > 1).flat();
  if (longT.length || dups.length)
    search(
      'warn',
      'titles',
      'Some page titles need a look',
      [
        longT.length ? `Too long or empty: ${list(longT.map((p) => label(p.page)))}.` : '',
        dups.length ? `Same title on: ${list(dups.map((p) => label(p.page)))}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
      { type: 'page', slug: (longT[0] || dups[0]).page.slug },
    );
  else search('ok', 'titles', 'Page titles are unique and short enough');

  const h1s = real.map((p) => ({ p, n: (strip(p.html).match(/<h1[\s>]/gi) || []).length })).filter((x) => x.n !== 1);
  if (h1s.length)
    search(
      'warn',
      'h1',
      `${h1s.length} page${h1s.length > 1 ? "s don't" : " doesn't"} have exactly one main heading (H1)`,
      list(h1s.map((x) => `${label(x.p.page)} (${x.n})`)),
      { type: 'page', slug: h1s[0].p.page.slug },
    );
  else search('ok', 'h1', 'One main heading (H1) on every page');

  // The same description on several pages tells search engines nothing about how they differ.
  const descOf = (p) => decode(meta(p.html, 'description')).trim().toLowerCase();
  const byDesc = new Map();
  for (const p of seen) if (descOf(p)) (byDesc.get(descOf(p)) || byDesc.set(descOf(p), []).get(descOf(p))).push(p);
  const sameDesc = [...byDesc.values()].filter((x) => x.length > 1).flat();
  if (sameDesc.length)
    search('warn', 'descdup', 'Several pages share one description', list(sameDesc.map((p) => label(p.page))), {
      type: 'page',
      slug: sameDesc[0].page.slug,
    });

  // "Click here" and "read more" say nothing about where a link goes, to search engines or to screen readers.
  const GENERIC = /^(click here|here|read more|more|learn more|link|this link|click|details|continue)$/i;
  const vague = real
    .map((p) => ({
      p,
      n: [...strip(p.html).matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].filter((m) =>
        GENERIC.test(
          decode(m[1].replace(/<[^>]+>/g, ' '))
            .replace(/\s+/g, ' ')
            .trim(),
        ),
      ).length,
    }))
    .filter((x) => x.n);
  if (vague.length)
    search(
      'warn',
      'linktext',
      `Vague link text on ${vague.length} page${vague.length > 1 ? 's' : ''}`,
      `${list(vague.map((x) => `${label(x.p.page)} (${x.n})`))}. Words like "click here" or "read more" don't say where the link goes. Name the destination instead.`,
      { type: 'page', slug: vague[0].p.page.slug },
    );
  else search('ok', 'linktext', 'Links say where they go');

  // A page nothing links to is hard for visitors and search engines to find.
  const hrefTo = (slug) =>
    new RegExp(`href=["'](?:[^"'#?]*/)?${slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:/index\\.html|\\.html|/)?(?:[#?][^"']*)?["']`, 'i');
  const orphans = seen.filter((p) => p.page.slug !== 'index' && !pages.some((o) => o !== p && hrefTo(p.page.slug).test(o.html)));
  if (orphans.length)
    search(
      'warn',
      'orphans',
      `${orphans.length} page${orphans.length > 1 ? 's have' : ' has'} no links pointing to ${orphans.length > 1 ? 'them' : 'it'}`,
      `${list(orphans.map((p) => label(p.page)))}. Add it to a menu or link to it from another page.`,
      { type: 'page', slug: orphans[0].page.slug },
    );
  else search('ok', 'orphans', 'Every page is linked from another page');

  // Very short pages rarely rank. The home page and pages with a form are left out because they are short on purpose.
  const mainText = (p) => visibleText((p.html.match(/<main[\s\S]*?<\/main>/i) || [p.html])[0]);
  const thin = seen.filter(
    (p) => p.page.slug !== 'index' && !/<form\b/i.test(p.html) && (mainText(p).match(/[\p{L}\p{N}'’-]+/gu) || []).length < 100,
  );
  if (thin.length)
    search(
      'warn',
      'thin',
      `${thin.length} page${thin.length > 1 ? 's have' : ' has'} very little text`,
      `${list(thin.map((p) => label(p.page)))}. Under about 100 words is thin for search. Fine if that's deliberate.`,
      { type: 'page', slug: thin[0].page.slug },
    );

  if (!pages.some((p) => isNotFound(p.page)))
    search(
      'warn',
      '404',
      'No 404 page',
      "Visitors who mistype an address see the host's plain error. Open a page’s settings and set its Page type to 404.",
      {
        type: 'newpage',
      },
    );
  else search('ok', '404', 'A 404 page exists');
  // A link to the 404 page itself is almost always left over from turning a page into the 404 page.
  const to404 = /["'(]\/404(?=["')#?\s])/;
  const where404 = [
    ...Object.entries(site.menus || {})
      .filter(([, v]) => to404.test(JSON.stringify(v)))
      .map(([k]) => `the ${k} menu`),
    ...(to404.test(JSON.stringify(site.header || {})) ? ['the header'] : []),
    ...(to404.test(JSON.stringify(site.footer || {})) ? ['the footer'] : []),
    ...site.pages.filter((p) => !isNotFound(p) && to404.test(JSON.stringify(p.layout || []))).map((p) => `“${p.title || p.slug}”`),
  ];
  if (where404.length)
    search(
      'warn',
      'link404',
      'Something links to the 404 page',
      `${list(where404)}. The 404 page is only for addresses that don't exist, so visitors shouldn't be sent there on purpose.`,
    );
  // A favicon can also come from <link> tags in the Head code or a snippet (such as a set of icon sizes), so look at what the pages really contain.
  const linkedFav = pages.some((x) =>
    /<link\b[^>]*\brel=["'][^"']*\bicon\b[^"']*["']/i.test((x.html.match(/<head[\s\S]*?<\/head>/i) || [''])[0]),
  );
  const hasFav =
    linkedFav ||
    !!s.favicon ||
    fs.existsSync(path.join(siteDir, 'static', 'favicon.ico')) ||
    fs.existsSync(path.join(siteDir, 'static', 'favicon.svg'));
  if (!hasFav) search('warn', 'favicon', 'No favicon', 'The little icon in the browser tab.', { type: 'settings', tab: 'general' });
  else search('ok', 'favicon', 'Favicon is set');
  if (base && !fs.existsSync(path.join(dist, 'sitemap.xml')))
    search('warn', 'sitemap', 'No sitemap.xml', 'It is switched off in Search and sharing.', { type: 'settings', tab: 'search' });
  else if (base) search('ok', 'sitemap', 'sitemap.xml and robots.txt are included');

  // Sharing
  const share = G('share', 'Sharing');
  const homePage = (pages.find((p) => p.page.slug === 'index') || pages[0])?.page;
  // Same rule the build uses for og:image: the page's own share image, else the site-wide one.
  const shareFor = (page) => page.shareImage || s.shareImage || '';
  const img = homePage ? shareFor(homePage) : '';
  let dim;
  const homeHtml = pages.find((p) => p.page === homePage)?.html || '';
  const drawn = !img && /\/share\/[\w-]+\.png/.test(prop(homeHtml, 'og:image') || '');
  if (drawn)
    share(
      'ok',
      'image',
      'Share cards are drawn for pages without an image',
      'Made from your logo, title and brand color (Site settings → Search and sharing).',
    );
  else if (!img)
    share('warn', 'image', 'No share image', 'Links shared on social media and in messages show no picture.', {
      type: 'settings',
      tab: 'search',
    });
  else if (/^https?:\/\//i.test(img)) share('ok', 'image', 'The share image is on another server', img);
  else {
    dim = await imageSize(siteDir, img);
    if (!dim) share('bad', 'image', "The share image can't be read", img, { type: 'settings', tab: 'search' });
    else if (dim.w < 1200 || dim.h < 630)
      share(
        'warn',
        'image',
        `The share image is ${dim.w} × ${dim.h}`,
        'Facebook and X look best with at least 1200 × 630, around 1.9 to 1 across.',
        { type: 'settings', tab: 'search' },
      );
    else if (dim.w / dim.h < 1.5 || dim.w / dim.h > 2.2)
      share('warn', 'image', `The share image is ${dim.w} × ${dim.h}`, 'Close to 1.9 to 1 across avoids awkward cropping.', {
        type: 'settings',
        tab: 'search',
      });
    else share('ok', 'image', `The share image is ${dim.w} × ${dim.h}`);
  }
  const noShareDesc = real.filter((p) => !(prop(p.html, 'og:description') || meta(p.html, 'description')));
  if (noShareDesc.length)
    share('warn', 'sharetext', 'Some pages have no text for share cards', list(noShareDesc.map((p) => label(p.page))), {
      type: 'page',
      slug: noShareDesc[0].page.slug,
    });
  else share('ok', 'sharetext', 'Every page has text for share cards');

  // Content
  const content = G('content', 'Content');
  const unedited = real.filter((p) => p.page.review);
  if (unedited.length)
    content(
      'bad',
      'starter',
      `${unedited.length} page${unedited.length > 1 ? 's are' : ' is'} still an unedited starter template`,
      list(unedited.map((p) => label(p.page))),
      { type: 'page', slug: unedited[0].page.slug },
    );
  const PLACEHOLDER = /lorem ipsum|dolor sit amet|\bTODO\b|\bTBD\b|your@email|name@example|@example\.(com|org)|\bplaceholder text\b/i;
  const ph = real.filter((p) => PLACEHOLDER.test(text(p.html)));
  if (ph.length)
    content(
      'bad',
      'placeholder',
      `Placeholder text on ${ph.length} page${ph.length > 1 ? 's' : ''}`,
      `${list(ph.map((p) => label(p.page)))}. Looks like "Lorem ipsum", TODO or an example address.`,
      { type: 'page', slug: ph[0].page.slug },
    );
  else content('ok', 'placeholder', 'No placeholder text found');
  const broken = warnings.filter((w) => /leads nowhere|points to a section that doesn't exist/.test(w));
  if (broken.length)
    content(
      'bad',
      'links',
      `${broken.length} broken link${broken.length > 1 ? 's or images' : ' or image'}`,
      list(
        broken.map((w) => w.replace(/^([^:]+): /, '$1 · ')),
        3,
      ),
    );
  else content('ok', 'links', 'No broken links or missing images');
  const unknown = warnings.filter((w) => /Unknown token/.test(w));
  if (unknown.length)
    content('bad', 'vars', "Tokens that don't exist", list([...new Set(unknown.map((w) => w.replace(/^[^:]+: /, '')))]), {
      type: 'settings',
      tab: 'tokens',
    });
  const local = real.filter((p) => /https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)|file:\/\//i.test(strip(p.html)));
  if (local.length)
    content('bad', 'local', 'Links that point at your own computer', list(local.map((p) => label(p.page))), {
      type: 'page',
      slug: local[0].page.slug,
    });
  // Toggle buttons that point at something that isn't on the same page
  const lostToggles = [];
  for (const p of real) {
    const ids = new Set([...p.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    const classes = new Set([...p.html.matchAll(/\sclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)));
    for (const m of p.html.matchAll(/data-toggle-target="([^"]*)"/g))
      for (const t of m[1].split(','))
        if (t && !(t[0] === '#' ? ids.has(t.slice(1)) : classes.has(t.slice(1)))) lostToggles.push(`${t} (${label(p.page)})`);
  }
  if (lostToggles.length)
    content(
      'warn',
      'toggle-targets',
      'A Toggle shows or hides something that isn’t on the page',
      `${list(lostToggles)}. Set that Anchor / ID or CSS class on the other element’s Advanced tab.`,
    );
  if (site.damaged?.length)
    content(
      'bad',
      'damaged-files',
      `${site.damaged.length} page file${site.damaged.length > 1 ? 's are' : ' is'} damaged and left out`,
      `${list(site.damaged)}. The file is cut short or isn't readable, so that page is missing from the build. Restore it from a backup or delete the file.`,
    );
  if (drafts.length)
    content(
      'warn',
      'drafts',
      `${drafts.length} draft page${drafts.length > 1 ? 's are' : ' is'} not being published`,
      `${list(drafts.map(label))}. They are left out of the build and the menus. Turn off “Draft” on the page’s Advanced tab when it is ready.`,
      undefined,
      `drafts:${drafts
        .map((p) => p.slug)
        .sort()
        .join(',')}`,
    );
  const bu = blockUsage({ ...site, pages: [...site.pages, ...(site.draftPages || [])] }); // a block used only on a draft page is still in use
  const lostBlocks = [...new Set(bu.missing.map((m) => `${m.label}${m.id ? ` (“${m.id}”)` : ''}`))];
  if (lostBlocks.length)
    content(
      'warn',
      'blocks-missing',
      'A Global block points at a block that isn’t there',
      `${list(lostBlocks)}. Choose a block, or remove the element.`,
    );
  const idleBlocks = [...bu.uses].filter(([, where]) => !where.length).map(([id]) => site.blocks[id]?.name || id);
  if (idleBlocks.length)
    content(
      'warn',
      'blocks-unused',
      `${idleBlocks.length} block${idleBlocks.length > 1 ? 's' : ''} no page uses`,
      `${list(idleBlocks)}. Place it with a Global block element, or delete it.`,
    );
  const big = fs.existsSync(path.join(siteDir, 'media'))
    ? fs
        .readdirSync(path.join(siteDir, 'media'))
        .filter((f) => /\.(png|jpe?g|gif|bmp|tiff?)$/i.test(f) && fs.statSync(path.join(siteDir, 'media', f)).size > 400 * 1024)
    : [];
  // With "Compress and resize images" on, the build shrinks JPEG, PNG and WebP, so only other kinds are worth a mention
  const heavy = s.imgCompress === false ? big : big.filter((f) => !/\.(png|jpe?g)$/i.test(f));
  if (heavy.length)
    content(
      'warn',
      'big',
      `${heavy.length} large image${heavy.length > 1 ? 's' : ''}`,
      `${list(heavy)}. ${s.imgCompress === false ? '“Compress and resize images” is off, so they load slowly.' : 'The build doesn’t shrink this kind of file, so save a smaller JPEG, PNG or WebP.'}`,
    );
  else content('ok', 'big', 'No oversized images');
  // Width and Height both set make a box of that shape and trim the picture to fit: flag it when they don't match the picture
  {
    const found = [];
    const seek = (nodes, where, slug) => {
      for (const n of Array.isArray(nodes) ? nodes : nodes?.layout || []) {
        const q = n.props || {};
        if (
          n.type === 'image' &&
          q.src &&
          Number(q.width) > 0 &&
          Number(q.height) > 0 &&
          !q.crop &&
          /^media\/.+\.(jpe?g|png|webp)$/i.test(q.src)
        )
          found.push({ n, where, slug });
        seek(n.children, where, slug);
      }
    };
    for (const pg of site.pages) seek(pg.layout, label(pg), pg.slug);
    seek(site.header, 'the header');
    seek(site.footer, 'the footer');
    const off = [];
    let first = null;
    for (const { n, where, slug } of found) {
      const sz = await imageSize(siteDir, n.props.src);
      if (!sz) continue;
      const box = Number(n.props.width) / Number(n.props.height),
        pic = sz.w / sz.h;
      if (Math.abs(box / pic - 1) > 0.03) {
        off.push(`${path.basename(n.props.src)} on ${where}`);
        first ||= slug;
      }
    }
    if (off.length)
      content(
        'warn',
        'img-shape',
        `${off.length} image${off.length > 1 ? 's are' : ' is'} trimmed to the wrong shape`,
        `${list(off)}. Width and Height are both set to a different shape than the picture, so its edges are cut off. Open the image, go to Settings and use Match picture, or empty the Height.`,
        first ? { type: 'page', slug: first } : undefined,
      );
  }
  const lint = rendered.reduce((n, r) => n + r.lint.length, 0);
  if (lint)
    content(
      'warn',
      'a11y',
      `${lint} accessibility problem${lint > 1 ? 's' : ''} in the quick check`,
      'The Accessibility scan finds more, and shows where.',
      { type: 'a11y' },
    );
  else content('ok', 'a11y', 'The quick accessibility check is clean');

  // Spelling
  const spelling = G('spelling', 'Spelling');
  const spell = prefs.spellCheck === false ? null : speller(s.lang || 'en');
  if (prefs.spellCheck === false) spelling('ok', 'spell-off', 'Spell check is turned off', 'You can turn it back on in Preferences.');
  else if (!spell)
    spelling('ok', 'lang', `Spell check covers English only for now`, `Your site language is "${s.lang}", so it was skipped.`);
  else {
    // Names that belong to the site are accepted: the site title, page titles and anything on the "Words to accept" list.
    const own = [s.title, ...real.map((p) => p.page.title)].join(' ');
    const ignore = parseIgnore(s.spellIgnore);
    for (const w of own.match(/[\p{L}'’-]+/gu) || []) ignore.add(w.toLowerCase().replace(/’/g, "'"));
    const said = new Set(); // headers and footers repeat on every page, so report a word once
    const hits = [];
    for (const p of real) {
      const found = misspelt(visibleText(p.html), spell, { ignore }).filter((e) => !said.has(e.word.toLowerCase()));
      found.forEach((e) => said.add(e.word.toLowerCase()));
      if (found.length) hits.push({ p, found });
    }
    if (!hits.length) spelling('ok', 'spell', 'No spelling mistakes found');
    for (const { p, found } of hits.slice(0, 12)) {
      const it = found.slice(0, 8).map((e) => (e.suggestions?.length ? `${e.word} (${e.suggestions[0]}?)` : e.word));
      spelling(
        'warn',
        `spell-${p.page.slug}`,
        `${label(p.page)}: ${found.length} word${found.length > 1 ? 's' : ''} to check`,
        `${it.join(', ')}${found.length > 8 ? ` and ${found.length - 8} more` : ''}. Names and terms that are right can be added to the words to accept.`,
        { type: 'page', slug: p.page.slug },
      );
      groups.at(-1).items.at(-1).words = found.slice(0, 8).map((e) => e.word);
    }
    if (hits.length > 12) spelling('warn', 'spell-more', `${hits.length - 12} more pages have words to check`, '');
  }

  // Speed: what can be settled from the settings and the markup. The build itself already sizes and orders pictures.
  const speed = G('speed', 'Speed');
  {
    const off = [];
    if (s.optimize === false) off.push('“Optimize the built site” is off, so CSS and scripts ship as many separate files');
    if (s.imgCompress === false) off.push('“Compress and resize images” is off, so pictures ship at full size');
    if (s.speedFixes === false) off.push('“Speed fixes for pictures” is off, so pictures can jump the page around while they load');
    if (off.length) speed('warn', 'speed-off', 'Some speed settings are off', `${off.join('. ')}. They're in Site settings → Performance.`);
    const slow = (s.fonts || []).filter((f) => f.file && !/\.woff2$/i.test(f.file));
    if (slow.length)
      speed(
        'warn',
        'fonts-woff2',
        `${slow.length} font file${slow.length > 1 ? 's aren’t' : ' isn’t'} WOFF2`,
        `${list(slow.map((f) => f.file))}. WOFF2 is about a third smaller than TTF or OTF and every current browser reads it.`,
      );
    const used = (s.fonts || []).filter((f) => f.file);
    if (used.length && !used.some((f) => f.preload))
      speed(
        'warn',
        'fonts-preload',
        'No font is preloaded',
        'Text shows in a fallback font until the font file arrives. Check “Preload” on the font used by headlines and body text in Site settings → Fonts.',
      );
    const blocking = [
      ...[
        s.headCode || '',
        ...(s.snippets || []).filter((x) => x.enabled !== false && x.location === 'head').map((x) => x.code || ''),
      ].flatMap((c) =>
        [...String(c).matchAll(/<script\b[^>]*\ssrc=[^>]*>/gi)]
          .map((m) => m[0])
          .filter((t) => !/\s(async|defer)\b|type=["']module/i.test(t)),
      ),
    ];
    if (blocking.length)
      speed(
        'warn',
        'head-scripts',
        `${blocking.length} script${blocking.length > 1 ? 's' : ''} in the head block the page from showing`,
        'A script tag with an outside address in the head holds up the whole page until it downloads. Add “async” or “defer” to it, or move it to the end of the body.',
      );
    if (!off.length && !slow.length && !blocking.length) speed('ok', 'speed-ok', 'Pictures, fonts and scripts are set up to load fast');
  }

  const privacy = G('privacy', 'Privacy and head');
  const code = [countScript(s), s.headCode, s.footCode, ...(s.snippets || []).filter((x) => x.enabled !== false).map((x) => x.code)].join(
    '\n',
  );
  // Only what a page actually loads (script, frame, link, image and CSS addresses, plus inline scripts), not links a visitor may click.
  const loads = (html) =>
    [...html.matchAll(/<(?:script|iframe|link|img|source|video|embed|object)\b[^>]*>/gi)].map((m) => m[0]).join('\n') +
    '\n' +
    [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n') +
    '\n' +
    [...html.matchAll(/(?:@import|url)\(?\s*["']?(?:https?:)?\/\/[^)"'\s;]+/gi)].map((m) => m[0]).join('\n');
  const everything = pages.map((p) => loads(p.html)).join('\n') + '\n' + code;
  const found = new Map();
  for (const [re, name, kind] of SERVICES) if (re.test(everything)) found.set(name, kind);
  const named = (kind) => [...found].filter(([, k]) => k === kind).map(([n]) => n);
  const trackers = named('tracker'),
    light = named('light'),
    embeds = named('embed'),
    fonts = named('font'),
    cdns = named('cdn');
  if (trackers.length)
    privacy(
      'warn',
      'trackers',
      `Tracking: ${list(trackers, 3)}`,
      'These set cookies or send visitor data to another company. In many places you need consent first.',
      { type: 'settings', tab: 'code' },
    );
  else if (light.length) privacy('ok', 'trackers', `Only privacy-friendly analytics: ${list(light)}`);
  else privacy('ok', 'trackers', 'No analytics or ad pixels');
  const outside = [...embeds, ...fonts, ...cdns];
  if (outside.length)
    privacy(
      'warn',
      'outside',
      `Loads from outside services: ${list(outside, 4)}`,
      "Each one sees your visitors' IP addresses. Hosting fonts and scripts on your own site avoids that.",
      { type: 'settings', tab: fonts.length && !embeds.length && !cdns.length ? 'fonts' : 'code' },
    );
  else privacy('ok', 'outside', 'Everything loads from your own site');
  // Where form answers are sent (a form posts what visitors type to that address)
  const formHosts = new Set();
  for (const p of pages)
    for (const m of p.html.matchAll(/<form\b[^>]*\saction=["']https:\/\/([^/"':?#]+)/gi)) formHosts.add(m[1].toLowerCase());
  if (formHosts.size)
    privacy(
      'warn',
      'formhosts',
      `Form answers go to: ${list([...formHosts], 3)}`,
      pages.some((p) => /data-captcha="true"/.test(p.html))
        ? 'That service receives whatever visitors type into the form, and the captcha comes from hCaptcha. Name both in your privacy policy.'
        : 'That service receives whatever visitors type into the form. Name it in your privacy policy.',
      { type: 'settings', tab: 'code' },
    );
  const hasPrivacyPage = site.pages.some((p) => /privacy|cookie|datenschutz|legal|terms/i.test(`${p.slug} ${p.title || ''}`));
  const hasForm = pages.some((p) => /<form[\s>]/i.test(p.html));
  if ((trackers.length || embeds.length || hasForm) && !hasPrivacyPage)
    privacy(
      'warn',
      'policy',
      'No privacy page',
      `You use ${[trackers.length && 'tracking', embeds.length && 'embedded services', hasForm && 'a form'].filter(Boolean).join(', ')}. A reminder rather than legal advice: most places expect a privacy page, and tracking usually needs a cookie notice.`,
      { type: 'newpage' },
    );
  else if (hasPrivacyPage) privacy('ok', 'policy', 'A privacy or legal page exists');
  else privacy('ok', 'policy', 'No tracking, embeds or forms, so no cookie notice is needed');

  // Security
  const sec = G('security', 'Security');
  if (publish?.method === 'ftp' && !publish.secure)
    sec(
      'bad',
      'ftp',
      'Publishing over plain FTP',
      'Your password and files travel unencrypted. Choose FTPS or SFTP under Site settings → Publishing.',
      { type: 'sitesettings' },
    );
  else if (!publish || publish.method === 'none')
    sec('warn', 'publish', "Publishing isn't set up for this site", 'Add where the files go under Site settings → Publishing.', {
      type: 'sitesettings',
    });
  else sec('ok', 'ftp', 'Publishing is set up' + (publish.method === 'ftp' ? ' over FTPS' : ''));
  if (s.securityHeaders === false)
    sec(
      'warn',
      'headers',
      'Security headers are switched off',
      'They stop other sites framing yours and limit what browsers guess about your files.',
      { type: 'settings', tab: 'server' },
    );
  else sec('ok', 'headers', 'Security headers are on');
  const mixed = [];
  for (const p of pages)
    if (
      /<(?:img|script|iframe|source|link|video|audio)\b[^>]*?\s(?:src|href|poster)=["']http:\/\//i.test(strip(p.html)) ||
      /url\(\s*["']?http:\/\//i.test(p.html)
    )
      mixed.push(p);
  if (mixed.length)
    sec(
      'bad',
      'mixed',
      'Images, scripts or frames load over plain http://',
      `${list(mixed.map((p) => label(p.page)))}. Browsers block or warn about these on an https site.`,
      { type: 'page', slug: mixed[0].page.slug },
    );
  else sec('ok', 'mixed', 'Nothing loads over plain http://');
  const SECRETS =
    /AKIA[0-9A-Z]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|sk_live_[0-9a-zA-Z]{16,}|ghp_[A-Za-z0-9]{30,}|xox[abp]-[A-Za-z0-9-]{20,}|AIza[0-9A-Za-z_-]{35}|-----BEGIN PGP PRIVATE/;
  const leaked = pages.filter((p) => SECRETS.test(p.html));
  if (leaked.length || SECRETS.test(code))
    sec(
      'bad',
      'secrets',
      'Something that looks like a secret key is in the page code',
      `${leaked.length ? list(leaked.map((p) => label(p.page))) : 'In your custom code'}. Anyone can read it. Remove it and change the key.`,
      { type: 'settings', tab: 'code' },
    );
  else sec('ok', 'secrets', 'No secret keys found in the pages');
  const forms = pages.flatMap((p) => [...p.html.matchAll(/<form\b[^>]*>/gi)].map((m) => ({ p, tag: m[0] })));
  const insecureForm = forms.filter((f) => /action=["']http:\/\//i.test(f.tag));
  const emptyForm = forms.filter((f) => !/action=["'][^"']+["']/i.test(f.tag));
  if (insecureForm.length)
    sec('bad', 'forms', 'A form sends data over plain http://', list(insecureForm.map((f) => label(f.p.page))), {
      type: 'page',
      slug: insecureForm[0].p.page.slug,
    });
  else if (emptyForm.length)
    sec(
      'warn',
      'forms',
      'A form has nowhere to send its data',
      `${list(emptyForm.map((f) => label(f.p.page)))}. A static site needs a form service address.`,
      { type: 'page', slug: emptyForm[0].p.page.slug },
    );
  else if (forms.length) sec('ok', 'forms', 'Forms send over https');
  const risky = walk(dist).filter((f) => /(^|\/)(\.env[^/]*|\.git(\/|$)|\.htpasswd|.*\.(sql|bak|pem|key|sqlite3?)|id_rsa)$/i.test(f));
  const noisy = walk(dist).filter((f) => /(^|\/)(\.DS_Store|Thumbs\.db|.*\.map)$/i.test(f));
  if (risky.length) sec('bad', 'files', 'Files that should never be published', `${list(risky)}. They are in the site's static folder.`);
  else if (noisy.length) sec('warn', 'files', 'Leftover files would be published', list(noisy));
  else sec('ok', 'files', 'No private or leftover files in the output');

  // Share previews (for the slider)
  const shares = [];
  for (const p of real) {
    const page = p.page;
    const image = shareFor(page);
    shares.push({
      slug: page.slug,
      label: label(page),
      title: decode(prop(p.html, 'og:title') || titleOf(p)),
      description: decode(prop(p.html, 'og:description') || meta(p.html, 'description')),
      image,
      size: image ? await imageSize(siteDir, image) : null,
      hidden: !p.indexable,
    });
  }

  // Plugins may add groups of checks (same shape as above): { id, title, items: [{ id, level: 'ok'|'warn'|'bad', title, detail?, fix? }] }
  const allGroups = hooks.run('preflight.checks', groups, { site, pages: real.map((p) => p.page), siteDir });
  const all = allGroups.flatMap((g) => g.items);
  return {
    groups: allGroups,
    manual: MANUAL.map(([id, title, detail]) => ({ id, title, detail })),
    shares,
    host: base ? new URL(base).host : '',
    siteTitle: s.title || '',
    counts: {
      bad: all.filter((i) => i.level === 'bad').length,
      warn: all.filter((i) => i.level === 'warn').length,
      ok: all.filter((i) => i.level === 'ok').length,
    },
  };
}
