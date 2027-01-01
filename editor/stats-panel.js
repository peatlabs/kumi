// The Statistics screen (numbers from GoatCounter), the Stats button in the top bar, and the card in Site settings.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n) => Number(n || 0).toLocaleString('en-US');
const shortDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// A site that already counts with its own snippet (under Code) has its code filled in
const snippetCode = (s) =>
  /data-goatcounter=["']https:\/\/([a-z0-9-]+)\.goatcounter\.com/i.exec((s.snippets || []).map((x) => x.code).join('\n'))?.[1] || '';

export const statsSettingsHtml = (s, { card, field, opt, sw, h }) => `
  <h3 class="sh">Statistics</h3><p class="slead">See how many people visit your site and what they click, without cookies.</p>
  ${card({
    ic: 'search',
    title: 'GoatCounter',
    desc: 'A free counting service. You make your own account, and the numbers are kept by GoatCounter.',
    body:
      field(
        'Your GoatCounter site code',
        `<input data-s="statsCode" value="${h(s.statsCode || snippetCode(s))}" placeholder="mysite" autocomplete="off" spellcheck="false">`,
        'The first part of your address: <b>mysite</b>.goatcounter.com',
      ) +
      field(
        'API key',
        `<div class="st-key" data-statstate hidden></div><div class="row2"><input type="password" data-statkey placeholder="Paste the key here" autocomplete="off"><button type="button" class="btn small" data-statconnect>Connect</button><button type="button" class="btn small" data-statforget hidden>Remove key</button></div><div class="hint" data-statmsg aria-live="polite"></div>`,
        'In GoatCounter, choose your name at the top, then API. The key is kept in your computer’s password storage, never in the site.',
      ) +
      opt('Count button clicks', 'Each button is counted under its own words.', sw('statsClicks', s.statsClicks !== false)),
  })}
  <div class="snote">Save your settings, then publish the site to start counting. Say on your privacy page that you count visits with GoatCounter.</div>`;

let api, openDialog, codeNow;

export async function refreshStatsButton() {
  const b = document.querySelector('#openStats');
  if (!b) return;
  try {
    b.hidden = !(await api('/api/stats/status')).show;
  } catch {
    b.hidden = true;
  }
}

// Says plainly whether a key is saved for the code in the box, since the key itself is never shown again
export async function showKeyState(box) {
  const input = box.querySelector('[data-s="statsCode"]');
  // the same tidying the server does, so a pasted address isn't shown doubled
  const typed = input.value.trim();
  const code = typed
    .replace(/^https?:\/\//i, '')
    .replace(/\.goatcounter\.com.*$/i, '')
    .toLowerCase();
  const saved = !!code && (await api(`/api/stats/status?code=${encodeURIComponent(code)}`)).hasKey;
  if (input.value.trim() !== typed) return; // typed on while it was being looked up
  const state = box.querySelector('[data-statstate]');
  state.hidden = false;
  state.classList.toggle('on', saved);
  state.textContent = saved
    ? `✓ A key is saved for ${code}.goatcounter.com`
    : code
      ? `No key saved for ${code}.goatcounter.com yet`
      : 'No key saved yet';
  box.querySelector('[data-statkey]').placeholder = saved ? '•••••••••••• saved. Paste a new key to replace it' : 'Paste the key here';
  box.querySelector('[data-statconnect]').textContent = saved ? 'Replace key' : 'Connect';
  box.querySelector('[data-statforget]').hidden = !saved;
}

const bars = (rows, empty) => {
  if (!rows.length) return `<p class="st-none">${empty}</p>`;
  const max = Math.max(...rows.map((r) => r[1]));
  return rows
    .map(
      ([name, n]) =>
        `<div class="st-row"><i style="width:${Math.round((n / max) * 100)}%"></i><span title="${esc(name)}">${esc(name)}</span><b>${num(n)}</b></div>`,
    )
    .join('');
};

function chart(daily) {
  const W = 800,
    H = 160,
    max = Math.max(4, ...daily.map((d) => d[1]));
  const x = (i) => (daily.length < 2 ? 0 : (i / (daily.length - 1)) * W);
  const y = (v) => H - (v / max) * (H - 8);
  const line = daily.map((d, i) => `${x(i).toFixed(1)},${y(d[1]).toFixed(1)}`).join(' ');
  const marks = [0, Math.floor((daily.length - 1) / 2), daily.length - 1];
  const total = daily.reduce((t, d) => t + d[1], 0);
  return `<div class="st-plot"><div class="st-y"><span>${num(max)}</span><span>${num(Math.round(max / 2))}</span><span>0</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Visitors per day. ${num(total)} in all, highest ${num(Math.max(...daily.map((d) => d[1])))}.">
      <line x1="0" y1="${y(max)}" x2="${W}" y2="${y(max)}" class="st-grid"/><line x1="0" y1="${y(max / 2)}" x2="${W}" y2="${y(max / 2)}" class="st-grid"/><line x1="0" y1="${H}" x2="${W}" y2="${H}" class="st-grid"/>
      <polygon points="0,${H} ${line} ${W},${H}" class="st-area"/><polyline points="${line}" class="st-line"/>
      ${daily.map((d, i) => `<rect x="${(x(i) - W / daily.length / 2).toFixed(1)}" y="0" width="${(W / daily.length).toFixed(1)}" height="${H}" fill="transparent"><title>${shortDay(d[0])}: ${num(d[1])}</title></rect>`).join('')}
    </svg></div><div class="st-x">${marks.map((i) => `<span>${shortDay(daily[i][0])}</span>`).join('')}</div>`;
}

function screen(d) {
  const change = d.before ? Math.round(((d.visitors - d.before) / d.before) * 100) : null;
  const best = d.daily.reduce((a, b) => (b[1] > a[1] ? b : a), d.daily[0]);
  const tile = (k, v, sub = '', cls = '') =>
    `<div class="st-card"><div class="st-k">${k}</div><div class="st-v">${v}</div><div class="st-s ${cls}">${sub}&nbsp;</div></div>`;
  const panel = (title, body) => `<div class="st-card"><h4>${title}</h4>${body}</div>`;
  return `${d.visitors || d.clickTotal ? '' : '<div class="st-empty">No visits counted yet. Publish the site with statistics connected, then check back after someone visits it.</div>'}
    <div class="st-tiles">
      ${tile('Visitors', num(d.visitors), change == null ? '' : change ? `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)}% from the ${d.days} days before` : `About the same as the ${d.days} days before`, change > 0 ? 'up' : '')}
      ${tile('Button clicks', num(d.clickTotal))}
      ${tile('Busiest day', num(best[1]), best[1] ? shortDay(best[0]) : '')}
    </div>
    ${panel('Visitors per day', chart(d.daily))}
    <div class="st-cols">
      ${panel('Top pages', bars(d.pages, 'Nothing yet.'))}
      ${panel('Where visitors came from', bars(d.sources, 'Nothing yet.'))}
      ${panel('Button clicks', bars(d.clicks, 'No clicks counted yet.'))}
      ${panel('Countries', bars(d.countries, 'Nothing yet.'))}
      ${panel('Screen size', bars(d.sizes, 'Nothing yet.'))}
    </div>
    <p class="st-none">From <a href="https://${esc(codeNow)}.goatcounter.com" target="_blank" rel="noopener">${esc(codeNow)}.goatcounter.com</a>. Days are counted in UTC. Visits from your own computer’s preview are not counted.</p>`;
}

async function open(days = 30) {
  const m = openDialog('Statistics', '', { wide: true });
  m.querySelector('.dlg').classList.add('stdlg');
  const body = m.querySelector('.body');
  body.innerHTML = `<div class="st-range" role="group" aria-label="Time range">${[7, 30, 90].map((n) => `<button type="button" class="btn small" data-days="${n}">${n} days</button>`).join('')}</div><div class="st-main" aria-live="polite"></div>`;
  const main = body.querySelector('.st-main');
  let wanted = 0;
  const load = async (n) => {
    wanted = n;
    for (const b of body.querySelectorAll('[data-days]')) b.setAttribute('aria-pressed', String(+b.dataset.days === n));
    main.innerHTML = '<p class="st-none">Loading…</p>';
    try {
      const d = await api(`/api/stats?days=${n}`);
      if (wanted !== n) return;
      codeNow = d.code;
      main.innerHTML = screen(d);
    } catch (e) {
      if (wanted === n) main.innerHTML = `<div class="st-empty">${esc(e.message)}</div>`;
    }
  };
  body.querySelector('.st-range').onclick = (e) => {
    const b = e.target.closest('[data-days]');
    if (b) load(+b.dataset.days);
  };
  load(days);
}

export function initStats(opts) {
  ({ api, modal: openDialog } = opts);
  document.querySelector('#openStats').onclick = () => open();
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-statconnect], [data-statforget]');
    if (!b) return;
    const box = b.closest('.sin');
    const msg = box.querySelector('[data-statmsg]');
    const code = box.querySelector('[data-s="statsCode"]').value;
    const key = box.querySelector('[data-statkey]');
    msg.textContent = 'Checking…';
    try {
      if (b.hasAttribute('data-statforget')) {
        await api('/api/stats/key', { method: 'DELETE' });
        msg.textContent = 'The key was removed.';
      } else {
        await api('/api/stats/key', { method: 'POST', body: JSON.stringify({ code, key: key.value }) });
        key.value = '';
        // keeps the code with the site's settings, also when it was only filled in from a snippet
        box.querySelector('[data-s="statsCode"]').dispatchEvent(new Event('input', { bubbles: true }));
        msg.textContent = 'Connected. Choose Save settings to finish.';
      }
    } catch (err) {
      msg.textContent = err.message;
    }
    showKeyState(box).catch(() => {});
    refreshStatsButton();
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches('[data-s="statsCode"]')) showKeyState(e.target.closest('.sin')).catch(() => {});
  });
  document.addEventListener('kumi:published', refreshStatsButton);
  window.addEventListener('focus', refreshStatsButton);
  refreshStatsButton();
}
