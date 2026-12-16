// A small text prompt. The desktop app has no window.prompt(), so every "type a name" question uses this.
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export function askText(title, label = '', value = '', { ok = 'OK' } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'ask-wrap';
    wrap.innerHTML = `<form class="ask" role="dialog" aria-modal="true" aria-label="${esc(title)}"><b>${esc(title)}</b><label>${esc(label)}<input value="${esc(value)}" autocomplete="off" spellcheck="false"></label><div class="ask-row"><button type="button" class="btn" data-a="cancel">Cancel</button><button type="submit" class="btn primary">${esc(ok)}</button></div></form>`;
    document.body.appendChild(wrap);
    const input = wrap.querySelector('input');
    const done = (v) => {
      wrap.remove();
      resolve(v);
    };
    wrap.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      done(input.value);
    });
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap || e.target.closest('[data-a=cancel]')) done(null);
    });
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done(null);
      }
    });
    input.focus();
    input.select();
  });
}
