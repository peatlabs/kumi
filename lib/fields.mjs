// Field-definition helpers and shared option lists used by the element registry.
import { cx, tag } from './h.mjs';
import { renderMarkdown } from './markdown.mjs';
import { expandMore } from './more.mjs';
import { overrideRules } from '../editor/overrides.js';

export const sel = (label, options, extra = {}) => ({ type: 'select', label, options, ...extra });
export const txt = (label, extra = {}) => ({ type: 'text', label, ...extra });
export const area = (label, extra = {}) => ({ type: 'textarea', label, ...extra });
export const chk = (label, extra = {}) => ({ type: 'checkbox', label, ...extra });
export const num = (label, extra = {}) => ({ type: 'number', label, ...extra });
export const img = (label, extra = {}) => ({ type: 'image', label, ...extra });
export const link = (label, extra = {}) => ({ type: 'link', label, ...extra });
// A CSS length: a number (pixels) or a value with a unit (20px, 5%, -2rem). Shown as a slider plus a text box.
export const offset = (label, extra = {}) => ({ type: 'offset', label, ...extra });
export const color = (label, extra = {}) => ({ type: 'color', label, ...extra });
// A UIkit icon name, chosen from a grid of every icon (or typed).
export const iconField = (label, extra = {}) => ({ type: 'icon', label, ...extra });

export const GAPS = [
  ['Default', ''],
  ['Small', 'small'],
  ['Medium', 'medium'],
  ['Large', 'large'],
  ['Collapse', 'collapse'],
];
export const TEXT_COLORS = [
  ['None', ''],
  ['Muted', 'muted'],
  ['Emphasis', 'emphasis'],
  ['Primary', 'primary'],
  ['Secondary', 'secondary'],
  ['Success', 'success'],
  ['Warning', 'warning'],
  ['Danger', 'danger'],
  ['Custom color…', 'custom'],
];
// A color value that is safe to write into a style attribute (hex, rgb(), hsl() or a plain name). Anything else is dropped.
export const safeColor = (v) => {
  v = String(v ?? '').trim();
  return /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/-]+\)|[a-z]{3,20})$/i.test(v) ? v : '';
};
// Is this color dark enough that text on it should be light? Only hex colors are judged.
export const isDark = (v) => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v ?? '').trim());
  if (!m) return false;
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
};
export const textColor = (p) => (p.color && p.color !== 'custom' ? `uk-text-${p.color}` : '');
export const CUSTOM_COLOR = { type: 'color', label: 'Custom color', tab: 'settings', showIf: { color: 'custom' } };
export const WIDTHS = [
  ['Auto', ''],
  ['1-1', '1-1'],
  ['5-6', '5-6'],
  ['4-5', '4-5'],
  ['3-4', '3-4'],
  ['2-3', '2-3'],
  ['3-5', '3-5'],
  ['1-2', '1-2'],
  ['2-5', '2-5'],
  ['1-3', '1-3'],
  ['1-4', '1-4'],
  ['1-5', '1-5'],
  ['1-6', '1-6'],
  ['Expand', 'expand'],
  ['Fit content', 'auto'],
];
export const LINK_TARGET = [
  ['Same window', ''],
  ['New window', '_blank'],
];

// Fields every content element gets in its "Advanced" tab.
export const COMMON_FIELDS = {
  margin_top: sel(
    'Space above',
    [
      ['Default', ''],
      ['Small', 'small'],
      ['Medium', 'medium'],
      ['Large', 'large'],
      ['X-Large', 'xlarge'],
    ],
    {
      tab: 'advanced',
      hint: 'Extra space above this element. When two elements meet, the larger of the one above’s “Space below” and this one’s “Space above” wins.',
    },
  ),
  margin_bottom: sel(
    'Space below',
    [
      ['Default', 'default'],
      ['None', 'remove'],
      ['Small', 'small'],
      ['Medium', 'medium'],
      ['Large', 'large'],
      ['X-Large', 'xlarge'],
      ['Keep inherited', 'inherit'],
    ],
    { tab: 'advanced' },
  ),
  line_above: sel(
    'Line above',
    [
      ['None', ''],
      ['Thin line', 'thin'],
      ['Thick line', 'thick'],
    ],
    {
      tab: 'advanced',
      hint: 'A rule across the top of this element, with some space above and below its content. Color and thickness are in the Style tab (Lines and labels).',
    },
  ),
  box_width: sel(
    'Max width',
    [
      ['None', ''],
      ['Small', 'small'],
      ['Medium', 'medium'],
      ['Large', 'large'],
      ['X-Large', 'xlarge'],
      ['2X-Large', '2xlarge'],
    ],
    {
      tab: 'advanced',
      hint: 'Limit how wide this element can be. When it is narrower than its container, “Position in container” places it. Text alignment is separate.',
    },
  ),
  box_width_from: sel(
    'Max width applies',
    [
      ['On all screens', ''],
      ['From small screens (≥640px)', 's'],
      ['From medium screens (≥960px)', 'm'],
      ['From large screens (≥1200px)', 'l'],
      ['From x-large screens (≥1600px)', 'xl'],
    ],
    { tab: 'advanced', showIf: { box_width: '*' } },
  ),
  box_align: sel(
    'Position in container',
    [
      ['Left', ''],
      ['Center', 'center'],
      ['Right', 'right'],
    ],
    {
      tab: 'advanced',
      hint: 'Where this element sits inside the space around it. It needs a Max width: a full-width element has nowhere to move. The text inside it is set by “Text alignment”.',
      dimIf: { box_width: '*' },
      dimNote: 'Set a Max width above first. A full-width element has nowhere to move.',
    },
  ),
  box_align_small: sel(
    'Position on small screens',
    [
      ['Same', ''],
      ['Left', 'left'],
    ],
    {
      tab: 'advanced',
      showIf: { box_align: '*' },
      hint: 'Keep the element at the left below 960px wide (phones and tablets held upright), and use the position above on bigger screens.',
    },
  ),
  text_align: sel(
    'Text alignment',
    [
      ['Inherit', ''],
      ['Left', 'left'],
      ['Center', 'center'],
      ['Right', 'right'],
      ['Justify', 'justify'],
    ],
    {
      tab: 'advanced',
      hint: 'How the text and other content line up inside this element. To move the element itself, use “Position in container”.',
    },
  ),
  text_align_small: sel(
    'On small screens',
    [
      ['Same', ''],
      ['Left', 'left'],
      ['Center', 'center'],
      ['Right', 'right'],
    ],
    {
      tab: 'advanced',
      showIf: { text_align: '*' },
      hint: 'A different alignment below 960px wide (phones and tablets held upright). Bigger screens use the alignment above.',
    },
  ),
  hide_on: {
    type: 'checks',
    label: 'Hide on',
    options: [
      ['Phones', 'phone', 'under 640px'],
      ['Tablets, portrait', 'tablet_portrait', '640–959px'],
      ['Tablets, landscape', 'tablet_landscape', '960–1199px'],
      ['Desktops', 'desktop', '1200px and up'],
    ],
    tab: 'advanced',
    hint: 'The element is not shown on the screens you check. The widths follow the site’s breakpoints, so a narrow desktop window counts as a tablet, and a phone turned sideways counts as a portrait tablet.',
  },
  animation: sel(
    'Scroll animation',
    [
      ['None', ''],
      ['Fade', 'fade'],
      ['Scale up', 'scale-up'],
      ['Slide top (small)', 'slide-top-small'],
      ['Slide bottom (small)', 'slide-bottom-small'],
      ['Slide left (small)', 'slide-left-small'],
      ['Slide right (small)', 'slide-right-small'],
    ],
    { tab: 'advanced' },
  ),
  position: sel(
    'Position',
    [
      ['Static', ''],
      ['Relative', 'relative'],
      ['Absolute', 'absolute'],
      ['Fixed', 'fixed'],
    ],
    { tab: 'settings' },
  ),
  offset_left: offset('Left', { tab: 'settings', showIf: { position: '*' } }),
  offset_right: offset('Right', { tab: 'settings', showIf: { position: '*' } }),
  offset_top: offset('Top', { tab: 'settings', showIf: { position: '*' } }),
  offset_bottom: offset('Bottom', { tab: 'settings', showIf: { position: '*' } }),
  z_index: num('Z-index (stacking order)', { tab: 'settings', showIf: { position: '*' } }),
  name: txt('Name', { tab: 'advanced', hint: 'Shown in the layout tree instead of the element type. Never published.' }),
  anchor: txt('Anchor / ID', {
    tab: 'advanced',
    hint: 'A unique identifier. Lets a link jump here with #name, and lets a Toggle element show or hide this.',
  }),
  start_hidden: chk('Hidden until triggered', {
    tab: 'advanced',
    hint: 'Hidden when the page opens, until a Toggle element (or a Modal) shows it. Give it an Anchor / ID or a CSS class so a Toggle can find it. In the editor it stays visible, marked with a dashed outline.',
  }),
  class: txt('CSS classes', { tab: 'advanced', hint: 'Separate several classes with spaces.' }),
  attributes: area('Attributes', {
    tab: 'advanced',
    rows: 3,
    mono: true,
    hint: 'One per line, as name=value. Scripts (on…) and style are not allowed here.',
  }),
  custom_css: area('Custom CSS', {
    tab: 'advanced',
    rows: 6,
    mono: true,
    hint: 'Plain declarations apply to this element. Use & for nested rules, for example &:hover { color: red; }. Kumi adds it to the page stylesheet, scoped to this element only.',
  }),
};
// Text alignment, with its own value below 960px when "On small screens" is set (UIkit's @m classes start at 960px)
export const textAlignCls = (p) =>
  !p.text_align
    ? ''
    : p.text_align_small && p.text_align_small !== p.text_align
      ? `uk-text-${p.text_align_small} uk-text-${p.text_align}@m`
      : `uk-text-${p.text_align}`;
// Classes that hide an element on the screens checked in "Hide on" (see .tm-hide-* in the site CSS). `visibility` is the older single-choice setting.
export const hideClasses = (p) => [
  p.visibility,
  ...(Array.isArray(p.hide_on) ? p.hide_on : []).map((x) => `tm-hide-${String(x).replace(/_/g, '-')}`),
];
export const COMMON_DEFAULTS = { margin_bottom: 'default' };

const cssLen = (v) => {
  v = String(v ?? '').trim();
  if (/^-?\d*\.?\d+$/.test(v)) return v === '0' ? '0' : `${v}px`;
  return /^(-?\d*\.?\d+(px|%|rem|em|vw|vh|vmin|vmax|ch)|auto)$/i.test(v) ? v : '';
};
const positionStyle = (p) => {
  if (!['relative', 'absolute', 'fixed'].includes(p.position)) return false;
  const parts = [`position:${p.position}`];
  for (const side of ['left', 'right', 'top', 'bottom']) {
    const v = cssLen(p[`offset_${side}`]);
    if (v) parts.push(`${side}:${v}`);
  }
  if (p.z_index !== '' && p.z_index != null && !Number.isNaN(+p.z_index)) parts.push(`z-index:${Math.round(+p.z_index)}`);
  return parts.join(';');
};

// Space above and below are separate. Between two elements the larger of the two is used.
// Older elements stored a single `margin`. It now means the space below.
const SIDE = { default: '', small: 'small', medium: 'medium', large: 'large', xlarge: 'xlarge', remove: 'remove' };
function margins(p) {
  const out = [];
  const bottom = p.margin_bottom ?? p.margin ?? 'default';
  if (bottom !== 'inherit' && bottom in SIDE)
    out.push(bottom === 'remove' ? 'uk-margin-remove-bottom' : bottom === 'default' ? 'uk-margin-bottom' : `uk-margin-${bottom}-bottom`);
  if (p.margin_top && p.margin_top in SIDE && p.margin_top !== 'remove') out.push(`uk-margin-${p.margin_top}-top`);
  return out;
}

// ---- Custom CSS and attributes (Advanced tab) ----
// renderPage points `customCss.rules` at a Map while it renders and writes the rules into the page head afterward.
export const customCss = { rules: null };
const hash = (str) => {
  let n = 5381;
  for (let i = 0; i < str.length; i++) n = ((n << 5) + n + str.charCodeAt(i)) >>> 0;
  return n.toString(36);
};
const cleanCss = (c) =>
  String(c ?? '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/[<>]/g, '')
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\(|javascript:|behavior\s*:|-moz-binding/gi, '')
    .trim();
// Split `a{b} c: d; e{f}` into top-level blocks and loose declarations.
function cssParts(css) {
  const out = { decl: '', blocks: [] };
  let depth = 0,
    cur = '',
    sel = '';
  for (const ch of css) {
    if (ch === '{') {
      if (depth === 0) {
        const i = cur.lastIndexOf(';');
        if (i >= 0) out.decl += cur.slice(0, i + 1);
        sel = cur.slice(i + 1).trim();
        cur = '';
      } else cur += ch;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        out.blocks.push([sel, cur.trim()]);
        cur = '';
      } else if (depth > 0) cur += ch;
      else depth = 0;
    } else cur += ch;
  }
  out.decl = `${out.decl} ${cur}`.trim();
  return out;
}
function scopeRules(css, cls) {
  const { decl, blocks } = cssParts(css);
  const out = [];
  if (decl) out.push(`.${cls}{${decl.replace(/;?\s*$/, ';')}}`);
  for (const [sel, body] of blocks) {
    if (/^@(media|supports)\b/i.test(sel)) out.push(`${sel}{${scopeRules(body, cls)}}`);
    else if (sel.startsWith('@')) continue;
    else {
      const sels = sel
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => (x.includes('&') ? x.replace(/&/g, `.${cls}`) : `.${cls} ${x}`));
      if (sels.length) out.push(`${sels.join(',')}{${body}}`);
    }
  }
  return out.join('');
}
// The class that carries an element's custom CSS ('' when it has none). Without a page stylesheet to write into, plain
// declarations fall back to an inline style.
function customClass(css) {
  const c = cleanCss(css);
  if (!c || !customCss.rules) return { cls: '', inline: !c || c.includes('{') ? '' : c.replace(/\s+/g, ' ') };
  const cls = `kx-${hash(c)}`;
  customCss.rules.set(cls, scopeRules(c, cls));
  return { cls, inline: '' };
}
// The class that carries an element's style overrides (Style tab). One rule set per distinct overrides, shared by every
// element that uses it. The class is tripled so it beats UIkit's own rules whatever order they come in.
export function overrideClass(type, p) {
  const rules = overrideRules(type, p);
  if (!rules.length || !customCss.rules) return '';
  const cls = `ko-${hash(JSON.stringify(rules))}`;
  const base = `.${cls}.${cls}.${cls}`;
  customCss.rules.set(cls, rules.map(([sel, css]) => `${sel.replace(/&/g, base)}{${css}}`).join(''));
  return cls;
}
// Add a class to the first tag of some markup
export function addRootClass(html, cls) {
  if (!cls) return html;
  return html.replace(/^(\s*<[a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?>)/, (all, head, attrs, end) =>
    /\sclass="/.test(attrs) ? `${head}${attrs.replace(/(\sclass=")/, `$1${cls} `)}${end}` : `${head}${attrs} class="${cls}"${end}`,
  );
}
const BAD_ATTR = /^(on|style$|class$|id$|srcdoc$|formaction$)/i;
function parseAttributes(text) {
  const out = {};
  for (const line of String(text ?? '').split('\n')) {
    const m = /^\s*([a-z][\w:.-]*)\s*(?:=\s*(.*?))?\s*$/i.exec(line);
    if (!m || BAD_ATTR.test(m[1])) continue;
    let v = m[2] ?? '';
    v = v.replace(/^(["'])(.*)\1$/, '$2');
    if (/^\s*javascript:/i.test(v)) continue;
    out[m[1].toLowerCase()] = v === '' ? true : v;
  }
  return out;
}

// Class, inline style and extra attributes from the Attributes and Custom CSS fields, for elements that build their own root tag.
export function extras(p) {
  const kx = p.custom_css ? customClass(p.custom_css) : { cls: '', inline: '' };
  return { cls: kx.cls, inline: kx.inline, attrs: parseAttributes(p.attributes) };
}

export function common(p) {
  const kx = p.custom_css ? customClass(p.custom_css) : { cls: '', inline: '' };
  return {
    cls: cx(
      ...margins(p),
      p.line_above && (p.line_above === 'thick' ? 'tm-line tm-line-thick' : 'tm-line'),
      p.box_width && [
        `uk-width-${p.box_width}${p.box_width_from ? `@${p.box_width_from}` : ''}`,
        p.box_align === 'center' && `uk-margin-auto${p.box_align_small === 'left' ? '@m' : ''}`,
        p.box_align === 'right' && `uk-margin-auto-left${p.box_align_small === 'left' ? '@m' : ''}`,
      ],
      textAlignCls(p),
      hideClasses(p),
      p.class,
      kx.cls,
    ),
    attrs: {
      ...parseAttributes(p.attributes),
      id: p.anchor,
      style:
        [positionStyle(p), p.color === 'custom' && safeColor(p.custom_color) ? `color:${safeColor(p.custom_color)}` : '', kx.inline]
          .filter(Boolean)
          .join(';') || false,
      'uk-scrollspy': p.animation ? `cls: uk-animation-${p.animation}; repeat: false` : false,
    },
  };
}

// Root element of a content element, with the shared advanced options applied.
export function root(p, name, cls, extra = {}, inner = '') {
  const c = common(p);
  const a = { class: cx(cls, c.cls), ...c.attrs, ...extra };
  if (c.attrs.style && extra.style) a.style = `${c.attrs.style};${extra.style}`;
  return tag(name, a, inner);
}

// An empty picture box says "Choose an image". In the editor it is clickable and opens the image browser for that field.
export const emptyPick = (ctx, key) => (ctx?.editor && !ctx.noIds ? { 'data-pb-pick': key, role: 'button', tabindex: '0' } : {});

// Wrap loose paragraphs in <p> when the author typed plain text.
export function prose(s = '', format = 'html', opts = {}) {
  if (!s.trim()) return '';
  if (format === 'markdown') return renderMarkdown(s);
  const html = /<(p|ul|ol|h[1-6]|div|blockquote|table|figure)[\s>]/i.test(s)
    ? s
    : s
        .trim()
        .split(/\n{2,}/)
        .map((para) => `<p>${para.replace(/\n/g, '<br>')}</p>`)
        .join('\n');
  return expandMore(html, opts);
}

// Corner radius for one box (a column, panel or image), on top of the site-wide card and image corners.
export const CORNERS = [
  ['Site setting', ''],
  ['Small', 'small'],
  ['Large', 'large'],
  ['Extra large', 'xlarge'],
  ['Pill', 'pill'],
];
export const cornerCls = (v) => (CORNERS.some(([, k]) => k && k === v) ? `tm-corner-${v}` : '');
export const CORNER_FIELD = () =>
  sel('Corner radius', CORNERS, {
    tab: 'settings',
    hint: 'Rounds this box only. “Site setting” follows the card and image corners in the Style tab. Anything inside is clipped to the corners.',
  });

export const btnClass = (s) => (s === 'link' ? 'uk-button uk-button-link' : `uk-button uk-button-${s || 'default'}`);

// Nofollow and Noreferrer settings for any element with a link. Spread into `fields`.
export const linkRelFields = (extra = { tab: 'content' }) => ({
  link_nofollow: chk('Nofollow (search engines ignore this link)', extra),
  link_noreferrer: chk('Noreferrer (do not tell the target where the visitor came from)', extra),
});
// The rel attribute for a link, from its target, nofollow and noreferrer settings (false when there is none).
export const linkRel = (p) =>
  [p.link_target && 'noopener', p.link_nofollow && 'nofollow', p.link_noreferrer && 'noreferrer'].filter(Boolean).join(' ') || false;

// In the editor only: marks the text of an item so it can be edited in place (double-click in the preview).
export const ie = (ctx, item, key, html) => (ctx.editor && item._node ? `<span data-pb-ie="${item._node.id}:${key}">${html}</span>` : html);
export const ieAttr = (ctx, item, key) => (ctx.editor && item._node ? ` data-pb-ie="${item._node.id}:${key}"` : '');
