import { languagesOf, isMulti, pageLang, translationsOf, homeOf, defaultCode } from '../editor/shared.js';

export default (kit) => ({
  id: 'language_switcher',
  title: 'Language switcher',
  defaults: { display: 'names', style: 'list' },
  fields: {
    display: kit.sel(
      'Show',
      [
        ['Language names', 'names'],
        ['Codes (EN, FR)', 'codes'],
      ],
      { tab: 'content' },
    ),
    style: kit.sel(
      'Style',
      [
        ['Links in a row', 'list'],
        ['Dropdown', 'dropdown'],
      ],
      { tab: 'content' },
    ),
    class: kit.COMMON_FIELDS.class,
  },
  render(p, ctx) {
    const s = ctx.site.settings;
    if (!isMulti(s))
      return ctx.editor ? '<p class="uk-text-muted">Add a language in Site settings → Languages to use the switcher.</p>' : '';
    const langs = languagesOf(s);
    const here = pageLang(ctx.page || {}, s);
    const tr = translationsOf(ctx.site.pages, ctx.page || {}, s);
    const link = (l) => {
      // the translation of this page, else the home page of that language; no page at all means no link
      const target =
        tr[l.code] ||
        homeOf(ctx.site.pages, l.code, s) ||
        (l.code === defaultCode(s) ? ctx.site.pages.find((x) => x.slug === 'index') : null);
      return target ? { ...l, href: ctx.url(`/${target.slug}`) } : null;
    };
    const label = (l) => (p.display === 'codes' ? l.code.toUpperCase() : l.name);
    const items = langs.map(link).filter(Boolean);
    const a = (l) =>
      `<a href="${kit.esc(l.href)}" hreflang="${kit.esc(l.code)}" lang="${kit.esc(l.code)}"${l.code === here ? ' aria-current="true"' : ''}>${kit.esc(label(l))}</a>`;
    if (p.style === 'dropdown') {
      const cur = langs.find((l) => l.code === here);
      return `<div class="${kit.cx(p.class)}"><button class="uk-button uk-button-default uk-button-small" type="button" aria-label="Language">${kit.esc(label(cur))} <span uk-drop-parent-icon></span></button><div uk-dropdown="mode: click"><ul class="uk-nav uk-dropdown-nav">${items.map((l) => `<li${l.code === here ? ' class="uk-active"' : ''}>${a(l)}</li>`).join('')}</ul></div></div>`;
    }
    return `<ul class="${kit.cx('uk-subnav', p.class)}">${items.map((l) => `<li${l.code === here ? ' class="uk-active"' : ''}>${a(l)}</li>`).join('')}</ul>`;
  },
});
