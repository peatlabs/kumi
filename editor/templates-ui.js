// Template picker cards with a little wireframe of each page (used by "New site" and "New page").
const BG = { primary: 'var(--accent, #1e87f0)', secondary: '#2b2f38', muted: '#e9edf2', default: '#fff', '': '#fff' };
const PAD = { remove: 6, xsmall: 10, small: 14, '': 22, large: 28, xlarge: 40 };

export function wire(layout = [], accent) {
  const secs = (layout || []).slice(0, 7).map((s) => {
    const st = s.props?.style ?? '';
    const bg = st === 'primary' && accent ? accent : BG[st] || '#fff';
    const dark = st === 'primary' || st === 'secondary';
    const row = (s.children || []).find((r) => r.type === 'row');
    const nc = Math.min(4, Math.max(1, (row?.children || []).length));
    const hgt = (PAD[s.props?.padding ?? ''] ?? 22) * 0.6 + 12;
    const bars = Array.from({ length: nc }, () => `<i style="background:${dark ? 'rgba(255,255,255,.55)' : '#c9d1dc'}"></i>`).join('');
    return `<div class="wf-sec" style="background:${bg};height:${hgt}px">${bars}</div>`;
  });
  return `<div class="wf">${secs.join('') || '<div class="wf-sec" style="height:40px"></div>'}</div>`;
}

// The picture of a template (taken by `npm run thumbs`), or the little wireframe until there is one.
const pic = (t, layout, accent) =>
  t.thumb ? `<img class="thumb-shot tall" src="${t.thumb}" alt="" loading="lazy">` : wire(layout, accent);

// data-* the filter bar reads: page type, style tags and the words to search.
export const filterAttrs = (t, h) =>
  `data-tab="${h(t.tab || '')}" data-type="${h(t.type || '')}" data-tags="${h((t.tags || []).join('|'))}" data-text="${h(`${t.name} ${t.description || ''} ${t.type || ''} ${(t.tags || []).join(' ')}`.toLowerCase())}"`;

const chips = (title, key, values, cls = '') =>
  values.length > 1
    ? `<div class="tchips ${cls}" data-key="${key}"><span>${title}</span><button type="button" class="on" data-v="">All</button>${values.map(([v, n]) => `<button type="button" data-v="${v.replace(/"/g, '&quot;')}">${v} <small>${n}</small></button>`).join('')}</div>`
    : '';
const count = (arr) => {
  const m = new Map();
  for (const v of arr) m.set(v, (m.get(v) || 0) + 1);
  return [...m];
};

// Search box and chips above a grid of templates. Pages get "Page type" and "Style"; sites get "Style".
export function filterBar(list) {
  const types = count(list.map((t) => t.type).filter(Boolean)).sort((a, b) => a[0].localeCompare(b[0]));
  const tags = count(list.flatMap((t) => t.tags || [])).sort((a, b) => a[0].localeCompare(b[0]));
  // templates installed from a pack can name their own tab; Kumi's own then sit on "Built in"
  const tabs = count(list.map((t) => t.tab || (list.some((x) => x.tab) ? 'Built in' : '')).filter(Boolean));
  if (list.length < 4 && tabs.length < 2) return '';
  return `<div class="tfilter">${chips('', 'tab', tabs, 'ttabs')}${list.length > 8 ? '<input type="search" class="tq" placeholder="Search templates" aria-label="Search templates">' : ''}${chips('Page type', 'type', types)}${chips('Style', 'tag', tags)}<div class="tnone" hidden>Nothing matches. Try another chip or clear the search.</div></div>`;
}

// Hide the cards that do not match the chips or the search (hiding, so a chosen card stays chosen).
export function bindFilters(root) {
  for (const bar of root.querySelectorAll('.tfilter:not([data-bound])')) {
    bar.dataset.bound = '1';
    const grid = bar.nextElementSibling;
    const state = { tab: '', type: '', tag: '', q: '' };
    const apply = () => {
      let shown = 0;
      for (const c of grid.querySelectorAll('.tcard')) {
        if (c.dataset.blank !== undefined) {
          c.hidden = !!(state.tab || state.type || state.tag || state.q);
          continue;
        }
        const tags = (c.dataset.tags || '').split('|').filter(Boolean);
        const ok =
          (!state.tab || (c.dataset.tab || 'Built in') === state.tab) &&
          (!state.type || c.dataset.type === state.type) &&
          (!state.tag || tags.includes(state.tag) || !tags.length) &&
          (!state.q || (c.dataset.text || '').includes(state.q));
        c.hidden = !ok;
        if (ok) shown++;
      }
      bar.querySelector('.tnone').hidden = shown > 0;
    };
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('.tchips button');
      if (!b) return;
      const row = b.closest('.tchips');
      state[row.dataset.key] = b.dataset.v;
      row.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      apply();
    });
    const q = bar.querySelector('.tq');
    q?.addEventListener('input', (e) => {
      state.q = e.target.value.trim().toLowerCase();
      apply();
    });
    q?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') e.preventDefault(); // Enter must not create the page or site
    });
  }
}

export function cardsHtml(list, selected, h, { blank = false } = {}) {
  const card = (t) =>
    `<label class="tcard ${selected === t.id ? 'on' : ''}" ${filterAttrs(t, h)}><input type="radio" name="tpl" value="${h(t.id)}" ${selected === t.id ? 'checked' : ''}>${pic(t, t.layout || t.home, t.accent)}<b>${h(t.name)}</b><small>${h(t.description || '')}</small></label>`;
  const blankCard = `<label class="tcard ${selected === '' ? 'on' : ''}" data-blank><input type="radio" name="tpl" value="" ${selected === '' ? 'checked' : ''}>${wire([], '')}<b>Blank</b><small>Start from nothing.</small></label>`;
  return `${filterBar(list)}<div class="tgrid">${blank ? blankCard : ''}${list.map(card).join('')}</div>`;
}

// Saved page layouts from the Library: a picture when one was taken, otherwise the little wireframe.
export function savedCardsHtml(list, selected, h) {
  if (!list.length)
    return '<div class="empty">No saved layouts yet. Open the Library, choose My Layouts, and press “Save this page” to add one.</div>';
  return `<div class="tgrid">${list
    .map((x) => {
      const id = `saved:${x.id}`;
      const pic = x.thumb ? `<img class="thumb-shot" src="${h(x.thumb)}" alt="">` : wire(x.layout);
      return `<label class="tcard ${selected === id ? 'on' : ''}"><input type="radio" name="tpl" value="${h(id)}" ${selected === id ? 'checked' : ''}>${pic}<b>${h(x.name)}</b><small>${h(x.modified ? new Date(x.modified).toLocaleDateString() : '')}</small></label>`;
    })
    .join('')}</div>`;
}
