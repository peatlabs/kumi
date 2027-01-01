// Site settings window: the side list of sections and the HTML of each one.
// Every control keeps its data-s / data-sc / data-sp / data-sn / data-fn attribute, so the saving code in app.js is unchanged.

import { SERVICES } from './services.js';
import { titleFormats, pageTitleText, TITLE_LIMIT, SEPARATORS } from './title-format.js';
import { CARD_LAYOUTS, CARD_LOGO } from './sharecard-info.js';

const I = {
  sliders: '<path d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7"/><circle cx="10.5" cy="4.5" r="1.5"/><circle cx="5.5" cy="11.5" r="1.5"/>',
  sitemap:
    '<rect x="6" y="2" width="4" height="3" rx=".6"/><rect x="1.5" y="11" width="4" height="3" rx=".6"/><rect x="10.5" y="11" width="4" height="3" rx=".6"/><path d="M8 5v3M3.5 11V8h9v3"/>',
  share:
    '<circle cx="4" cy="8" r="1.6"/><circle cx="12" cy="3.5" r="1.6"/><circle cx="12" cy="12.5" r="1.6"/><path d="M5.5 7.2l5-2.9M5.5 8.8l5 2.9"/>',
  bolt: '<path d="M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z"/>',
  pencil: '<path d="M10.8 2.7l2.5 2.5-7.6 7.6-3.2.7.7-3.2zM9.5 4l2.5 2.5"/>',
  cloud: '<path d="M4.8 11.5a3.1 3.1 0 01-.2-6.2 4 4 0 017.7 1.1 2.6 2.6 0 01-.5 5.1M8 14V8M5.8 10L8 7.8 10.2 10"/>',
  server:
    '<rect x="2" y="2.5" width="12" height="4.5" rx="1"/><rect x="2" y="9" width="12" height="4.5" rx="1"/><path d="M4.5 4.75h.01M4.5 11.25h.01"/>',
  type: '<path d="M3 4.5V3h10v1.5M8 3v10M6 13h4"/>',
  braces:
    '<path d="M6 2.5c-1.5 0-2 .6-2 2v2c0 .8-.5 1.5-1.5 1.5.9 0 1.5.7 1.5 1.5v2c0 1.4.5 2 2 2M10 2.5c1.5 0 2 .6 2 2v2c0 .8.5 1.5 1.5 1.5-1 0-1.5.7-1.5 1.5v2c0 1.4-.5 2-2 2"/>',
  code: '<path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5M9 3l-2 10"/>',
  image: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="5.5" cy="6.5" r="1"/><path d="M2.5 12l3.5-3.5 2.5 2.5 2-2 3 3"/>',
  table: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 6.5h12M2 10h12M6.5 3v10"/>',
  shield: '<path d="M8 1.5l5 2v4c0 3-2 5.2-5 7-3-1.8-5-4-5-7v-4z"/><path d="M6 8l1.5 1.5L10.5 6.5"/>',
  file: '<path d="M4 1.5h5l3.5 3.5v9.5H4zM9 1.5V5h3.5M6.5 8.5L5.5 10l1 1.5M9.5 8.5l1 1.5-1 1.5"/>',
  folder: '<path d="M1.5 4.5v8.5h13V5.5H8L6.5 3.5h-5z"/>',
  id: '<rect x="2" y="3.5" width="12" height="9" rx="1.5"/><circle cx="6" cy="8" r="1.5"/><path d="M9.5 7h3M9.5 9.5h2"/>',
  sun: '<circle cx="8" cy="8" r="3"/><path d="M8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1"/>',
  spell: '<path d="M2 11l3-8 3 8M3 8.5h4M10 9l2 2 3-4"/>',
  form: '<path d="M3 2.5h10v11H3zM5.5 5.5h5M5.5 8h5M5.5 10.5h2.5"/>',
  arrow: '<path d="M2 8h10M9 4.5L12.5 8 9 11.5"/>',
  home: '<path d="M2 7.5L8 2.5l6 5M3.5 6.5V13h9V6.5"/>',
  search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>',
  globe: '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2 1.8 3 3.8 3 6s-1 4.2-3 6c-2-1.8-3-3.8-3-6s1-4.2 3-6z"/>',
  link: '<path d="M6.5 9.5a2.5 2.5 0 003.5 0l2.5-2.5a2.5 2.5 0 00-3.5-3.5L8 4.5M9.5 6.5a2.5 2.5 0 00-3.5 0L3.5 9a2.5 2.5 0 003.5 3.5L8 11.5"/>',
  lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/>',
  plug: '<path d="M6 2v3M10 2v3M4.5 5h7v2.5a3.5 3.5 0 01-7 0zM8 11v3"/>',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>',
  chart: '<path d="M2.5 13.5h11M4.5 13V8M8 13V4M11.5 13V9.5"/>',
  tag: '<path d="M2 8.5V2.5h6l6 6-6 6z"/><circle cx="5" cy="5.5" r="1"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  circle: '<circle cx="8" cy="8" r="5.5" stroke-dasharray="2 2"/>',
  git: '<circle cx="4.5" cy="4" r="1.6"/><circle cx="4.5" cy="12" r="1.6"/><circle cx="11.5" cy="6.5" r="1.6"/><path d="M4.5 5.6v4.8M11.5 8.1c0 2-2 2.4-5.4 3"/>',
};
import { installedFamilies, FALLBACKS } from './fontstacks.js';
import { siteFontRoles, familyList } from './site-fonts.js';

// Font sets: named choices for the Style tab's font menus
function fontSetsHtml(s, h) {
  const fams = installedFamilies(s);
  const opts = (cur, blank) =>
    `${blank ? '<option value="">None</option>' : !fams.length && !cur ? '<option value="" disabled selected>No fonts installed yet</option>' : ''}${fams.map((f) => `<option value="${h(f)}"${f === cur ? ' selected' : ''}>${h(f)}</option>`).join('')}${cur && !fams.includes(cur) ? `<option value="${h(cur)}" selected>${h(cur)} (not installed)</option>` : ''}`;
  const sets = s.fontSets || [];
  if (!sets.length) return '<div class="empty">No font sets yet. System fonts and each font above are always in the menu.</div>';
  return (
    `<div class="fsrow fshead"><span>Name</span><span>First font</span><span>Second font</span><span>Fallback</span><span></span></div>` +
    sets
      .map(
        (
          f,
          i,
        ) => `<div class="fsrow"><input data-fset="${i}:name" value="${h(f.name || '')}" placeholder="Name, e.g. Brand pair" aria-label="Font set name">
          <select data-fset="${i}:f0" aria-label="First font">${opts((f.families || [])[0], false)}</select>
          <select data-fset="${i}:f1" aria-label="Second font">${opts((f.families || [])[1], true)}</select>
          <select data-fset="${i}:fallback" aria-label="Fallback">${FALLBACKS.map(([k, l]) => `<option value="${k}"${(f.fallback || 'sans') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <button class="btn small danger" data-fsetdel="${i}" title="Delete this font set">✕</button></div>`,
      )
      .join('')
  );
}

export const icon = (k, size = 16) =>
  `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || ''}</svg>`;

// The side list. [id, label, icon]
export const GROUPS = [
  {
    title: '',
    items: [
      ['general', 'General', 'sliders'],
      ['pages', 'Pages and addresses', 'sitemap'],
      ['search', 'Search and sharing', 'share'],
      ['google', 'Google Search', 'search'],
      ['performance', 'Performance', 'bolt'],
    ],
  },
  {
    title: 'Publishing',
    items: [
      ['publishing', 'Publishing', 'cloud'],
      ['server', 'Server', 'server'],
    ],
  },
  {
    title: 'Design and code',
    items: [
      ['fonts', 'Fonts', 'type'],
      ['tokens', 'Tokens', 'braces'],
      ['code', 'Code', 'code'],
      ['stats', 'Statistics', 'search'],
      ['media', 'Media', 'image'],
      ['data', 'Data', 'table'],
    ],
  },
];
import { EXT } from './plugin-ui.js';
import { renderGoogle } from './google-search.js';
import { statsSettingsHtml } from './stats-panel.js';
const SECTION_IDS_BASE = GROUPS.flatMap((g) => g.items.map((i) => i[0]));
export const sectionIds = () => [...SECTION_IDS_BASE, ...EXT.sections.map((x) => x.id)];
// Old tab names, so every link into the window (Preflight, the audits, Manage sites) still lands in the right place
export const ALIAS = { site: 'general', seo: 'search', vars: 'tokens', scripts: 'code', theme: 'tokens' };
export const sectionId = (t) => (sectionIds().includes(t) ? t : ALIAS[t] || 'general');

// Words people look for, so the search box finds a section by what is inside it
const KEYWORDS = {
  general:
    'site title name language lang favicon icon logo dark mode light smooth scroll identity forms form web3forms access key contact captcha',
  pages: 'address url web address domain https folders pretty urls redirects redirect 404 home page file name slug',
  search:
    'seo google search engine title format browser tab description share image social facebook sharing noindex sitemap robots structured data schema business',
  google: 'google search console verify verification sitemap submit index indexing dns txt domain property webmaster',
  performance:
    'speed fast optimise optimize compress images quality resize webp purge css unused uikit trim minify inline render-blocking stylesheet',
  publishing: 'publish upload ftp sftp server host password zip github deploy connection folder remote',
  server: 'htaccess apache security headers _headers netlify cloudflare cache compression build files',
  fonts: 'font fonts typeface adobe google bunny typekit woff2 upload web fonts preload',
  tokens: 'token tokens variable variables placeholder company name phone email {{ }}',
  code: 'code snippet snippets script analytics tracking goatcounter plausible google analytics chat widget head body verification',
  stats: 'statistics stats visitors analytics goatcounter counting clicks api key',
  media: 'media pictures images photos files library openverse free images credit credits',
  data: 'data tables csv json spreadsheet database',
};

export const navHtml = (active) => {
  const groups = EXT.sections.length ? [...GROUPS, { title: 'Plugins', items: EXT.sections.map((x) => [x.id, x.label, x.icon]) }] : GROUPS;
  return navHtml0(active, groups);
};
const navHtml0 = (active, GROUPS) =>
  `<input type="search" class="snavq" id="snavq" placeholder="Search settings" aria-label="Search settings"><div class="snone" hidden>Nothing matches.</div>` +
  GROUPS.map(
    (g) =>
      `${g.title ? `<div class="sgh">${g.title}</div>` : ''}${g.items
        .map(
          ([id, label, ic]) =>
            `<button type="button" data-st="${id}" data-kw="${label.toLowerCase()} ${KEYWORDS[id] || EXT.sections.find((x) => x.id === id)?.keywords || ''}" class="${id === active ? 'on' : ''}">${icon(ic, 17)}<span>${label}</span></button>`,
        )
        .join('')}`,
  ).join('');

// Hide the sections that don't match what was typed (every word has to appear)
export function filterNav(nav, q) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  let any = false;
  nav.querySelectorAll('[data-st]').forEach((b) => {
    const hit = words.every((w) => b.dataset.kw.includes(w));
    b.hidden = !hit;
    any ||= hit;
  });
  nav.querySelectorAll('.sgh').forEach((g) => {
    let el = g.nextElementSibling;
    let some = false;
    while (el && !el.classList.contains('sgh')) {
      if (el.matches('[data-st]') && !el.hidden) some = true;
      el = el.nextElementSibling;
    }
    g.hidden = !some;
  });
  nav.querySelector('.snone').hidden = any || !words.length;
}

// ── building blocks ──
const card = ({ ic, title, desc = '', right = '', body, cls = '' }) =>
  `<section class="scard ${cls}"><header><span class="ic">${icon(ic)}</span><div class="tt"><h4>${title}</h4>${desc ? `<p>${desc}</p>` : ''}</div>${right ? `<div class="rt">${right}</div>` : ''}</header><div class="scb">${body}</div></section>`;
const fold = ({ ic, title, desc = '', body, open = false }) =>
  `<details class="scard fold" ${open ? 'open' : ''}><summary><span class="ic">${icon(ic)}</span><div class="tt"><h4>${title}</h4>${desc ? `<p>${desc}</p>` : ''}</div><span class="chev"></span></summary><div class="scb">${body}</div></details>`;
const sw = (key, on) => `<input type="checkbox" class="switch" data-sc="${key}" ${on ? 'checked' : ''}>`;
// a setting row: title and explanation on the left, the control on the right
const opt = (title, desc, control, dep = '') =>
  `<div class="sopt" ${dep ? `data-dep="${dep}"` : ''}><div class="st"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>${control}</div>`;
const field = (label, control, hint = '') =>
  `<div class="field"><label class="lbl">${label}</label>${control}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
// A color field: a color well beside the text box (the text can still hold any CSS color, and blank means none)
const colorField = (key, value, placeholder, h) => {
  const v = String(value || '');
  const hex = /^#[0-9a-f]{6}$/i.test(v) ? v : /^#[0-9a-f]{3}$/i.test(v) ? '#' + [...v.slice(1)].map((c) => c + c).join('') : '#000000';
  return `<div class="row2"><span class="cwell"><input type="color" data-cwell="${key}" value="${hex}" style="opacity:${v ? 1 : 0.15}" aria-label="Pick a color"></span><input data-s="${key}" value="${h(v)}" placeholder="${h(placeholder)}"></div>`;
};
const cols = (...x) => `<div class="scols">${x.join('')}</div>`;
const sel = (key, options, cur, h) =>
  `<select data-s="${key}">${options.map(([v, l]) => `<option value="${h(v)}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const pick = (key, s, ph, h) =>
  `<div class="row2">${s[key] ? `<img class="thumb" src="/${h(String(s[key]).replace(/^\//, ''))}" alt="">` : ''}<input data-s="${key}" value="${h(s[key] || '')}" placeholder="${ph}"><button class="btn small" type="button" data-spick="${key}">Choose…</button></div>`;

// The generated share card: a switch, three layouts drawn for real, colors, logo and tagline, and how another page's card looks
const shareCardBody = (s, h) => {
  const lay = CARD_LAYOUTS.some(([id]) => id === s.shareCardLayout) ? s.shareCardLayout : 'left';
  const addressOk = /^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(String(s.siteUrl || '').trim());
  return (
    opt(
      'Make a share card for pages without an image',
      'Drawn when you build the site, from your logo, title, tagline, brand color and heading font. Saved in the built site as share/….png.',
      sw('shareCardOn', !!s.shareCardOn),
    ) +
    (addressOk
      ? ''
      : '<div class="hint" data-dep="shareCardOn">Share images need the site address (Pages and addresses), so cards are only made once it is set.</div>') +
    `<div class="cardtiles" data-dep="shareCardOn" role="radiogroup" aria-label="Card layout">${CARD_LAYOUTS.map(
      ([id, name, note]) =>
        `<button type="button" class="cardtile ${id === lay ? 'on' : ''}" role="radio" aria-checked="${id === lay}" data-cardlayout="${id}"><img alt="" data-cardimg="${id}"><b>${name}</b><small>${note}</small></button>`,
    ).join('')}</div>` +
    `<div class="cardcols" data-dep="shareCardOn">${cols(
      field('Background color', colorField('shareCardBg', s.shareCardBg, 'Your primary color', h)),
      field('Text color', colorField('shareCardFg', s.shareCardFg, 'Automatic', h)),
    )}${cols(
      field(
        'Logo',
        sel('shareCardLogo', CARD_LOGO, s.shareCardLogo || 'show', h),
        'Uses the site logo from General. A dark logo on a dark color reads better on a white badge.',
      ),
      field(
        'Tagline',
        `<input data-s="shareCardTagline" value="${h(s.shareCardTagline || '')}" placeholder="${h(s.variables?.tagline || 'A few words about the site')}">`,
        'Shown on the home page’s card.',
      ),
    )}</div>` +
    `<div class="field" data-dep="shareCardOn"><label class="lbl">A page’s card</label><img class="cardpv" id="cardPv" alt="Preview of the card made for a page that is not the home page"><div class="hint">Inner pages show their own title. The text stays in the middle of the picture, where every site and app shows it. Fonts: the heading font when its file is in your Fonts list, otherwise the closest font on this computer.</div></div>`
  );
};

// The extra files a build writes, for the Server section (same rules as lib/seo.mjs and lib/optimize.mjs)
export function buildListHtml(s, h) {
  const addressOk = /^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(
    String(s.siteUrl || '')
      .trim()
      .replace(/\/+$/, ''),
  );
  const redirects = String(s.redirects || '')
    .split('\n')
    .filter((l) => l.trim() && !l.trim().startsWith('#')).length;
  const seo = s.seoFiles !== false;
  const rows = [
    [
      'sitemap.xml',
      seo && addressOk,
      !seo
        ? 'Search files are off (Search and sharing)'
        : !addressOk
          ? 'Needs the site address (Pages and addresses)'
          : 'Lists your pages for search engines',
    ],
    [
      'robots.txt',
      seo,
      seo ? (s.noindexSite ? 'Asks search engines to stay away' : 'Welcomes search engines') : 'Search files are off (Search and sharing)',
    ],
    [
      '_headers',
      s.securityHeaders !== false,
      s.securityHeaders !== false ? 'Security headers for Netlify and Cloudflare Pages' : 'Security headers are off',
    ],
    ['.htaccess', !!s.htaccess, s.htaccess ? 'Compression, caching and protection for Apache' : 'Off'],
    [
      '_redirects',
      redirects > 0,
      redirects
        ? `${redirects} redirect${redirects === 1 ? '' : 's'}, plus a forwarding page each`
        : 'No redirects set (Pages and addresses)',
    ],
  ];
  return rows
    .map(
      ([f, on, why]) =>
        `<div class="bl ${on ? '' : 'off'}"><span class="bm">${on ? '✓' : '–'}</span><code>${h(f)}</code><span>${h(why)}</span></div>`,
    )
    .join('');
}

// ── page titles ──
const titleVars = (s, page) => ({
  year: new Date().getFullYear(),
  'site.title': s.title || '',
  'page.title': page?.title || '',
  ...(s.variables || {}),
});
// A page to show as the example: the first one that isn't the home page
const samplePage = (S) => (S?.pages || []).find((p) => p.slug !== 'index' && p.title) || { slug: 'about', title: 'About' };
export function titleExampleHtml(s, S, h) {
  const home = (S?.pages || []).find((p) => p.slug === 'index') || { slug: 'index', title: 'Home' };
  const other = samplePage(S);
  const line = (label, page) => {
    const t = pageTitleText({ slug: page.slug, title: page.title }, s, titleVars(s, page), { keep: true });
    const long = t.length > TITLE_LIMIT;
    return `<div class="tex"><span>${label}</span><b>${h(t)}</b><em class="${long ? 'long' : ''}">${t.length} characters${long ? ', may be cut off in search results' : ', fits'}</em></div>`;
  };
  return `${line('Home page', home)}${line(`“${h(other.title)}”`, other)}`;
}
function titleBuilder(s, S, h) {
  const f = titleFormats(s);
  const chip = (text, label, cls = '') => `<button type="button" class="chip ${cls}" data-chip="${h(text)}">${label}</button>`;
  const custom = Object.keys(s.variables || {}).filter((k) => k.trim());
  return `${field('Home page', `<input data-s="titleHome" data-tfmt value="${h(f.home)}">`)}
    ${field('All other pages', `<input data-s="titleFormat" data-tfmt value="${h(f.page)}">`)}
    <div class="chips"><span class="chiplabel">Add</span>${chip('{{page.title}}', 'Page title', 'tok')}${chip('{{site.title}}', 'Site title', 'tok')}${custom.map((k) => chip(`{{${k}}}`, h(k), 'tok')).join('')}<span class="chipsep"></span>${SEPARATORS.map((x) => chip(` ${x} `, x)).join('')}</div>
    <div class="hint" style="margin:6px 0 8px">Click a chip to add it where you are typing. Tokens (<code>{{…}}</code>) come from the Tokens section.</div>
    <div id="titleEx">${titleExampleHtml(s, S, h)}</div>`;
}

// ── sections ──
const SECTIONS = {
  general({ s, h }) {
    const lu = ['text', 'hover'].includes(s.linkUnderline) ? s.linkUnderline : 'always';
    return `
    <h3 class="sh">General</h3><p class="slead">The basics: what your site is called, how it looks, and how it is recognised.</p>
    ${card({
      ic: 'id',
      title: 'Your site',
      body: cols(
        field('Site title', `<input data-s="title" value="${h(s.title)}">`, 'Also the name shown for this site in the sites menu.'),
        field('Language', `<input data-s="lang" value="${h(s.lang)}">`, 'A code such as en or fr.'),
      ),
    })}
    ${card({
      ic: 'image',
      title: 'Identity',
      desc: 'How your site is recognised: in the header, in browser tabs and on phones.',
      body: [
        field(
          'Site logo',
          pick('logo', s, 'media/logo.svg', h),
          'Used by every <b>Logo</b> element (for example in the header). Put the file in <code>media/</code>. SVG or PNG.',
        ),
        field(
          'Favicon',
          pick('favicon', s, 'media/favicon.png', h),
          'Point this at one square PNG (512×512 or larger) in <code>media/</code> and the build makes the .ico, 32/192/512 px and Apple touch icons and adds the tags. Any other file (svg, ico) is linked as-is.',
        ),
        `<details class="inner"><summary>Favicon options</summary>${cols(
          field('Background', colorField('faviconBg', s.faviconBg, '#20202b (blank keeps transparency)', h)),
          field(
            'Padding (%)',
            `<input data-s="faviconPad" type="number" min="0" max="30" value="${h(s.faviconPad || '')}" placeholder="0">`,
            'Margin around the artwork. The Apple touch icon is always opaque (white if no background is set).',
          ),
        )}</details>`,
        field('Browser theme color', colorField('themeColor', s.themeColor, '#8c2f3a', h), 'Colors the address bar on phones. Optional.'),
      ].join(''),
    })}
    ${card({
      ic: 'sun',
      title: 'Look',
      body:
        field(
          'Mode',
          sel(
            'mode',
            [
              ['light', 'Light'],
              ['dark', 'Dark (whole site inverse; set colors under Theme → Dark mode colors)'],
            ],
            s.mode === 'dark' ? 'dark' : 'light',
            h,
          ),
        ) +
        field(
          'Link underlines (links inside content)',
          sel(
            'linkUnderline',
            [
              ['always', 'Always underlined'],
              ['text', 'Underlined in paragraphs; in lists and tables on hover and keyboard focus'],
              ['hover', 'On hover and keyboard focus only'],
            ],
            lu,
            h,
          ),
          'Links inside a sentence must not rely on color alone (WCAG 1.4.1). Keep them underlined, or give them at least 3:1 contrast against the surrounding text. Lists of links such as a menu do not need an underline. Links with a class (buttons, the top menu) are not affected.',
        ) +
        opt(
          'Smooth scrolling',
          'Links to a spot on the same page (<code>#anchor</code>) glide instead of jumping. Respects the visitor’s reduced-motion setting.',
          sw('smoothScroll', s.smoothScroll !== false),
        ),
    })}
    ${fold({
      ic: 'spell',
      title: 'Spelling',
      desc: 'Words the spell check accepts.',
      body: field(
        'Accepted words',
        `<textarea data-s="spellIgnore" rows="3" placeholder="One word per line">${h(s.spellIgnore || '')}</textarea>`,
        'Names and terms that are spelled right but aren’t in the dictionary. Used by Preflight. The site title and page titles are accepted automatically.',
      ),
      open: !!(s.spellIgnore || '').trim(),
    })}
    ${fold({
      ic: 'form',
      title: 'Forms',
      desc: 'Your Web3Forms access key, used by every form that sends through Web3Forms.',
      body: field(
        'Web3Forms access key',
        `<input data-s="web3formsKey" value="${h(s.web3formsKey || '')}" spellcheck="false" autocomplete="off">`,
        'From web3forms.com. Answers go to the email address the key was made for. The key is visible in your pages, which is how Web3Forms is meant to work.',
      ),
      open: !!(s.web3formsKey || '').trim(),
    })}`;
  },

  pages({ s, S, h }) {
    const pages = S.pages || [];
    const http = /^http:\/\//i.test(s.siteUrl || '');
    return `
    <h3 class="sh">Pages and addresses</h3><p class="slead">Where your site lives, which pages are special, and how page addresses look.</p>
    ${card({
      ic: 'globe',
      title: 'Site address',
      desc: 'The public address once it is published. Used for the sitemap, canonical links, share images and the Live Site Audit.',
      body: field(
        'Address',
        `<input data-s="siteUrl" value="${h(s.siteUrl || '')}" placeholder="https://www.example.com">`,
        http
          ? '<b>This starts with http.</b> Browsers mark such sites “not secure”. Use https:// if your host offers it.'
          : 'Include <code>https://</code>.',
      ),
    })}
    ${card({
      ic: 'home',
      title: 'Special pages',
      body: cols(
        field(
          'Home page',
          `<select data-sp="home">${pages.map((x) => `<option value="${h(x.slug)}" ${x.slug === 'index' ? 'selected' : ''}>${h(x.title)}</option>`).join('')}</select>`,
          'The page visitors see first. The same choice is Page settings → Page type.',
        ),
        field(
          '404 page',
          `<select data-sp="404"><option value="">None</option>${pages.map((x) => `<option value="${h(x.slug)}" ${x.slug === '404' ? 'selected' : ''}>${h(x.title)}</option>`).join('')}</select>`,
          'Shown when an address doesn’t exist (built as 404.html).',
        ),
      ),
    })}
    ${card({
      ic: 'link',
      title: 'Page addresses',
      body:
        field(
          'File style',
          sel(
            'urlStyle',
            [
              ['folders', 'Folders — about/index.html'],
              ['flat', 'Flat files — about.html'],
            ],
            s.urlStyle === 'flat' ? 'flat' : 'folders',
            h,
          ),
        ) +
        opt(
          'Pretty URLs',
          'Link to <code>/about/</code> instead of <code>about/index.html</code>. Needs a web server, so it won’t work opened from a folder.',
          sw('prettyUrls', !!s.prettyUrls),
        ) +
        opt(
          'Redirect old <code>.html</code> addresses',
          'For a site that used Flat files before. <code>about.html</code> sends visitors on to the folder address. Only with Folders.',
          sw('redirectHtml', !!s.redirectHtml),
        ),
    })}
    ${fold({
      ic: 'arrow',
      title: 'Redirects',
      desc: s.redirects?.trim() ? `${s.redirects.trim().split('\n').length} set.` : 'Send old addresses to new pages.',
      open: !!s.redirects?.trim(),
      body: field(
        'One per line',
        `<textarea class="mono" rows="5" data-s="redirects" placeholder="/old-page /new-page&#10;/blog https://example.com/news">${h(s.redirects || '')}</textarea>`,
        'Old address, a space, then the page or full address it should go to. Kumi writes a small forwarding page at the old address, plus a <code>_redirects</code> file for hosts that read one.',
      ),
    })}
    ${fold({
      ic: 'folder',
      title: 'Opening from a folder (local run)',
      desc: s.localRun ? 'On.' : 'For sites people double-click instead of hosting. Off.',
      open: !!s.localRun,
      body:
        opt(
          'Local run structure',
          'For a site people open straight from a folder, drive or share, with no web server. The build is the home page plus a “content” folder for every other page and a “site-assets” folder for scripts, styles, fonts and media. Pages keep their folders: a page with pages under it is built as its own folder’s index.html (content/tutorials/index.html), and its pages sit beside it (content/tutorials/setup.html). Not for a site you publish online.',
          sw('localRun', !!s.localRun),
        ) +
        field(
          `Home page file name ${s.localRun ? '' : '(optional)'}`,
          `<input data-s="homeFile" value="${h(s.homeFile || '')}" placeholder="${s.localRun ? 'Start_Here' : 'index'}">`,
          'For example “Start Here” or “Double Click First”. Spaces become underscores in the file name (Start_Here.html). Leave empty for a normal website: web servers look for index.html.',
        ),
    })}`;
  },

  search({ s, S, h }) {
    const ldOpts = [
      ['', 'Nothing (no structured data)'],
      ['Organization', 'An organization or company'],
      ['Person', 'A person'],
      ['LocalBusiness', 'A local business (shop, studio, office)'],
    ];
    return `
    <h3 class="sh">Search and sharing</h3><p class="slead">How your site looks in search results and when someone shares a link.</p>
    ${card({
      ic: 'tag',
      title: 'Page titles',
      desc: 'The title in the browser tab and in search results. A page can override it in its own settings.',
      body: titleBuilder(s, S, h),
    })}
    ${card({
      ic: 'share',
      title: 'Sharing',
      desc: 'Used when a page has no share image of its own. Shared links show the plain page title, with the site name beside it.',
      body: field(
        'Default share image',
        pick('shareImage', s, 'media/share.jpg', h),
        'Shown when any page is shared and has no image of its own. About 1200 × 630 px, in <code>media/</code>.',
      ),
    })}
    ${card({
      ic: 'image',
      title: 'Share card',
      desc: 'A picture Kumi draws for every page that has no share image. A page’s own image, or the default share image above, always wins.',
      body: shareCardBody(s, h),
    })}
    ${card({
      ic: 'search',
      title: 'Search engines',
      body:
        opt(
          'Hide this whole site from search',
          'Asks search engines not to list any page. Good while the site is being built.',
          sw('noindexSite', !!s.noindexSite),
        ) +
        opt(
          'Write sitemap.xml and robots.txt',
          'Helps search engines find your pages. Written when you build.',
          sw('seoFiles', s.seoFiles !== false),
        ),
    })}
    ${fold({
      ic: 'id',
      title: 'About you or your business',
      desc: s.ldType ? 'Structured data is on.' : 'Structured data. Not set.',
      open: !!s.ldType,
      body: [
        field(
          'This site belongs to',
          `<select data-s="ldType">${ldOpts.map(([v, l]) => `<option value="${v}" ${(s.ldType || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`,
          'Written on the home page; other pages get a breadcrumb. Needs the site address (Pages and addresses).',
        ),
        field('Name (empty uses the site title)', `<input data-s="ldName" value="${h(s.ldName || '')}">`),
        cols(
          field('Phone', `<input data-s="ldPhone" value="${h(s.ldPhone || '')}">`),
          field('Email', `<input data-s="ldEmail" value="${h(s.ldEmail || '')}">`),
        ),
        field(
          'Address (one line)',
          `<input data-s="ldAddress" value="${h(s.ldAddress || '')}" placeholder="12 Main Street, Springfield, OR 97477">`,
        ),
        field(
          'Profiles elsewhere (one address per line)',
          `<textarea class="mono" rows="3" data-s="ldSameAs" placeholder="https://github.com/you&#10;https://www.linkedin.com/in/you">${h(s.ldSameAs || '')}</textarea>`,
        ),
      ].join(''),
    })}`;
  },

  google({ s, S, h }) {
    return renderGoogle({ s, S, h, card, opt, sw, field });
  },

  performance({ s, h }) {
    return `
    <h3 class="sh">Performance</h3><p class="slead">Applied when you build. Your original files are never changed. The defaults suit most sites.</p>
    ${card({
      ic: 'code',
      title: 'Code',
      body:
        opt(
          'Optimize the built site',
          'Combines and shrinks CSS and scripts into a few cached files, and trims the HTML.',
          sw('optimize', s.optimize !== false),
        ) +
        opt(
          'Put the styles inside each page',
          'The first page a visitor sees appears a little sooner, and speed tests stop warning about a “render-blocking” stylesheet. Each page gets bigger, because the browser can’t save the styles for the next page. Good for small sites where most visitors see only a page or two.',
          sw('inlineCss', !!s.inlineCss),
          'optimize',
        ) +
        opt(
          'Remove UIkit styles the site never uses',
          'A smaller stylesheet. Only styles for UIkit classes that appear nowhere in your pages, scripts or own CSS, and that UIkit’s script can’t add itself. If a class is made up by your own script in a way Kumi can’t see, switch this off.',
          sw('purgeCss', s.purgeCss !== false),
        ) +
        opt(
          'Include only the UIkit scripts and icons the pages use',
          'A page with none gets no UIkit script. Kept in full automatically if your own scripts mention UIkit.',
          sw('trimUikit', s.trimUikit !== false),
        ),
    })}
    ${card({
      ic: 'image',
      title: 'Images',
      desc: 'Your original files are never changed.',
      body: [
        opt(
          'Compress and resize images',
          'Each picture ships at the size it is shown, never larger than the maximum width.',
          sw('imgCompress', s.imgCompress !== false),
        ),
        `<div class="sdep" data-dep="imgCompress">`,
        field(
          `<span>Quality: <b id="imgqv">${h(s.imgQuality || 80)}</b></span>`,
          `<input type="range" min="40" max="100" step="1" data-s="imgQuality" value="${h(s.imgQuality || 80)}">`,
          '80 is a good balance. Below 70 shows softness on photos; above 90 mostly adds file size.',
        ),
        field(
          'Maximum width (px)',
          `<input data-s="imgMaxWidth" type="number" min="400" max="8000" value="${h(s.imgMaxWidth || 2000)}">`,
          'Applies to full-width and background pictures, and anything without a set width.',
        ),
        opt(
          'Use WebP',
          'About 30% smaller than JPEG; all current browsers show it. Off keeps JPEG as JPEG and PNG as PNG.',
          sw('imgWebp', s.imgWebp !== false),
        ),
        opt('Retina (2×) copy', 'Added when the original is big enough.', sw('imgRetina', s.imgRetina !== false)),
        `<div class="field"><button class="btn small" type="button" data-estall>Estimate all images</button> <span class="hint" id="estallout"></span></div>`,
        `</div>`,
        opt(
          'Speed fixes for pictures',
          'Adds missing sizes so the page doesn’t jump, loads the top picture first, and waits to load the others until they’re near the screen. A hero picture set as a section background is preloaded. Your web fonts get a stand-in of the same size, so text doesn’t move when they arrive. Changes only the built copy.',
          sw('speedFixes', s.speedFixes !== false),
        ),
        opt(
          'Leave out unused media',
          'Files in <code>media/</code> that no page uses are not copied to the built site.',
          sw('pruneMedia', s.pruneMedia !== false),
        ),
      ].join(''),
    })}
    ${fold({
      ic: 'globe',
      title: 'External hosts',
      desc: s.externalOk?.trim() ? 'Hosts the build may load files from.' : 'Hosts the build may load files from. None allowed.',
      open: !!s.externalOk?.trim(),
      body: field(
        'Allowed hosts',
        `<input data-s="externalOk" value="${h(s.externalOk || '')}" placeholder="gc.zgo.at, www.youtube-nocookie.com">`,
        'Everything is served from your own site. If the build finds a script, style, image or frame loaded from another host, it warns you, unless the host is listed here.',
      ),
    })}`;
  },

  server({ s, h }) {
    return `
    <h3 class="sh">Server</h3><p class="slead">Rules your web host applies to every visitor. Kumi writes them into files when you build.</p>
    ${card({
      ic: 'shield',
      title: 'Security headers',
      desc: 'Quiet protections sent with every page.',
      body: opt(
        'Write security headers <span class="badge">Recommended</span>',
        'Stops browsers guessing file types, limits what is sent to other sites, and stops other sites framing yours. Saved as <code>_headers</code> (Netlify, Cloudflare Pages) and in <code>.htaccess</code> when that is switched on below.',
        sw('securityHeaders', s.securityHeaders !== false),
      ),
    })}
    ${card({
      ic: 'file',
      title: 'Apache rules (.htaccess)',
      desc: 'For Apache and FTP hosts. GitHub Pages ignores it.',
      body:
        opt(
          'Write an .htaccess file',
          'Shows your 404 page for missing addresses, turns on compression and long cache times, hides folder listings, and blocks hidden files and leftovers such as .bak and .sql.',
          sw('htaccess', !!s.htaccess),
        ) +
        opt(
          'Send everyone to one secure address',
          'Forwards <code>http</code> to <code>https</code>, and <code>www</code> to your site address (or the other way round). Needs a site address that starts with https. Turn it on only when https already works.',
          sw('httpsRedirect', !!s.httpsRedirect),
          'htaccess',
        ),
    })}
    ${card({
      ic: 'file',
      title: 'What the next build writes',
      desc: 'Extra files placed next to your pages. Updates as you change the switches.',
      body: `<div id="buildList">${buildListHtml(s, h)}</div>`,
    })}`;
  },

  fonts({ s, h, openFonts }) {
    const fonts = s.fonts || [];
    const row = (f) => {
      const i = fonts.indexOf(f);
      return `<div class="frow"><div class="fnm"><span class="ff" title="${h(f.file)}">${h(f.file)}</span>${f.source ? `<span class="fsrc" title="${h(f.license || 'License not found')}">${h(f.license || f.source)}</span>` : ''}</div>
          <input data-fn="${i}:family" value="${h(f.family)}" placeholder="Family name" aria-label="Family name">
          <input data-fn="${i}:weight" value="${h(f.weight)}" title="One weight (400) or a range for variable fonts (300 700)" placeholder="400" aria-label="Weight">
          <select data-fn="${i}:style" aria-label="Style"><option ${f.style !== 'italic' ? 'selected' : ''}>normal</option><option ${f.style === 'italic' ? 'selected' : ''}>italic</option></select>
          <label class="pre" title="Preload this font for faster first paint"><input type="checkbox" class="switch" data-fn="${i}:preload" ${f.preload ? 'checked' : ''}> preload</label>
          <button class="btn small danger" data-fdel="${h(f.file)}" title="Delete this font file">✕</button></div>`;
    };
    const fileRows = (files) =>
      `<div class="frow fhead"><span>File</span><span>Family name</span><span>Weight</span><span>Style</span><span></span><span></span></div>${files.map(row).join('')}`;
    const services = (s.fontServices || [])
      .map(
        (x, i) =>
          `<div class="fsv"><div class="fsh"><b>${h(x.name || 'Web fonts')}</b><span class="fsurl" title="${h(x.url)}">${h(x.url.replace(/^https:\/\//, ''))}</span>${/googleapis\.com/.test(x.url) ? `<button class="btn small" data-fslocal="${i}" title="Download these fonts into your site and stop loading them from Google" type="button">Download and install locally</button>` : ''}<button class="btn small danger" data-fsdel="${i}" title="Remove this service" type="button">✕</button></div>${(
            x.families || []
          )
            .map(
              (f) =>
                `<div class="fsf"><span class="aa" style="font-family:'${h(f.family)}',system-ui">Aa</span><b>${h(f.family)}</b><span>${h(f.weights.join(', '))}${f.styles.includes('italic') ? ' · italic' : ''}</span></div>`,
            )
            .join('')}</div>`,
      )
      .join('');
    return `
    <h3 class="sh">Fonts</h3><p class="slead">Choose the fonts for your site. Fonts saved in your site are served by your own site, so visitors never contact another company.</p>
    ${card({
      ic: 'type',
      title: 'Site fonts',
      desc: 'Visitors get the first font they can. The Style tab uses these too.',
      body: siteFontRoles(s, h),
    })}
    ${card({
      ic: 'type',
      title: 'Saved in this site',
      desc: 'Open a font to see its files.',
      body: familyList(s, h, openFonts, fileRows),
    })}
    <h4 class="sfmore">More</h4>
    ${fold({
      ic: 'file',
      title: 'Upload font files',
      desc: 'For a font you bought or made.',
      body: `<div class="dropzone" id="fdz">Drop font files here or <label style="color:var(--accent);cursor:pointer;text-decoration:underline">browse<input type="file" id="fupl" multiple hidden accept=".woff2,.woff,.ttf,.otf"></label><div class="hint" style="margin-top:4px">.woff2 is best; .woff, .ttf and .otf also work. Files with the same family name become one family.</div></div>`,
    })}
    ${fold({
      ic: 'type',
      title: 'Google Fonts, with more choices',
      desc: 'Choose weights and languages, or load a font from Google instead of saving it.',
      body: `<div id="gfp"><div class="gfbar"><input type="search" id="gfq" placeholder="Search Google Fonts" aria-label="Search Google Fonts"><select id="gfc" aria-label="Kind of font"><option value="">All kinds</option><option>Sans Serif</option><option>Serif</option><option>Display</option><option>Handwriting</option><option>Monospace</option></select></div><div id="gfres" class="gfres"></div><div id="gfsel" class="gfsel" hidden></div><div class="hint tkmsg" id="gfmsg"></div></div>`,
    })}
    ${fold({
      ic: 'cloud',
      title: 'Web font services',
      desc: 'Adobe Fonts, Google Fonts or Bunny Fonts. Kumi reads the fonts in the link and offers them in the Style tab like installed ones.',
      body: `<div class="fsrv">${services}</div>
        <div class="fsadd"><textarea id="fsin" rows="2" placeholder="Paste the link from the service, for example: <link rel=&quot;stylesheet&quot; href=&quot;https://use.typekit.net/abc1234.css&quot;>"></textarea><button class="btn small primary" id="fsadd" type="button">Add</button></div>
        <div class="hint tkmsg" id="fsmsg"></div>
        <div class="hint" style="margin-top:6px">These services load fonts from another company, so each visitor’s address is shared with them. If that matters for your site, upload font files above instead. Preflight lists any service you use.</div>`,
    })}    ${fold({
      ic: 'type',
      title: 'Font sets',
      desc: 'A named choice for the Style tab: one or two fonts, plus a system font to fall back on if they cannot load.',
      body: fontSetsHtml(s, h) + '<button class="btn small" id="addFontSet" type="button">+ Add font set</button>',
      open: !!(s.fontSets || []).length,
    })}
`;
  },

  tokens({ s, h }) {
    const vars = Object.entries(s.variables || {});
    return `
    <h3 class="sh">Tokens</h3><p class="slead">Write <code>{{name}}</code> in any text, link or title field and Kumi fills in the value when it builds.</p>
    <div id="tkUnknown"></div>
    ${card({
      ic: 'braces',
      title: 'Your tokens',
      desc: 'Change a value here and every page that uses it updates.',
      right: '<button class="btn small" id="addVar" type="button">+ Add token</button>',
      body: `<div id="kvs">${
        vars
          .map(
            ([k, v], i) =>
              `<div class="kv tkv"><input data-vk="${i}" value="${h(k)}" placeholder="name"><input data-vv="${i}" value="${h(v)}" placeholder="value"><span class="tkuse" data-use="${h(k)}"></span><button class="btn small" data-vdel="${i}" title="Delete">✕</button></div>`,
          )
          .join('') || '<div class="empty">No tokens yet.</div>'
      }</div><div class="hint tkmsg" id="tkMsg"></div>${
        STARTER_TOKENS.filter((k) => !(k in (s.variables || {}))).length
          ? `<div class="chips" style="margin-top:10px"><span class="chiplabel">Suggested</span>${STARTER_TOKENS.filter(
              (k) => !(k in (s.variables || {})),
            )
              .map((k) => `<button type="button" class="chip" data-tkadd="${k}">+ ${k}</button>`)
              .join('')}</div>`
          : ''
      }`,
    })}
    <div id="tkInfo"></div>`;
  },

  code({ s, h, openSn = new Set() }) {
    const sn = s.snippets || [];
    const kind = (code) => SERVICES.find(([re, , k]) => (k === 'tracker' || k === 'light') && re.test(code || ''));
    return `
    <h3 class="sh">Code</h3><p class="slead">Scripts and snippets added to the built site: analytics, chat widgets, verification tags.</p>
    <div class="snote">These are added to the built site only, never to the editor preview. If you add analytics, say so on your privacy page.</div>
    ${
      sn
        .map((x, i) => {
          const svc = kind(x.code);
          const open = openSn.has(i) || !String(x.code || '').trim();
          const badge = svc
            ? svc[2] === 'tracker'
              ? `<span class="badge warn" title="${h(svc[1])}: counts visitors and may set cookies, so many places need consent first.">Tracks visitors</span>`
              : `<span class="badge ok" title="${h(svc[1])}">Counts visits, no cookies</span>`
            : '';
          return `<section class="scard snip ${x.enabled === false ? 'dim' : ''}"><header><span class="ic">${icon('code')}</span>
            <div class="tt">${open ? `<input data-sn="${i}:name" value="${h(x.name || '')}" placeholder="Name (e.g. GoatCounter)">` : `<b>${h(x.name || 'Untitled snippet')}</b> ${badge}<div class="hint">${x.location === 'body' ? 'End of body' : 'In head'}${svc ? ' · ' + h(svc[1]) : ''}</div>`}</div>
            <div class="rt">${open ? `<select data-sn="${i}:location" title="Where it is added"><option value="head" ${x.location !== 'body' ? 'selected' : ''}>In &lt;head&gt;</option><option value="body" ${x.location === 'body' ? 'selected' : ''}>End of &lt;body&gt;</option></select>` : ''}
            <button class="btn small" data-snedit="${i}" type="button" title="${open ? 'Done editing' : 'Edit this snippet'}">${open ? 'Done' : icon('pencil', 14)}</button>
            <input type="checkbox" class="switch" data-sn="${i}:enabled" ${x.enabled !== false ? 'checked' : ''} title="On or off">
            <button class="btn small danger" data-sndel="${i}" title="Delete this snippet">✕</button></div></header>
            ${open ? `<div class="scb"><textarea class="mono" rows="4" data-sn="${i}:code" placeholder="&lt;script …&gt;&lt;/script&gt;">${h(x.code || '')}</textarea>${badge ? `<div style="margin-top:6px">${badge}</div>` : ''}</div>` : ''}</section>`;
        })
        .join('') || '<div class="empty">No snippets yet.</div>'
    }
    <div class="sadd"><button class="btn primary" data-snadd="blank">${icon('plus', 14)} Custom snippet</button><button class="btn" data-snadd="goatcounter">GoatCounter</button><button class="btn" data-snadd="plausible">Plausible</button></div>`;
  },

  stats: ({ s, h }) => statsSettingsHtml(s, { card, field, opt, sw, h }),

  media({ s, h, mediaHtml }) {
    return `
    <h3 class="sh">Media</h3><p class="slead">Pictures and files for your pages, plus a free image search.</p>
    ${card({ ic: 'image', title: 'Media library', body: mediaHtml })}
    ${card({
      ic: 'sliders',
      title: 'Free images and credits',
      body:
        opt(
          'Free image search',
          'In the media browser. Searches go to openverse.org. Only images free to use, including on commercial sites.',
          sw('freeImages', s.freeImages !== false),
        ) +
        field(
          'Photo credit style',
          sel(
            'creditStyle',
            [
              ['caption', 'Caption below the image'],
              ['corner', 'Small box in the bottom right corner'],
            ],
            s.creditStyle === 'corner' ? 'corner' : 'caption',
            h,
          ),
          'For free images whose license asks for a credit. Each image can override this.',
        ),
    })}`;
  },
};

// The tokens most sites want. If you remove one, it comes back as a suggestion under the list.
const STARTER_TOKENS = ['company', 'tagline', 'email', 'phone', 'address'];

// "used 3×" with the places in the tooltip
export const useText = (u) => (u?.count ? `used ${u.count}×` : 'not used');
export const useTitle = (u) => (u?.where?.length ? `In: ${u.where.join(', ')}` : '');

// The parts of the Tokens section that depend on a scan of the saved files
export function tokenInfoHtml(tk, h) {
  const row = (t, extra = '') =>
    `<div class="tkrow"><code>{{${h(t.name)}}}</code><span class="tkval" title="${h(t.value)}">${h(t.value)}</span><span class="tkuse" title="${h(useTitle(t))}">${useText(t)}</span>${extra}</div>`;
  const out = [
    card({
      ic: 'lock',
      title: 'Built in',
      desc: 'Always available. Can’t be changed here.',
      body: tk.builtin.map((t) => row(t)).join(''),
    }),
  ];
  if (tk.sources.length)
    out.push(
      card({
        ic: 'plug',
        title: 'From sources',
        desc: 'Filled in by text blocks and add-ons. Can’t be changed here.',
        body: tk.sources.map((t) => row(t)).join(''),
      }),
    );
  return out.join('');
}
export function unknownTokensHtml(tk, h) {
  if (!tk.unknown.length) return '';
  return `<div class="tkwarn"><b>${tk.unknown.length === 1 ? 'A token is used but isn’t defined' : `${tk.unknown.length} tokens are used but aren’t defined`}</b><span>They build as empty text.</span>${tk.unknown
    .map(
      (t) =>
        `<div class="tkrow"><code>{{${h(t.name)}}}</code><span class="tkval">In ${h(t.where.join(', '))}</span><button class="btn small" type="button" data-tkadd="${h(t.name)}">Add as a token</button></div>`,
    )
    .join('')}</div>`;
}

export function renderSection(id, ctx) {
  const ext = EXT.sections.find((x) => x.id === id);
  return `<div class="sin">${ext ? ext.render({ ...ctx, card, field, opt, sw, cols }) : SECTIONS[id]?.(ctx) || ''}</div>`;
}
export { card, fold, field, opt, sw, cols };
