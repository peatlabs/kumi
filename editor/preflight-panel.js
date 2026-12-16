// Preflight: a checklist of what to settle before the site goes live. It only reports; it never blocks Publish.
const DOT = { ok: '✓', warn: '!', bad: '✕' };
const LABEL = { bad: 'Fix first', warn: 'Worth a look', ok: 'Fine' };

export async function fetchPreflight(api) {
  return api('/api/preflight');
}

export function summaryText(c) {
  if (!c.bad && !c.warn) return 'All clear.';
  return [c.bad && `${c.bad} to fix`, c.warn && `${c.warn} worth a look`].filter(Boolean).join(', ');
}

export async function openPreflight({ api, h, toast, onFix, onAccept }) {
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  const close = () => ov.remove();
  const win = (inner) => {
    ov.innerHTML = `<div class="sites-win pf-win" role="dialog" aria-modal="true" aria-label="Preflight"><header><b>Preflight</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header><div class="sbody">${inner}</div></div>`;
  };
  ov.addEventListener('mousedown', (e) => {
    if (e.target === ov) close();
  });
  win('<p>Checking the site…</p>');

  let r;
  try {
    r = await fetchPreflight(api);
  } catch (e) {
    win(`<p class="err">${h(e.message)}</p>`);
    ov.addEventListener('click', (e) => {
      if (e.target.closest('[data-a="close"]')) close();
    });
    return;
  }

  const st = {
    net: 'google',
    i: Math.max(
      0,
      r.shares.findIndex((s) => s.slug === 'index'),
    ),
  };
  const img = (s) =>
    s.image
      ? `<img src="${/^https?:/.test(s.image) ? h(s.image) : '/' + h(s.image.replace(/^\//, ''))}" alt="">`
      : '<div class="pf-noimg">No image</div>';
  const clip = (t, n) => ((t || '').length > n ? t.slice(0, n - 1).trimEnd() + '…' : t || '');
  const preview = () => {
    const s = r.shares[st.i];
    if (!s) return '<p class="hint">No pages to preview.</p>';
    const host = r.host || 'yoursite.com',
      url = `https://${host}${s.slug === 'index' ? '' : '/' + s.slug}`;
    const card = {
      google: `<div class="pf-g"><div class="pf-gu">${h(host)}<span> › ${h(s.slug === 'index' ? 'home' : s.slug)}</span></div><div class="pf-gt">${h(clip(s.title || r.siteTitle, 60))}</div><div class="pf-gd">${h(clip(s.description, 160)) || '<i>No description. Google will pick some text from the page.</i>'}</div></div>`,
      facebook: `<div class="pf-fb">${img(s)}<div class="pf-fbt"><small>${h(host.toUpperCase())}</small><b>${h(clip(s.title, 70))}</b><span>${h(clip(s.description, 110))}</span></div></div>`,
      x: `<div class="pf-x">${img(s)}<div class="pf-xt"><b>${h(clip(s.title, 70))}</b><span>${h(clip(s.description, 120))}</span><small>${h(host)}</small></div></div>`,
      messages: `<div class="pf-m"><div class="pf-mb">${img(s)}<div class="pf-mt"><b>${h(clip(s.title, 60))}</b><small>${h(host)}</small></div></div><div class="pf-mu">${h(url)}</div></div>`,
    }[st.net];
    const note = s.hidden
      ? '<p class="hint">This page is hidden from search, so Google won\'t show it.</p>'
      : s.image && s.size && (s.size.w < 1200 || s.size.h < 630)
        ? `<p class="hint">The image is ${s.size.w} × ${s.size.h}. It may look soft or be cropped. Aim for 1200 × 630.</p>`
        : '';
    return `<div class="pf-stage"><button class="btn small" data-a="prev" aria-label="Previous page">‹</button><div class="pf-card">${card}</div><button class="btn small" data-a="next" aria-label="Next page">›</button></div>${note}`;
  };

  const render = () => {
    const c = r.counts,
      tips = r.manual.filter((m) => m.done).length;
    const groups = r.groups
      .map(
        (g) =>
          `<section class="pf-g-sec"><h4>${h(g.title)}</h4>${g.items.map((it, n) => `<div class="pf-item ${it.level}"><span class="pf-dot" title="${LABEL[it.level]}">${DOT[it.level]}</span><div class="pf-t"><b>${h(it.title)}</b>${it.detail ? `<div class="hint">${h(it.detail)}</div>` : ''}${it.words?.length ? `<div class="pf-words">${it.words.map((w) => `<button type="button" class="btn small" data-ign="${h(w)}" title="The spell check will accept this word from now on">Accept “${h(w)}”</button>`).join('')}</div>` : ''}</div>${it.fix ? `<button class="btn small" data-fix="${h(g.id)}:${n}">${it.fix.type === 'page' ? 'Show' : 'Fix'}</button>` : ''}</div>`).join('')}</section>`,
      )
      .join('');
    win(`<div class="pf-sum"><span class="pf-pill bad">${c.bad} to fix</span><span class="pf-pill warn">${c.warn} worth a look</span><span class="pf-pill ok">${c.ok} fine</span><span class="grow"></span><button class="btn small" data-a="again">Check again</button></div>
      <p class="hint">Preflight only advises. You can publish at any time.</p>
      <section class="pf-g-sec"><h4>How it will look when shared</h4>
        <div class="pf-tabs">${[
          ['google', 'Google'],
          ['facebook', 'Facebook'],
          ['x', 'X'],
          ['messages', 'Messages'],
        ]
          .map(([k, t]) => `<button class="btn small ${st.net === k ? 'primary' : ''}" data-net="${k}">${t}</button>`)
          .join(
            '',
          )}<span class="grow"></span><select id="pfpage" aria-label="Page">${r.shares.map((s, n) => `<option value="${n}" ${n === st.i ? 'selected' : ''}>${h(s.label)}</option>`).join('')}</select></div>
        <div id="pfprev">${preview()}</div></section>
      ${groups}
      <section class="pf-g-sec"><h4>Only you can check these (${tips} of ${r.manual.length})</h4>${r.manual.map((m) => `<label class="chk pf-man"><input type="checkbox" data-man="${h(m.id)}" ${m.done ? 'checked' : ''}><span><b>${h(m.title)}</b><span class="hint"> ${h(m.detail)}</span></span></label>`).join('')}</section>`);
  };
  render();

  const step = (d) => {
    st.i = (st.i + d + r.shares.length) % r.shares.length;
    ov.querySelector('#pfpage').value = st.i;
    ov.querySelector('#pfprev').innerHTML = preview();
  };
  ov.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.a === 'close') return close();
    if (t.dataset.a === 'prev') return step(-1);
    if (t.dataset.a === 'next') return step(1);
    if (t.dataset.a === 'again') {
      win('<p>Checking the site…</p>');
      try {
        r = await fetchPreflight(api);
        render();
      } catch (err) {
        win(`<p class="err">${h(err.message)}</p>`);
      }
      return;
    }
    if (t.dataset.ign) {
      try {
        await onAccept?.([t.dataset.ign]);
      } catch (err) {
        return toast(err.message, true);
      }
      return ov.querySelector('[data-a="again"]')?.click();
    }
    if (t.dataset.net) {
      st.net = t.dataset.net;
      return render();
    }
    if (t.dataset.fix) {
      const [gid, n] = t.dataset.fix.split(':');
      const fix = r.groups.find((g) => g.id === gid)?.items[Number(n)]?.fix;
      if (fix) {
        close();
        onFix(fix);
      }
    }
  });
  ov.addEventListener('change', async (e) => {
    if (e.target.id === 'pfpage') {
      st.i = Number(e.target.value);
      ov.querySelector('#pfprev').innerHTML = preview();
    }
    const id = e.target.dataset?.man;
    if (!id) return;
    const m = r.manual.find((x) => x.id === id);
    m.done = e.target.checked;
    try {
      await api('/api/preflight/manual', { method: 'PUT', body: JSON.stringify({ id, done: m.done }) });
    } catch (err) {
      toast(err.message, true);
    }
    ov.querySelector('.pf-g-sec:last-child h4').textContent =
      `Only you can check these (${r.manual.filter((x) => x.done).length} of ${r.manual.length})`;
  });
}
