// The Style panel (design variables that live in the left sidebar, plus the "what affects this element" lookup
// used by the hover tooltips in the preview.

import { fontChoices, sameStack, leadingFamilies } from './fontstacks.js';

let FONTS = []; // the font menu for the open site (set by styleHtml, used again when the resolved values arrive)
const WEIGHT_ALIAS = { normal: '400', bold: '700' };
const shortDefault = (label) => String(label).match(/\((\d{3})\)/)?.[1] || label; // "Regular (400)" → "400"
const defaultFontLabel = (val) => FONTS.find((c) => sameStack(c.value, val))?.label || '';

// A saved value counts as a change only when it differs from the default: "#ffffff" is the same as "#fff".
const plainValue = (v) =>
  String(WEIGHT_ALIAS[v] || v)
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/#([0-9a-f])([0-9a-f])([0-9a-f])(?![0-9a-f])/g, '#$1$1$2$2$3$3')
    .replace(/(^|[(,])0\./g, '$1.');
export const isChanged = (value, dflt) => !!value && plainValue(value) !== plainValue(dflt ?? '');

// A menu for a setting with a fixed set of choices (fonts, weights, text transform, underline)
const selectField = (h, name, type, opts, cur, val) => {
  let list = opts;
  let group = '';
  if (type === 'font') {
    list = FONTS;
  }
  const norm = WEIGHT_ALIAS[cur] || cur;
  const has = (o) => (type === 'font' ? sameStack(o[0], cur) : o[0] === norm);
  const entries = type === 'font' ? FONTS.map((c) => [c.value, c.label, c.group]) : list.map((o) => [o[0], o[1], '']);
  // A saved stack that is not one of the menu's own: when it starts with one installed font, that font shows as chosen;
  // otherwise it gets a plain-named entry of its own (its fonts, not the whole CSS)
  const lead = type === 'font' && cur && !entries.some(has) ? leadingFamilies(cur) : [];
  const same = lead.length === 1 ? entries.find((o) => o[2] === 'Your fonts' && o[1] === lead[0]) : null;
  const known = !cur || entries.some(has) || !!same;
  const customLabel =
    (lead.length
      ? lead.join(' + ')
      : cur
          .split(',')[0]
          .replace(/^\s*['"]|['"]\s*$/g, '')
          .trim()) || 'Saved stack';
  const dflt =
    type === 'font'
      ? defaultFontLabel(val)
      : shortDefault((entries.find((o) => o[0] === (WEIGHT_ALIAS[val] || val)) || [])[1] || val || '');
  const optHtml = entries
    .map(([v, l, g]) => {
      const head = g !== group ? `${group ? '</optgroup>' : ''}<optgroup label="${h(g)}">` : '';
      group = g;
      return `${g && head ? head : ''}<option value="${h(v)}"${cur && (has([v]) || (same && same[0] === v)) ? ' selected' : ''}>${h(l)}</option>`;
    })
    .join('');
  return `<select data-sv="${h(name)}" data-type="${type}"><option value=""${cur ? '' : ' selected'}>${dflt ? `Default (${h(dflt)})` : 'Default'}</option>${optHtml}${group ? '</optgroup>' : ''}${known ? '' : `<optgroup label="Saved stack"><option value="${h(cur)}" selected>${h(customLabel)}</option></optgroup>`}</select>`;
};

const row = (h, th, [name, label, type, dflt, opts], vals = {}, mains = {}, sub = '', mirror = '') => {
  const val = vals[name] ?? '';
  const cur = th[name] || '';
  const linked = th['@global-link-color'] === '@global-primary-background'; // Link color follows Primary
  const lock = name === '@global-link-color' && linked;
  // a hint in brackets after the label becomes an (i) tooltip, so labels stay short
  const hint = label.match(/^(.*?)\s*\((.+)\)\s*$/);
  const text = hint ? hint[1] : label;
  let ctl;
  if (type === 'color') {
    const link = lock ? 'Primary' : mains[cur] || '';
    ctl = `<span class="swwrap"><button type="button" class="sw${lock ? ' lock' : ''}${val && parseColor(val).a < 1 ? ' tr' : ''}" data-pick="${h(name)}" data-link="${h(link)}" aria-label="${h(text)} color"${lock ? ' disabled' : ''}><i style="background:${h(val)}"></i></button><span class="lnk"${link ? '' : ' hidden'}></span></span><input type="hidden" data-sv="${h(name)}" value="${h(cur)}">`;
  } else if (type === 'select' || type === 'font') ctl = selectField(h, name, type, opts, cur, val);
  else
    ctl = `<input class="ghost" data-sv="${h(name)}" value="${h(cur)}" placeholder="${h(val || dflt)}" aria-label="${h(text)}" spellcheck="false" autocomplete="off">`;
  return `<div class="srow2${isChanged(cur, dflt) ? ' edited' : ''}${mirror ? ' mirror' : ''}" data-var="${h(name)}" data-sub="${h(sub)}">
  <label>${h(text)}${hint ? `<span class="info" title="${h(hint[2])}">i</span>` : ''}${name === '@global-primary-background' ? `<button type="button" class="linkbtn${linked ? ' on' : ''}" data-linkprimary title="${linked ? 'Link color is linked to Primary. Click to unlink.' : 'Make the link color follow Primary'}" aria-pressed="${linked}"><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 013.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 014.5 9l1-1"/></svg></button>` : ''}${mirror ? `<small class="lk">also in ${h(mirror)}</small>` : ''}</label>
  <button type="button" class="rx" data-sreset="${h(name)}" title="Reset to default" aria-label="Reset ${h(text)}">×</button>
  <div class="row2">${ctl}</div></div>`;
};

// Any CSS color → { hex: '#rrggbb', a: 0..1 } (the browser does the parsing, so rgba(), names, 3-digit hex all work)
export function parseColor(css) {
  const c = document.createElement('canvas').getContext('2d');
  c.fillStyle = '#000';
  c.fillStyle = String(css || '').trim() || '#000';
  const v = c.fillStyle;
  if (v[0] === '#') return { hex: v, a: 1 };
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (!m) return { hex: '#000000', a: 0 };
  const [r, g, b, a = 1] = m[1].split(',').map((x) => parseFloat(x));
  return { hex: '#' + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join(''), a };
}

// Show every color well in the panel with the color its variable really has (resolved by the server's Less compile).
export function paintWells(root, vals) {
  root.querySelectorAll('.srow2[data-var]').forEach((r) => {
    const name = r.dataset.var,
      val = vals?.[name];
    const txt = r.querySelector('[data-sv]');
    if (val) {
      if (txt?.tagName === 'SELECT') {
        const label =
          txt.dataset.type === 'font'
            ? defaultFontLabel(val)
            : shortDefault([...txt.options].find((o) => o.value === (WEIGHT_ALIAS[val] || val))?.text || val);
        if (label) txt.options[0].text = `Default (${label})`;
      } else if (txt?.classList.contains('ghost') && !txt.value) txt.placeholder = val;
    }
    const sw = r.querySelector('.sw i');
    if (sw && val != null) {
      sw.style.background = val;
      const btn = sw.parentElement;
      const auto = /^auto/i.test(val); // "automatic": worked out from other colors, so there is no single color to show
      if (auto) sw.style.background = '';
      btn.classList.toggle('auto', auto);
      const al = auto ? 1 : parseColor(val).a;
      btn.classList.toggle('none', al === 0);
      btn.classList.toggle('tr', al < 1);
    }
  });
}

// The panel's sections, sub-heads and rows, in the order STYLE_LAYOUT gives. A setting listed in two places is the same
// variable: the first place is its home, the second row is a mirror (kept in step when you type in either).
function sectionsHtml(S, h, th, openGroups, mains) {
  const byName = new Map(S.themeGroups.flatMap((g) => g.vars).map((v) => [v[0], v]));
  const home = new Map();
  return S.styleLayout
    .map((sec) => {
      let n = 0;
      const body = sec.subs
        .map((sb) => {
          const rows = sb.vars
            .filter((name) => byName.has(name))
            .map((name) => {
              const mirror = home.has(name) ? home.get(name) : '';
              if (!mirror) home.set(name, sec.section);
              n++;
              return row(h, th, byName.get(name), S.themeVals || {}, mains, sb.name, mirror);
            })
            .join('');
          if (!rows) return '';
          return `${sb.name ? `<div class="sgsub">${h(sb.name)}</div>` : ''}${sb.note ? `<p class="sgnote">${h(sb.note)}</p>` : ''}${rows}`;
        })
        .join('');
      return `<details class="sg" data-g="${h(sec.section)}" ${openGroups.has(sec.section) ? 'open' : ''}><summary>${h(sec.section)}<span class="n">${n}</span></summary>${body}</details>`;
    })
    .join('');
}

export function styleHtml(S, h, draft, openGroups) {
  const s = draft || S.settings,
    th = s.theme || {};
  FONTS = fontChoices(s);
  const mains = Object.fromEntries(
    (S.themeGroups.find((g) => g.group === 'Colors')?.vars || []).map((v) => [v[0], v[1].replace(/ \(.*/, '')]),
  ); // main color variable → its name
  const known = new Set(S.themeGroups.flatMap((g) => g.vars.map((v) => v[0])));
  const extra = Object.entries(th)
    .filter(([k]) => !known.has(k))
    .map(([k, v]) => `${k}: ${v};`)
    .join('\n');
  return `
    <div class="stylepane">
    <div class="styletop">
      <div class="ssearch${S.styleQ ? ' has' : ''}"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M11 11l3.5 3.5"/></svg><input type="search" id="styleSearch" placeholder="Search style settings" value="${h(S.styleQ || '')}" autocomplete="off" aria-label="Search style settings"><button type="button" class="sclr" id="styleClear" aria-label="Clear search">×</button></div>
      <button type="button" class="sopts" id="styleOpts" title="Options" aria-label="Style options" aria-haspopup="true">⋯</button>
      <div class="spop" id="styleOptMenu" hidden><label class="styleopt"><span>Show which settings affect an element when I hover it in the preview</span><input type="checkbox" class="switch" id="styleTipsOpt" ${localStorage.getItem('kumi.styleTips') === '1' ? 'checked' : ''}></label></div>
    </div>
    ${sectionsHtml(S, h, th, openGroups, mains)}
    <div class="sgsep" aria-hidden="true"></div>
    <details class="sg" data-g="Other variables" ${openGroups.has('Other variables') ? 'open' : ''}><summary>Other design variables</summary><textarea class="mono" rows="4" id="sExtra" placeholder="@card-title-font-size: 1.5rem;">${h(extra)}</textarea></details>
    <details class="sg" data-g="Custom Less" ${openGroups.has('Custom Less') ? 'open' : ''}><summary>Custom Less</summary><button type="button" class="lessgrow" id="sLessGrow" aria-pressed="false">Expand</button><textarea class="mono" rows="8" id="sLess" placeholder="Rules added after UIkit">${h(s.customLess || '')}</textarea></details>
    <div class="err" id="styleErr"></div>
    </div>
    <div class="stylefoot"><span id="styleState">${draft ? 'Unsaved style changes' : 'Style saved'}</span><span class="grow"></span><button class="btn small" id="styleRevert" ${draft ? '' : 'disabled'}>Revert</button><button class="btn small primary" id="styleSave" ${draft ? '' : 'disabled'}>Save style</button></div>`;
}

// which settings affect which element
// Specs: exact variable names, or a prefix ending in * . "L:" = only in light mode, "D:" = only in dark mode.
const TEXT = [
  '@global-font-family',
  '@base-body-font-weight',
  '@global-font-size',
  '@global-line-height',
  'L:@global-color',
  'D:@inverse-global-color',
  'L:@base-link-*',
  'D:@inverse-base-link-*',
  '@base-link-text-decoration',
  '@base-link-hover-text-decoration',
];
const HEADING = [
  '@base-heading-font-family',
  '@base-heading-font-weight',
  '@base-heading-color',
  'L:@global-emphasis-color',
  'D:@inverse-global-emphasis-color',
];
const BUTTON = ['@button-*', 'D:@inverse-button-*'];
const CARD = ['@card-*', '@global-gutter'];
const LAYOUT = ['@container-*', '@global-gutter'];
const NAV = ['@navbar-*', '@tm-nav-line-*', '@navbar-dropdown-*', 'D:@inverse-navbar-*', '@base-heading-font-family'];
const SECTION = ['@section-*', '@page-*', 'D:@page-background', '@global-background', '@global-muted-background', '@container-*'];
const MAP = {
  text: (p) => [
    ...TEXT,
    ...(p.text_size === 'lead' ? ['@text-lead-*'] : []),
    ...(p.text_size === 'small' ? ['@global-small-font-size'] : []),
    ...(p.color === 'muted' ? ['@global-muted-color', 'D:@inverse-global-muted-color'] : []),
  ],
  headline: (p) => [
    ...HEADING,
    ...({
      h1: ['@base-h1-*'],
      h2: ['@base-h2-*'],
      h3: ['@base-h3-font-size'],
      h4: ['@base-h4-font-size'],
      h5: ['@base-h5-font-size'],
      h6: ['@base-h6-font-size'],
    }[p.title_element || 'h2'] || []),
    '@global-line-height',
  ],
  button: () => [...BUTTON, '@global-font-family'],
  button_item: () => [...BUTTON, '@global-font-family'],
  section: (p) => (p.style === 'navbar' ? ['@navbar-background', ...SECTION] : SECTION),
  row: () => LAYOUT,
  column: () => [...LAYOUT, ...CARD],
  panel: () => [...CARD, ...TEXT, ...BUTTON],
  image: () => ['@border-rounded-border-radius'],
  menu_button: () => ['@offcanvas-*', '@nav-default-*'],
  navbar: () => [...NAV, '@offcanvas-*', '@nav-default-*', ...BUTTON.slice(0, 1)],
  menu: (p) =>
    String(p.style || 'subnav').startsWith('nav')
      ? ['@nav-default-*', '@nav-primary-*', '@global-font-family', '@base-link-*']
      : ['@subnav-*', 'D:@inverse-subnav-*', '@global-muted-color', '@global-font-family', '@base-link-*'],
  nav: () => ['@nav-default-*', '@nav-primary-*', '@offcanvas-*', ...TEXT.slice(0, 3)],
  subnav: () => ['@subnav-*', 'D:@inverse-subnav-*', '@global-muted-color', ...TEXT.slice(0, 3)],
  grid: (p) => [...(p.panel ? CARD : ['@global-gutter']), ...HEADING.slice(0, 3), ...TEXT.slice(0, 5)],
  panel_slider: () => [...CARD, ...TEXT.slice(0, 5)],
  overlay_slider: () => ['@global-gutter', '@border-rounded-border-radius', ...TEXT.slice(0, 3)],
  overlay: () => ['@global-gutter', '@border-rounded-border-radius', ...TEXT.slice(0, 3)],
  gallery: () => ['@border-rounded-border-radius', '@global-gutter'],
  slideshow: () => ['@border-rounded-border-radius'],
  site_title: () => ['@base-heading-font-family', '@base-heading-font-weight', '@global-emphasis-color', ...TEXT.slice(0, 3)],
  logo: () => [],
  code: () => ['@global-font-size', '@global-border', '@global-muted-background'],
  totop: () => ['@global-muted-color', '@global-link-hover-color'],
  toggle: () => [...BUTTON, '@global-font-family'],
  hotspots: (p) => (p.popup_border ? ['@tm-hs-border-light', '@tm-hs-border-dark', '@tm-hs-border-width'] : []),
  modal: () => ['@modal-*', ...BUTTON.slice(0, 1)],
  progress: () => ['@progress-*', ...TEXT.slice(0, 2)],
  icon: () => ['@global-muted-color', ...TEXT.slice(0, 3)],
  placeholder: () => [],
  table_builder: () => [...TEXT.slice(0, 6), '@global-border', 'D:@inverse-global-border'],
  table: () => [...TEXT.slice(0, 6), '@global-border', 'D:@inverse-global-border'],
  list: () => TEXT,
  accordion: () => [...TEXT, ...HEADING],
  switcher: () => ['@tab-*', ...TEXT],
  description_list: () => TEXT,
  divider: () => ['@global-border', 'D:@inverse-global-border'],
  html: () => TEXT,
  video: () => [],
};

export function settingsFor(node, S, dark) {
  const spec = (MAP[node.type] || (() => TEXT))({ ...(S.schema?.[node.type]?.defaults || {}), ...(node.props || {}) });
  const seen = new Set(),
    out = [];
  const where = new Map(); // setting → the Style section it lives in
  for (const sec of S.styleLayout || []) for (const sb of sec.subs) for (const n of sb.vars) if (!where.has(n)) where.set(n, sec.section);
  const take = (g, v) => {
    if (!seen.has(v[0])) {
      seen.add(v[0]);
      out.push({ group: where.get(v[0]) || g.group, name: v[0], label: v[1] });
    }
  };
  for (const raw of spec) {
    let sp = raw;
    if (sp.startsWith('L:')) {
      if (dark) continue;
      sp = sp.slice(2);
    }
    if (sp.startsWith('D:')) {
      if (!dark) continue;
      sp = sp.slice(2);
    }
    const pre = sp.endsWith('*') ? sp.slice(0, -1) : null;
    for (const g of S.themeGroups) for (const v of g.vars) if (pre != null ? v[0].startsWith(pre) : v[0] === sp) take(g, v);
  }
  return out;
}
