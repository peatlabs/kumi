// Menus: a list of items. Each item has a type (page, link, heading, divider, spacer, image) and,
// at the top level, an optional dropdown laid out in columns: dropdown = { cols, cells: [[item, …], …] }.
// Older menus used `children`; normalise() turns those into a one-column dropdown.
import { esc, tag } from './h.mjs';

export const kindOf = (i) =>
  i.type || (!i.href && !i.label ? 'spacer' : /^(https?:|mailto:|tel:|\/\/)/.test(i.href || '') ? 'link' : 'page');

export function normalise(items) {
  return (items || []).map((i) => {
    const o = { ...i, type: kindOf(i) };
    if (o.children?.length && !o.dropdown) o.dropdown = { cols: 1, cells: [o.children.map((c) => ({ ...c, type: kindOf(c) }))] };
    delete o.children;
    if (o.dropdown) {
      const cols = Math.min(4, Math.max(1, Number(o.dropdown.cols) || 1));
      const cells = Array.from({ length: cols }, (_, n) => (o.dropdown.cells?.[n] || []).map((c) => ({ ...c, type: kindOf(c) })));
      o.dropdown = { cols, cells };
    }
    return o;
  });
}

// The small down arrow (UIkit's own shape) that marks a top-level item as a dropdown; the colour follows the link.
const CARET =
  ' <svg class="kumi-caret" width="12" height="12" viewBox="0 0 20 20" aria-hidden="true" focusable="false" style="vertical-align:middle;margin-left:2px"><polyline fill="none" stroke="currentColor" stroke-width="1.1" points="1 6 10 15 19 6"></polyline></svg>';

export function renderMenu(ctx, items, kind, page) {
  items = normalise(items);
  const active = (href) => page && href && href.replace(/^\//, '') === (page.slug === 'index' ? '' : page.slug);
  const link = (i, cls) =>
    tag(
      'a',
      {
        href: ctx.url(i.href || '#'),
        ...(i.target === '_blank' ? { target: '_blank', rel: 'noopener' } : {}),
        ...(cls ? { class: cls } : {}),
      },
      esc(i.label) + (i.caret && hasKids(i) ? CARET : ''),
    );
  const hasKids = (i) => i.dropdown && i.dropdown.cells.some((c) => c.length);
  const hasActive = (i) => active(i.href) || (hasKids(i) && i.dropdown.cells.some((c) => c.some((x) => active(x.href))));
  const act = (i) => (hasActive(i) ? ' class="uk-active"' : '');

  // One item inside a dropdown or a vertical menu.
  const inner = (i) => {
    switch (i.type) {
      case 'heading':
        return `<li class="uk-nav-header">${esc(i.label)}</li>`;
      case 'divider':
        return '<li class="uk-nav-divider"></li>';
      case 'spacer':
        return '<li aria-hidden="true" style="height:.75rem"></li>';
      case 'image':
        return i.src
          ? `<li class="uk-margin-small-bottom">${tag('img', { src: ctx.url(i.src), alt: i.alt || '', loading: 'lazy', style: 'max-width:100%;height:auto' })}</li>`
          : '';
      default:
        return `<li${active(i.href) ? ' class="uk-active"' : ''}>${link(i)}</li>`;
    }
  };
  const flat = (i) => i.dropdown.cells.flat();

  if (kind === 'navbar') {
    const lis = items.map((i) => {
      if (i.type === 'spacer') return '<li class="uk-navbar-item" aria-hidden="true" style="min-height:0;padding:0;width:2rem"></li>';
      if (i.type === 'divider')
        return '<li class="uk-navbar-item" aria-hidden="true" style="min-height:0;padding:0"><span style="display:block;width:1px;height:1.4em;background:currentColor;opacity:.25"></span></li>';
      if (i.button && !hasKids(i) && (i.type === 'page' || i.type === 'link'))
        return `<li><div class="uk-navbar-item">${link(i, `uk-button uk-button-${esc(i.button)} uk-button-small`)}</div></li>`; // inside a div so the menu-link styles (.uk-navbar-nav > li > a) don't apply
      const top =
        i.type === 'heading' || (!i.href && hasKids(i))
          ? `<a href="#" role="button">${esc(i.label)}${i.caret && hasKids(i) ? CARET : ''}</a>`
          : link(i);
      if (!hasKids(i)) return `<li${act(i)}>${top}</li>`;
      const n = i.dropdown.cols;
      const cols = i.dropdown.cells
        .map((c) => `<div><ul class="uk-nav uk-navbar-dropdown-nav">${c.map(inner).join('')}</ul></div>`)
        .join('');
      const body =
        n > 1 ? `<div class="uk-navbar-dropdown-grid uk-child-width-1-${n}" uk-grid>${cols}</div>` : cols.replace(/^<div>|<\/div>$/g, '');
      return `<li${act(i)}>${top}<div class="uk-navbar-dropdown${n > 1 ? ` uk-navbar-dropdown-width-${n}` : ''}">${body}</div></li>`;
    });
    return `<ul class="uk-navbar-nav">${lis.join('')}</ul>`;
  }
  if (kind.startsWith('nav')) {
    const mod = kind === 'nav-primary' ? 'uk-nav-primary' : 'uk-nav-default';
    const lis = items.map((i) => {
      if (i.type === 'spacer') return '<li aria-hidden="true" style="height:1.5rem"></li>';
      if (i.type === 'divider') return '<li class="uk-nav-divider"></li>';
      const top =
        i.type === 'heading' || (!i.href && hasKids(i))
          ? `<a href="#" role="button">${esc(i.label)}${i.caret && hasKids(i) ? CARET : ''}</a>`
          : link(i);
      if (!hasKids(i)) return `<li${act(i)}>${top}</li>`;
      return `<li class="uk-parent${hasActive(i) ? ' uk-active' : ''}">${top}<ul class="uk-nav-sub">${flat(i).map(inner).join('')}</ul></li>`;
    });
    return `<ul class="uk-nav ${mod}" uk-nav>${lis.join('')}</ul>`;
  }
  const mod = kind === 'subnav-divider' ? ' uk-subnav-divider' : kind === 'subnav-pill' ? ' uk-subnav-pill' : '';
  const lis = items
    .filter((i) => i.type !== 'divider' && i.type !== 'image')
    .map((i) =>
      i.type === 'spacer'
        ? '<li aria-hidden="true" style="width:1.5rem"></li>'
        : i.type === 'heading'
          ? `<li><span>${esc(i.label)}</span></li>`
          : `<li${active(i.href) ? ' class="uk-active"' : ''}>${link(i)}</li>`,
    );
  return `<ul class="uk-subnav${mod} uk-margin-remove-bottom">${lis.join('')}</ul>`;
}
