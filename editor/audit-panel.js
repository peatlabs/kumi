// The floating audit panel: Preflight, the accessibility scan and the speed test in one window that stays open
// while you work. After each save it checks again, and what you have fixed drops off the list.
import { fetchPreflight, summaryText } from '/editor/preflight-panel.js';
import { openA11y } from '/editor/a11y-panel.js';
import { plainFor } from '/editor/a11y-plain.js';
import { settingsTarget, withGoLink } from '/editor/settings-links.js';

const DOT = { ok: '✓', warn: '!', bad: '✕' };
const ORDER = 'bad warn ok';
const IMPACT_ORDER = ['critical', 'serious', 'moderate', 'minor'];
const WHAT = { critical: 'Critical', serious: 'Serious', moderate: 'Moderate', minor: 'Minor' };
const ms = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`);
const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
const POS = 'kumi.auditPanel';

export function mountAudit({ api, h, toast, getState, goto, onFix, onAccept, live = () => true }) {
  const st = {
    tab: 'pre',
    pf: null,
    pfBusy: false,
    a11y: null,
    a11yBusy: null,
    speed: null,
    speedBusy: null,
    speedUnavailable: false,
    live: null, // the last Live Site Audit result
    liveBusy: null,
    liveSpeed: true,
    liveMsg: '', // a note under the buttons (needs an address, stopped…)
    ip: '',
    open: new Set(),
    at: null,
    fixed: [], // what you just fixed: shown for a few seconds
    timer: null,
  };
  const el = document.createElement('div');
  el.id = 'auditPanel';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Audit');
  el.hidden = true;
  document.body.appendChild(el);
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(POS) || '{}');
  } catch {
    saved = {};
  }
  const place = () => {
    const w = Math.min(420, innerWidth - 24);
    const side = document.querySelector('#panel')?.offsetWidth || 340;
    const x = saved.x ?? Math.max(12, innerWidth - side - w - 24);
    const y = saved.y ?? 62;
    el.style.width = `${w}px`;
    el.style.left = `${Math.min(Math.max(0, x), Math.max(0, innerWidth - 120))}px`;
    el.style.top = `${Math.min(Math.max(0, y), Math.max(0, innerHeight - 60))}px`;
    el.classList.toggle('min', !!saved.min);
  };
  const keep = () => localStorage.setItem(POS, JSON.stringify(saved));

  const counts = (items) => ({
    bad: items.filter((i) => i.level === 'bad').length,
    warn: items.filter((i) => i.level === 'warn').length,
  });
  const pfItems = () => (st.pf ? st.pf.groups.flatMap((g) => g.items) : []);

  // ── drawing ──
  const fixes = [];
  const reg = (fix) => {
    fixes.push(fix);
    return fixes.length - 1;
  };
  // The button beside a finding. A finding that names a Site settings section goes to that section itself.
  const fixBtn = (it) => {
    const tab = settingsTarget(it.detail);
    const fix = tab && (!it.fix || it.fix.type === 'sitesettings') ? { type: 'settings', tab } : it.fix;
    if (!fix) return '';
    return `<button class="btn small" data-fix="${reg(fix)}">${fix.type === 'page' ? 'Open page' : fix.type === 'settings' || fix.type === 'sitesettings' ? 'Go there now' : 'Fix'}</button>`;
  };
  function itemHtml(it) {
    const words = (it.words || []).map((w) => `<button class="btn small" data-ign="${h(w)}">Accept “${h(w)}”</button>`).join('');
    const mute = it.mute
      ? `<label class="pf-mute"><input type="checkbox" data-mute="${h(it.mute)}" ${it.muted ? 'checked' : ''}> Don’t remind me again</label>`
      : '';
    return `<div class="pf-item ${it.level}"><span class="pf-dot">${DOT[it.level]}</span><div class="pf-t"><b>${h(it.title)}</b>${it.detail ? `<div class="hint">${withGoLink(it.detail, h)}</div>` : ''}${words ? `<div class="pf-words">${words}</div>` : ''}${mute}</div>${fixBtn(it)}</div>`;
  }
  function preTab() {
    if (!st.pf) return `<p class="hint">${st.pfBusy ? 'Checking…' : 'Not checked yet.'}</p>`;
    return groupsHtml(st.pf.groups);
  }
  function groupsHtml(groups) {
    return groups
      .map((g) => {
        const todo = g.items.filter((i) => i.level !== 'ok').sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level));
        const ok = g.items.filter((i) => i.level === 'ok');
        return `<section class="aup-g"><h5>${h(g.title)}</h5>${todo.map(itemHtml).join('')}${
          ok.length
            ? `<details class="aup-ok"><summary>${ok.length} ${todo.length ? 'other check' : 'check'}${ok.length > 1 ? 's' : ''} passed</summary>${ok.map(itemHtml).join('')}</details>`
            : ''
        }</section>`;
      })
      .join('');
  }
  function a11yTab() {
    const S = getState();
    const bar = `<p class="aup-btns"><button class="btn small" data-a="a11yone" ${st.a11yBusy || S.kind !== 'page' ? 'disabled' : ''}>Scan this page</button><button class="btn small" data-a="a11yall" ${st.a11yBusy ? 'disabled' : ''}>Scan all pages</button><button class="btn small" data-a="a11yfull">Open the full scan</button></p>`;
    if (st.a11yBusy)
      return `${bar}<p>Scanning ${h(st.a11yBusy.current || '')} (${Math.min(st.a11yBusy.done + 1, st.a11yBusy.total)} of ${st.a11yBusy.total})…</p><progress max="${st.a11yBusy.total}" value="${st.a11yBusy.done}" style="width:100%"></progress>`;
    if (!st.a11y)
      return `${bar}<p class="hint">Not scanned yet. This checks your pages the way a screen reader and keyboard user would meet them.</p>`;
    const list = [...st.a11y].sort((x, y) => IMPACT_ORDER.indexOf(x.impact) - IMPACT_ORDER.indexOf(y.impact));
    st.a11yList = list;
    if (!list.length)
      return `${bar}<p>No problems found. The automatic checks passed. They catch many, not all, accessibility problems, so keep testing by hand too.</p>`;
    return `${bar}<div class="au-chips">${IMPACT_ORDER.map((k) => `<span class="a11y-badge ${k}${list.some((r) => r.impact === k) ? '' : ' zero'}">${WHAT[k]} ${list.filter((r) => r.impact === k).length}</span>`).join('')}</div>${list
      .slice(0, 40)
      .map((r, i) => {
        const lv = r.impact === 'minor' || r.impact === 'moderate' ? 'warn' : 'bad';
        return `<div class="pf-item ${lv}"><span class="pf-dot">${DOT[lv]}</span><div class="pf-t"><b>${h(r.help)}</b><div class="hint">${h(r.pageTitle)}${r.where ? ` · ${h(r.where)}` : ''}${r.count > 1 ? ` · ${r.count} elements` : ''}</div>${(() => {
          const pl = plainFor(r.rule);
          return pl
            ? `<div class="hint">${h(pl.what)}</div><div class="hint"><b>What to do:</b> ${h(pl.fix)}</div>`
            : r.fix
              ? `<div class="hint">${h(r.fix.slice(0, 220))}</div>`
              : '';
        })()}</div>${r.id || r.shared ? `<button class="btn small" data-show="${i}">Show</button>` : ''}</div>`;
      })
      .join('')}${list.length > 40 ? `<p class="hint">${list.length - 40} more in the full scan.</p>` : ''}`;
  }
  function speedTab() {
    const btn = `<p class="aup-btns"><button class="btn small" data-a="speed" ${st.speedBusy || st.speedUnavailable ? 'disabled' : ''}>${st.speed ? 'Measure again' : 'Measure speed'}</button></p>`;
    if (st.speedUnavailable)
      return `${btn}<p>Speed is measured with the browser built into the Kumi desktop app, so it can’t run here. Open this site in the desktop app to measure it.</p>`;
    if (st.speedBusy)
      return `${btn}<p>${st.speedBusy.total ? `Measuring <b>${h(st.speedBusy.current || '')}</b> (${Math.min(st.speedBusy.done + 1, st.speedBusy.total)} of ${st.speedBusy.total})…` : 'Building the site…'}</p><progress max="${st.speedBusy.total || 1}" value="${st.speedBusy.done}" style="width:100%"></progress>`;
    if (!st.speed)
      return `${btn}<p class="hint">Builds the site, then loads each page in a hidden window the way a mid-range phone on a slow connection would. A few seconds per page. It doesn’t re-run on its own.</p>`;
    if (st.speed.error) return `${btn}<p class="err">${h(st.speed.error)}</p>`;
    return `${btn}<table class="au-table"><thead><tr><th>Page</th><th>Score</th><th>Paint</th><th>Largest</th><th>Shift</th><th>Size</th></tr></thead><tbody>${st.speed.results
      .map((r, i) =>
        r.error
          ? `<tr><td>${h(r.title)}</td><td colspan="5" class="err">${h(r.error)}</td></tr>`
          : `<tr class="au-row" data-sp="${i}"><td>${h(r.title)}</td><td><span class="au-score ${r.grade}">${r.score}</span></td><td>${ms(r.metrics.fcp)}</td><td>${ms(r.metrics.lcp)}</td><td>${r.metrics.cls.toFixed(2)}</td><td>${mb(r.bytes)}</td></tr>${
              st.open.has(i)
                ? `<tr class="au-more"><td colspan="6">${r.suggestions
                    .map(
                      (s) =>
                        `<div class="pf-item ${s.level}"><span class="pf-dot">${DOT[s.level]}</span><div class="pf-t"><b>${h(s.title)}</b><div class="hint">${withGoLink(s.detail, h)}</div></div>${fixBtn(s)}</div>`,
                    )
                    .join('')}</td></tr>`
                : ''
            }`,
      )
      .join(
        '',
      )}</tbody></table><p class="hint">Click a page for suggestions. Kumi’s own estimate from this computer, with a slowed connection and processor. Close to PageSpeed Insights, not identical.</p>`;
  }

  function liveTab() {
    const run = `<p class="aup-btns">${
      st.liveBusy
        ? '<button class="btn small" data-a="livestop">Stop</button>'
        : `<button class="btn small primary" data-a="live">${st.live ? 'Run again' : 'Run the live audit'}</button><label class="chk" style="margin:0"><input type="checkbox" data-a="livespeed" ${st.liveSpeed ? 'checked' : ''}> Also measure speed <span class="hint">(desktop app)</span></label>`
    }</p>`;
    if (st.liveBusy) {
      const b = st.liveBusy;
      return `${run}<p>${h(b.step || 'Working')}${b.total ? ` (${Math.min(b.done + 1, b.total)} of ${b.total})` : '…'}</p><progress max="${b.total || 1}" value="${b.done || 0}" style="width:100%"></progress><p class="hint">It asks your server for one thing at a time, so it won't look like an attack.</p>`;
    }
    const intro = `<p class="hint">Checks the published site at its own address: redirects, certificate, compression and cache settings, security headers, whether the files on the server match your build, any CDN in front, and whether sensitive files are reachable. It only ever contacts your own site.</p>`;
    const msg = st.liveMsg ? `<p class="err">${withGoLink(st.liveMsg, h)}</p>` : '';
    if (!st.live) return `${run}${msg}${intro}`;
    const r = st.live;
    let blocked = '';
    if (r.blocked) {
      blocked = `<div class="pf-note bad"><div><b>Your server turned the audit away</b> (${h(String(r.blocked.status))}, ${h(r.blocked.by)}).<br>A firewall or rate limit may be blocking this computer. Kumi sent ${r.requests} request${r.requests === 1 ? '' : 's'}, one at a time, as “Kumi site audit”. Allow your own IP address in the firewall, or try again later. No problems below should be trusted as final.<br>${st.ip ? `Your public IP address looks like <b>${h(st.ip)}</b>.` : '<button class="btn small" data-a="myip">Find my IP address</button> <span class="hint">asks api.ipify.org, an outside service, only when you click</span>'}</div></div>`;
    }
    return `${run}${msg}${blocked}<p class="hint">${h(r.host)} · ${r.requests} requests</p>${groupsHtml(r.groups)}`;
  }

  function draw() {
    fixes.length = 0;
    const prevScroll = el.querySelector('.aup-body')?.scrollTop || 0;
    const c = st.pf ? counts(pfItems()) : null;
    const badge = (n, cls) => (n ? `<span class="aup-n ${cls}">${n}</span>` : '');
    const tabs = [
      ['pre', 'Preflight', c ? badge(c.bad, 'bad') + badge(c.warn, 'warn') : ''],
      ['a11y', 'Accessibility', st.a11y ? badge(st.a11y.length, 'warn') : ''],
      ['speed', 'Speed', st.speed?.results ? `<span class="au-score ${st.speed.grade} mini">${st.speed.average}</span>` : ''],
      ['live', 'Live site', st.live ? badge(st.live.counts.bad, 'bad') + badge(st.live.counts.warn, 'warn') : ''],
    ];
    const busy = st.pfBusy || st.a11yBusy || st.speedBusy || st.liveBusy;
    const when = st.at ? `Checked ${st.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
    const summary =
      st.tab === 'pre' && st.pf
        ? summaryText(st.pf.counts)
        : st.tab === 'live' && st.live && !st.live.blocked
          ? summaryText(st.live.counts)
          : '';
    el.innerHTML = `<header class="aup-h"><b>Audit</b>${busy ? '<span class="aup-spin" role="status" aria-label="Checking"></span>' : ''}<span class="grow"></span><button class="btn small ghost" data-a="min" aria-label="${saved.min ? 'Expand' : 'Collapse'}" title="${saved.min ? 'Expand' : 'Collapse'}">${saved.min ? '▢' : '–'}</button><button class="btn small ghost" data-a="close" aria-label="Close" title="Close">✕</button></header>
      <nav class="aup-tabs">${tabs.map(([k, l, b]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}${b}</button>`).join('')}</nav>
      ${st.fixed.length ? `<div class="aup-fixed" role="status">${st.fixed.map((t) => `<div>✓ Fixed: ${h(t)}</div>`).join('')}</div>` : ''}
      <div class="aup-body">${st.tab === 'pre' ? preTab() : st.tab === 'a11y' ? a11yTab() : st.tab === 'live' ? liveTab() : speedTab()}</div>
      <footer class="aup-f"><span class="hint">${h(summary ? `${summary}${when ? ` · ${when}` : ''}` : when)}</span><span class="grow"></span><button class="btn small" data-a="recheck" ${busy ? 'disabled' : ''}>Check again</button></footer>`;
    const body = el.querySelector('.aup-body');
    if (body) body.scrollTop = prevScroll;
  }

  // ── runners ──
  const note = (titles) => {
    if (!titles.length) return;
    st.fixed = [...titles.slice(0, 4), ...(titles.length > 4 ? [`${titles.length - 4} more`] : [])];
    clearTimeout(st.fixedTimer);
    st.fixedTimer = setTimeout(() => {
      st.fixed = [];
      draw();
    }, 7000);
  };
  async function runPreflight(quiet = false) {
    if (st.pfBusy) return;
    const before = pfItems().filter((i) => i.level !== 'ok');
    st.pfBusy = true;
    draw();
    try {
      st.pf = await fetchPreflight(api);
      st.at = new Date();
      if (before.length) {
        const now = new Map(
          pfItems()
            .filter((i) => i.level !== 'ok')
            .map((i) => [i.id, i.level]),
        );
        // fixed = gone, or no longer a "fix first" item. A reminder you switched off doesn't count.
        const off = new Set(
          pfItems()
            .filter((x) => x.muted)
            .map((x) => x.id),
        );
        note(
          before
            .filter((x) => !off.has(x.id))
            .filter((i) => !now.has(i.id) || (i.level === 'bad' && now.get(i.id) !== 'bad'))
            .map((i) => i.title),
        );
      }
    } catch (e) {
      if (!quiet) toast(e.message, true);
    }
    st.pfBusy = false;
    draw();
  }
  async function runA11y(onlyHere = false, quiet = false) {
    if (st.a11yBusy) return;
    const S = getState();
    const slug = onlyHere && S.kind === 'page' ? S.slug : '';
    const before = st.a11y || [];
    st.a11yBusy = { done: 0, total: slug ? 1 : S.pages.length, current: '' };
    draw();
    await new Promise((res) => {
      openA11y({
        api,
        h,
        getState,
        goto,
        headless: true,
        onlySlug: slug,
        onProgress: (p) => {
          st.a11yBusy = p.done >= p.total ? null : p;
          if (!quiet) draw();
        },
        onDone: (list) => {
          // a one-page re-scan replaces that page's results (and the header and footer, which every page carries)
          st.a11y = slug ? [...(st.a11y || []).filter((r) => r.kind === 'page' && r.slug !== slug), ...list] : list;
          st.at = new Date();
          const now = new Set(st.a11y.map((r) => r.sig));
          note(before.filter((r) => !now.has(r.sig)).map((r) => r.help));
          res();
        },
      }).catch((e) => {
        if (!quiet) toast(e.message, true);
        res();
      });
    });
    st.a11yBusy = null;
    draw();
  }
  async function runSpeed() {
    st.speedBusy = { done: 0, total: 0, current: '' };
    st.speed = null;
    draw();
    try {
      const start = await api('/api/audit/speed', { method: 'POST', body: '{}' });
      if (start.unavailable) {
        st.speedUnavailable = true;
        st.speedBusy = null;
        return draw();
      }
      for (;;) {
        await new Promise((r) => setTimeout(r, 1200));
        const s = await api('/api/audit/speed');
        st.speedBusy = s.running ? s.progress : null;
        if (!s.running && s.done) {
          st.speed = s.error ? { error: s.error } : s.result;
          st.at = new Date();
          break;
        }
        draw();
      }
    } catch (e) {
      st.speed = { error: e.message };
    }
    st.speedBusy = null;
    draw();
  }

  async function runLive() {
    st.liveMsg = '';
    st.ip = '';
    const before = (st.live?.groups || []).flatMap((g) => g.items).filter((i) => i.level !== 'ok');
    st.liveBusy = { step: 'Starting', done: 0, total: 0 };
    draw();
    try {
      const start = await api('/api/audit/live', { method: 'POST', body: JSON.stringify({ speed: st.liveSpeed }) });
      if (start.needsAddress) {
        st.liveBusy = null;
        st.liveMsg = 'Set your site’s public address first (Site settings → Pages and addresses → Site address), then run this again.';
        return draw();
      }
      for (;;) {
        await new Promise((r) => setTimeout(r, 1000));
        const s = await api('/api/audit/live');
        if (s.running) {
          st.liveBusy = s.progress;
          draw();
          continue;
        }
        if (s.done) {
          if (s.error) st.liveMsg = s.error;
          else {
            st.live = s.result;
            st.at = new Date();
            const now = new Map(
              s.result.groups
                .flatMap((g) => g.items)
                .filter((i) => i.level !== 'ok')
                .map((i) => [i.id, i.level]),
            );
            note(before.filter((i) => !now.has(i.id) || (i.level === 'bad' && now.get(i.id) !== 'bad')).map((i) => i.title));
          }
          break;
        }
      }
    } catch (e) {
      st.liveMsg = e.message;
    }
    st.liveBusy = null;
    draw();
  }

  const hide = () => {
    el.hidden = true;
    clearTimeout(st.timer);
  };

  // ── events ──
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a],[data-tab],[data-fix],[data-show],[data-sp],[data-ign]');
    if (!b) return;
    const d = b.dataset;
    if (d.a === 'livespeed') {
      st.liveSpeed = b.checked;
      return;
    }
    if (d.tab) {
      st.tab = d.tab;
      draw();
      if (d.tab === 'pre' && !st.pf) runPreflight();
    } else if (d.a === 'close') hide();
    else if (d.a === 'min') {
      saved.min = !saved.min;
      keep();
      el.classList.toggle('min', saved.min);
      draw();
    } else if (d.a === 'recheck') {
      if (st.tab === 'pre') runPreflight();
      else if (st.tab === 'a11y') runA11y(false);
      else if (st.tab === 'live') runLive();
      else runSpeed();
    } else if (d.a === 'a11yone') runA11y(true);
    else if (d.a === 'a11yall') runA11y(false);
    else if (d.a === 'a11yfull') openA11y({ api, h, getState, goto });
    else if (d.a === 'speed') runSpeed();
    else if (d.a === 'live') runLive();
    else if (d.a === 'livestop') api('/api/audit/live/stop', { method: 'POST', body: '{}' }).catch(() => {});
    else if (d.a === 'myip') {
      const r = await api('/api/audit/myip', { method: 'POST', body: '{}' }).catch((err) => ({ error: err.message }));
      st.ip = r.ip || '';
      if (!r.ip) toast(r.error || 'Couldn’t look up the address.', true);
      draw();
    } else if (d.fix != null) onFix(fixes[+d.fix]);
    else if (d.show != null) {
      const r = st.a11yList[+d.show];
      goto(r.slug, r.kind, r.id);
    } else if (d.sp != null) {
      const i = +d.sp;
      if (st.open.has(i)) st.open.delete(i);
      else st.open.add(i);
      draw();
    } else if (d.ign) {
      await onAccept([d.ign]);
      runPreflight(true);
    }
  });
  el.addEventListener('change', async (e) => {
    const key = e.target.dataset?.mute;
    if (!key) return;
    await api('/api/preflight/mute', { method: 'PUT', body: JSON.stringify({ key, muted: e.target.checked }) });
    runPreflight(true);
  });
  // drag by the title bar
  el.addEventListener('pointerdown', (e) => {
    const bar = e.target.closest('.aup-h');
    if (!bar || e.target.closest('button')) return;
    const r = el.getBoundingClientRect(),
      dx = e.clientX - r.left,
      dy = e.clientY - r.top;
    bar.setPointerCapture(e.pointerId);
    const move = (ev) => {
      saved.x = Math.min(Math.max(0, ev.clientX - dx), innerWidth - 120);
      saved.y = Math.min(Math.max(0, ev.clientY - dy), innerHeight - 50);
      el.style.left = `${saved.x}px`;
      el.style.top = `${saved.y}px`;
    };
    const up = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', up);
      keep();
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up);
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });

  return {
    // Open on a tab, and run it if it hasn't been run yet (or if asked to)
    open(tab = st.tab, { run = false } = {}) {
      st.tab = tab;
      el.hidden = false;
      place();
      draw();
      if (tab === 'pre' && (run || !st.pf)) runPreflight();
      if (tab === 'a11y' && (run || !st.a11y)) runA11y(false);
      if (tab === 'speed' && run) runSpeed();
    },
    close: hide,
    // Called after a save: check again shortly, in the background
    touch() {
      if (el.hidden || !live()) return;
      clearTimeout(st.timer);
      st.timer = setTimeout(() => {
        runPreflight(true);
        if (st.a11y) runA11y(true, true);
      }, 1500);
    },
  };
}
