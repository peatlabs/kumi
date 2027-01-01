// Additional elements. Merged into the registry by elements.mjs.
import { captionHtml } from './safe.mjs';
import { expandMore, hasMore } from './more.mjs';
import { cx, esc, tag } from './h.mjs';
import { FILTER_DEFAULTS, FILTER_FIELDS, TAGS_FIELD, filtered, tagAttr } from './filter.mjs';
import { anchorFor } from './deeplink.mjs';
import { HEADING_LOOKS, lookClass } from './headinglooks.mjs';
import { withLook, pickerFor } from '../editor/looks.js';
import { parseVideo, facade } from './videoembed.mjs';
import {
  sel,
  txt,
  area,
  chk,
  num,
  img,
  link,
  GAPS,
  TEXT_COLORS,
  LINK_TARGET,
  COMMON_FIELDS,
  COMMON_DEFAULTS,
  root,
  ie,
  prose,
  btnClass,
  linkRelFields,
  linkRel,
  iconField,
  emptyPick,
  CORNER_FIELD,
  cornerCls,
  ieAttr,
  color,
  safeColor,
  isDark,
} from './fields.mjs';

// The modal's opener can be a pill with a round plus, like Apple's product pages.
const triggerClass = (s) => (s === 'pill-plus' ? 'tm-pill-plus' : btnClass(s));
const triggerLabel = (s, label) =>
  s === 'pill-plus'
    ? `<span>${esc(label)}</span><span class="tm-pill-plus-icon" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 14 14" focusable="false"><path d="M7 1v12M1 7h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg></span>`
    : esc(label);

// Text sizes for the two lines of a Switcher's selector list
const SELECTOR_SIZES = [
  ['Default', ''],
  ['Meta', 'meta'],
  ['Small', 'small'],
  ['Large', 'large'],
  ['Lead', 'lead'],
];

// Toggle buttons and modal triggers share these button looks
const TOGGLE_STYLES = [
  ['Default', 'default'],
  ['Primary', 'primary'],
  ['Secondary', 'secondary'],
  ['Danger', 'danger'],
  ['Text', 'text'],
  ['Link', 'link'],
];
// "#more-info, .details" from whatever was typed. A bare word is taken as an Anchor / ID. Anything odd is dropped.
// Marker colors for hotspots, light enough that dark numbers read on all of them
const HOTSPOT_HUES = {
  blue: '#5b8def',
  violet: '#a56ef0',
  teal: '#38bdb8',
  orange: '#ff9a4d',
  gold: '#ffbe3c',
  green: '#3ecf6e',
  pink: '#e26a9e',
};
const HOTSPOT_X =
  '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" focusable="false"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';

export const toggleTargets = (raw) =>
  String(raw || '')
    .split(/[,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (/^[#.]/.test(t) ? t : `#${t}`))
    .filter((t) => /^[#.][A-Za-z_][\w-]*$/.test(t));

const ANIMATIONS = [
  ['None', ''],
  ['Fade', 'fade'],
  ['Slide', 'slide'],
  ['Scale', 'scale'],
  ['Pull', 'pull'],
  ['Push', 'push'],
];
const CARD_STYLES = [
  ['None', ''],
  ['Card default', 'card-default'],
  ['Card primary', 'card-primary'],
  ['Card secondary', 'card-secondary'],
  ['Card hover', 'card-hover'],
];

// Shared settings and markup for the two slider elements.
const COLS = [
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
  ['4', '4'],
  ['5', '5'],
  ['6', '6'],
];
const SLIDER_FIELDS = () => ({
  columns_default: sel('Columns (phone)', COLS, { tab: 'settings' }),
  columns_small: sel('Columns (≥ 640px)', COLS, { tab: 'settings' }),
  columns_medium: sel('Columns (≥ 960px)', COLS, { tab: 'settings' }),
  gap: sel('Gap', GAPS, { tab: 'settings' }),
  center: chk('Center the active slide', { tab: 'settings' }),
  finite: chk('Stop at the first and last slide (no looping)', { tab: 'settings' }),
  autoplay: chk('Autoplay (pauses on hover)', { tab: 'settings' }),
  interval: num('Autoplay interval (ms)', { tab: 'settings', showIf: { autoplay: '*' } }),
  arrows: chk('Previous / next arrows', { tab: 'settings' }),
  dots: chk('Dot navigation', { tab: 'settings' }),
  aria_label: txt('Accessible label', { tab: 'advanced' }),
});
function sliderShell(p, ctx, label, lis) {
  if (p.autoplay) ctx.hasMotion = true;
  const opts = [
    p.center && 'center: true',
    p.finite && 'finite: true',
    p.autoplay && `autoplay: true; pauseOnHover: true${p.interval ? `; autoplayInterval: ${p.interval}` : ''}`,
  ]
    .filter(Boolean)
    .join('; ');
  const cols = cx(
    `uk-child-width-1-${p.columns_default || 1}`,
    p.columns_small && `uk-child-width-1-${p.columns_small}@s`,
    p.columns_medium && `uk-child-width-1-${p.columns_medium}@m`,
    p.gap && `uk-grid-${p.gap}`,
  );
  const arrows = p.arrows
    ? `<a class="uk-position-center-left uk-position-small uk-hidden-hover" href="#" uk-slidenav-previous uk-slider-item="previous" aria-label="Previous slide"></a><a class="uk-position-center-right uk-position-small uk-hidden-hover" href="#" uk-slidenav-next uk-slider-item="next" aria-label="Next slide"></a>`
    : '';
  const dots = p.dots ? `<ul class="uk-slider-nav uk-dotnav uk-flex-center uk-margin"></ul>` : '';
  return root(
    p,
    'div',
    '',
    { 'uk-slider': opts || true, role: 'region', 'aria-roledescription': 'carousel', 'aria-label': p.aria_label || label },
    `<div class="uk-position-relative uk-visible-toggle" tabindex="-1"><div class="uk-slider-container"><ul class="uk-slider-items ${cols}" uk-grid>${lis}</ul></div>${arrows}</div>${dots}`,
  );
}

// Process separators. "turn" ones point down when the steps stack. "say" is read aloud in place of the drawing.
const SEPARATOR_ART = {
  chevron: { w: 24, h: 44, d: 'M5 4l15 18L5 40', turn: true },
  tall: { w: 16, h: 72, d: 'M3 3l10 33L3 69', turn: true },
  arrow: { w: 40, h: 28, d: 'M3 14h33M25 4l11 10-11 10', turn: true },
  triangle: { w: 20, h: 28, d: 'M4 4l12 10L4 24z', turn: true },
  plus: { w: 32, h: 32, d: 'M16 5v22M5 16h22', say: 'plus' },
  minus: { w: 32, h: 32, d: 'M5 16h22', say: 'minus' },
  times: { w: 32, h: 32, d: 'M8 8l16 16M24 8L8 24', say: 'times' },
  equals: { w: 32, h: 32, d: 'M5 11h22M5 21h22', say: 'equals' },
};
const SEPARATORS = [
  ['Chevron', 'chevron'],
  ['Tall chevron', 'tall'],
  ['Arrow', 'arrow'],
  ['Triangle', 'triangle'],
  ['Plus', 'plus'],
  ['Minus', 'minus'],
  ['Times', 'times'],
  ['Equals', 'equals'],
  ['None', 'none'],
];

// A fixed spot in a Switcher's navigation column. The editor adds and places these itself.
function slotSpot(title, margin) {
  return {
    title,
    slot: true,
    structural: true,
    accepts: ['headline', 'text', 'image', 'button', 'icon'],
    defaults: {},
    fields: {},
    render(p, ctx, node) {
      let inner = ctx.children(node);
      if (!inner && ctx.editor && !ctx.noIds)
        inner = `<div data-pb-addinto="${node.id}" style="padding:16px;border:1.5px dashed #1e87f0;border-radius:4px;color:#1e87f0;font:13px/1.4 -apple-system,sans-serif;text-align:center;cursor:pointer">${title}: click to add</div>`;
      return inner ? `<div class="${margin}">${inner}</div>` : '';
    },
  };
}

export const EXTRA = {
  // Switcher (tabs / nav / subnav + switchable panels)
  switcher: {
    title: 'Switcher',
    group: 'multiple',
    accepts: ['switcher_item', 'switcher_above', 'switcher_below'],
    placeholder: ['switcher_item', 'switcher_item'],
    defaults: {
      style: 'tab',
      nav_position: 'top',
      animation: 'fade',
      nav_width: '1-3',
      deeplinks: true,
      small_screens: 'stack',
      small_below: 'm',
      ...COMMON_DEFAULTS,
    },
    fields: {
      style: sel(
        'Navigation style',
        [
          ['Tabs', 'tab'],
          ['Selector list (vertical, highlighted)', 'selector'],
          ['Subnav', 'subnav'],
          ['Subnav pill', 'subnav-pill'],
          ['Subnav divider', 'subnav-divider'],
          ['Vertical nav list', 'nav'],
        ],
        { tab: 'settings' },
      ),
      look: txt('Look', { tab: 'settings', hidden: true }), // chosen in the Look picker; see editor/looks.js
      title_size: sel('Title size', SELECTOR_SIZES, { tab: 'settings', showIf: { style: ['selector'] } }),
      note_size: sel('Description size', SELECTOR_SIZES, { tab: 'settings', showIf: { style: ['selector'] } }),
      title_caps: chk('Title in all caps', { tab: 'settings', showIf: { style: ['selector'] } }),
      nav_position: sel(
        'Navigation position',
        [
          ['Top', 'top'],
          ['Bottom (under the content)', 'bottom'],
          ['Left', 'left'],
          ['Right', 'right'],
        ],
        { tab: 'settings' },
      ),
      nav_width: sel(
        'Navigation width (left/right)',
        [
          ['1/4', '1-4'],
          ['1/3', '1-3'],
          ['1/2', '1-2'],
        ],
        { tab: 'settings', showIf: { nav_position: ['left', 'right'] } },
      ),
      gap: sel('Gap between navigation and content (left/right)', GAPS, { tab: 'settings', showIf: { nav_position: ['left', 'right'] } }),
      note_class: txt('CSS classes on item descriptions', { tab: 'settings' }),
      alignment: sel(
        'Navigation alignment',
        [
          ['Left', ''],
          ['Center', 'center'],
          ['Right', 'right'],
        ],
        { tab: 'settings' },
      ),
      slots: chk('Add content above and below the buttons', { tab: 'settings', showIf: { nav_position: ['left', 'right'] } }),
      equal_height: chk('Same height for all items (as tall as the tallest one)', { tab: 'settings' }),
      animation: sel('Animation', ANIMATIONS, { tab: 'settings' }),
      small_screens: sel(
        'On small screens',
        [
          ['Keep the navigation as it is (it stacks)', 'stack'],
          ['Drop-down list (takes less room)', 'select'],
        ],
        { tab: 'settings' },
      ),
      small_below: sel(
        'Use the drop-down below',
        [
          ['Small screens (640px)', 's'],
          ['Tablets (960px)', 'm'],
          ['Small laptops (1200px)', 'l'],
        ],
        { tab: 'settings', showIf: { small_screens: 'select' } },
      ),
      aria_label: txt('Accessible label for the navigation', { tab: 'advanced' }),
      deeplinks: chk('Link to items: each item gets its own #anchor in the address bar', { tab: 'advanced' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const items = ctx.items(node).filter((i) => !i._node || i._node.type === 'switcher_item');
      const id = `sw-${node.id}`;
      const anim = p.animation ? `animation: uk-animation-${p.animation}` : '';
      const side = p.nav_position === 'left' || p.nav_position === 'right';
      const bottom = p.nav_position === 'bottom'; // the navigation goes under the content
      const lis = items
        .map((i, n) => {
          // The selector list can size its two lines on its own, without changing the site's text styles
          const own = p.style === 'selector';
          const titleClass = own && cx(p.title_size && `tm-sel-title-${p.title_size}`, p.title_caps && 'tm-sel-caps');
          const noteClass = cx(
            p.note_class || (own ? 'tm-nav-note' : 'uk-text-meta uk-display-block'),
            own && p.note_size && `tm-sel-note-${p.note_size}`,
          );
          const label = `<span${titleClass ? ` class="${titleClass}"` : ''}>${ie(ctx, i, 'title', i.title || 'Item')}</span>${i.subtitle ? `<span class="${noteClass}">${esc(i.subtitle)}</span>` : ''}`;
          const dl = p.deeplinks !== false && !ctx.editor ? anchorFor(ctx, i) : '';
          return `<li${dl ? ` id="${dl}" data-dl` : ''}${n === 0 ? ' class="uk-active"' : ''}${ctx.editor && i._node ? ` data-pb-item="${i._node.id}"` : ''}><a href="#">${label}</a></li>`;
        })
        .join('');
      const label = p.aria_label || false;
      let nav;
      if (p.style === 'tab') {
        const dir = side || bottom ? ` uk-tab-${p.nav_position}` : p.alignment ? ` uk-flex-${p.alignment}` : '';
        nav = tag('ul', { class: `uk-tab${dir}`, 'uk-tab': `connect: #${id}${anim ? '; ' + anim : ''}`, 'aria-label': label }, lis);
      } else if (p.style === 'nav' || p.style === 'selector') {
        nav = tag(
          'ul',
          {
            class: p.style === 'selector' ? 'uk-nav tm-nav-selector' : 'uk-nav',
            'uk-switcher': `connect: #${id}; toggle: > *${anim ? '; ' + anim : ''}`,
            'aria-label': label,
          },
          lis,
        );
      } else {
        nav = tag(
          'ul',
          {
            class: cx('uk-subnav', p.style !== 'subnav' && `uk-${p.style}`, p.alignment && !side && `uk-flex-${p.alignment}`),
            'uk-switcher': `connect: #${id}; toggle: > *${anim ? '; ' + anim : ''}`,
            'aria-label': label,
          },
          lis,
        );
      }
      nav = withLook(nav, p.look, p.style);
      // Extra content in the navigation's column, above and below the buttons (left or right only)
      const slot = (type) => {
        const n = side && p.slots && (node?.children || []).find((c) => c.type === type);
        return n ? ctx.render(n) : '';
      };
      const above = slot('switcher_above');
      const below = slot('switcher_below');
      const panels = items.map((i) => `<li tabindex="0">${ctx.itemChildren(i)}</li>`).join('');
      const switcher = tag('ul', { id, class: cx('uk-switcher', p.equal_height && 'tm-sw-even') }, panels);
      // Small screens: a drop-down list replaces the navigation (which is hidden there) and drives the same panels
      if (p.small_screens === 'select' && items.length) {
        const bp = ['s', 'm', 'l'].includes(p.small_below) ? p.small_below : 'm';
        const navId = `${id}-nav`;
        nav = nav.replace(/^<ul /, `<ul id="${navId}" `);
        const opts = items
          .map((i, n) => `<option value="${n}">${esc(String(i.title || 'Item').replace(/<[^>]+>/g, ''))}</option>`)
          .join('');
        const drop = tag(
          'div',
          { class: `uk-margin-small-bottom uk-hidden@${bp}` },
          `<div class="tm-sw-select">${tag('select', { class: 'uk-select', 'data-kumi-sw': navId, 'aria-label': label || 'Choose a section' }, opts)}<span class="tm-sw-caret" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5l4.5 4.5L11.5 5"/></svg></span></div>`,
        );
        nav = side ? nav : `<div class="uk-visible@${bp}">${nav}</div>`;
        if (!ctx.editor) ctx.hasSwitcherSelect = true;
        if (side) {
          const w2 = p.nav_width || '1-3';
          const own = above || below;
          const navCol2 = own
            ? `<div class="uk-width-${w2}@m">${above}${drop}<div class="uk-visible@${bp}">${nav}</div>${below}</div>`
            : `<div class="uk-width-${w2}@m uk-visible@${bp}">${nav}</div>`;
          const body2 = `<div class="uk-width-expand@m">${switcher}</div>`;
          return root(
            p,
            'div',
            '',
            {},
            (own ? '' : drop) +
              tag(
                'div',
                { class: cx('uk-grid', p.gap && `uk-grid-${p.gap}`), 'uk-grid': true },
                p.nav_position === 'left' ? navCol2 + body2 : body2 + navCol2,
              ),
          );
        }
        return root(p, 'div', '', {}, bottom ? switcher + drop + `<div class="uk-margin-top">${nav}</div>` : drop + nav + switcher);
      }
      if (!side) return root(p, 'div', '', {}, bottom ? switcher + `<div class="uk-margin-top">${nav}</div>` : nav + switcher);
      const w = p.nav_width || '1-3';
      const navCol = `<div class="uk-width-${w}@m">${above}${nav}${below}</div>`;
      const body = `<div class="uk-width-expand@m">${switcher}</div>`;
      return root(
        p,
        'div',
        cx('uk-grid', p.gap && `uk-grid-${p.gap}`),
        { 'uk-grid': true },
        p.nav_position === 'left' ? navCol + body : body + navCol,
      );
    },
  },
  switcher_above: slotSpot('Above buttons', 'uk-margin-bottom'),
  switcher_below: slotSpot('Below buttons', 'uk-margin-top'),
  switcher_item: {
    title: 'Switcher item',
    item: true,
    accepts: ['*', 'row'], // one Row, to set things side by side
    defaults: { title: 'Item' },
    fields: {
      title: txt('Title', { tab: 'content' }),
      subtitle: area('Description (vertical nav / list style)', { tab: 'content', rows: 5 }),
      anchor: txt('Anchor (optional)', { tab: 'content', hint: 'The #link for this tab. Leave empty to use the title.' }),
    },
  },

  // Process: steps in a row with a separator between them, or joined chevron shapes
  process: {
    title: 'Process',
    group: 'multiple',
    accepts: ['process_item'],
    placeholder: [
      ['process_item', { title: 'Step one' }],
      ['process_item', { title: 'Step two' }],
      ['process_item', { title: 'Step three' }],
    ],
    defaults: {
      style: 'simple',
      separator: 'chevron',
      separator_size: 'medium',
      separator_color: 'primary',
      align_steps: 'middle',
      colors: 'one',
      text_position: 'alternate',
      stack_below: 'm',
      title_element: 'h3',
      ...COMMON_DEFAULTS,
    },
    fields: {
      style: sel(
        'Style',
        [
          ['Simple: separators between steps', 'simple'],
          ['Chevron bar', 'chevron'],
        ],
        { tab: 'settings' },
      ),
      separator: sel('Separator', SEPARATORS, { tab: 'settings', showIf: { style: 'simple' } }),
      separator_size: sel(
        'Separator size',
        [
          ['Small', 'small'],
          ['Medium', 'medium'],
          ['Large', 'large'],
        ],
        { tab: 'settings', showIf: { style: 'simple' } },
      ),
      separator_color: sel(
        'Separator color',
        [
          ['Primary', 'primary'],
          ['Text color', 'text'],
          ['Muted', 'muted'],
        ],
        { tab: 'settings', showIf: { style: 'simple' } },
      ),
      align_steps: sel(
        'Line up the separators',
        [
          ['With the middle of the steps', 'middle'],
          ['With the top of the steps', 'top'],
        ],
        { tab: 'settings', showIf: { style: 'simple' } },
      ),
      colors: sel(
        'Colors',
        [
          ['One color (primary)', 'one'],
          ['Shades of primary', 'shades'],
          ['Theme colors in turn', 'theme'],
        ],
        { tab: 'settings', showIf: { style: 'chevron' } },
      ),
      text_position: sel(
        'Text position',
        [
          ['Above and below in turn', 'alternate'],
          ['Below', 'below'],
          ['Above', 'above'],
        ],
        { tab: 'settings', showIf: { style: 'chevron' } },
      ),
      stack_below: sel(
        'Stack in one column below',
        [
          ['Small screens (640px)', 's'],
          ['Tablets (960px)', 'm'],
          ['Small laptops (1200px)', 'l'],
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
          ['div', 'div'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const items = ctx.items(node);
      const chevron = p.style === 'chevron';
      const count = items.length;
      const el = ['h2', 'h3', 'h4', 'h5', 'div'].includes(p.title_element) ? p.title_element : 'h3';
      const bp = ['s', 'm', 'l'].includes(p.stack_below) ? p.stack_below : 'm';
      const icon = (i) =>
        i.icon && /^[\w-]+$/.test(i.icon) ? `<span uk-icon="icon: ${i.icon}; ratio: ${chevron ? 1.4 : 2}" aria-hidden="true"></span>` : '';
      const text = (i) =>
        (i.title ? tag(el, { class: 'tm-process-title' }, ie(ctx, i, 'title', i.title)) : '') +
        (i.content?.trim()
          ? `<div class="tm-process-text"${ieAttr(ctx, i, 'content')}>${prose(i.content, 'html', { key: i._node?.id, editor: ctx.editor })}</div>`
          : '') +
        ctx.itemChildren(i);
      const lis = items
        .map((i, n) => {
          const item = ctx.editor && i._node ? { 'data-pb-item': i._node.id } : {};
          if (chevron) {
            const own = safeColor(i.color);
            // shades run from a darker primary at the first step to the plain primary at the last
            const shade = p.colors === 'shades' && !own && count > 1 ? Number(((0.45 * (count - 1 - n)) / (count - 1)).toFixed(3)) : 0;
            const style =
              [own && `background-color:${own};color:${isDark(own) ? '#fff' : '#1a1a1a'}`, shade && `--tm-shade:${shade}`]
                .filter(Boolean)
                .join(';') || false;
            const tone = p.colors === 'theme' && !own ? ` tm-process-tone${(n % 5) + 1}` : '';
            const up = p.text_position === 'above' || (p.text_position === 'alternate' && n % 2 === 1);
            const mark = icon(i) || `<span aria-hidden="true">${n + 1}</span>`;
            return tag(
              'li',
              { class: up ? 'tm-process-up' : false, ...item },
              tag('div', { class: `tm-process-shape${tone}`, style }, mark) + tag('div', { class: 'tm-process-body' }, text(i)),
            );
          }
          const kind = i.separator || p.separator;
          const art = n < count - 1 ? SEPARATOR_ART[kind] : null;
          const sep = art
            ? `<div class="tm-process-sep${art.turn ? ' tm-process-turn' : ''}"><svg viewBox="0 0 ${art.w} ${art.h}" width="${art.w}" height="${art.h}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${art.d}"/></svg>${art.say ? `<span class="tm-process-say">${art.say}</span>` : ''}</div>`
            : '';
          return tag('li', item, tag('div', { class: 'tm-process-body' }, icon(i) + text(i)) + sep);
        })
        .join('');
      const cls = cx(
        'tm-process',
        chevron ? 'tm-process-chevron' : 'tm-process-simple',
        `tm-process-stack-${bp}`,
        !chevron && `tm-process-${['small', 'large'].includes(p.separator_size) ? p.separator_size : 'medium'}`,
        !chevron && ['text', 'muted'].includes(p.separator_color) && `tm-process-sep-${p.separator_color}`,
        !chevron && p.align_steps === 'top' && 'tm-process-top',
      );
      return root(p, 'ol', cls, {}, lis);
    },
  },
  process_item: {
    title: 'Process step',
    item: true,
    accepts: ['*'],
    defaults: { title: 'Step' },
    fields: {
      icon: iconField('Icon (optional)', { tab: 'content', hint: 'Chevron bar shows the step number when there is no icon.' }),
      title: txt('Title', { tab: 'content' }),
      content: area('Text', { tab: 'content', rows: 4, rich: true }),
      separator: sel('Separator after this step (Simple style)', [['Same as the others', ''], ...SEPARATORS], { tab: 'content' }),
      color: color('Color of this step (Chevron bar)', { tab: 'content' }),
    },
  },

  // Panel
  panel: {
    title: 'Panel',
    group: 'basic',
    defaults: {
      style: 'card-default',
      title_element: 'h3',
      link_style: 'text',
      image_align: 'top',
      image_grid_width: 'auto',
      image_breakpoint: 'm',
      image_vertical: 'top',
      meta_align: 'below',
      meta_element: 'p',
      panel_element: 'div',
      ...COMMON_DEFAULTS,
    },
    fields: {
      image: img('Image', { tab: 'content' }),
      alt: txt('Image alt text', { tab: 'content', hint: 'Leave empty for a purely decorative image.' }),
      image_hover: img('Hover image', {
        tab: 'content',
        hint: 'Optional. Fades in over the image when the pointer is over the panel. Use the same proportions.',
      }),
      title: txt('Title', { tab: 'content' }),
      meta: txt('Meta', { tab: 'content' }),
      content: area('Content', { tab: 'content', rows: 5, rich: true, more: true }),
      link: link('Link', { tab: 'content' }),
      link_text: txt('Link text', {
        tab: 'content',
        hint: 'The words on the button or link. Also used as the link name when the whole panel is the link and there is no title.',
      }),
      link_label: txt('Link accessible label', {
        tab: 'content',
        hint: 'Optional. A fuller name for screen readers, e.g. “Read more about Project one”.',
      }),
      link_target: sel('Link target', LINK_TARGET, { tab: 'content' }),
      link_panel: chk('Make the whole panel the link', {
        tab: 'content',
        hint: 'The title becomes the link and the click area covers the whole panel. The separate link button is not shown.',
      }),
      link_title: chk('Link the title', { tab: 'content', showIf: { link_panel: '' } }),
      link_image: chk('Link the image', { tab: 'content', showIf: { link_panel: '' } }),
      link_download: chk('Download the file instead of opening it', { tab: 'content' }),
      link_nofollow: chk('Nofollow (search engines ignore this link)', { tab: 'content' }),
      link_noreferrer: chk('Noreferrer (do not tell the target where the visitor came from)', { tab: 'content' }),
      style: sel('Style', CARD_STYLES, { tab: 'settings' }),
      padding: sel(
        'Padding',
        [
          ['Default', ''],
          ['Small', 'small'],
          ['Large', 'large'],
        ],
        { tab: 'settings', showIf: { style: '*' } },
      ),
      corner: CORNER_FIELD(),
      panel_hover: chk('Add hover style', {
        tab: 'settings',
        showIf: { link_panel: '*' },
        hint: 'Cards also get a raised shadow; plain panels get an underlined title.',
      }),
      fill_height: chk('Fill the available column space', { tab: 'settings', hint: 'Makes panels in one row the same height.' }),
      panel_element: sel(
        'HTML element',
        [
          ['div', 'div'],
          ['section', 'section'],
          ['article', 'article'],
          ['aside', 'aside'],
        ],
        { tab: 'settings' },
      ),
      image_align: sel(
        'Image position',
        [
          ['Top', 'top'],
          ['Bottom', 'bottom'],
          ['Left', 'left'],
          ['Right', 'right'],
        ],
        { tab: 'settings' },
      ),
      image_grid_width: sel(
        'Image column width (left / right)',
        [
          ['Auto (as wide as the image)', 'auto'],
          ['1-2', '1-2'],
          ['1-3', '1-3'],
          ['1-4', '1-4'],
          ['1-5', '1-5'],
          ['1-6', '1-6'],
          ['2-3', '2-3'],
          ['3-4', '3-4'],
        ],
        { tab: 'settings', showIf: { image_align: ['left', 'right'] } },
      ),
      image_breakpoint: sel(
        'Side by side from (left / right)',
        [
          ['Small (640px)', 's'],
          ['Medium (960px)', 'm'],
          ['Large (1200px)', 'l'],
        ],
        { tab: 'settings', showIf: { image_align: ['left', 'right'] }, hint: 'Below this width the image stacks above the text.' },
      ),
      image_vertical: sel(
        'Image vertical alignment (left / right)',
        [
          ['Top', 'top'],
          ['Middle', 'middle'],
          ['Bottom', 'bottom'],
        ],
        { tab: 'settings', showIf: { image_align: ['left', 'right'] } },
      ),
      image_gap: sel('Gap between image and text (left / right)', GAPS, { tab: 'settings', showIf: { image_align: ['left', 'right'] } }),
      image_width: num('Image width (px)', {
        tab: 'settings',
        hint: 'Leave empty for the full width of its space (top, bottom) or its natural size (left, right).',
      }),
      image_height: num('Image height (px)', { tab: 'settings' }),
      image_radius: sel(
        'Image border',
        [
          ['None', ''],
          ['Rounded', 'rounded'],
          ['Circle', 'circle'],
          ['Pill', 'pill'],
        ],
        { tab: 'settings' },
      ),
      image_shadow: sel(
        'Image box shadow',
        [
          ['None', ''],
          ['Small', 'small'],
          ['Medium', 'medium'],
          ['Large', 'large'],
          ['X-Large', 'xlarge'],
        ],
        { tab: 'settings' },
      ),
      image_shadow_hover: sel(
        'Image hover box shadow',
        [
          ['None', ''],
          ['Small', 'small'],
          ['Medium', 'medium'],
          ['Large', 'large'],
          ['X-Large', 'xlarge'],
        ],
        { tab: 'settings' },
      ),
      image_eager: chk('Load the image eagerly', { tab: 'settings', hint: 'Use for an image at the very top of the page.' }),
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
      title_color: sel(
        'Title color',
        TEXT_COLORS.filter(([, v]) => v !== 'custom'),
        { tab: 'settings' },
      ),
      title_decoration: sel(
        'Title decoration',
        [
          ['None', ''],
          ['Divider', 'divider'],
          ['Bullet', 'bullet'],
          ['Line', 'line'],
        ],
        { tab: 'settings' },
      ),
      meta_align: sel(
        'Meta position',
        [
          ['Below the title', 'below'],
          ['Above the title', 'above'],
          ['Below the content', 'content'],
        ],
        { tab: 'settings' },
      ),
      meta_color: sel(
        'Meta color',
        TEXT_COLORS.filter(([, v]) => v !== 'custom'),
        { tab: 'settings' },
      ),
      meta_element: sel(
        'Meta element',
        [
          ['p', 'p'],
          ['div', 'div'],
          ['h3', 'h3'],
          ['h4', 'h4'],
          ['h5', 'h5'],
          ['h6', 'h6'],
        ],
        { tab: 'settings' },
      ),
      content_style: sel(
        'Content style',
        [
          ['Default', ''],
          ['Lead', 'lead'],
          ['Small', 'small'],
          ['Large', 'large'],
        ],
        { tab: 'settings' },
      ),
      content_left: chk('Force left alignment', {
        tab: 'settings',
        hint: 'Keeps the content left-aligned when the rest of the panel is centered.',
      }),
      content_columns: sel(
        'Content columns',
        [
          ['None', ''],
          ['2', '2'],
          ['3', '3'],
          ['4', '4'],
        ],
        { tab: 'settings' },
      ),
      content_dividers: chk('Show dividers between columns', { tab: 'settings', showIf: { content_columns: '*' } }),
      content_breakpoint: sel(
        'Columns from',
        [
          ['Small (640px)', 's'],
          ['Medium (960px)', 'm'],
          ['Large (1200px)', 'l'],
        ],
        { tab: 'settings', showIf: { content_columns: '*' } },
      ),
      link_style: sel(
        'Link style',
        [
          ['Button', 'default'],
          ['Primary button', 'primary'],
          ['Text', 'text'],
          ['Link', 'link'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
      text_align: { ...COMMON_FIELDS.text_align, tab: 'settings' },
      text_align_small: { ...COMMON_FIELDS.text_align_small, tab: 'settings' },
    },
    render(p, ctx, node) {
      const side = ['left', 'right'].includes(p.image_align);
      const href = p.link ? ctx.url(p.link) : '';
      const whole = !!(href && p.link_panel);
      const relBits = linkRel(p);
      const linkAttrs = {
        href,
        target: p.link_target,
        rel: relBits,
        download: p.link_download ? true : false,
        'aria-label': p.link_label || false,
      };
      const w = p.image_width,
        hgt = p.image_height;
      const sized = !!(w || hgt) || side;
      const imgCls = cx(
        !sized && 'uk-width-1-1',
        p.image_radius && `uk-border-${p.image_radius}`,
        p.image_shadow && `uk-box-shadow-${p.image_shadow}`,
        p.image_shadow_hover && `uk-box-shadow-hover-${p.image_shadow_hover}`,
      );
      const mk = (src, cls, extra = {}) =>
        tag('img', {
          src: ctx.url(src),
          alt: p.alt || '',
          width: w || undefined,
          height: hgt || undefined,
          loading: p.image_eager ? 'eager' : 'lazy',
          class: cls,
          ...extra,
        });
      let im = p.image ? mk(p.image, imgCls) : '';
      if (im && p.image_hover)
        im = `<span class="tm-hover-img${sized ? '' : ' tm-hover-img-block'}">${im}${mk(p.image_hover, cx(imgCls, 'tm-hover-img-b'), { alt: '', 'aria-hidden': 'true' })}</span>`;
      if (im && href && p.link_image && !whole)
        im = tag('a', { ...linkAttrs, 'aria-label': p.link_label || (p.title ? false : p.alt || false) }, im);
      const tcls = cx(
        p.style && !p.title_style ? 'uk-card-title' : '', // the card's title size would win over a chosen look
        'uk-margin-remove-bottom',
        lookClass(p.title_style),
        p.title_decoration && `uk-heading-${p.title_decoration}`,
        p.title_color && `uk-text-${p.title_color}`,
      );
      let titleInner = p.title || '';
      if (p.title_decoration === 'line') titleInner = `<span>${titleInner}</span>`;
      if (whole) titleInner = tag('a', { ...linkAttrs, class: 'tm-stretched uk-link-reset' }, titleInner);
      else if (href && p.link_title) titleInner = tag('a', { ...linkAttrs, class: 'uk-link-reset' }, titleInner);
      const t = p.title ? tag(p.title_element || 'h3', { class: tcls }, titleInner) : '';
      const metaTag = p.meta_element || 'p';
      const meta = p.meta
        ? tag(
            metaTag,
            {
              class: cx(
                'uk-text-meta',
                p.meta_color && `uk-text-${p.meta_color}`,
                p.meta_align === 'above'
                  ? 'uk-margin-remove-bottom'
                  : p.meta_align === 'content'
                    ? 'uk-margin-small-top'
                    : 'uk-margin-remove-top',
              ),
            },
            p.meta,
          )
        : '';
      const ccls = cx(
        'uk-margin-small-top',
        p.content_style && `uk-text-${p.content_style}`,
        p.content_left && 'uk-text-left',
        p.content_columns && [`uk-column-1-${p.content_columns}@${p.content_breakpoint || 'm'}`, p.content_dividers && 'uk-column-divider'],
      );
      const body = p.content ? `<div class="${ccls}">${prose(p.content, 'html', { key: node?.id, editor: ctx.editor })}</div>` : '';
      let cta = '';
      if (href && whole && !p.title)
        cta = `<p class="uk-margin-small-top">${tag('a', { ...linkAttrs, class: 'tm-stretched ' + btnClass(p.link_style) }, esc(p.link_text || 'Read more'))}</p>`;
      else if (href && !whole)
        cta = `<p class="uk-margin-small-top">${tag('a', { ...linkAttrs, class: btnClass(p.link_style) }, esc(p.link_text || 'Read more'))}</p>`;
      const text = (p.meta_align === 'above' ? meta + t + body : p.meta_align === 'content' ? t + body + meta : t + meta + body) + cta;
      const cardCls = p.style
        ? (() => {
            const [, kv] = p.style.split(/-(.+)/);
            return cx('uk-card', `uk-card-${kv === 'hover' ? 'default uk-card-hover' : kv}`, p.padding && `uk-card-${p.padding}`);
          })()
        : 'uk-panel';
      const outer = cx(
        cardCls,
        cornerCls(p.corner),
        whole && 'tm-panel-link',
        whole && p.panel_hover && (p.style ? 'uk-card-hover' : 'tm-panel-hover'),
        p.fill_height && 'uk-height-1-1',
      );
      const el = p.panel_element || 'div';
      if (side && im) {
        const bp = `@${p.image_breakpoint || 'm'}`;
        const imgW = p.image_grid_width && p.image_grid_width !== 'auto' ? `uk-width-${p.image_grid_width}${bp}` : `uk-width-auto${bp}`;
        const gridCls = cx(
          'uk-grid',
          p.image_gap && `uk-grid-${p.image_gap}`,
          p.image_vertical === 'middle' && 'uk-flex-middle',
          p.image_vertical === 'bottom' && 'uk-flex-bottom',
        );
        const imgCell = `<div class="${cx(imgW, p.image_align === 'right' && `uk-flex-last${bp}`)}">${im}</div>`;
        const grid = `<div class="${gridCls}" uk-grid>${imgCell}<div class="uk-width-expand${bp}">${text}</div></div>`;
        return root(p, el, outer, {}, p.style ? `<div class="uk-card-body">${grid}</div>` : grid);
      }
      if (!p.style)
        return root(
          p,
          el,
          outer,
          {},
          (p.image_align !== 'bottom' && im ? `<div class="uk-margin-bottom">${im}</div>` : '') +
            text +
            (p.image_align === 'bottom' && im ? `<div class="uk-margin-top">${im}</div>` : ''),
        );
      const top = im && p.image_align !== 'bottom' ? `<div class="uk-card-media-top">${im}</div>` : '';
      const bottom = im && p.image_align === 'bottom' ? `<div class="uk-card-media-bottom">${im}</div>` : '';
      return root(p, el, outer, {}, `${top}<div class="uk-card-body">${text}</div>${bottom}`);
    },
  },

  // Description list
  description_list: {
    title: 'Description List',
    group: 'multiple',
    accepts: ['description_list_item'],
    placeholder: ['description_list_item', 'description_list_item'],
    defaults: { ...COMMON_DEFAULTS },
    fields: {
      style: sel(
        'Style',
        [
          ['Default', ''],
          ['Divider', 'divider'],
          ['Horizontal', 'horizontal'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const inner = ctx
        .items(node)
        .map(
          (i) =>
            `<dt>${i.title}</dt><dd>${hasMore(i.content) ? expandMore(i.content, { key: i._node?.id, editor: ctx.editor }) : i.content}</dd>`,
        )
        .join('');
      return root(p, 'dl', cx('uk-description-list', p.style && `uk-description-list-${p.style}`), {}, inner);
    },
  },
  description_list_item: {
    title: 'Description item',
    item: true,
    defaults: { title: 'Term', content: 'Description' },
    fields: { title: txt('Term', { tab: 'content' }), content: area('Description', { tab: 'content', rows: 3, rich: true, more: true }) },
  },

  // Table
  table: {
    title: 'Table',
    group: 'multiple',
    accepts: ['table_item'],
    placeholder: ['table_item', 'table_item'],
    defaults: { header: 'Name | Details', style: 'divider', small: true, responsive: true, ...COMMON_DEFAULTS },
    fields: {
      header: txt('Column headings, separated by |', { tab: 'content' }),
      caption: txt('Caption (for screen readers)', { tab: 'content' }),
      style: sel(
        'Style',
        [
          ['Default', ''],
          ['Divider', 'divider'],
          ['Striped', 'striped'],
          ['Hover', 'hover'],
        ],
        { tab: 'settings' },
      ),
      small: chk('Small padding', { tab: 'settings' }),
      responsive: chk('Scroll horizontally on small screens', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const cells = (s) =>
        String(s || '')
          .split('|')
          .map((c) => c.trim());
      const head = p.header
        ? `<thead><tr>${cells(p.header)
            .map((c) => `<th scope="col">${c}</th>`)
            .join('')}</tr></thead>`
        : '';
      const rows = ctx
        .items(node)
        .map(
          (i) =>
            `<tr>${cells(i.cells)
              .map((c, n) => (n === 0 && i.row_header ? `<th scope="row">${c}</th>` : `<td>${c}</td>`))
              .join('')}</tr>`,
        )
        .join('');
      const cap = p.caption ? `<caption class="uk-hidden-visually">${esc(p.caption)}</caption>` : '';
      const t = tag(
        'table',
        { class: cx('uk-table', p.style && `uk-table-${p.style}`, p.small && 'uk-table-small', p.responsive && 'uk-table-responsive') },
        `${cap}${head}<tbody>${rows}</tbody>`,
      );
      return root(p, 'div', p.responsive ? 'uk-overflow-auto' : '', {}, t);
    },
  },
  table_item: {
    title: 'Table row',
    item: true,
    defaults: { cells: 'Cell | Cell' },
    fields: {
      cells: txt('Cells, separated by |', { tab: 'content' }),
      row_header: chk('First cell is a row heading', { tab: 'content' }),
    },
  },

  // Table Builder
  table_builder: {
    title: 'Table Builder',
    group: 'multiple',
    defaults: {
      header_rows: 1,
      header_cols: 0,
      style: 'divider',
      small: false,
      responsive: true,
      middle: true,
      frame: false,
      sticky_head: false,
      sticky_top: '',
      sticky_col: false,
      data: null,
      ...COMMON_DEFAULTS,
    },
    fields: {
      edit: { type: 'action', label: 'Edit table…', action: 'table', tab: 'content' },
      caption: txt('Caption (read by screen readers)', { tab: 'content' }),
      header_rows: num('Heading rows (top)', { tab: 'settings' }),
      header_cols: num('Heading columns (left)', { tab: 'settings' }),
      style: sel(
        'Style',
        [
          ['Default', ''],
          ['Divider', 'divider'],
          ['Striped', 'striped'],
          ['Hover', 'hover'],
          ['Divider + hover', 'divider-hover'],
        ],
        { tab: 'settings' },
      ),
      small: chk('Small padding', { tab: 'settings' }),
      middle: chk('Vertically center cells', { tab: 'settings' }),
      responsive: chk('Scroll horizontally on small screens', { tab: 'settings' }),
      frame: chk('Frame (border and rounded corners)', { tab: 'settings' }),
      sticky_head: chk('Keep heading rows in view while scrolling (large screens)', { tab: 'settings' }),
      sticky_top: num('Distance from the top when pinned (px, e.g. under a pinned bar)', { tab: 'settings', showIf: { sticky_head: '*' } }),
      sticky_col: chk('Keep the first column in view when scrolling sideways', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      const d =
        p.data && p.data.cells
          ? p.data
          : {
              rows: 2,
              cols: 2,
              cells: [
                [
                  { t: 'text', text: 'Heading' },
                  { t: 'text', text: 'Heading' },
                ],
                [
                  { t: 'text', text: 'Cell' },
                  { t: 'text', text: 'Cell' },
                ],
              ],
            };
      const vars = (s) => String(s ?? '').replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, k) => (k in ctx.vars ? String(ctx.vars[k]) : ''));
      const hr = Math.max(0, +p.header_rows || 0),
        hc = Math.max(0, +p.header_cols || 0);
      const merged = (r, c, cell) => ({ ...(d.colStyle?.[c] || {}), ...(d.rowStyle?.[r] || {}), ...(cell.style || {}) });
      const styleClasses = (st) =>
        cx(
          st.size === 'small' && 'uk-text-small',
          st.size === 'large' && 'uk-text-large',
          st.bold === 'bold' && 'uk-text-bold',
          st.bold === 'normal' && 'uk-text-normal',
          st.italic && 'uk-text-italic',
          st.align && `uk-text-${st.align}`,
          st.valign && `uk-text-${st.valign}`,
          st.color && `uk-text-${st.color}`,
          st.bg && `uk-background-${st.bg}`,
          (st.bg === 'primary' || st.bg === 'secondary') && 'uk-light',
          st.nowrap && 'uk-text-nowrap',
          st.transform && `uk-text-${st.transform}`,
          st.tint && `tm-tint-${st.tint}`,
          st.accent && `tm-accent-${st.accent}`,
          st.edge && 'tm-edge-left',
        );
      const inner = (cell) => {
        const ic = (n, extra = {}) =>
          `<span${Object.entries(extra)
            .map(([k, v]) => ` ${k}="${esc(v)}"`)
            .join('')} uk-icon="icon: ${esc(n)}"></span>`;
        const txtHtml = vars(cell.text).replace(/\n/g, '<br>');
        switch (cell.t) {
          case 'text':
            return txtHtml;
          case 'icon':
            return cell.icon ? ic(cell.icon, cell.alt ? { role: 'img', 'aria-label': vars(cell.alt) } : { 'aria-hidden': 'true' }) : '';
          case 'text_icon': {
            const i = cell.icon ? ic(cell.icon, { 'aria-hidden': 'true' }) : '';
            return cell.pos === 'right'
              ? `${txtHtml} <span class="uk-margin-xsmall-left">${i}</span>`
              : `<span class="uk-margin-xsmall-right">${i}</span>${txtHtml}`;
          }
          case 'image':
            return cell.image
              ? tag('img', { src: ctx.url(vars(cell.image)), alt: vars(cell.alt || ''), loading: 'lazy', width: cell.imgw || false })
              : '';
          case 'button':
            return tag(
              'a',
              {
                class: cx('uk-button', `uk-button-${cell.btn || 'default'}`, cell.btnsmall && 'uk-button-small'),
                href: cell.link ? ctx.url(vars(cell.link)) : '#',
              },
              txtHtml || 'Button',
            );
          default:
            return '';
        }
      };
      const widthCls = (w) => (w === 'shrink' ? 'uk-table-shrink' : w === 'expand' ? 'uk-table-expand' : w ? `uk-width-${w}` : '');
      const rowsHtml = [];
      for (let r = 0; r < d.cells.length; r++) {
        const tds = [];
        for (let c = 0; c < d.cells[r].length; c++) {
          const cell = d.cells[r][c] || {};
          if (cell.cover) continue;
          const isHead = r < hr || c < hc;
          const colHead = r < hr;
          const st = merged(r, c, cell);
          const scope = colHead ? ((cell.cs || 1) > 1 ? 'colgroup' : 'col') : (cell.rs || 1) > 1 ? 'rowgroup' : 'row';
          const cls = cx(styleClasses(st), r === 0 && widthCls(st.width));
          tds.push(
            tag(
              isHead ? 'th' : 'td',
              {
                class: cls,
                scope: isHead ? scope : false,
                colspan: (cell.cs || 1) > 1 ? cell.cs : false,
                rowspan: (cell.rs || 1) > 1 ? cell.rs : false,
              },
              inner(cell),
            ),
          );
        }
        rowsHtml.push(`<tr>${tds.join('')}</tr>`);
      }
      const head = hr ? `<thead>${rowsHtml.slice(0, hr).join('')}</thead>` : '';
      const body = `<tbody>${rowsHtml.slice(hr).join('')}</tbody>`;
      const cap = p.caption ? `<caption class="uk-hidden-visually">${esc(p.caption)}</caption>` : '';
      const styles = String(p.style || '')
        .split('-')
        .filter(Boolean)
        .map((x) => `uk-table-${x}`);
      const t = tag(
        'table',
        {
          class: cx(
            'uk-table',
            ...styles,
            p.small && 'uk-table-small',
            p.middle && 'uk-table-middle',
            p.sticky_head && 'tm-table-sticky',
            p.sticky_col && 'tm-sticky-col',
            p.frame && 'tm-table-frame',
          ),
          style: p.sticky_head && p.sticky_top ? `--tm-sticky-top:${+p.sticky_top}px` : false,
        },
        `${cap}${head}${body}`,
      );
      // Sticky headings need an un-clipped parent on large screens, so scrolling only applies below 960px then.
      return root(p, 'div', p.responsive ? (p.sticky_head ? 'tm-scroll-small' : 'uk-overflow-auto') : '', {}, t);
    },
  },

  // Slideshow
  slideshow: {
    title: 'Slideshow',
    group: 'multiple',
    accepts: ['slideshow_item'],
    placeholder: ['slideshow_item', 'slideshow_item'],
    defaults: { ratio: '16:9', animation: 'slide', arrows: true, dots: true, ...COMMON_DEFAULTS },
    fields: {
      ratio: sel(
        'Aspect ratio',
        [
          ['16:9', '16:9'],
          ['4:3', '4:3'],
          ['3:2', '3:2'],
          ['1:1', '1:1'],
          ['21:9', '21:9'],
        ],
        { tab: 'settings' },
      ),
      animation: sel(
        'Animation',
        [
          ['Slide', 'slide'],
          ['Fade', 'fade'],
          ['Scale', 'scale'],
          ['Pull', 'pull'],
          ['Push', 'push'],
        ],
        { tab: 'settings' },
      ),
      autoplay: chk('Autoplay (pauses on hover)', { tab: 'settings' }),
      interval: num('Autoplay interval (ms)', { tab: 'settings', showIf: { autoplay: '*' } }),
      arrows: chk('Previous / next arrows', { tab: 'settings' }),
      dots: chk('Dot navigation', { tab: 'settings' }),
      aria_label: txt('Accessible label', { tab: 'advanced' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const items = ctx.items(node);
      const lis = items
        .map((i) => {
          const im = i.image ? tag('img', { src: ctx.url(i.image), alt: i.alt || '', 'uk-cover': true, loading: 'lazy' }) : '';
          const cap =
            i.title || i.content
              ? `<div class="uk-position-bottom uk-overlay uk-overlay-primary uk-light">${i.title ? `<h3 class="uk-margin-remove">${i.title}</h3>` : ''}${i.content ? `<div>${prose(i.content, 'html', { key: i._node?.id, editor: ctx.editor })}</div>` : ''}</div>`
              : '';
          return `<li>${im}${cap}</li>`;
        })
        .join('');
      if (p.autoplay) ctx.hasMotion = true;
      const opts = [
        `ratio: ${p.ratio}`,
        `animation: ${p.animation}`,
        p.autoplay && `autoplay: true; pauseOnHover: true${p.interval ? `; autoplayInterval: ${p.interval}` : ''}`,
      ]
        .filter(Boolean)
        .join('; ');
      const arrows = p.arrows
        ? `<a class="uk-slidenav-large uk-position-center-left uk-position-small uk-hidden-hover" href="#" uk-slidenav-previous uk-slideshow-item="previous" aria-label="Previous slide"></a><a class="uk-slidenav-large uk-position-center-right uk-position-small uk-hidden-hover" href="#" uk-slidenav-next uk-slideshow-item="next" aria-label="Next slide"></a>`
        : '';
      const dots = p.dots
        ? `<div class="uk-position-bottom-center uk-position-small"><ul class="uk-slideshow-nav uk-dotnav"></ul></div>`
        : '';
      return root(
        p,
        'div',
        '',
        { 'uk-slideshow': opts, role: 'region', 'aria-roledescription': 'carousel', 'aria-label': p.aria_label || 'Slideshow' },
        `<div class="uk-position-relative uk-visible-toggle uk-light" tabindex="-1"><ul class="uk-slideshow-items">${lis}</ul>${arrows}${dots}</div>`,
      );
    },
  },
  slideshow_item: {
    title: 'Slide',
    item: true,
    defaults: {},
    fields: {
      image: img('Image', { tab: 'content' }),
      alt: txt('Alt text', { tab: 'content' }),
      title: txt('Caption title', { tab: 'content' }),
      content: area('Caption text', { tab: 'content', rows: 3, rich: true, more: true }),
    },
  },

  // Gallery (grid of images with lightbox)
  gallery: {
    title: 'Gallery',
    group: 'multiple',
    accepts: ['gallery_item'],
    placeholder: ['gallery_item', 'gallery_item', 'gallery_item'],
    defaults: { columns: '3', gap: 'small', lightbox: true, ...FILTER_DEFAULTS, ...COMMON_DEFAULTS },
    fields: {
      columns: sel(
        'Columns (desktop)',
        [
          ['2', '2'],
          ['3', '3'],
          ['4', '4'],
          ['5', '5'],
          ['6', '6'],
        ],
        { tab: 'settings' },
      ),
      gap: sel('Gap', GAPS, { tab: 'settings' }),
      lightbox: chk('Open images in a lightbox', { tab: 'settings' }),
      ...FILTER_FIELDS,
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const cells = ctx.items(node).map((i) => {
        const im = tag('img', { src: ctx.url(i.image), alt: i.alt || '', loading: 'lazy', class: 'uk-width-1-1' });
        const a = p.lightbox
          ? tag(
              'a',
              { class: 'uk-inline uk-width-1-1', href: ctx.url(i.image), 'data-caption': i.caption ? captionHtml(i.caption) : false },
              im,
            )
          : im;
        return tag('div', tagAttr(p, i, ctx), a);
      });
      const cls = cx('uk-child-width-1-2', `uk-child-width-1-${p.columns || 3}@m`, p.gap && `uk-grid-${p.gap}`);
      const attrs = { 'uk-grid': true, 'uk-lightbox': p.lightbox ? 'animation: slide' : false };
      if (p.filter) return filtered(p, ctx, node, ctx.items(node), cls, attrs, cells.join(''));
      return root(p, 'div', cls, attrs, cells.join(''));
    },
  },
  gallery_item: {
    title: 'Gallery image',
    item: true,
    defaults: {},
    fields: {
      image: img('Image', { tab: 'content' }),
      alt: txt('Alt text', { tab: 'content' }),
      caption: txt('Lightbox caption', { tab: 'content' }),
      ...TAGS_FIELD,
    },
  },

  // Overlay (image with text over it)
  overlay: {
    title: 'Overlay',
    group: 'basic',
    defaults: { overlay_style: 'primary', overlay_position: 'bottom', hover: false, title_element: 'h3', ...COMMON_DEFAULTS },
    fields: {
      image: img('Image', { tab: 'content' }),
      alt: txt('Alt text', { tab: 'content' }),
      title: txt('Title', { tab: 'content' }),
      content: area('Content', { tab: 'content', rows: 4, rich: true, more: true }),
      link: link('Link (whole image)', { tab: 'content' }),
      ...linkRelFields(),
      overlay_style: sel(
        'Overlay style',
        [
          ['Default (light)', 'default'],
          ['Primary (dark)', 'primary'],
        ],
        { tab: 'settings' },
      ),
      overlay_position: sel(
        'Text position',
        [
          ['Cover (centered)', 'cover'],
          ['Top', 'top'],
          ['Bottom', 'bottom'],
          ['Left', 'left'],
          ['Right', 'right'],
        ],
        { tab: 'settings' },
      ),
      hover: chk('Show overlay only on hover', { tab: 'settings' }),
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
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      if (!p.image)
        return root(p, 'div', 'uk-background-muted uk-padding uk-text-center uk-text-muted', emptyPick(ctx, 'image'), 'Choose an image');
      const im = tag('img', { src: ctx.url(p.image), alt: p.alt || '', loading: 'lazy', class: 'uk-width-1-1' });
      const light = p.overlay_style === 'primary' ? 'uk-light' : '';
      const txtHtml = `${p.title ? tag(p.title_element || 'h3', { class: 'uk-margin-remove' }, p.title) : ''}${p.content ? `<div>${prose(p.content, 'html', { editor: ctx.editor })}</div>` : ''}`;
      const pos =
        p.overlay_position === 'cover'
          ? 'uk-position-cover uk-flex uk-flex-center uk-flex-middle uk-text-center'
          : `uk-position-${p.overlay_position}`;
      const ov = `<div class="uk-overlay uk-overlay-${p.overlay_style || 'primary'} ${pos} ${light} ${p.hover ? 'uk-transition-fade' : ''}">${p.overlay_position === 'cover' ? `<div>${txtHtml}</div>` : txtHtml}</div>`;
      const inner = `${im}${ov}`;
      const wrap = cx('uk-inline-clip', p.hover && 'uk-transition-toggle');
      return root(
        p,
        'div',
        wrap,
        { tabindex: p.hover ? '0' : false },
        p.link ? tag('a', { href: ctx.url(p.link), class: 'uk-link-reset', rel: linkRel(p) }, inner) : inner,
      );
    },
  },

  // Video
  video: {
    title: 'Video',
    group: 'basic',
    defaults: {
      controls: true,
      privacy: true,
      related: true,
      annotations: true,
      fullscreen: true,
      keyboard: true,
      overlays: true,
      ratio: '16:9',
      ...COMMON_DEFAULTS,
    },
    fields: {
      src: txt('Video file (media/…) or a YouTube / Vimeo address', {
        tab: 'content',
        hint: 'Paste the full address, e.g. https://www.youtube.com/watch?v=… or a youtu.be link. A YouTube or Vimeo video shows your picture with a play button; the player loads only when someone clicks it.',
      }),
      poster: img('Splash image', { tab: 'content' }),
      thumb: chk('No splash image: use YouTube’s own thumbnail', {
        tab: 'content',
        hint: 'This loads one small picture from YouTube when the page opens, so visitors’ browsers contact YouTube before they press play. Leave off for full privacy and upload your own splash image.',
      }),
      title: txt('Title (describes the video; read out by screen readers)', { tab: 'content' }),
      start: txt('Start at (e.g. 1:30 or 90)', { tab: 'settings' }),
      end: txt('Stop at (YouTube, e.g. 2:45 or 165)', { tab: 'settings' }),
      controls: chk('Show controls', { tab: 'settings' }),
      mute: chk('Start muted', { tab: 'settings' }),
      loop: chk('Loop', { tab: 'settings' }),
      captions: chk('Show captions when available (YouTube)', { tab: 'settings' }),
      caption_lang: txt('Caption language (YouTube, e.g. en, es, fr)', { tab: 'settings' }),
      annotations: chk('Show annotations and info cards over the video (YouTube)', {
        tab: 'settings',
        hint: 'Off hides the extra boxes and links YouTube can draw on top. YouTube itself still shows the video title and channel at the top for a moment when it starts; no setting removes that.',
      }),
      fullscreen: chk('Fullscreen button', { tab: 'settings' }),
      keyboard: chk('Keyboard shortcuts in the player (YouTube)', { tab: 'settings' }),
      overlays: chk('Title, author and avatar over the video (Vimeo)', { tab: 'settings' }),
      color: sel(
        'Progress bar color (YouTube)',
        [
          ['Red (default)', ''],
          ['White', 'white'],
        ],
        { tab: 'settings' },
      ),
      lang: txt('Player language (YouTube, e.g. en, de)', { tab: 'settings' }),
      privacy: chk('No cookies (youtube-nocookie.com, Vimeo do-not-track)', {
        tab: 'settings',
        hint: 'On: nothing is stored on a visitor’s device until they press play. Turn off only if you need YouTube’s own player behavior.',
      }),
      related: chk('Related videos at the end come from the same channel (YouTube)', { tab: 'settings' }),
      max_width: sel(
        'Width',
        [
          ['Full width of its column', ''],
          ['Large (1000px)', '1000px'],
          ['Medium (800px)', '800px'],
          ['Small (600px)', '600px'],
          ['X-Small (400px)', '400px'],
          ['Custom…', 'custom'],
        ],
        {
          tab: 'settings',
          hint: 'Width of the video. The height follows the shape. On narrow screens it never gets wider than the screen.',
        },
      ),
      custom_width: txt('Custom width (e.g. 720px, 60%, 40rem)', { tab: 'settings', showIf: { max_width: 'custom' } }),
      align: sel(
        'Position when narrower than its column',
        [
          ['Left', ''],
          ['Center', 'center'],
          ['Right', 'right'],
        ],
        { tab: 'settings', showIf: { max_width: '*' } },
      ),
      ratio: sel(
        'Shape',
        [
          ['Wide (16:9)', '16:9'],
          ['Classic (4:3)', '4:3'],
          ['Cinema (21:9)', '21:9'],
          ['Square', '1:1'],
          ['Tall (9:16)', '9:16'],
        ],
        { tab: 'settings' },
      ),
      autoplay: chk('Autoplay (muted), for video files', {
        tab: 'settings',
        hint: 'The video loops unless you turn on Play once.',
      }),
      once: chk('Play once, then show a Play Again button', {
        tab: 'settings',
        showIf: { autoplay: '*' },
        hint: 'The video does not loop. When it ends, a button appears below it.',
      }),
      again_label: txt('Button text (Play Again if empty)', { tab: 'settings', showIf: { autoplay: '*', once: '*' } }),
      again_style: sel(
        'Button style',
        [
          ['Default', ''],
          ['Primary', 'primary'],
          ['Secondary', 'secondary'],
          ['Danger', 'danger'],
          ['Text', 'text'],
          ['Link', 'link'],
        ],
        { tab: 'settings', showIf: { autoplay: '*', once: '*' } },
      ),
      again_icon: chk('Play icon on the button', { tab: 'settings', showIf: { autoplay: '*', once: '*' } }),
      width: num('Video file: width in pixels (leave empty for automatic)', { tab: 'settings' }),
      height: num('Video file: height in pixels (leave empty for automatic)', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      if (!p.src) return root(p, 'div', 'uk-background-muted uk-padding uk-text-center uk-text-muted', {}, 'Add a video');
      const wv = p.max_width === 'custom' ? String(p.custom_width || '').trim() : p.max_width;
      const maxw = /^(\d*\.?\d+(px|%|rem|em|vw|ch)|\d+)$/i.test(wv || '') ? (/^\d+$/.test(wv) ? `${wv}px` : wv) : '';
      const size = maxw
        ? `max-width:${maxw};width:100%${p.align === 'center' ? ';margin-left:auto;margin-right:auto' : p.align === 'right' ? ';margin-left:auto' : ''}`
        : '';
      const vid = parseVideo(p.src);
      if (vid) return root(p, 'div', '', size ? { style: size } : {}, facade(p, ctx, vid));
      if (p.autoplay) ctx.hasMotion = true;
      const once = p.autoplay && p.once;
      const v = tag(
        'video',
        {
          src: ctx.url(p.src),
          poster: p.poster ? ctx.url(p.poster) : false,
          controls: p.controls && !p.autoplay,
          // On the built site the motion script starts the video, so it never moves for a visitor who asked
          // for reduced motion. The editor preview has no script, so it uses the attribute.
          autoplay: p.autoplay && ctx.editor,
          'data-autoplay': p.autoplay && !ctx.editor,
          muted: p.autoplay,
          loop: p.autoplay && !once,
          'data-once': once,
          playsinline: true,
          width: p.width,
          height: p.height,
          'aria-label': p.title || false,
          preload: 'metadata',
          class: 'uk-width-1-1',
        },
        '',
      );
      // The button is in the page from the start, hidden, so nothing below the video moves when it appears.
      // The editor preview shows it, so its text can be checked.
      const again = once
        ? `<div>${v}</div><div class="uk-text-center uk-margin-small-top">${tag(
            'button',
            {
              type: 'button',
              class: `${btnClass(p.again_style)} uk-button-small`,
              style: ctx.editor ? false : 'visibility:hidden',
              'data-kumi-again': true,
            },
            (p.again_icon
              ? '<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true" focusable="false" style="margin-right:8px"><path d="M1 0l9 5-9 5z"/></svg>'
              : '') + esc(String(p.again_label || '').trim() || 'Play Again'),
          )}</div>`
        : v;
      return root(p, 'div', '', size ? { style: size } : {}, again);
    },
  },

  // Placeholder (a labelled box to swap for a screenshot later)
  placeholder: {
    title: 'Placeholder',
    group: 'basic',
    defaults: { title: 'Screenshot', ratio: 'app', frame: true, ...COMMON_DEFAULTS },
    fields: {
      title: txt('Title', { tab: 'content' }),
      note: area('What to capture / notes', { tab: 'content', rows: 3 }),
      ratio: sel(
        'Shape',
        [
          ['App window (2000×1097)', 'app'],
          ['16:9', '16-9'],
          ['4:3', '4-3'],
          ['3:2', '3-2'],
          ['Square', '1-1'],
        ],
        { tab: 'settings' },
      ),
      frame: chk('Frame', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p) {
      const inner = tag(
        'div',
        { class: cx('tm-placeholder', `tm-ratio-${p.ratio || 'app'}`) },
        `<strong>${p.title || 'Placeholder'}</strong>${p.note ? `<small>${p.note}</small>` : ''}`,
      );
      return root(p, 'div', p.frame ? 'tm-frame' : '', {}, inner);
    },
  },

  // Code
  code: {
    title: 'Code',
    group: 'basic',
    defaults: { content: '', ...COMMON_DEFAULTS },
    fields: { content: area('Code', { tab: 'content', rows: 10, mono: true }), ...COMMON_FIELDS },
    render(p) {
      return root(p, 'pre', '', {}, `<code>${esc(p.content)}</code>`);
    },
  },

  // Panel Slider / Overlay Slider (UIkit slider)
  panel_slider: {
    title: 'Panel Slider',
    group: 'multiple',
    accepts: ['panel_slider_item'],
    placeholder: ['panel_slider_item', 'panel_slider_item', 'panel_slider_item', 'panel_slider_item'],
    defaults: {
      columns_default: '1',
      columns_small: '2',
      columns_medium: '3',
      gap: 'small',
      card: 'card-default',
      arrows: true,
      dots: true,
      ...COMMON_DEFAULTS,
    },
    fields: {
      ...SLIDER_FIELDS(),
      card: sel(
        'Panel style',
        [
          ['None', ''],
          ['Card default', 'card-default'],
          ['Card primary', 'card-primary'],
          ['Card secondary', 'card-secondary'],
          ['Card hover', 'card-hover'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const lis = ctx
        .items(node)
        .map((i) => {
          const im = i.image ? tag('img', { src: ctx.url(i.image), alt: i.alt || '', loading: 'lazy', class: 'uk-width-1-1' }) : '';
          const body = `${i.meta ? `<div class="uk-text-meta">${i.meta}</div>` : ''}${i.title ? `<h3 class="uk-card-title uk-margin-small-top uk-margin-remove-bottom">${i.title}</h3>` : ''}${i.content ? `<div class="uk-margin-small-top">${prose(i.content, 'html', { key: i._node?.id, editor: ctx.editor })}</div>` : ''}${i.link ? `<p class="uk-margin-small-top">${tag('a', { class: 'uk-button uk-button-text', href: ctx.url(i.link), rel: linkRel(i) }, esc(i.link_text || 'Read more'))}</p>` : ''}`;
          const card = p.card
            ? `<div class="uk-card uk-${p.card}">${im ? `<div class="uk-card-media-top">${im}</div>` : ''}<div class="uk-card-body">${body}</div></div>`
            : `${im}${body}`;
          return `<li>${card}</li>`;
        })
        .join('');
      return sliderShell(p, ctx, 'Panel slider', lis);
    },
  },
  panel_slider_item: {
    title: 'Panel',
    item: true,
    defaults: {},
    fields: {
      title: txt('Title', { tab: 'content' }),
      meta: txt('Meta', { tab: 'content' }),
      content: area('Content', { tab: 'content', rows: 4, rich: true, more: true }),
      image: img('Image', { tab: 'content' }),
      alt: txt('Image alt text', { tab: 'content' }),
      link: link('Link', { tab: 'content' }),
      ...linkRelFields(),
      link_text: txt('Link text', { tab: 'content' }),
    },
  },

  overlay_slider: {
    title: 'Overlay Slider',
    group: 'multiple',
    accepts: ['overlay_slider_item'],
    placeholder: ['overlay_slider_item', 'overlay_slider_item', 'overlay_slider_item', 'overlay_slider_item'],
    defaults: {
      columns_default: '1',
      columns_small: '2',
      columns_medium: '3',
      gap: 'small',
      overlay: 'primary',
      overlay_position: 'bottom',
      hover: false,
      ratio: '4:3',
      arrows: true,
      dots: true,
      ...COMMON_DEFAULTS,
    },
    fields: {
      ...SLIDER_FIELDS(),
      ratio: sel(
        'Image aspect ratio',
        [
          ['Natural (no crop)', ''],
          ['1:1', '1:1'],
          ['4:3', '4:3'],
          ['3:2', '3:2'],
          ['16:9', '16:9'],
          ['3:4 (portrait)', '3:4'],
        ],
        { tab: 'settings' },
      ),
      overlay: sel(
        'Overlay style',
        [
          ['Default (light)', 'default'],
          ['Primary (dark)', 'primary'],
        ],
        { tab: 'settings' },
      ),
      overlay_position: sel(
        'Overlay position',
        [
          ['Top', 'top'],
          ['Center', 'center'],
          ['Bottom', 'bottom'],
          ['Cover (whole image)', 'cover'],
        ],
        { tab: 'settings' },
      ),
      hover: chk('Show the overlay only on hover', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const lis = ctx
        .items(node)
        .map((i) => {
          const im = tag('img', {
            src: ctx.url(i.image),
            alt: i.alt || '',
            loading: 'lazy',
            class: 'uk-width-1-1',
            'uk-cover': p.ratio ? true : false,
          });
          const frame = p.ratio ? `<canvas width="${p.ratio.split(':')[0] * 100}" height="${p.ratio.split(':')[1] * 100}"></canvas>` : '';
          const text = `${i.meta ? `<div class="uk-text-meta">${i.meta}</div>` : ''}${i.title ? `<h3 class="uk-h4 uk-margin-remove">${i.title}</h3>` : ''}${i.content ? `<div>${prose(i.content, 'html', { key: i._node?.id, editor: ctx.editor })}</div>` : ''}`;
          const pos =
            p.overlay_position === 'cover'
              ? 'uk-position-cover uk-flex uk-flex-center uk-flex-middle uk-text-center'
              : p.overlay_position === 'center'
                ? 'uk-position-center'
                : `uk-position-${p.overlay_position}`;
          const ov = text
            ? `<div class="uk-overlay uk-overlay-${p.overlay} ${pos}${p.hover ? ' uk-transition-fade' : ''}">${text}</div>`
            : '';
          const box = `<div class="uk-inline uk-width-1-1${p.hover ? ' uk-transition-toggle' : ''}"${p.hover ? ' tabindex="0"' : ''}>${im}${frame}${ov}</div>`;
          return `<li>${i.link ? `${tag('a', { class: 'uk-link-reset uk-display-block', href: ctx.url(i.link), rel: linkRel(i) }, box)}` : box}</li>`;
        })
        .join('');
      return sliderShell(p, ctx, 'Overlay slider', lis);
    },
  },
  overlay_slider_item: {
    title: 'Overlay slide',
    item: true,
    defaults: {},
    fields: {
      image: img('Image', { tab: 'content' }),
      alt: txt('Image alt text', { tab: 'content' }),
      title: txt('Title', { tab: 'content' }),
      meta: txt('Meta', { tab: 'content' }),
      content: area('Content', { tab: 'content', rows: 3 }),
      link: link('Link', { tab: 'content' }),
      ...linkRelFields(),
    },
  },

  // Nav / Subnav with their own items
  nav: {
    title: 'Nav',
    group: 'multiple',
    accepts: ['nav_item'],
    placeholder: ['nav_item', 'nav_item', 'nav_item'],
    defaults: { style: 'default', ...COMMON_DEFAULTS },
    fields: {
      style: sel(
        'Style',
        [
          ['Default', 'default'],
          ['Primary', 'primary'],
        ],
        { tab: 'settings' },
      ),
      divider: chk('Divider between items', { tab: 'settings' }),
      aria_label: txt('Accessible name for the navigation', { tab: 'advanced' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const lis = ctx
        .items(node)
        .map((i) => {
          if (i.type === 'divider') return '<li class="uk-nav-divider"></li>';
          if (i.type === 'header') return `<li class="uk-nav-header">${ie(ctx, i, 'label', i.label)}</li>`;
          const a = tag(
            'a',
            { href: ctx.url(i.link) || '#', target: i.link_target, rel: linkRel(i), 'aria-current': i.active ? 'page' : false },
            ie(ctx, i, 'label', i.label),
          );
          const c = cx(i.active && 'uk-active', i.disabled && 'uk-disabled');
          return `<li${c ? ` class="${c}"` : ''}>${a}</li>`;
        })
        .join('');
      return root(
        p,
        'nav',
        '',
        { 'aria-label': p.aria_label || 'Navigation' },
        `<ul class="${cx('uk-nav', `uk-nav-${p.style}`, p.divider && 'uk-nav-divider')}">${lis}</ul>`,
      );
    },
  },
  nav_item: {
    title: 'Nav item',
    item: true,
    defaults: { type: 'link', label: 'Item' },
    fields: {
      type: sel(
        'Type',
        [
          ['Link', 'link'],
          ['Heading', 'header'],
          ['Divider', 'divider'],
        ],
        { tab: 'content' },
      ),
      label: txt('Label', { tab: 'content', showIf: { type: ['link', 'header'] } }),
      link: link('Link', { tab: 'content', showIf: { type: 'link' } }),
      link_target: sel('Link target', LINK_TARGET, { tab: 'settings', showIf: { type: 'link' } }),
      ...linkRelFields({ tab: 'settings', showIf: { type: 'link' } }),
      active: chk('Mark as the current page', { tab: 'settings', showIf: { type: 'link' } }),
      disabled: chk('Disabled', { tab: 'settings', showIf: { type: 'link' } }),
    },
  },

  subnav: {
    title: 'Subnav',
    group: 'multiple',
    accepts: ['subnav_item'],
    placeholder: ['subnav_item', 'subnav_item', 'subnav_item'],
    defaults: { style: '', ...COMMON_DEFAULTS },
    fields: {
      style: sel(
        'Style',
        [
          ['Default', ''],
          ['Divider', 'divider'],
          ['Pill', 'pill'],
        ],
        { tab: 'settings' },
      ),
      look: txt('Look', { tab: 'settings', hidden: true }), // chosen in the Look picker; see editor/looks.js
      alignment: sel(
        'Alignment',
        [
          ['Left', ''],
          ['Center', 'center'],
          ['Right', 'right'],
        ],
        { tab: 'settings' },
      ),
      aria_label: txt('Accessible name for the navigation', { tab: 'advanced' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const lis = ctx
        .items(node)
        .map((i) => {
          const inner = i.link
            ? tag(
                'a',
                { href: ctx.url(i.link), target: i.link_target, rel: linkRel(i), 'aria-current': i.active ? 'page' : false },
                ie(ctx, i, 'label', i.label),
              )
            : `<span>${ie(ctx, i, 'label', i.label)}</span>`;
          const c = cx(i.active && 'uk-active', i.disabled && 'uk-disabled');
          return `<li${c ? ` class="${c}"` : ''}>${inner}</li>`;
        })
        .join('');
      return root(
        p,
        'nav',
        '',
        { 'aria-label': p.aria_label || 'Navigation' },
        withLook(
          `<ul class="${cx('uk-subnav', p.style && `uk-subnav-${p.style}`, p.alignment && `uk-flex-${p.alignment}`)}">${lis}</ul>`,
          p.look,
          pickerFor('subnav', 'style').toBase(p.style),
        ),
      );
    },
  },
  subnav_item: {
    title: 'Subnav item',
    item: true,
    defaults: { label: 'Item' },
    fields: {
      label: txt('Label', { tab: 'content' }),
      link: link('Link (leave empty for plain text)', { tab: 'content' }),
      link_target: sel('Link target', LINK_TARGET, { tab: 'settings' }),
      ...linkRelFields({ tab: 'settings' }),
      active: chk('Mark as the current page', { tab: 'settings' }),
      disabled: chk('Disabled', { tab: 'settings' }),
    },
  },

  // Breadcrumb: where this page sits ("Home > Tutorials > This page"). Items are written by hand.
  breadcrumb: {
    title: 'Breadcrumb',
    group: 'multiple',
    accepts: ['breadcrumb_item'],
    placeholder: [
      ['breadcrumb_item', { label: 'Home', link: '/', icon: 'home', icon_only: true }],
      ['breadcrumb_item', { label: 'Section', link: '/' }],
      ['breadcrumb_item', { label: 'This page' }],
    ],
    defaults: { ...COMMON_DEFAULTS },
    fields: {
      auto: chk('Make the trail automatically from the page address', {
        tab: 'content',
        group: 'Trail',
        keepHeader: true,
        hint: 'Home / the folders above this page / this page, made when the site is built. Put one in the header or a block and every page gets its own trail. The items you add by hand are ignored while this is on.',
      }),
      auto_home_icon: chk('Use icon for Home', {
        tab: 'content',
        group: 'Trail',
        showIf: { auto: '*' },
        hint: 'Shows a home icon for the first crumb. The label below is still read aloud by screen readers.',
      }),
      auto_home_label: txt('Label for the home page', { tab: 'content', group: 'Trail', placeholder: 'Home', showIf: { auto: '*' } }),
      aria_label: txt('Accessible name for the navigation', { tab: 'advanced', placeholder: 'Breadcrumb' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const items = p.auto ? autoCrumbs(p, ctx) : ctx.items(node);
      const lis = items
        .map((i, n) => {
          const last = n === items.length - 1;
          const icon = i.icon && /^[\w-]+$/.test(i.icon) ? `<span uk-icon="icon: ${i.icon}"></span>` : '';
          const text = i.icon_only && icon ? '' : ie(ctx, i, 'label', esc(i.label || ''));
          const inner = `${icon}${icon && text ? ' ' : ''}${text}`;
          const hidden = i.icon_only && icon ? { 'aria-label': i.label || false } : {};
          if (i.link && !last)
            return `<li>${tag('a', { href: ctx.url(i.link), target: i.link_target, rel: linkRel(i), ...hidden }, inner)}</li>`;
          return `<li>${tag('span', { 'aria-current': last ? 'page' : false, ...hidden }, inner)}</li>`;
        })
        .join('');
      return root(p, 'nav', '', { 'aria-label': p.aria_label || 'Breadcrumb' }, `<ul class="uk-breadcrumb">${lis}</ul>`);
    },
  },
  breadcrumb_item: {
    title: 'Breadcrumb item',
    item: true,
    defaults: { label: 'Item' },
    fields: {
      label: txt('Label', { tab: 'content' }),
      link: link('Link (leave empty for the current page)', { tab: 'content' }),
      icon: iconField('Icon (optional)', { tab: 'settings' }),
      icon_only: chk('Show only the icon (screen readers still read the label)', { tab: 'settings', showIf: { icon: '*' } }),
      link_target: sel('Link target', LINK_TARGET, { tab: 'settings' }),
      ...linkRelFields({ tab: 'settings' }),
    },
  },

  // To Top
  totop: {
    title: 'To Top',
    group: 'basic',
    defaults: { fixed: false, ...COMMON_DEFAULTS },
    fields: {
      label: txt('Accessible label', { tab: 'content' }),
      fixed: chk('Fixed to the bottom-right corner', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p) {
      const a = tag('a', {
        class: cx('uk-totop', p.fixed && 'uk-position-fixed uk-position-bottom-right uk-position-small'),
        href: '#',
        'uk-totop': true,
        'uk-scroll': true,
        'aria-label': p.label || 'Back to top',
      });
      return root(p, 'div', '', {}, a);
    },
  },
  // Toggle: a button that shows or hides something else on the page (found by its Anchor / ID or CSS class)
  toggle: {
    title: 'Toggle',
    group: 'basic',
    defaults: { text: 'Show more', style: 'default', target: '', animation: 'fade', mode: 'click', ...COMMON_DEFAULTS },
    fields: {
      text: txt('Label', { tab: 'content' }),
      target: txt('Shows or hides', {
        tab: 'content',
        placeholder: '#more-info or .details',
        hint: 'Type the Anchor / ID of an element (#more-info) or a CSS class shared by several (.details). Set these on the other element’s Advanced tab. Several can be separated by commas. Check “Start hidden” there if it should be hidden when the page opens.',
      }),
      style: sel('Style', TOGGLE_STYLES, { tab: 'settings' }),
      size: sel(
        'Size',
        [
          ['Default', ''],
          ['Small', 'small'],
          ['Large', 'large'],
        ],
        { tab: 'settings' },
      ),
      animation: sel(
        'Animation',
        [
          ['None', ''],
          ['Fade', 'fade'],
          ['Slide down', 'slide-top-small'],
          ['Slide up', 'slide-bottom-small'],
          ['Scale', 'scale-up'],
        ],
        { tab: 'settings' },
      ),
      mode: sel(
        'Opens on',
        [
          ['Click', 'click'],
          ['Hover (click on touch screens)', 'hover'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      const targets = toggleTargets(p.target);
      const first = targets[0]?.startsWith('#') ? targets[0].slice(1) : '';
      const opts = [
        targets.length && `target: ${targets.join(', ')}`,
        p.animation && `animation: uk-animation-${p.animation}`,
        p.mode === 'hover' && 'mode: hover',
      ].filter(Boolean);
      const b = tag(
        'button',
        {
          type: 'button',
          class: cx(btnClass(p.style), p.size && `uk-button-${p.size}`),
          'uk-toggle': opts.join('; ') || true,
          'aria-controls': first || false,
          'data-toggle-target': targets.join(',') || false,
        },
        esc(p.text || 'Toggle'),
      );
      const warn =
        ctx.editor && !targets.length
          ? '<div class="uk-text-small uk-text-danger uk-margin-small-top">Choose what this button shows or hides.</div>'
          : '';
      return root(p, 'div', '', {}, b + warn);
    },
  },

  // Hotspots: round + markers on a picture. Each marker opens a pop-up with text or a picture (click, or hover where there is a mouse).
  hotspots: {
    title: 'Hotspots',
    group: 'basic',
    accepts: ['hotspot'],
    placeholder: ['hotspot', 'hotspot'],
    defaults: {
      open: 'click',
      popup_design: 'simple',
      popup_nav: true,
      marker_style: 'plus',
      popup_style: 'light',
      popup_width: '320',
      popup_border: false,
      marker_size: 'medium',
      marker_color: 'accent',
      ...COMMON_DEFAULTS,
    },
    fields: {
      image: img('Picture', { tab: 'content' }),
      alt: txt('Alt text', { tab: 'content', hint: 'Describe the picture itself. Each marker has its own name below.' }),
      open: sel(
        'Pop-up opens on',
        [
          ['Click or tap', 'click'],
          ['Hover (click on touch screens)', 'hover'],
        ],
        { tab: 'settings' },
      ),
      popup_design: sel(
        'Pop-up design',
        [
          ['Simple', 'simple'],
          ['Card with a number and a close button', 'card'],
        ],
        { tab: 'settings' },
      ),
      popup_nav: chk('Arrows to move from point to point', { tab: 'settings', showIf: { popup_design: 'card' } }),
      popup_style: sel(
        'Pop-up colors',
        [
          ['Light', 'light'],
          ['Dark', 'dark'],
        ],
        {
          tab: 'settings',
          hint: 'Text and links in a pop-up always use colors that read on its own background, whatever section it sits in.',
        },
      ),
      popup_border: chk('Show pop-up border', {
        tab: 'settings',
        hint: 'Text pop-ups only. Color and thickness are in the Style tab.',
        showIf: { popup_design: 'simple' },
      }),
      popup_width: sel(
        'Widest a text pop-up gets',
        [
          ['Narrow (240px)', '240'],
          ['Standard (320px)', '320'],
          ['Wide (480px)', '480'],
        ],
        { tab: 'settings', hint: 'A short text makes a small pop-up. This only limits long text.' },
      ),
      marker_size: sel(
        'Marker size',
        [
          ['X-Small', 'xsmall'],
          ['Small', 'small'],
          ['Medium', 'medium'],
          ['Large', 'large'],
        ],
        { tab: 'settings' },
      ),
      marker_style: sel(
        'Marker shows',
        [
          ['A plus sign', 'plus'],
          ['Its number', 'number'],
        ],
        { tab: 'settings' },
      ),
      marker_color: sel(
        'Marker color',
        [
          ['A different color for each point', 'each'],
          ['Primary', 'accent'],
          ['Secondary', 'secondary'],
          ['Light', 'light'],
          ['Dark', 'dark'],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      if (!p.image)
        return root(p, 'div', 'uk-background-muted uk-padding uk-text-center uk-text-muted', emptyPick(ctx, 'image'), 'Choose a picture');
      const key = String(node.id).replace(/[^\w-]/g, '');
      const pct = (v, dflt) => {
        const n = parseFloat(v);
        return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n * 10) / 10)) : dflt;
      };
      const hover = p.open === 'hover';
      const maxW = ['240', '480'].includes(String(p.popup_width)) ? p.popup_width : '320';
      const plus =
        '<svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M7 1.5v11M1.5 7h11" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';
      const card = p.popup_design === 'card';
      const items = ctx.items(node);
      const nav = card && p.popup_nav !== false && p.popup_nav !== 'false' && items.length > 1;
      if (card) ctx.hasHotspotCards = true;
      const theme = ['light', 'dark', 'secondary'].includes(p.marker_color) ? p.marker_color : 'accent';
      const each = p.marker_color === 'each';
      const marks = items.map((i, n) => {
        const id = `hs-${key}-${n}`;
        // a point's own color wins, then the rotating colors, then the one theme color
        const hue = HOTSPOT_HUES[i.color] || (each ? Object.values(HOTSPOT_HUES)[n % Object.keys(HOTSPOT_HUES).length] : '');
        const tone = hue ? 'tm-hs-hue' : `tm-hsm-${theme}`;
        const name = i.label || i.title || `Point ${n + 1}`;
        const mine = ctx.editor && !ctx.noIds && i._node ? { 'data-pb-item': i._node.id } : {};
        const dot = tag(
          'button',
          {
            type: 'button',
            class: cx('tm-hs-dot', tone),
            style: `left:${pct(i.x, 20 + ((n * 17) % 60))}%;top:${pct(i.y, 25 + ((n * 23) % 50))}%${hue ? `;--hs-hue:${hue}` : ''}`,
            'data-hs-dot': card ? id : false,
            'aria-label': name,
            'aria-haspopup': 'true',
            ...mine,
          },
          p.marker_style === 'number' ? `<span aria-hidden="true">${n + 1}</span>` : plus,
        );
        const isImg = i.kind === 'image';
        let body;
        if (card) {
          const picture = !isImg
            ? ''
            : i.image
              ? tag('img', { src: ctx.url(i.image), alt: i.alt || '', loading: 'lazy' })
              : '<p>Choose a picture</p>';
          const words = isImg
            ? ''
            : `${i.title ? tag('strong', { class: 'tm-hs-title' }, i.title) : ''}${i.content ? prose(i.content, 'html', { editor: false }) : ''}`;
          const arrow = (to, glyph, label) =>
            tag('button', { type: 'button', class: 'tm-hs-step', 'data-hs-step': to, 'aria-label': label }, glyph);
          body = `<div class="tm-hs-top"><span class="tm-hs-num">${n + 1}</span><button type="button" class="tm-hs-x" data-hs-close aria-label="Close">${HOTSPOT_X}</button></div><div class="tm-hs-txt">${picture}${words}</div>${
            nav
              ? `<div class="tm-hs-nav">${arrow(-1, '←', 'Previous point')}<span>${n + 1} of ${items.length}</span>${arrow(1, '→', 'Next point')}</div><span class="tm-hs-progress" aria-hidden="true" style="width:${Math.round(((n + 1) / items.length) * 100)}%"></span>`
              : ''
          }`;
        } else if (isImg) {
          const w = Math.min(1200, Math.max(60, parseInt(i.img_width, 10) || 240));
          body = i.image
            ? tag('img', { src: ctx.url(i.image), alt: i.alt || '', loading: 'lazy', style: `--hs-w:${w}px` })
            : '<p class="tm-hs-empty">Choose a picture</p>';
        } else {
          body = tag(
            'div',
            { class: 'tm-hs-txt' },
            `${i.title ? tag('strong', { class: 'tm-hs-title' }, i.title) : ''}${i.content ? prose(i.content, 'html', { editor: false }) : i.title ? '' : '<p>…</p>'}`,
          );
        }
        const pop = tag(
          'div',
          {
            id,
            role: 'group',
            'aria-label': name,
            style: `--hs-max:${maxW}px${hue ? `;--hs-hue:${hue}` : ''}`, // set on the pop-up itself: UIkit moves it out of the picture's box, so a value set there would not reach it
            class: cx(
              'uk-drop tm-hs-pop',
              isImg && !card ? 'tm-hs-img' : p.popup_style === 'dark' ? 'tm-hs-dark' : 'tm-hs-light',
              card && ['tm-hs-card', tone],
              isImg && !card && i.circle && 'tm-hs-circle',
              !isImg && !card && p.popup_border && 'tm-hs-bordered',
            ),
            'data-hs-prev': nav ? `hs-${key}-${(n + items.length - 1) % items.length}` : false,
            'data-hs-next': nav ? `hs-${key}-${(n + 1) % items.length}` : false,
            'uk-drop': `mode: ${hover ? 'hover, click' : 'click'}; pos: ${card ? 'right-top' : 'top-center'}; offset: 14; animation: uk-animation-fade; animation-duration: 150${hover ? '; delay-hide: 250' : ''}`,
          },
          body,
        );
        return dot + pop;
      });
      const size = { xsmall: 20, small: 28, large: 48 }[p.marker_size] || 36;
      const inner = `<img src="${esc(ctx.url(p.image))}" alt="${esc(p.alt || '')}" loading="lazy">${marks.join('')}`;
      return root(p, 'div', cx('tm-hs', `tm-hsm-${theme}`, (card || each) && 'tm-hs-glow'), { style: `--hs-dot:${size}px` }, inner);
    },
  },
  hotspot: {
    title: 'Hotspot',
    item: true,
    defaults: { kind: 'text', circle: false, img_width: 240, color: '' },
    fields: {
      label: txt('Marker name', {
        tab: 'content',
        hint: 'What a screen reader says for this marker, e.g. “Export button”. It is not shown on the page.',
      }),
      edit_position: {
        type: 'action',
        action: 'hsedit',
        label: 'Edit position',
        tab: 'content',
        hint: 'Drag this marker on the page preview, then press Done editing.',
      },
      kind: sel(
        'Pop-up shows',
        [
          ['Text', 'text'],
          ['A picture', 'image'],
        ],
        { tab: 'content' },
      ),
      title: txt('Heading (optional)', { tab: 'content', showIf: { kind: 'text' } }),
      content: area('Text', { tab: 'content', rows: 4, rich: true, showIf: { kind: 'text' } }),
      image: img('Picture', { tab: 'content', showIf: { kind: 'image' } }),
      alt: txt('Alt text', { tab: 'content', showIf: { kind: 'image' } }),
      circle: chk('Crop to a circle', { tab: 'content', showIf: { kind: 'image' } }),
      img_width: num('Picture width (px)', {
        tab: 'content',
        showIf: { kind: 'image' },
        hint: 'A circle is as tall as it is wide, so this sets both.',
      }),
      color: sel(
        'This marker’s color',
        [['Same as the others', ''], ...Object.keys(HOTSPOT_HUES).map((c) => [c[0].toUpperCase() + c.slice(1), c])],
        { tab: 'settings' },
      ),
      x: txt('Left (%)', { tab: 'settings', hidden: true }),
      y: txt('Top (%)', { tab: 'settings', hidden: true }),
    },
  },

  // Modal: a button or link that opens a pop-up box holding other elements
  modal: {
    title: 'Modal',
    group: 'basic',
    accepts: ['*'],
    placeholder: ['text'],
    defaults: {
      trigger_text: 'Open',
      trigger_style: 'default',
      modal_title: '',
      size: '',
      close: true,
      close_size: '',
      look: '',
      center: true,
      ...COMMON_DEFAULTS,
    },
    fields: {
      trigger_text: txt('Button label', { tab: 'content' }),
      modal_title: txt('Heading inside the box (optional)', { tab: 'content' }),
      trigger_style: sel('Button style', [...TOGGLE_STYLES, ['Pill with a round plus', 'pill-plus']], { tab: 'settings' }),
      size: sel(
        'Box size',
        [
          ['Default', ''],
          ['Large (900px)', 'large'],
          ['Wide (page width)', 'container'],
          ['Full screen', 'full'],
        ],
        { tab: 'settings' },
      ),
      look: sel(
        'Box look',
        [
          ['Standard', ''],
          ['Rounded panel, light', 'panel'],
          ['Rounded panel, dark', 'panel-dark'],
        ],
        {
          tab: 'settings',
          hint: 'A rounded panel has no padding, so sections placed inside run to its edges. Good for a whole mini page in a pop-up.',
        },
      ),
      center: chk('Center the box vertically', { tab: 'settings', showIf: { size: ['', 'large'] } }),
      close: chk('Show a close button', { tab: 'settings', hint: 'It stays in view while a tall box scrolls.' }),
      close_size: sel(
        'Close button size',
        [
          ['Standard', ''],
          ['Large', 'large'],
        ],
        { tab: 'settings', showIf: { close: '*' } },
      ),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const id = String(p.anchor || '').match(/^[A-Za-z_][\w-]*$/) ? p.anchor : `modal-${String(node.id).replace(/[^\w-]/g, '')}`; // an Anchor / ID lets a Toggle open it too
      const label = p.trigger_text || 'Open';
      const inner = ctx.children(node);
      const heading = p.modal_title ? `<div class="uk-modal-header"><h2 class="uk-modal-title">${esc(p.modal_title)}</h2></div>` : '';
      const trigger = tag(
        'button',
        {
          type: 'button',
          class: triggerClass(p.trigger_style),
          'uk-toggle': `target: #${id}`,
          'aria-haspopup': 'dialog',
          'aria-controls': id,
        },
        triggerLabel(p.trigger_style, label),
      );
      const panel = p.look === 'panel' || p.look === 'panel-dark';
      const dialogFor = (withClose) =>
        tag(
          'div',
          {
            class: cx(
              'uk-modal-dialog',
              ['', 'large'].includes(p.size || '') && p.center !== false && 'uk-margin-auto-vertical',
              p.size === 'large' && 'tm-modal-large',
              panel && 'tm-modal-panel',
              p.look === 'panel-dark' && 'tm-modal-dark uk-light',
            ),
          },
          `${withClose ? `<div class="tm-modal-pin"><button class="${cx('uk-modal-close', 'tm-modal-x', p.close_size === 'large' && 'tm-modal-x-large')}" type="button" aria-label="Close"${ctx.editor ? ' data-pb-popclose' : ''}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg></button></div>` : ''}${heading}<div class="${cx('uk-modal-body', panel && 'tm-modal-flush')}">${inner}</div>`,
        );
      const boxClass = cx(
        p.size && p.size !== 'large' && `uk-modal-${p.size}`,
        ['', 'large'].includes(p.size || '') && p.center !== false && 'uk-flex-top',
      );
      // In the editor the pop-up is closed, like on the published page. It opens over the page while the
      // element, or something inside it, is selected, so it never moves the rest of the layout.
      if (ctx.editor) {
        const open = tag('button', { type: 'button', class: triggerClass(p.trigger_style) }, triggerLabel(p.trigger_style, label));
        return root(
          p,
          'div',
          '',
          { id: false },
          `${open}<div class="${cx('uk-modal', 'uk-open', 'tm-ed-pop', boxClass)}">${dialogFor(true)}</div>`,
        );
      }
      const dialog = dialogFor(p.close !== false);
      const box = tag(
        'div',
        {
          id,
          class: boxClass,
          'uk-modal': true,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': p.modal_title || label,
        },
        dialog,
      );
      return root(p, 'div', '', { id: false }, trigger + box);
    },
  },

  // Progress bar
  progress: {
    title: 'Progress',
    group: 'basic',
    defaults: { label: '', value: '50', max: '100', show_value: true, ...COMMON_DEFAULTS },
    fields: {
      label: txt('Label', { tab: 'content', hint: 'Also the name read out by screen readers.' }),
      value: num('Value', { tab: 'content' }),
      max: num('Out of', { tab: 'content' }),
      show_value: chk('Show the percentage', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p) {
      const max = Number(p.max) > 0 ? Number(p.max) : 100;
      const value = Math.min(Math.max(Number(p.value) || 0, 0), max);
      const pct = Math.round((value / max) * 100);
      const head =
        p.label || p.show_value
          ? `<div class="uk-flex uk-flex-between uk-text-small uk-margin-xsmall-bottom"><span>${esc(p.label || '')}</span>${p.show_value ? `<span>${pct}%</span>` : ''}</div>`
          : '';
      return root(
        p,
        'div',
        '',
        {},
        `${head}<progress class="uk-progress" value="${value}" max="${max}" aria-label="${esc(p.label || 'Progress')}"></progress>`,
      );
    },
  },

  // Global block: the same content on every page that uses it, kept in one place (see lib/blocks.mjs)
  global: {
    title: 'Global block',
    group: 'layout',
    defaults: { block: '', ...COMMON_DEFAULTS },
    fields: {
      block: {
        type: 'block',
        label: 'Block',
        tab: 'content',
        hint: 'The content lives in the block, so changing it changes every page that uses it. The block’s rows keep their own Width setting; to let them run wider than the page, put this element in a row whose Width is None.',
      },
      edit: { type: 'action', label: 'Edit this block…', action: 'block', tab: 'content' },
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      const id = String(p.block || '');
      const b = id ? ctx.site.blocks?.[id] : null;
      if (!b) {
        const why = id ? `The block “${id}” doesn’t exist.` : 'Choose a block for this Global block.';
        ctx.warnings.push(`Global block: ${why}`);
        return ctx.editor ? root(p, 'div', 'uk-alert uk-alert-warning', {}, esc(why)) : '';
      }
      return root(p, 'div', 'tm-global', { 'data-global': id }, ctx.block(id) || '');
    },
  },

  // Site title & Logo (header building blocks)
  // Site title follows Site settings → General → Site title until its text is edited here. Clearing the box re-attaches it.
  site_title: {
    title: 'Site title',
    group: 'navigation',
    defaults: { text: '', link: '/', style: 'logo', margin_bottom: 'remove' },
    fields: {
      text: txt('Title text', {
        tab: 'content',
        placeholder: '@title',
        hint: 'Follows Site settings → General → Site title until you change it here. Clear the box to follow the site title again.',
      }),
      link: link('Link', { tab: 'content' }),
      style: sel(
        'Style',
        [
          ['Logo (UIkit logo style)', 'logo'],
          ['Plain link', ''],
        ],
        { tab: 'settings' },
      ),
      ...COMMON_FIELDS,
      text_align: { ...COMMON_FIELDS.text_align, tab: 'settings' },
      text_align_small: { ...COMMON_FIELDS.text_align_small, tab: 'settings' },
    },
    render(p, ctx) {
      const text = String(p.text || '').trim() || ctx.site.settings.title || '';
      return root(p, 'a', cx(p.style === 'logo' && 'uk-logo'), { href: ctx.url(p.link || '/') }, esc(text));
    },
  },

  // Logo uses the site logo from Site settings unless an image is chosen here.
  logo: {
    title: 'Logo',
    group: 'navigation',
    defaults: { image: '', link: '/', height: '48', margin_bottom: 'remove' },
    fields: {
      image: img('Image (leave empty to use the site logo)', {
        tab: 'content',
        hint: 'The site logo is set in Site settings → General → Site logo.',
      }),
      alt: txt('Alt text', { tab: 'content', placeholder: '@title' }),
      link: link('Link', { tab: 'content' }),
      height: sel(
        'Height',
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
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      const src = p.image || ctx.site.settings.logo;
      const alt = p.alt || ctx.site.settings.title || 'Home';
      const inner = src
        ? tag('img', { src: ctx.url(src), alt })
        : `<span class="uk-text-meta">${ctx.editor ? 'No logo set. Add one in Site settings → General → Site logo.' : esc(alt)}</span>`;
      // The link sits inside a block wrapper: a link on its own is inline-block, so Text alignment and Box alignment
      // (auto margins) would have nothing to center.
      const a = tag('a', { class: cx('uk-logo', p.height && `tm-logo-${p.height}`), href: ctx.url(p.link || '/') }, inner);
      return root(p, 'div', 'tm-logo-box', {}, a);
    },
  },
};

// The trail for the page being built: Home, each folder in its address (a link when there is a page at that address), then the page itself.
function autoCrumbs(p, ctx) {
  const pages = ctx.site?.pages || [];
  const cur = ctx.page;
  const slug = String(cur?.slug || '').replace(/^\/+|\/+$/g, '');
  const real = pages.some((x) => x.slug === slug);
  const home = { label: p.auto_home_label || 'Home', link: '/', icon: p.auto_home_icon ? 'home' : '', icon_only: !!p.auto_home_icon };
  // In the header or a block there is no single page to follow: show a sample so the element can be seen and styled
  if (!real) return [home, { label: 'Folder', link: '/' }, { label: 'This page' }];
  if (slug === 'index') return [{ ...home, link: '' }];
  const parts = slug.split('/');
  const crumbs = [home];
  for (let n = 1; n < parts.length; n++) {
    const at = parts.slice(0, n).join('/');
    const pg = pages.find((x) => x.slug === at && !x.draft);
    crumbs.push({
      label: pg?.breadcrumbTitle || pg?.title || parts[n - 1].replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase()),
      link: pg ? `/${at}` : '',
    });
  }
  crumbs.push({ label: cur.breadcrumbTitle || cur.title || parts[parts.length - 1], link: '' });
  return crumbs;
}
