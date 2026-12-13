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

export function cardsHtml(list, selected, h, { blank = false } = {}) {
  const card = (id, name, desc, layout, accent) =>
    `<label class="tcard ${selected === id ? 'on' : ''}"><input type="radio" name="tpl" value="${h(id)}" ${selected === id ? 'checked' : ''}>${wire(layout, accent)}<b>${h(name)}</b><small>${h(desc || '')}</small></label>`;
  return `<div class="tgrid">${blank ? card('', 'Blank', 'Start from nothing.', [], '') : ''}${list.map((t) => card(t.id, t.name, t.description, t.layout || t.home, t.accent)).join('')}</div>`;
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
