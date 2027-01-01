// Element registry. Each element has:
//   title, group      – shown in the editor's "add element" picker
//   fields            – drives the settings panel (type, label, options, tab, showIf)
//   defaults          – initial prop values
//   accepts           – child types it can contain ('*' = any content element)
//   placeholder       – children created together with the element
//   render(p, ctx, node) – returns UIkit HTML. `p` is props with {{variables}} resolved.
//
// Option lists are [label, value] pairs so the order is kept in the editor.

import { FILTER_DEFAULTS, FILTER_FIELDS, TAGS_FIELD, filtered, tagAttr } from './filter.mjs';

// attributes as a string for a plain <div>
import { cx, esc, tag } from './h.mjs';
import { cssUrl } from './paths.mjs';
import { HEADING_LOOKS, lookClass } from './headinglooks.mjs';
import { anchorFor } from './deeplink.mjs';
import { withLook } from '../editor/looks.js';
import { inlineSvg } from './svg.mjs';
import { creditRequired, licenseLabel } from './openverse.mjs';
import {
  sel,
  txt,
  area,
  chk,
  num,
  img,
  link,
  color,
  GAPS,
  TEXT_COLORS,
  CUSTOM_COLOR,
  textColor,
  safeColor,
  isDark,
  WIDTHS,
  LINK_TARGET,
  COMMON_FIELDS,
  extras,
  COMMON_DEFAULTS,
  root,
  ie,
  ieAttr,
  prose,
  btnClass,
  linkRelFields,
  linkRel,
  iconField,
  emptyPick,
  CORNER_FIELD,
  cornerCls,
  hideClasses,
  textAlignCls,
} from './fields.mjs';
import { guessIcon } from './icons.mjs';
import { EXTRA } from './elements-extra.mjs';
import { FORM_ELEMENTS } from './elements-form.mjs';
import { applyGroups } from './panel-groups.mjs';

const tagAttrs = (p, i, ctx) =>
  Object.entries(tagAttr(p, i, ctx))
    .map(([k, v]) => ` ${k}="${v}"`)
    .join('');

// The credit line for an image that came from the free image search, or null when none should be shown.
function imageCredit(p, ctx) {
  const c = ctx.site?.credits?.[String(p.src || '').replace(/^\/?media\//, '')];
  if (!c || p.credit === 'elsewhere') return null;
  if (!p.credit && !creditRequired(c.license)) return null;
  const style = p.credit || (ctx.site.settings.creditStyle === 'corner' ? 'corner' : 'caption');
  const a = (href, text) => (/^https?:\/\//i.test(href || '') ? tag('a', { href, rel: 'noopener' }, esc(text)) : esc(text));
  const who = a(c.creator_url, c.creator || 'Unknown author');
  const lic = a(c.license_url, licenseLabel(c.license, c.license_version));
  return {
    style,
    caption: `“${a(c.landing, c.title || 'Photo')}” by ${who}, ${lic}`,
    corner: `${a(c.landing, 'Photo')} by ${who} · ${lic}`,
  };
}

// Screen widths where UIkit switches (the @s, @m and @l classes).
const BREAKPOINT = { s: 640, m: 960, l: 1200 };
// Remember which screen sizes each menu button covers; two buttons for one menu on the same sizes get a warning.
function noteMenuButton(ctx, menu, range, who) {
  const seen = (ctx.menuButtons ||= []);
  const clash = seen.find((b) => b.menu === menu && b.range[0] < range[1] && range[0] < b.range[1]);
  if (clash)
    ctx.warnings.push(`${who} and ${clash.who} both open the "${menu}" menu on the same screen sizes, so visitors see two menu buttons`);
  seen.push({ menu, range, who });
}

// What the editor shows inside a section or column that has nothing in it yet, so it keeps a height, can be hovered, and a click opens the Add window
const emptyHint = (ctx, node, what) =>
  ctx.editor && !ctx.noIds
    ? `<div data-pb-addinto="${node.id}" style="min-height:96px;display:flex;align-items:center;justify-content:center;margin:8px;border:1.5px dashed #1e87f0;border-radius:4px;background:rgba(30,135,240,.06);color:#1e87f0;font:13px/1.4 -apple-system,sans-serif;text-align:center;cursor:pointer">Empty ${what}: click to add ${what === 'section' ? 'a row' : 'an element'}</div>`
    : '';

export const ELEMENTS = {
  // Layout
  section: {
    title: 'Section',
    group: 'layout',
    structural: true,
    accepts: ['row'],
    placeholder: ['row'],
    defaults: { style: 'default', padding: '', image_size: 'cover', image_position: 'center-center' },
    fields: {
      name: txt('Name (shown in the editor only)', { tab: 'settings' }),
      style: sel(
        'Background color',
        [
          ['None', ''],
          ['Default', 'default'],
          ['Muted', 'muted'],
          ['Primary', 'primary'],
          ['Secondary', 'secondary'],
          ['Navbar (color from Style)', 'navbar'],
          ['Custom color…', 'custom'],
        ],
        { tab: 'settings', hint: 'Fills the whole width of the window, edge to edge.' },
      ),
      text_color: sel(
        'Text color',
        [
          ['Automatic', ''],
          ['Light text (for dark backgrounds)', 'light'],
          ['Dark text (for light backgrounds)', 'dark'],
        ],
        {
          tab: 'settings',
          hint: 'Light text switches everything inside to the “inverse” colors in Style (Dark mode colors, light button and menu colors). Dark text uses the normal ones.',
        },
      ),
      background_color: color('Custom color', { tab: 'settings', showIf: { style: ['', 'custom'] } }),
      image: img('Background image', { tab: 'settings' }),
      image_size: sel(
        'Image size',
        [
          ['Cover', 'cover'],
          ['Contain', 'contain'],
          ['Auto', 'auto'],
        ],
        { tab: 'settings', showIf: { image: '*' } },
      ),
      image_position: sel(
        'Image position',
        [
          ['Center', 'center-center'],
          ['Top', 'top-center'],
          ['Bottom', 'bottom-center'],
          ['Left', 'center-left'],
          ['Right', 'center-right'],
        ],
        { tab: 'settings', showIf: { image: '*' } },
      ),
      image_fixed: chk('Fixed (parallax-like) image', { tab: 'settings', showIf: { image: '*' } }),
      overlay: color('Image overlay color', { tab: 'settings', showIf: { image: '*' } }),
      padding: sel(
        'Vertical padding',
        [
          ['Default', ''],
          ['X-Small', 'xsmall'],
          ['Small', 'small'],
          ['Large', 'large'],
          ['X-Large', 'xlarge'],
          ['None', 'remove'],
        ],
        { tab: 'settings' },
      ),
      remove_top: chk('Remove top padding', { tab: 'settings' }),
      remove_bottom: chk('Remove bottom padding', { tab: 'settings' }),
      text_size: sel(
        'Text size',
        [
          ['Default', ''],
          ['Small', 'small'],
          ['Large', 'large'],
          ['Lead', 'lead'],
        ],
        { tab: 'settings' },
      ),
      text_align: { ...COMMON_FIELDS.text_align, tab: 'settings' },
      text_align_small: { ...COMMON_FIELDS.text_align_small, tab: 'settings' },
      height: sel(
        'Height',
        [
          ['Auto', ''],
          ['Viewport', 'viewport'],
          ['Pixels', 'pixels'],
        ],
        { tab: 'settings' },
      ),
      height_value: num('Min height (px)', { tab: 'settings', showIf: { height: 'pixels' } }),
      vertical_align: sel(
        'Vertical alignment',
        [
          ['Top', ''],
          ['Middle', 'middle'],
          ['Bottom', 'bottom'],
        ],
        { tab: 'settings', showIf: { height: '*' } },
      ),
      border_top: chk('Border on top', { tab: 'settings' }),
      sticky: chk('Sticky', { tab: 'advanced' }),
      html_element: sel(
        'HTML element',
        [
          ['div', ''],
          ['section', 'section'],
          ['header', 'header'],
          ['footer', 'footer'],
          ['article', 'article'],
          ['aside', 'aside'],
          ['nav', 'nav'],
        ],
        { tab: 'advanced' },
      ),
      animation: COMMON_FIELDS.animation,
      anchor: COMMON_FIELDS.anchor,
      start_hidden: COMMON_FIELDS.start_hidden,
      class: COMMON_FIELDS.class,
      attributes: COMMON_FIELDS.attributes,
      custom_css: COMMON_FIELDS.custom_css,
    },
    render(p, ctx, node) {
      const style = {};
      if (p.image) {
        style['background-image'] = cssUrl(ctx.url(p.image));
        style['background-repeat'] = 'no-repeat';
        style['background-size'] = p.image_size || 'cover';
        const [v, h] = (p.image_position || 'center-center').split('-');
        style['background-position'] = `${h} ${v}`;
        if (p.image_fixed) style['background-attachment'] = 'fixed';
        if (p.overlay) {
          style['background-color'] = p.overlay;
          style['background-blend-mode'] = 'multiply';
        }
      } else if (safeColor(p.background_color) && (!p.style || p.style === 'custom'))
        style['background-color'] = safeColor(p.background_color);
      if (p.height === 'pixels') style['min-height'] = `${p.height_value || 400}px`;

      const flex = p.height && p.vertical_align;
      const ex = extras(p);
      const inner = ctx.children(node) || emptyHint(ctx, node, 'section');
      const cls = cx(
        'uk-section',
        p.style && p.style !== 'custom' && `uk-section-${p.style}`,
        !p.text_color && !p.image && (!p.style || p.style === 'custom') && isDark(p.background_color) && 'uk-light',
        p.padding && p.padding !== 'remove' && `uk-section-${p.padding}`,
        p.padding === 'remove' && 'uk-padding-remove-vertical',
        p.remove_top && 'uk-padding-remove-top',
        p.remove_bottom && 'uk-padding-remove-bottom',
        p.border_top && 'tm-border-top',
        p.text_size && `uk-text-${p.text_size}`,
        textAlignCls(p),
        p.text_color && `uk-${p.text_color}`,
        p.height === 'viewport' && 'uk-height-viewport',
        flex && `uk-flex uk-flex-${p.vertical_align}`,
        p.class,
        ex.cls,
      );
      const css = [...Object.entries(style).map(([k, v]) => `${k}: ${v}`), ex.inline].filter(Boolean).join('; ');
      return tag(
        // the site header and footer already are the banner and contentinfo landmarks: a second one inside is a mistake
        ctx.shared && /^(header|footer)$/.test(p.html_element) ? 'div' : p.html_element || 'div',
        {
          ...ex.attrs,
          class: cls,
          style: css,
          id: p.anchor,
          'uk-sticky': p.sticky ? 'media: @m' : false,
          'uk-scrollspy': p.animation ? `cls: uk-animation-${p.animation}; repeat: false` : false,
        },
        flex ? `<div class="uk-width-1-1">${inner}</div>` : inner,
      );
    },
  },

  row: {
    title: 'Row',
    group: 'layout',
    structural: true,
    accepts: ['column'],
    placeholder: ['column'],
    defaults: { width: 'default', column_gap: '' },
    fields: {
      name: txt('Name (shown in the editor only)', { tab: 'settings' }),
      width: sel(
        'Container width',
        [
          ['Default', 'default'],
          ['X-Small', 'xsmall'],
          ['Small', 'small'],
          ['Large', 'large'],
          ['X-Large', 'xlarge'],
          ['Expand', 'expand'],
          ['None (full bleed)', 'none'],
        ],
        { tab: 'settings' },
      ),
      block_align: sel(
        'Container alignment',
        [
          ['Center', ''],
          ['Left', 'left'],
          ['Right', 'right'],
        ],
        { tab: 'settings', hint: 'Where a narrower container sits in the section.' },
      ),
      column_gap: sel('Column gap', GAPS, { tab: 'settings' }),
      row_gap: sel('Row gap (when stacked)', [['Same as column gap', ''], ...GAPS.slice(1)], { tab: 'settings' }),
      divider: chk('Show dividers', { tab: 'settings', dimIf: { column_gap: '!collapse' }, dimNote: 'Needs a column gap.' }),
      match: chk('Match column heights', { tab: 'settings' }),
      alignment: sel(
        'Alignment',
        [
          ['Left', ''],
          ['Center', 'center'],
          ['Right', 'right'],
        ],
        { tab: 'settings' },
      ),
      vertical_align: sel(
        'Vertical alignment',
        [
          ['Top', ''],
          ['Middle', 'middle'],
          ['Bottom', 'bottom'],
        ],
        { tab: 'settings' },
      ),
      text_align: { ...COMMON_FIELDS.text_align, tab: 'settings' },
      text_align_small: { ...COMMON_FIELDS.text_align_small, tab: 'settings' },
      anchor: COMMON_FIELDS.anchor,
      start_hidden: COMMON_FIELDS.start_hidden,
      class: COMMON_FIELDS.class,
      attributes: COMMON_FIELDS.attributes,
      custom_css: COMMON_FIELDS.custom_css,
    },
    render(p, ctx, node) {
      const gap =
        p.column_gap === p.row_gap || !p.row_gap
          ? p.column_gap && `uk-grid-${p.column_gap}`
          : cx(p.column_gap && `uk-grid-column-${p.column_gap}`, `uk-grid-row-${p.row_gap}`);
      // full bleed, or nested in a column (which already sits inside the page container)
      const bare = p.width === 'none' || ctx.colDepth > 0;
      const ex = extras(p);
      const grid = tag(
        'div',
        {
          ...(bare && ex.attrs),
          style: bare && ex.inline,
          class: cx(
            'uk-grid',
            gap,
            p.divider && p.column_gap !== 'collapse' && 'uk-grid-divider',
            p.match && 'uk-grid-match',
            p.alignment && `uk-flex-${p.alignment}`,
            p.vertical_align && `uk-flex-${p.vertical_align}`,
            bare && textAlignCls(p),
            bare && p.class,
            bare && ex.cls,
          ),
          'uk-grid': true,
          id: bare ? p.anchor : false,
        },
        ctx.children(node),
      );
      if (bare) return grid;
      return tag(
        'div',
        {
          ...ex.attrs,
          style: ex.inline,
          class: cx(
            'uk-container',
            p.width !== 'default' && `uk-container-${p.width}`,
            p.block_align === 'left' && 'uk-margin-remove-left',
            p.block_align === 'right' && 'uk-margin-remove-right',
            textAlignCls(p),
            p.class,
            ex.cls,
          ),
          id: p.anchor,
        },
        grid,
      );
    },
  },

  column: {
    title: 'Column',
    group: 'layout',
    structural: true,
    accepts: ['*', 'row'],
    defaults: { width_default: '1-1', width_medium: '' },
    fields: {
      name: txt('Name (shown in the editor only)', { tab: 'settings' }),
      width_default: sel('Width (all screens)', WIDTHS.slice(1), { tab: 'settings' }),
      width_small: sel('Width ≥ 640px', WIDTHS, { tab: 'settings' }),
      width_medium: sel('Width ≥ 960px', WIDTHS, { tab: 'settings' }),
      width_large: sel('Width ≥ 1200px', WIDTHS, { tab: 'settings' }),
      width_xlarge: sel('Width ≥ 1600px', WIDTHS, { tab: 'settings' }),
      order_first: chk('Order first on mobile', { tab: 'settings' }),
      style: sel(
        'Panel style',
        [
          ['None', ''],
          ['Card default', 'card-default'],
          ['Card primary', 'card-primary'],
          ['Card secondary', 'card-secondary'],
          ['Card hover', 'card-hover'],
          ['Tile default', 'tile-default'],
          ['Tile muted', 'tile-muted'],
          ['Tile primary', 'tile-primary'],
          ['Tile secondary', 'tile-secondary'],
        ],
        { tab: 'settings' },
      ),
      padding: sel(
        'Panel padding',
        [
          ['Default', ''],
          ['Small', 'small'],
          ['Large', 'large'],
        ],
        { tab: 'settings', showIf: { style: '*' } },
      ),
      corner: CORNER_FIELD(),
      text_color: sel(
        'Text color',
        [
          ['None', ''],
          ['Light', 'light'],
          ['Dark', 'dark'],
        ],
        { tab: 'settings' },
      ),
      vertical_align: sel(
        'Vertical alignment',
        [
          ['Auto', ''],
          ['Top', 'top'],
          ['Middle', 'middle'],
          ['Bottom', 'bottom'],
        ],
        {
          tab: 'settings',
          hint: 'Auto follows the row’s vertical alignment. Top, Middle or Bottom place this column’s content within the row’s height, whatever the row is set to.',
        },
      ),
      text_align: { ...COMMON_FIELDS.text_align, tab: 'settings' },
      text_align_small: { ...COMMON_FIELDS.text_align_small, tab: 'settings' },
      hide_on: COMMON_FIELDS.hide_on,
      anchor: COMMON_FIELDS.anchor,
      start_hidden: COMMON_FIELDS.start_hidden,
      class: COMMON_FIELDS.class,
      attributes: COMMON_FIELDS.attributes,
      custom_css: COMMON_FIELDS.custom_css,
    },
    render(p, ctx, node) {
      const ex = extras(p);
      const w = (v, s) => v && `uk-width-${v}${s}`;
      const widths = [
        w(p.width_default, ''),
        w(p.width_small, '@s'),
        w(p.width_medium, '@m'),
        w(p.width_large, '@l'),
        w(p.width_xlarge, '@xl'),
      ];
      const col = cx(
        widths.some(Boolean) ? widths : 'uk-width-1-1',
        p.order_first && 'uk-flex-first@m',
        p.vertical_align && 'tm-col-stretch', // this column's own alignment replaces the row's, and the cell fills the row's height
        hideClasses(p),
        (node.children || []).some((c) => c.props?.position === 'absolute' && !c.props?.hidden) && 'uk-position-relative',
      );
      const [kind, kv] = (p.style || '').split(/-(.+)/);
      const panelCls = cx(
        kind === 'card' && ['uk-card', `uk-card-${kv}`, 'uk-card-body', p.padding && `uk-card-${p.padding}`],
        kind === 'tile' && ['uk-tile', `uk-tile-${kv}`, p.padding && `uk-tile-${p.padding}`],
        cornerCls(p.corner),
        p.text_color && `uk-${p.text_color}`,
        p.vertical_align &&
          `uk-flex uk-flex-column uk-height-1-1 uk-flex-${{ middle: 'center', bottom: 'right' }[p.vertical_align] || 'left'}`,
        textAlignCls(p),
        p.class,
        ex.cls,
      );
      ctx.colDepth = (ctx.colDepth || 0) + 1; // rows inside render as plain grids, without a container of their own
      const inner = ctx.children(node) || emptyHint(ctx, node, 'column');
      ctx.colDepth--;
      return tag(
        'div',
        { class: col, id: p.anchor },
        panelCls || ex.inline || Object.keys(ex.attrs).length
          ? tag('div', { ...ex.attrs, style: ex.inline, class: panelCls }, inner)
          : inner,
      );
    },
  },

  // Content
  headline: {
    title: 'Headline',
    group: 'basic',
    defaults: { title: 'Headline', title_element: 'h2', style: '', ...COMMON_DEFAULTS },
    fields: {
      title: area('Text', { tab: 'content', rows: 2, rich: 'inline' }),
      title_element: sel(
        'HTML element',
        [
          ['h1', 'h1'],
          ['h2', 'h2'],
          ['h3', 'h3'],
          ['h4', 'h4'],
          ['h5', 'h5'],
          ['h6', 'h6'],
          ['div', 'div'],
        ],
        { tab: 'settings' },
      ),
      style: sel('Style', HEADING_LOOKS, { tab: 'settings' }),
      decoration: sel(
        'Decoration',
        [
          ['None', ''],
          ['Divider', 'divider'],
          ['Bullet', 'bullet'],
          ['Line', 'line'],
        ],
        { tab: 'settings' },
      ),
      color: sel('Color', TEXT_COLORS, { tab: 'settings' }),
      custom_color: CUSTOM_COLOR,
      ...COMMON_FIELDS,
      text_align: { ...COMMON_FIELDS.text_align, tab: 'settings' },
      text_align_small: { ...COMMON_FIELDS.text_align_small, tab: 'settings' },
    },
    render(p) {
      const cls = cx(lookClass(p.style), p.decoration && `uk-heading-${p.decoration}`, textColor(p));
      const body = p.decoration === 'line' ? `<span>${p.title}</span>` : p.title;
      return root(p, p.title_element || 'h2', cls, {}, body);
    },
  },

  text: {
    title: 'Text',
    group: 'basic',
    defaults: { content: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.', ...COMMON_DEFAULTS },
    fields: {
      content: area('Content', { tab: 'content', rows: 8, rich: true, more: true }),
      format: sel(
        'Format',
        [
          ['HTML / plain text', 'html'],
          ['Markdown', 'markdown'],
        ],
        { tab: 'content' },
      ),
      text_size: sel(
        'Size',
        [
          ['Default', ''],
          ['Lead', 'lead'],
          ['Large', 'large'],
          ['Meta', 'meta'],
          ['Small', 'small'],
        ],
        { tab: 'settings' },
      ),
      color: sel('Color', TEXT_COLORS, { tab: 'settings' }),
      custom_color: CUSTOM_COLOR,
      columns: sel(
        'Columns',
        [
          ['1', ''],
          ['2', '1-2'],
          ['3', '1-3'],
          ['4', '1-4'],
        ],
        { tab: 'settings' },
      ),
      column_divider: chk('Column divider', { tab: 'settings', showIf: { columns: '*' } }),
      dropcap: chk('Drop cap', { tab: 'settings' }),
      indent_distance: sel(
        'Indent distance',
        [
          ['Medium (2em)', ''],
          ['Small (1em)', '1em'],
          ['Large (3em)', '3em'],
          ['X-Large (4em)', '4em'],
        ],
        { tab: 'settings', hint: 'How far each press of the indent buttons in the text editor moves a paragraph.' },
      ),
      ...COMMON_FIELDS,
      text_align: { ...COMMON_FIELDS.text_align, tab: 'settings' },
      text_align_small: { ...COMMON_FIELDS.text_align_small, tab: 'settings' },
    },
    render(p, ctx, node) {
      const cls = cx(
        p.text_size && `uk-text-${p.text_size}`,
        textColor(p),
        p.columns && [`uk-column-${p.columns}@m`, p.column_divider && 'uk-column-divider'],
        p.dropcap && 'uk-dropcap',
      );
      return root(
        p,
        'div',
        cls,
        p.indent_distance && /^\dem$/.test(p.indent_distance) ? { style: `--tm-indent:${p.indent_distance}` } : {},
        prose(p.content, p.format, { key: node?.id, editor: ctx.editor }),
      );
    },
  },

  image: {
    title: 'Image',
    group: 'basic',
    defaults: { loading: 'lazy', ...COMMON_DEFAULTS },
    fields: {
      src: img('Image', { tab: 'content' }),
      alt: txt('Alt text (describe the image)', { tab: 'content' }),
      decorative: chk('Decorative image (no alt text needed)', { tab: 'content' }),
      inline: chk('Inline this SVG', {
        tab: 'content',
        srcExt: 'svg',
        hint: 'Puts the drawing in the page itself, so its text uses your site fonts. If the SVG has a title and description they become its accessible name; alt text above overrides them.',
      }),
      credit: sel(
        'Photo credit',
        [
          ['Automatic (shown when the license needs it)', ''],
          ['Caption below the image', 'caption'],
          ['Small box in the bottom right corner', 'corner'],
          ['I credit it elsewhere on the page', 'elsewhere'],
        ],
        {
          tab: 'content',
          hasCredit: true,
          hint: 'This image came from the free image search. Licenses like CC BY require the creator to be credited next to the image.',
        },
      ),
      link: link('Link', { tab: 'content' }),
      link_target: sel('Link target', LINK_TARGET, { tab: 'content' }),
      ...linkRelFields(),
      img_class: txt('CSS classes on the image itself', { tab: 'settings' }),
      width: num('Width (attr)', {
        tab: 'settings',
        hint: 'How wide the picture is shown and shipped, in pixels. Leave Height empty and the picture keeps its own proportions.',
      }),
      height: num('Height (attr)', {
        tab: 'settings',
        hint: 'If Width and Height are both set, the picture is shown in a box of that shape and anything outside it is trimmed. After you swap the picture, use Match picture below, or empty this box.',
      }),
      loading: sel(
        'Loading',
        [
          ['Lazy', 'lazy'],
          ['Eager', 'eager'],
        ],
        { tab: 'settings' },
      ),
      radius: sel(
        'Border',
        [
          ['None', ''],
          ['Rounded', 'rounded'],
          ['Circle', 'circle'],
          ['Pill', 'pill'],
        ],
        { tab: 'settings' },
      ),
      shadow: sel(
        'Box shadow',
        [
          ['None', ''],
          ['Small', 'small'],
          ['Medium', 'medium'],
          ['Large', 'large'],
          ['X-Large', 'xlarge'],
        ],
        { tab: 'settings' },
      ),
      fill: chk('Fill column width', { tab: 'settings' }),
      corner: CORNER_FIELD(),
      frame: chk('Frame (border, rounded corners, shadow)', { tab: 'settings' }),
      crop: txt('Crop (set with the Crop button)', { tab: 'settings' }),
      nocompress: chk('Keep the original file (skip compressing and resizing)', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      if (!p.src)
        return root(p, 'div', 'uk-background-muted uk-padding uk-text-center uk-text-muted', emptyPick(ctx, 'src'), 'Choose an image');
      let svg = null;
      if (p.inline && /\.svg$/i.test(p.src)) {
        const text = ctx.readSiteFile(p.src);
        svg = text && inlineSvg(text, { scope: `svg-${node?.id || 'x'}`, alt: p.alt, decorative: p.decorative, width: p.width });
        if (!svg)
          ctx.warnings.push(
            `Image: ${p.src} can't be inlined (missing, too large, or it contains scripts or external links), so it is shown as a normal image`,
          );
        else if (!svg.named) ctx.warnings.push(`Image: ${p.src} has no title or alt text, so screen readers get no name for it`);
      }
      // With a frame, the rounding goes on the frame, so its border and the picture turn the corner together
      const rounding = cx(p.radius && `uk-border-${p.radius}`, cornerCls(p.corner));
      const frameCls = p.frame ? cx('tm-frame', rounding) : '';
      const im = svg
        ? svg.html
        : tag('img', {
            class: cx(!p.frame && rounding, p.shadow && `uk-box-shadow-${p.shadow}`, p.fill && 'uk-width-1-1', p.img_class),
            src: ctx.url(p.src),
            alt: p.decorative ? '' : p.alt || undefined,
            width: p.width,
            height: p.height,
            loading: p.loading,
            'data-km-w': p.width || undefined,
            'data-km-crop': p.crop || undefined,
            'data-km-opt': p.nocompress ? '0' : undefined,
          });
      const inner = p.link ? tag('a', { href: ctx.url(p.link), target: p.link_target, rel: linkRel(p) }, im) : im;
      const cr = imageCredit(p, ctx);
      if (!cr) return root(p, 'div', frameCls, {}, inner);
      const framed = p.frame ? tag('div', { class: frameCls }, inner) : inner;
      if (cr.style === 'corner')
        return root(
          p,
          'div',
          cx('tm-credit-wrap', p.fill && 'tm-credit-block'),
          {},
          framed + tag('div', { class: 'tm-credit-corner' }, cr.corner),
        );
      return root(p, 'figure', '', {}, framed + tag('figcaption', { class: 'uk-text-meta uk-margin-small-top' }, cr.caption));
    },
  },

  button: {
    title: 'Button',
    group: 'multiple',
    accepts: ['button_item'],
    placeholder: ['button_item'],
    defaults: { gap: 'small', ...COMMON_DEFAULTS },
    fields: {
      size: sel(
        'Size',
        [
          ['Default', ''],
          ['Small', 'small'],
          ['Large', 'large'],
        ],
        { tab: 'settings' },
      ),
      fullwidth: chk('Full width', { tab: 'settings' }),
      alignment: sel(
        'Alignment',
        [
          ['Inherit', ''],
          ['Left', 'left'],
          ['Center', 'center'],
          ['Right', 'right'],
        ],
        { tab: 'settings', hint: 'Where the button sits in its container. Inherit follows the Text alignment on the Advanced tab.' },
      ),
      gap: sel(
        'Gap',
        [
          ['Small', 'small'],
          ['Medium', 'medium'],
          ['Large', 'large'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const items = ctx.items(node).map((i) => {
        const cu = i.style === 'custom',
          bg = cu && safeColor(i.custom_color),
          fg = cu && safeColor(i.custom_text);
        const a = tag(
          'a',
          {
            style: cu ? [bg && `background-color:${bg};border-color:${bg}`, fg && `color:${fg}`].filter(Boolean).join(';') || false : false,
            class: cx(
              btnClass(cu ? 'default' : i.style),
              cu && 'tm-btn-custom',
              p.size && `uk-button-${p.size}`,
              p.fullwidth && 'uk-width-1-1',
            ),
            href: ctx.url(i.link) || '#',
            target: i.link_target,
            rel: linkRel(i),
          },
          ie(ctx, i, 'content', i.content),
        );
        return `<div>${a}</div>`;
      });
      return root(
        p,
        'div',
        '',
        {},
        tag(
          'div',
          {
            class: cx(
              'uk-flex-middle',
              `uk-grid-${p.gap || 'small'}`,
              p.fullwidth && 'uk-child-width-1-1',
              (p.alignment || p.text_align) && `uk-flex-${p.alignment || p.text_align}`,
            ),
            'uk-grid': true,
          },
          items.join(''),
        ),
      );
    },
  },
  button_item: {
    title: 'Button',
    item: true,
    defaults: { content: 'Button', link: '', style: 'primary' },
    fields: {
      content: txt('Label', { tab: 'content' }),
      link: link('Link', { tab: 'content' }),
      link_target: sel('Link target', LINK_TARGET, { tab: 'content' }),
      ...linkRelFields(),
      style: sel(
        'Style',
        [
          ['Default', 'default'],
          ['Primary', 'primary'],
          ['Secondary', 'secondary'],
          ['Danger', 'danger'],
          ['Text', 'text'],
          ['Link', 'link'],
          ['Custom color…', 'custom'],
        ],
        { tab: 'settings' },
      ),
      custom_color: color('Button color', { tab: 'settings', showIf: { style: 'custom' } }),
      custom_text: color('Text color', { tab: 'settings', showIf: { style: 'custom' } }),
    },
  },

  divider: {
    title: 'Divider',
    group: 'basic',
    defaults: { style: '', ...COMMON_DEFAULTS },
    fields: {
      style: sel(
        'Style',
        [
          ['Default', ''],
          ['Small', 'small'],
          ['Icon', 'icon'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
    },
    render(p) {
      return root(p, 'hr', cx(p.style && `uk-divider-${p.style}`));
    },
  },

  icon: {
    title: 'Icon',
    group: 'basic',
    defaults: { icon: 'star', ratio: '1', style: '', ...COMMON_DEFAULTS },
    fields: {
      icon: iconField('Icon', { tab: 'content' }),
      link: link('Link', { tab: 'content' }),
      link_target: sel('Link target', LINK_TARGET, { tab: 'content' }),
      ...linkRelFields(),
      label: txt('Accessible label (required for linked icons)', { tab: 'content' }),
      ratio: sel(
        'Size (ratio)',
        [
          ['1', '1'],
          ['1.5', '1.5'],
          ['2', '2'],
          ['3', '3'],
          ['4', '4'],
        ],
        { tab: 'settings' },
      ),
      style: sel(
        'Style',
        [
          ['Plain', ''],
          ['Button', 'button'],
        ],
        { tab: 'settings' },
      ),
      color: sel('Color', TEXT_COLORS, { tab: 'settings' }),
      custom_color: CUSTOM_COLOR,
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      const cls = cx(p.style === 'button' && 'uk-icon-button', textColor(p));
      const ico = `icon: ${p.icon}; ratio: ${p.ratio || 1}`;
      const inner = p.link
        ? tag('a', {
            class: cls,
            href: ctx.url(p.link),
            target: p.link_target,
            rel: linkRel(p),
            'uk-icon': ico,
            'aria-label': p.label || p.icon,
          })
        : tag('span', {
            class: cls,
            'uk-icon': ico,
            role: p.label ? 'img' : false,
            'aria-label': p.label || false,
            'aria-hidden': p.label ? false : 'true',
          });
      return root(p, 'div', '', {}, inner);
    },
  },

  list: {
    title: 'List',
    group: 'multiple',
    accepts: ['list_item'],
    placeholder: ['list_item', 'list_item', 'list_item'],
    defaults: { style: 'disc', ...COMMON_DEFAULTS },
    fields: {
      layout: sel(
        'Layout',
        [
          ['Stacked', ''],
          ['Horizontal', 'horizontal'],
        ],
        { tab: 'settings' },
      ),
      separator: sel(
        'Separator between items',
        [
          ['Space', ''],
          ['Bullet •', 'bullet'],
          ['Pipe |', 'pipe'],
        ],
        { tab: 'settings', showIf: { layout: 'horizontal' } },
      ),
      auto_icon: chk('Pick an icon from each link when an item has none', {
        tab: 'settings',
        hint: 'mailto: becomes an envelope, facebook.com the Facebook logo, youtube.com the YouTube logo, and so on. An icon you choose yourself always wins.',
      }),
      icon_size: sel(
        'Icon size',
        [
          ['Default', ''],
          ['Small', '0.8'],
          ['Large', '1.25'],
          ['X-Large', '1.5'],
          ['XX-Large', '2'],
        ],
        { tab: 'settings' },
      ),
      icon_style: sel(
        'Icon style',
        [
          ['Plain', ''],
          ['Circle button', 'button'],
        ],
        { tab: 'settings', hint: 'Circle button puts each icon on a round background, like an icon button.' },
      ),
      icon_color: sel('Icon color', TEXT_COLORS, { tab: 'settings' }),
      icon_custom_color: { type: 'color', label: 'Custom icon color', tab: 'settings', showIf: { icon_color: 'custom' } },
      style: sel(
        'Marker',
        [
          ['None', ''],
          ['Disc', 'disc'],
          ['Circle', 'circle'],
          ['Square', 'square'],
          ['Decimal', 'decimal'],
          ['Hyphen', 'hyphen'],
          ['Bullet', 'bullet'],
        ],
        { tab: 'settings' },
      ),
      divider: chk('Divider', { tab: 'settings' }),
      striped: chk('Striped', { tab: 'settings' }),
      size: sel(
        'Spacing',
        [
          ['Default', ''],
          ['Large', 'large'],
        ],
        { tab: 'settings' },
      ),
      color: sel(
        'Marker color',
        [
          ['Default', ''],
          ['Muted', 'muted'],
          ['Emphasis', 'emphasis'],
          ['Primary', 'primary'],
          ['Secondary', 'secondary'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
      text_align: { ...COMMON_FIELDS.text_align, tab: 'settings' },
      text_align_small: { ...COMMON_FIELDS.text_align_small, tab: 'settings' },
    },
    render(p, ctx, node) {
      const lis = ctx.items(node).map((i) => {
        const name = i.icon || (p.auto_icon ? guessIcon(i.link) : '');
        const custom = p.icon_color === 'custom' && safeColor(p.icon_custom_color);
        const ico = name
          ? tag('span', {
              class: cx(
                'uk-margin-small-right',
                p.icon_style === 'button' && 'uk-icon-button',
                p.icon_color && p.icon_color !== 'custom' && `uk-text-${p.icon_color}`,
              ),
              style: custom ? `color:${custom}` : false,
              'uk-icon': `icon: ${name}${p.icon_size ? `; ratio: ${p.icon_size}` : ''}`,
              'aria-hidden': 'true',
            })
          : '';
        const text = ie(ctx, i, 'content', i.content);
        // the icon is part of the link, so it is clickable too
        const body = i.link ? tag('a', { href: ctx.url(i.link), target: i.link_target, rel: linkRel(i) }, ico + text) : ico + text;
        return `<li>${body}</li>`;
      });
      const horiz = p.layout === 'horizontal';
      const cls = cx(
        'uk-list',
        horiz && ['tm-list-h', p.separator && `tm-list-sep-${p.separator}`],
        p.style && `uk-list-${p.style}`,
        p.divider && 'uk-list-divider',
        p.striped && 'uk-list-striped',
        p.size && `uk-list-${p.size}`,
        p.color && `uk-list-${p.color}`,
      );
      return root(p, 'ul', cls, {}, lis.join(''));
    },
  },
  list_item: {
    title: 'List item',
    item: true,
    defaults: { content: 'List item' },
    fields: {
      content: area('Content', { tab: 'content', rows: 4, rich: 'inline' }),
      icon: iconField('Icon (optional)', { tab: 'content' }),
      link: link('Link', { tab: 'content' }),
      link_target: sel('Link target', LINK_TARGET, { tab: 'content' }),
      ...linkRelFields(),
    },
  },

  accordion: {
    title: 'Accordion',
    group: 'multiple',
    accepts: ['accordion_item'],
    placeholder: ['accordion_item', 'accordion_item'],
    defaults: { collapsible: true, open_first: true, deeplinks: true, ...COMMON_DEFAULTS },
    fields: {
      multiple: chk('Allow multiple open items', { tab: 'settings' }),
      collapsible: chk('Collapsible', { tab: 'settings' }),
      open_first: chk('Open first item', { tab: 'settings' }),
      title_element: sel(
        'Title element',
        [
          ['div', ''],
          ['h3', 'h3'],
          ['h4', 'h4'],
          ['h5', 'h5'],
        ],
        { tab: 'settings' },
      ),
      deeplinks: chk('Link to items: each item gets its own #anchor in the address bar', { tab: 'advanced' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const lis = ctx.items(node).map((i, n) => {
        const t = tag('a', { class: 'uk-accordion-title', href: '#' }, ie(ctx, i, 'title', i.title));
        const dl = p.deeplinks !== false && !ctx.editor ? anchorFor(ctx, i) : '';
        return `<li${dl ? ` id="${dl}" data-dl` : ''}${p.open_first && n === 0 ? ' class="uk-open"' : ''}${ctx.editor && i._node ? ` data-pb-item="${i._node.id}"` : ''}>${p.title_element ? tag(p.title_element, { class: 'uk-margin-remove' }, t) : t}<div class="uk-accordion-content"${ieAttr(ctx, i, 'content')}>${prose(i.content, 'html', { key: i._node?.id, editor: ctx.editor })}</div></li>`;
      });
      return root(p, 'ul', '', { 'uk-accordion': `multiple: ${!!p.multiple}; collapsible: ${!!p.collapsible}` }, lis.join(''));
    },
  },
  accordion_item: {
    title: 'Accordion item',
    item: true,
    defaults: { title: 'Item', content: 'Content' },
    fields: {
      title: txt('Title', { tab: 'content' }),
      content: area('Content', { tab: 'content', rows: 6, rich: true, more: true }),
      anchor: txt('Anchor (optional)', { tab: 'content', hint: 'The #link for this item. Leave empty to use the title.' }),
    },
  },

  grid: {
    title: 'Grid',
    group: 'multiple',
    accepts: ['grid_item'],
    placeholder: ['grid_item', 'grid_item', 'grid_item'],
    defaults: { columns: '3', gap: 'medium', panel: 'card-default', title_element: 'h3', ...FILTER_DEFAULTS, ...COMMON_DEFAULTS },
    fields: {
      columns: sel(
        'Columns (desktop)',
        [
          ['1', '1'],
          ['2', '2'],
          ['3', '3'],
          ['4', '4'],
          ['5', '5'],
          ['6', '6'],
        ],
        { tab: 'settings' },
      ),
      columns_small: sel(
        'Columns (tablet)',
        [
          ['Auto', ''],
          ['1', '1'],
          ['2', '2'],
          ['3', '3'],
        ],
        { tab: 'settings' },
      ),
      gap: sel('Gap', GAPS, { tab: 'settings' }),
      divider: chk('Show dividers', {
        tab: 'settings',
        hint: 'Lines between the columns and between the rows.',
        dimIf: { gap: '!collapse' },
        dimNote: 'Needs a gap.',
      }),
      panel: sel(
        'Item style',
        [
          ['None', ''],
          ['Card default', 'card-default'],
          ['Card primary', 'card-primary'],
          ['Card secondary', 'card-secondary'],
          ['Card hover', 'card-hover'],
        ],
        { tab: 'settings' },
      ),
      title_element: sel(
        'Title element',
        [
          ['h2', 'h2'],
          ['h3', 'h3'],
          ['h4', 'h4'],
          ['h5', 'h5'],
        ],
        { tab: 'settings' },
      ),
      title_style: sel('Title looks like', HEADING_LOOKS, { tab: 'settings' }),
      link_panel: chk('Make the whole item the link', { tab: 'settings' }),
      content_class: txt('CSS classes on the item text', { tab: 'settings' }),
      link_style: sel(
        'Link style',
        [
          ['Button', 'button'],
          ['Text button', 'text'],
          ['Link', 'link'],
        ],
        { tab: 'settings' },
      ),
      ...FILTER_FIELDS,
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const cells = ctx.items(node).map((i) => {
        const media = i.image
          ? tag('img', {
              src: ctx.url(i.image),
              alt: i.decorative ? '' : i.alt || '',
              loading: 'lazy',
              class: p.panel ? 'uk-width-1-1' : 'uk-width-1-1 uk-margin-bottom',
            })
          : '';
        const title = i.title
          ? tag(
              p.title_element || 'h3',
              {
                class: cx(
                  p.panel
                    ? // the card's own title size would win over a chosen look, so it is left off then
                      cx(!p.title_style && 'uk-card-title', 'uk-margin-remove-bottom')
                    : i.image
                      ? 'uk-margin-small-top uk-margin-small-bottom'
                      : 'uk-margin-small-bottom',
                  lookClass(p.title_style),
                ),
              },
              p.link_panel && i.link
                ? tag('a', { href: ctx.url(i.link), rel: linkRel(i), class: 'tm-stretched uk-link-reset' }, i.title)
                : i.title,
            )
          : '';
        const meta = i.meta ? `<p class="uk-text-meta uk-margin-remove-bottom">${esc(i.meta)}</p>` : '';
        const content = i.content
          ? `<div class="${cx(p.panel && 'uk-margin-small-top', p.content_class)}">${prose(i.content, 'html', { key: i._node?.id, editor: ctx.editor })}</div>`
          : '';
        const lbl = i.link_text || (i.link ? 'Read more' : '');
        const whole = !!(p.link_panel && i.link);
        const cta =
          i.link && !(whole && i.title)
            ? `<p class="uk-margin-small-top">${tag('a', { class: cx(whole && 'tm-stretched', btnClass(p.link_style === 'button' ? 'default' : p.link_style)), href: ctx.url(i.link), rel: linkRel(i) }, esc(lbl))}</p>`
            : '';
        if (p.panel) {
          return `<div${tagAttrs(p, i, ctx)}><div class="uk-card ${p.panel.replace('card-', 'uk-card-')}${p.panel === 'card-hover' ? ' uk-card-default' : ''}${whole ? ' tm-panel-link' : ''}">${media ? `<div class="uk-card-media-top">${media}</div>` : ''}<div class="uk-card-body">${meta}${title}${content}${cta}</div></div></div>`;
        }
        return `<div${tagAttrs(p, i, ctx)}${whole ? ' class="uk-panel tm-panel-link"' : ''}>${media}${meta}${title}${content}${cta}</div>`;
      });
      const cls = cx(
        'uk-child-width-1-1',
        p.columns_small && `uk-child-width-1-${p.columns_small}@s`,
        `uk-child-width-1-${p.columns || 3}@m`,
        p.gap && `uk-grid-${p.gap}`,
        p.divider && p.gap !== 'collapse' && 'uk-grid-divider tm-grid-lines',
        p.panel && 'uk-grid-match',
      );
      if (p.filter) return filtered(p, ctx, node, ctx.items(node), cls, { 'uk-grid': true }, cells.join(''));
      return root(p, 'div', cls, { 'uk-grid': true }, cells.join(''));
    },
  },
  grid_item: {
    title: 'Grid item',
    item: true,
    defaults: { title: 'Title', content: 'Content' },
    fields: {
      image: img('Image', { tab: 'content' }),
      alt: txt('Alt text', { tab: 'content' }),
      decorative: chk('Decorative image (the title says it all, no alt text needed)', { tab: 'content' }),
      meta: txt('Meta line (above the title)', { tab: 'content' }),
      title: txt('Title', { tab: 'content' }),
      content: area('Content', { tab: 'content', rows: 5, rich: true, more: true }),
      link: link('Link', { tab: 'content' }),
      link_text: txt('Link text', { tab: 'content' }),
      ...linkRelFields(),
      ...TAGS_FIELD,
    },
  },

  // Navigation
  navbar: {
    title: 'Navbar (header menu)',
    group: 'navigation',
    defaults: {
      menu: 'main',
      show_logo: true,
      logo_text: '{{site.title}}',
      logo_link: '/',
      align: 'right',
      mobile: 'm',
      transparent: false,
      fit: false,
      toggle_side: 'right',
      menu_side: 'auto',
      mobile_button: 'builtin',
      margin_bottom: 'inherit',
    },
    fields: {
      menu: { type: 'menu', label: 'Menu', tab: 'content' },
      show_logo: chk('Show the logo inside the navbar (turn off when using Site title / Logo elements beside it)', { tab: 'content' }),
      logo_text: txt('Logo text', { tab: 'content', showIf: { show_logo: '*' } }),
      logo_image: img('Logo image', { tab: 'content' }),
      logo_alt: txt('Logo alt text', { tab: 'content' }),
      logo_class: txt('CSS classes on the logo link', { tab: 'settings' }),
      logo_height: sel(
        'Logo image height',
        [
          ['Natural', ''],
          ['32px', '32'],
          ['40px', '40'],
          ['48px', '48'],
          ['56px', '56'],
          ['64px', '64'],
          ['80px', '80'],
        ],
        { tab: 'settings' },
      ),
      logo_link: link('Logo link', { tab: 'content' }),
      aria_label: txt('Accessible name for the navigation', { tab: 'advanced' }),
      mobile_button: sel(
        'Mobile menu button',
        [
          ['Built in', 'builtin'],
          ['None (use a Menu button element)', 'none'],
        ],
        {
          tab: 'settings',
          hint: 'Choose None when a Menu button element elsewhere in the header opens this menu on small screens.',
        },
      ),
      toggle_side: sel(
        'Built-in button side',
        [
          ['Right', 'right'],
          ['Left', 'left'],
        ],
        { tab: 'settings' },
      ),
      menu_side: sel(
        'Mobile menu slides in from',
        [
          ['Same side as the button', 'auto'],
          ['Left', 'left'],
          ['Right', 'right'],
        ],
        { tab: 'settings' },
      ),
      align: sel(
        'Menu alignment',
        [
          ['Right', 'right'],
          ['Left (next to logo)', 'left'],
          ['Center', 'center'],
        ],
        { tab: 'settings' },
      ),
      mobile: sel(
        'Collapse to offcanvas below',
        [
          ['Small (640px)', 's'],
          ['Medium (960px)', 'm'],
          ['Large (1200px)', 'l'],
        ],
        { tab: 'settings' },
      ),
      transparent: chk('Transparent background', {
        tab: 'settings',
        hint: 'Off: the navbar paints its own background from Style → Menu (navbar) → Background. On: whatever is behind it shows, such as a section with its own color. Tip: put the navbar in a section with the style “Navbar (color from Style)”.',
      }),
      fit: chk('Expand to fit the menu', {
        tab: 'settings',
        hint: 'The menu never wraps or overlaps its neighbors: the column grows to the width of the menu and the column beside it gets narrower. Works best in a column set to Auto or Expand. A centered menu then sits in the flow instead of floating over the column.',
      }),
      dropbar: chk('Use dropbar', { tab: 'settings' }),
      class: COMMON_FIELDS.class,
    },
    render(p, ctx, node) {
      // Older headers had a built-in button; it is now a menu item styled as a button (the Menus window converts it for good).
      const legacy =
        p.cta_label && p.show_cta !== false
          ? [
              {
                type: 'link',
                label: p.cta_label,
                href: p.cta_link || '#',
                button: p.cta_style === 'text' ? 'text' : p.cta_style || 'primary',
              },
            ]
          : [];
      const logoInner = p.logo_image ? tag('img', { src: ctx.url(p.logo_image), alt: p.logo_alt || p.logo_text || 'Home' }) : p.logo_text;
      const logo =
        p.show_logo === false
          ? ''
          : tag(
              'a',
              {
                class: cx('uk-navbar-item uk-logo', p.logo_height && `tm-logo-${p.logo_height}`, p.logo_class),
                href: ctx.url(p.logo_link || '/'),
              },
              logoInner,
            );
      const nav = ctx.menu(p.menu, 'navbar', legacy);
      const m = p.mobile || 'm';
      const label = p.aria_label || 'Main';
      const offId = `offcanvas-${node.id}`;
      // panel side: explicit choice, else the button's side (older headers that unchecked the former 'opens from the right' box stay on the left)
      const side = p.menu_side && p.menu_side !== 'auto' ? p.menu_side : p.toggle_side === 'left' || p.flip === false ? 'left' : 'right';
      const hasMenu = ((ctx.menus || ctx.site.menus)[p.menu] || []).length > 0 || legacy.length > 0; // no menu items: nothing to open, so no toggle and no offcanvas
      const own = p.mobile_button !== 'none'; // 'none': a Menu button element opens the menu instead
      if (hasMenu && own) noteMenuButton(ctx, p.menu, [0, BREAKPOINT[m]], 'the Navbar');
      const toggle =
        !hasMenu || !own
          ? ''
          : `<a class="uk-navbar-toggle uk-hidden@${m}" href="#${offId}" uk-toggle aria-label="Open menu" aria-controls="${offId}"><span uk-navbar-toggle-icon></span></a>`;
      const desktop = `<div class="uk-visible@${m} uk-flex"${p.fit ? ' style="white-space:nowrap;min-width:max-content"' : ''}>${nav}</div>`;
      const tl = p.toggle_side === 'left' ? toggle : '',
        tr = p.toggle_side === 'left' ? '' : toggle;
      let body;
      if (p.fit && p.align === 'center') p = { ...p, align: 'right' }; // fit-to-menu: the container is exactly as wide as the menu, so centering has nothing to do
      if (p.show_logo === false && p.align !== 'center')
        body =
          p.align === 'left'
            ? `<div class="uk-navbar-left">${tl}${desktop}</div><div class="uk-navbar-right">${tr}</div>`
            : `<div class="uk-navbar-right">${tl}${desktop}${tr}</div>`;
      else if (p.align === 'center')
        body = `<div class="uk-navbar-left">${tl}${logo}</div><div class="uk-navbar-center uk-visible@${m}">${nav}</div><div class="uk-navbar-right">${tr}</div>`;
      else if (p.align === 'left')
        body = `<div class="uk-navbar-left">${tl}${logo}${desktop}</div><div class="uk-navbar-right">${tr}</div>`;
      else body = `<div class="uk-navbar-left">${tl}${logo}</div><div class="uk-navbar-right">${desktop}${tr}</div>`;
      const mobileNav = ctx.menu(p.menu, 'nav', legacy);
      const off =
        !hasMenu || !own
          ? ''
          : `<div id="${offId}" uk-offcanvas="overlay: true${side === 'right' ? '; flip: true' : ''}" role="dialog" aria-label="Menu"><div class="uk-offcanvas-bar"><button class="uk-offcanvas-close" type="button" uk-close aria-label="Close menu"></button><nav aria-label="${esc(label)} (mobile)">${mobileNav}</nav></div></div>`;
      const cls = cx('uk-navbar-container', p.transparent && 'uk-navbar-transparent', p.class);
      return `<nav class="${cls}" uk-navbar="${p.dropbar ? 'dropbar: true' : ''}" aria-label="${esc(label)}">${body}</nav>${off}`;
    },
  },

  menu_button: {
    title: 'Menu button',
    group: 'navigation',
    defaults: {
      menu: 'main',
      show: 'below',
      breakpoint: 'm',
      side: 'right',
      look: 'icon',
      label: 'Menu',
      ...COMMON_DEFAULTS,
    },
    fields: {
      menu: { type: 'menu', label: 'Menu it opens', tab: 'content' },
      look: sel(
        'Button shows',
        [
          ['Menu icon', 'icon'],
          ['Label only', 'label'],
          ['Icon and label', 'both'],
        ],
        { tab: 'content' },
      ),
      label: txt('Label', { tab: 'content', showIf: { look: ['label', 'both'] } }),
      show: sel(
        'Show the button',
        [
          ['Below a screen size', 'below'],
          ['Above a screen size', 'above'],
          ['Always', 'always'],
        ],
        { tab: 'settings' },
      ),
      breakpoint: sel(
        'Screen size',
        [
          ['Small (640px)', 's'],
          ['Medium (960px)', 'm'],
          ['Large (1200px)', 'l'],
        ],
        { tab: 'settings', showIf: { show: ['below', 'above'] } },
      ),
      side: sel(
        'Menu slides in from',
        [
          ['Right', 'right'],
          ['Left', 'left'],
        ],
        { tab: 'settings' },
      ),
      aria_label: txt('Accessible name for the button', {
        tab: 'advanced',
        hint: 'Used when the button shows only an icon. Default: "Open menu".',
      }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      if (!((ctx.menus || ctx.site.menus)[p.menu] || []).length) return ''; // nothing to open
      const bp = p.breakpoint || 'm';
      const range = p.show === 'always' ? [0, Infinity] : p.show === 'above' ? [BREAKPOINT[bp], Infinity] : [0, BREAKPOINT[bp]];
      noteMenuButton(ctx, p.menu, range, 'a Menu button');
      const id = `offcanvas-${node.id}`;
      const vis = p.show === 'always' ? '' : p.show === 'above' ? `uk-visible@${bp}` : `uk-hidden@${bp}`;
      const showIcon = p.look !== 'label',
        showLabel = p.look !== 'icon';
      const name = p.aria_label || (showLabel && p.label ? p.label : 'Open menu');
      const btn = `<a class="uk-navbar-toggle" href="#${id}" uk-toggle aria-label="${esc(name)}" aria-controls="${id}">${showIcon ? '<span uk-navbar-toggle-icon></span>' : ''}${showLabel ? `<span${showIcon ? ' class="uk-margin-small-left"' : ''}>${esc(p.label || 'Menu')}</span>` : ''}</a>`;
      const off = `<div id="${id}" uk-offcanvas="overlay: true${p.side === 'left' ? '' : '; flip: true'}" role="dialog" aria-label="Menu"><div class="uk-offcanvas-bar"><button class="uk-offcanvas-close" type="button" uk-close aria-label="Close menu"></button><nav aria-label="${esc(p.aria_label || 'Main')} (mobile)">${ctx.menu(p.menu, 'nav')}</nav></div></div>`;
      return root(p, 'div', vis, {}, btn) + off;
    },
  },

  menu: {
    title: 'Menu',
    group: 'navigation',
    defaults: { menu: 'footer', style: 'subnav', ...COMMON_DEFAULTS },
    fields: {
      menu: { type: 'menu', label: 'Menu', tab: 'content' },
      look: txt('Look', { tab: 'settings', hidden: true }), // chosen in the Look picker; see editor/looks.js
      style: sel(
        'Style',
        [
          ['Subnav', 'subnav'],
          ['Subnav divider', 'subnav-divider'],
          ['Subnav pill', 'subnav-pill'],
          ['Nav default', 'nav-default'],
          ['Nav primary', 'nav-primary'],
        ],
        { tab: 'settings' },
      ),
      aria_label: txt('Accessible name for the navigation', { tab: 'advanced' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      return root(p, 'nav', '', { 'aria-label': p.aria_label || p.menu }, withLook(ctx.menu(p.menu, p.style), p.look, p.style));
    },
  },

  ...EXTRA,
  ...FORM_ELEMENTS,

  html: {
    title: 'HTML',
    group: 'basic',
    defaults: { content: '<!-- raw HTML -->' },
    fields: { content: area('HTML', { tab: 'content', rows: 12, mono: true }), class: COMMON_FIELDS.class },
    render(p) {
      return p.class ? `<div class="${esc(p.class)}">${p.content}</div>` : p.content;
    },
  },
};

// Elements shown in the "add" picker for content containers (columns).
function contentTypes() {
  return Object.entries(ELEMENTS)
    .filter(([, d]) => !d.structural && !d.item && !d.inForm)
    .map(([k]) => k);
}

// Child types a parent can hold, resolved against the registry.
function acceptedChildren(type) {
  if (type === 'root') return ['section'];
  const d = ELEMENTS[type];
  if (!d?.accepts) return [];
  const list = d.accepts.flatMap((a) => (a === '*' ? contentTypes() : [a]));
  if (type === 'modal') return list.filter((t) => t !== 'modal'); // a modal never holds another modal
  // a Form holds the fields that only exist inside one, and never another Form
  return type === 'form' ? [...list.filter((t) => t !== 'form'), ...Object.keys(ELEMENTS).filter((t) => ELEMENTS[t].inForm)] : list;
}

// Serializable schema for the editor (no render functions).
export function schemaForClient() {
  applyGroups(ELEMENTS);
  const out = {};
  for (const [k, d] of Object.entries(ELEMENTS)) {
    // A field's options may be a function, so an add-on can list what exists right now (tables, blocks, ...).
    const fields = Object.fromEntries(
      Object.entries(d.fields || {}).map(([n, f]) => [n, typeof f.options === 'function' ? { ...f, options: f.options() } : f]),
    );
    out[k] = {
      title: d.title,
      group: d.group,
      item: !!d.item,
      slot: !!d.slot,
      structural: !!d.structural,
      inForm: !!d.inForm,
      addon: !!d.addon,
      defaults: d.defaults || {},
      placeholder: d.placeholder || [],
      accepts: acceptedChildren(k),
      fields,
    };
  }
  return out;
}
