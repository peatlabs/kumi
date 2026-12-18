// Share card previews in Site settings (the three layouts and another page's card), and the card shown in a page's share preview.
// The pictures come from the same code that draws them at build time (POST /api/sharecard), so what you see is what is built.

let timer = 0;
let seq = 0;

// Draw the layout tiles and the large preview from the settings in the open window. `s` is the window's working copy.
export function wireShareCard(body, s, api) {
  const imgs = () => [...body.querySelectorAll('[data-cardimg]')];
  if (!imgs().length) return;
  const draw = async () => {
    if (!s.shareCardOn && !body.querySelector('[data-cardimg]')?.src) return; // nothing to show while it has never been on
    const mine = ++seq;
    try {
      const r = await api('/api/sharecard', {
        method: 'POST',
        body: JSON.stringify({ settings: s, layouts: ['left', 'center', 'band'], page: 'home' }),
      });
      const r2 = await api('/api/sharecard', {
        method: 'POST',
        body: JSON.stringify({ settings: s, layouts: [s.shareCardLayout || 'left'], page: 'inner' }),
      });
      if (mine !== seq || !body.isConnected) return;
      for (const i of imgs()) i.src = r.cards[i.dataset.cardimg] || '';
      const pv = body.querySelector('#cardPv');
      if (pv) pv.src = Object.values(r2.cards)[0] || '';
    } catch {
      /* the previews are only a convenience */
    }
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(draw, 350);
  };
  draw();
  if (body._cardHandler) {
    body.removeEventListener('input', body._cardHandler);
    body.removeEventListener('change', body._cardHandler);
    body.removeEventListener('click', body._cardClick);
  }
  body._cardHandler = (e) => {
    const t = e.target;
    if (t.dataset?.s?.startsWith('shareCard') || t.dataset?.cwell?.startsWith('shareCard') || t.dataset?.sc === 'shareCardOn') later();
  };
  body._cardClick = (e) => {
    const tile = e.target.closest('[data-cardlayout]');
    if (!tile) return;
    s.shareCardLayout = tile.dataset.cardlayout;
    body.querySelectorAll('[data-cardlayout]').forEach((b) => {
      const on = b === tile;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on);
    });
    later();
  };
  body.addEventListener('input', body._cardHandler);
  body.addEventListener('change', body._cardHandler);
  body.addEventListener('click', body._cardClick);
}

// A page's own card for its share preview: a picture, once drawn. `cache` remembers what was drawn.
const cache = new Map();
export function pageCardSrc(S, p, api, redraw) {
  const key = `${p.slug}|${p.title}|${p.shareTitle || ''}|${JSON.stringify([S.settings.shareCardLayout, S.settings.shareCardBg, S.settings.shareCardFg, S.settings.shareCardLogo, S.settings.shareCardTagline, S.settings.title, S.settings.logo])}`;
  if (cache.has(key)) return cache.get(key);
  cache.set(key, '');
  api('/api/sharecard', {
    method: 'POST',
    body: JSON.stringify({ pageSlug: p.slug, pageTitle: p.title, pageShareTitle: p.shareTitle || '' }),
  })
    .then((r) => {
      cache.set(key, Object.values(r.cards)[0] || '');
      redraw();
    })
    .catch(() => cache.delete(key));
  return '';
}
