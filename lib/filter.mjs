// Filterable lists: items carry comma-separated tags, and a bar of tabs/subnav above the list shows only the items
// with the chosen tag (UIkit's own uk-filter). The bar is written at build time from the tags that are actually used.
import { cx, esc, tag } from './h.mjs';
import { sel, txt, chk, root } from './fields.mjs';
import { withLook } from '../editor/looks.js';

const showIf = { filter: '*' };

export const FILTER_DEFAULTS = {
  filter: false,
  filter_animation: 'slide',
  filter_order: 'alpha',
  filter_style: 'tab',
  filter_all: true,
  filter_all_label: '',
  filter_align: '',
  filter_margin: '',
};

export const FILTER_FIELDS = {
  filter: chk('Filter the items by their tags (a bar of tabs above the list)', { tab: 'settings' }),
  filter_animation: sel(
    'Filter animation',
    [
      ['Slide', 'slide'],
      ['Fade', 'fade'],
      ['Delayed fade', 'delayed-fade'],
      ['None', 'none'],
    ],
    { tab: 'settings', showIf },
  ),
  filter_order: sel(
    'Filter order',
    [
      ['Alphabetical', 'alpha'],
      ['Order they first appear', 'appear'],
    ],
    { tab: 'settings', showIf },
  ),
  filter_reverse: chk('Reverse the order', { tab: 'settings', showIf }),
  filter_manual: txt('Manual order', {
    tab: 'settings',
    showIf,
    placeholder: 'Print, Video, Web',
    hint: 'Tags typed here come first, in this order, separated by commas. Any other tags follow.',
  }),
  filter_style: sel(
    'Filter style',
    [
      ['Tabs', 'tab'],
      ['Subnav', 'subnav'],
      ['Subnav divider', 'subnav-divider'],
      ['Subnav pill', 'subnav-pill'],
    ],
    { tab: 'settings', showIf },
  ),
  filter_look: txt('Look', { tab: 'settings', hidden: true }), // chosen in the Look picker; see editor/looks.js
  filter_all: chk('Show a control for all items', { tab: 'settings', showIf }),
  filter_all_label: txt('Label for all items', { tab: 'settings', showIf: { filter: '*', filter_all: '*' }, placeholder: 'All' }),
  filter_align: sel(
    'Filter alignment',
    [
      ['Left', ''],
      ['Center', 'center'],
      ['Right', 'right'],
    ],
    { tab: 'settings', showIf },
  ),
  filter_margin: sel(
    'Space below the filter',
    [
      ['Default', ''],
      ['Small', 'small'],
      ['Medium', 'medium'],
      ['Large', 'large'],
      ['None', 'remove'],
    ],
    { tab: 'settings', showIf },
  ),
};

// The field every filterable item gets.
export const TAGS_FIELD = {
  tags: txt('Tags', {
    tab: 'content',
    placeholder: 'blue, white, black',
    hint: 'Separate tags with commas. They make the filter bar when the filter is on.',
  }),
};

const slug = (t) =>
  String(t)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

// "Print, web ,Print" → [{ slug: 'print', label: 'Print' }, { slug: 'web', label: 'web' }] (first spelling wins)
const parseTags = (s) => {
  const seen = new Map();
  for (const raw of String(s || '').split(',')) {
    const label = raw.trim().replace(/\s+/g, ' ');
    const k = slug(label);
    if (k && !seen.has(k)) seen.set(k, label);
  }
  return [...seen].map(([k, label]) => ({ slug: k, label }));
};

// ` data-tag="print web"` for an item, or '' when the filter is off or the item has no tags
export const tagAttr = (p, i) => {
  if (!p.filter) return {};
  const t = parseTags(i.tags);
  return t.length ? { 'data-tag': t.map((x) => x.slug).join(' ') } : {};
};

function orderedTags(p, items) {
  const all = new Map();
  for (const i of items) for (const t of parseTags(i.tags)) if (!all.has(t.slug)) all.set(t.slug, t);
  let list = [...all.values()];
  if (p.filter_order !== 'appear') list.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base', numeric: true }));
  if (p.filter_reverse) list.reverse();
  const manual = parseTags(p.filter_manual).map((t) => t.slug);
  if (manual.length) {
    const first = manual.map((s) => all.get(s)).filter(Boolean);
    list = [...first, ...list.filter((t) => !manual.includes(t.slug))];
  }
  return list;
}

// The grid wrapped with its filter bar. `gridCls` / `gridAttrs` belong to the list itself, `cells` is its inner HTML.
export function filtered(p, ctx, node, items, gridCls, gridAttrs, cells) {
  const tags = orderedTags(p, items);
  if (!tags.length) {
    ctx.warnings?.push('The filter is on but no item has any tags, so there is no filter bar. Add tags to the items.');
    return root(p, 'div', gridCls, gridAttrs, cells);
  }
  const id = `js-filter-${String(node?.id || 'x').replace(/[^\w-]/g, '')}`;
  const showAll = p.filter_all !== false;
  const controls = [
    ...(showAll
      ? [`<li class="uk-active" uk-filter-control><a href="#">${esc(String(p.filter_all_label || '').trim() || 'All')}</a></li>`]
      : []),
    ...tags.map(
      (t, n) =>
        `<li${!showAll && n === 0 ? ' class="uk-active"' : ''} uk-filter-control="filter: [data-tag~='${t.slug}']"><a href="#">${esc(t.label)}</a></li>`,
    ),
  ].join('');
  const style = p.filter_style || 'tab';
  const bar = tag(
    'ul',
    {
      class: cx(
        style === 'tab' ? 'uk-tab' : style === 'subnav' ? 'uk-subnav' : `uk-subnav uk-${style}`,
        p.filter_align && `uk-flex-${p.filter_align}`,
        p.filter_margin === 'remove'
          ? 'uk-margin-remove-bottom'
          : p.filter_margin
            ? `uk-margin-${p.filter_margin}-bottom`
            : 'uk-margin-bottom',
      ),
      'aria-label': 'Filter',
    },
    controls,
  );
  const anim = p.filter_animation === 'none' ? 'false' : p.filter_animation || 'slide';
  const grid = tag('div', { class: cx(gridCls, id), ...gridAttrs }, cells);
  return root(p, 'div', '', { 'uk-filter': `target: .${id}; animation: ${anim}` }, withLook(bar, p.filter_look, style) + grid);
}
