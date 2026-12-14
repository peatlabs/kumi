// Audit mode: one place to see how the site stands before it goes out.
//   • Search, content, privacy and security: the Preflight checks
//   • Accessibility: the axe-core scan of every page
//   • Speed: each built page measured in a hidden window on a throttled "phone" connection (desktop app only)
// Each part runs on its own or all together; the results stay until the next run.
import { fetchPreflight } from '/editor/preflight-panel.js';
import { openA11y } from '/editor/a11y-panel.js';

const DOT = { ok: '✓', warn: '!', bad: '✕' };
const IMPACT_ORDER = ['critical', 'serious', 'moderate', 'minor'];
const WHAT = { critical: 'Critical', serious: 'Serious', moderate: 'Moderate', minor: 'Minor' };
const ms = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`);
const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

// Which Preflight groups belong to which tile
const AREAS = [
  { id: 'search', title: 'Search & sharing', groups: ['search', 'share'] },
  { id: 'content', title: 'Content & spelling', groups: ['content', 'spelling'] },
  { id: 'safe', title: 'Privacy & security', groups: ['privacy', 'security'] },
];

export function mountAudit(el, { api, h, toast, getState, goto, onFix, onAccept }) {
  const st = {
    pf: null,
    pfBusy: false,
    a11y: null,
    a11yBusy: null,
    speed: null,
    speedBusy: null,
    speedUnavailable: false,
    open: new Set(),
    at: null,
  };

  const counts = (items) => ({
    bad: items.filter((i) => i.level === 'bad').length,
    warn: items.filter((i) => i.level === 'warn').length,
    ok: items.filter((i) => i.level === 'ok').length,
  });
  const areaItems = (a) => (st.pf ? st.pf.groups.filter((g) => a.groups.includes(g.id)).flatMap((g) => g.items) : null);
  const speedSettings = () => (st.pf ? st.pf.groups.find((g) => g.id === 'speed')?.items || [] : []);

  const pill = (c) =>
    !c.bad && !c.warn
      ? '<span class="au-state ok">All clear</span>'
      : [
          c.bad && `<span class="au-state bad">${c.bad} to fix</span>`,
          c.warn && `<span class="au-state warn">${c.warn} worth a look</span>`,
        ]
          .filter(Boolean)
          .join('');

  const tile = (id, title, body, busy) =>
    `<a class="au-tile" href="#au-${id}" data-go="${id}"><b>${h(title)}</b>${busy ? `<span class="au-busy">${h(busy)}</span>` : body}</a>`;

  function tiles() {
    const t = AREAS.map((a) => {
      const it = areaItems(a);
      return tile(a.id, a.title, it ? pill(counts(it)) : '<span class="au-none">Not run yet</span>', st.pfBusy && 'Checking…');
    });
    let a11yBody = '<span class="au-none">Not run yet</span>';
    if (st.a11y) {
      const by = Object.fromEntries(IMPACT_ORDER.map((k) => [k, st.a11y.filter((r) => r.impact === k).length]));
      const serious = by.critical + by.serious;
      a11yBody = !st.a11y.length
        ? '<span class="au-state ok">No problems found</span>'
        : `<span class="au-state ${serious ? 'bad' : 'warn'}">${st.a11y.length} problem${st.a11y.length > 1 ? 's' : ''}</span>${serious ? `<small>${serious} serious or critical</small>` : ''}`;
    }
    t.push(tile('a11y', 'Accessibility', a11yBody, st.a11yBusy && `Scanning ${st.a11yBusy.done + 1} of ${st.a11yBusy.total}…`));
    let speedBody = '<span class="au-none">Not run yet</span>';
    if (st.speedUnavailable) speedBody = '<span class="au-none">Desktop app only</span>';
    else if (st.speed?.results)
      speedBody = `<span class="au-score ${st.speed.grade}">${st.speed.average}</span><small>average over ${st.speed.results.length} page${st.speed.results.length > 1 ? 's' : ''}</small>`;
    t.push(
      tile(
        'speed',
        'Speed',
        speedBody,
        st.speedBusy &&
          (st.speedBusy.total ? `Measuring ${Math.min(st.speedBusy.done + 1, st.speedBusy.total)} of ${st.speedBusy.total}…` : 'Building…'),
      ),
    );
    return t.join('');
  }

  const fixes = [];
  const reg = (it) => {
    fixes.push(it.fix);
    return `${fixes.length - 1}`;
  };

  function itemHtml(it) {
    const words = (it.words || []).map((w) => `<button class="btn small" data-ign="${h(w)}">Accept “${h(w)}”</button>`).join('');
    return `<div class="pf-item ${it.level}"><span class="pf-dot">${DOT[it.level]}</span><div class="pf-t"><b>${h(it.title)}</b>${it.detail ? `<div class="hint">${h(it.detail)}</div>` : ''}${words ? `<div class="pf-words">${words}</div>` : ''}</div>${it.fix ? `<button class="btn small" data-fix="${reg(it)}">${it.fix.type === 'page' ? 'Open page' : 'Fix'}</button>` : ''}</div>`;
  }

  function areaSection(a) {
    const groups = st.pf ? st.pf.groups.filter((g) => a.groups.includes(g.id)) : [];
    const body = !st.pf
      ? '<p class="hint">Not run yet.</p>'
      : groups
          .map(
            (g) =>
              `<h5>${h(g.title)}</h5>${[...g.items]
                .sort((x, y) => 'bad warn ok'.indexOf(x.level) - 'bad warn ok'.indexOf(y.level))
                .map(itemHtml)
                .join('')}`,
          )
          .join('');
    return `<section class="au-sec" id="au-${a.id}"><h3>${h(a.title)}</h3>${body}</section>`;
  }

  function a11ySection() {
    let body = '<p class="hint">Not run yet.</p>';
    if (st.a11y) {
      const list = [...st.a11y].sort((x, y) => IMPACT_ORDER.indexOf(x.impact) - IMPACT_ORDER.indexOf(y.impact));
      body = !list.length
        ? '<p>No problems found. The automatic checks passed on every page. These catch many, not all, accessibility problems, so keep testing by hand too.</p>'
        : `<div class="au-chips">${IMPACT_ORDER.map((k) => `<span class="a11y-badge ${k}${list.some((r) => r.impact === k) ? '' : ' zero'}">${WHAT[k]} ${list.filter((r) => r.impact === k).length}</span>`).join('')}</div>${list
            .slice(0, 25)
            .map(
              (r) =>
                `<div class="pf-item ${r.impact === 'minor' || r.impact === 'moderate' ? 'warn' : 'bad'}"><span class="pf-dot">${r.impact === 'minor' || r.impact === 'moderate' ? '!' : '✕'}</span><div class="pf-t"><b>${h(r.help)}</b><div class="hint">${h(r.pageTitle)}${r.where ? ` · ${h(r.where)}` : ''}${r.count > 1 ? ` · ${r.count} elements` : ''}</div></div>${r.id || r.shared ? `<button class="btn small" data-show="${list.indexOf(r)}">Show in layout</button>` : ''}</div>`,
            )
            .join('')}${list.length > 25 ? `<p class="hint">${list.length - 25} more in the full scan.</p>` : ''}`;
      st.a11yList = list;
    }
    return `<section class="au-sec" id="au-a11y"><h3>Accessibility</h3>${body}<p><button class="btn small" data-a="a11yfull">Open the full scan</button></p></section>`;
  }

  function speedSection() {
    let body;
    if (st.speedUnavailable)
      body =
        '<p>Speed is measured with the browser built into the Kumi desktop app, so it can’t run here. Open this site in the desktop app to measure it.</p>';
    else if (st.speedBusy)
      body = `<p>${st.speedBusy.total ? `Measuring <b>${h(st.speedBusy.current || '')}</b> (${Math.min(st.speedBusy.done + 1, st.speedBusy.total)} of ${st.speedBusy.total})…` : 'Building the site…'}</p><progress max="${st.speedBusy.total || 1}" value="${st.speedBusy.done}" style="width:100%"></progress>`;
    else if (!st.speed)
      body =
        '<p class="hint">Not run yet. This builds the site, then loads each page in a hidden window as a mid-range phone on a slow connection would. It takes a few seconds per page.</p>';
    else if (st.speed.error) body = `<p class="err">${h(st.speed.error)}</p>`;
    else {
      body = `<table class="au-table"><thead><tr><th>Page</th><th>Score</th><th>First paint</th><th>Largest item</th><th>Shifting</th><th>Busy</th><th>Size</th></tr></thead><tbody>${st.speed.results
        .map((r, i) =>
          r.error
            ? `<tr><td>${h(r.title)}</td><td colspan="6" class="err">${h(r.error)}</td></tr>`
            : `<tr class="au-row" data-sp="${i}"><td>${h(r.title)}</td><td><span class="au-score ${r.grade}">${r.score}</span></td><td>${ms(r.metrics.fcp)}</td><td>${ms(r.metrics.lcp)}</td><td>${r.metrics.cls.toFixed(2)}</td><td>${ms(r.metrics.tbt)}</td><td>${mb(r.bytes)}</td></tr>${
                st.open.has(i)
                  ? `<tr class="au-more"><td colspan="7">${r.suggestions
                      .map(
                        (s) =>
                          `<div class="pf-item ${s.level}"><span class="pf-dot">${DOT[s.level]}</span><div class="pf-t"><b>${h(s.title)}</b><div class="hint">${h(s.detail)}</div></div>${s.fix ? `<button class="btn small" data-spfix='${h(JSON.stringify(s.fix))}'>Fix</button>` : ''}</div>`,
                      )
                      .join('')}</td></tr>`
                  : ''
              }`,
        )
        .join(
          '',
        )}</tbody></table><p class="hint">Click a page for suggestions. Scores are Kumi’s estimate from this computer with a throttled connection and processor, in the same spirit as PageSpeed Insights but not identical to it.</p>`;
    }
    const st2 = speedSettings();
    const settings = st2.length ? `<h5>Settings</h5>${st2.map(itemHtml).join('')}` : '';
    return `<section class="au-sec" id="au-speed"><h3>Speed</h3><p><button class="btn small" data-a="speed" ${st.speedBusy || st.speedUnavailable ? 'disabled' : ''}>${st.speed ? 'Measure again' : 'Measure speed'}</button></p>${body}${settings}</section>`;
  }

  function draw() {
    fixes.length = 0;
    const when = st.at ? `Last checked ${st.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Nothing checked yet';
    el.innerHTML = `<div class="au-wrap"><div class="au-head"><h2>Audit</h2><span class="hint">${h(when)}</span><span class="grow"></span><button class="btn primary" data-a="all" ${st.pfBusy || st.a11yBusy || st.speedBusy ? 'disabled' : ''}>Run the full audit</button></div>
      <p class="hint au-lede">Check the site the way an outside scanner would, then fix what turns up. Nothing here changes your site by itself.</p>
      <div class="au-tiles">${tiles()}</div>
      ${AREAS.map(areaSection).join('')}${a11ySection()}${speedSection()}</div>`;
  }

  // ── runners ──
  async function runPreflight() {
    st.pfBusy = true;
    draw();
    try {
      st.pf = await fetchPreflight(api);
      st.at = new Date();
    } catch (e) {
      toast(e.message, true);
    }
    st.pfBusy = false;
    draw();
  }
  async function runA11y() {
    st.a11yBusy = { done: 0, total: getState().pages.length };
    draw();
    await new Promise((res) => {
      openA11y({
        api,
        h,
        getState,
        goto,
        headless: true,
        onProgress: (p) => {
          st.a11yBusy = p.done >= p.total ? null : p;
          draw();
        },
        onDone: (list) => {
          st.a11y = list;
          st.a11yBusy = null;
          st.at = new Date();
          res();
        },
      }).catch((e) => {
        toast(e.message, true);
        st.a11yBusy = null;
        res();
      });
    });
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
        draw();
        return;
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
  async function runAll() {
    await runPreflight();
    await runA11y();
    await runSpeed();
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a],[data-fix],[data-show],[data-sp],[data-spfix],[data-ign],[data-go]');
    if (!b) return;
    if (b.dataset.go) {
      e.preventDefault();
      el.querySelector(`#au-${b.dataset.go}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (b.dataset.a === 'all') runAll();
    else if (b.dataset.a === 'speed') runSpeed();
    else if (b.dataset.a === 'a11yfull') openA11y({ api, h, toast, getState, goto: async (...a) => (st.leave?.(), goto(...a)) });
    else if (b.dataset.fix != null) (st.leave?.(), onFix(fixes[+b.dataset.fix]));
    else if (b.dataset.show != null) {
      const r = st.a11yList[+b.dataset.show];
      st.leave?.();
      goto(r.slug, r.kind, r.id);
    } else if (b.dataset.spfix) {
      st.leave?.();
      onFix(JSON.parse(b.dataset.spfix));
    } else if (b.dataset.sp != null) {
      const i = +b.dataset.sp;
      st.open.has(i) ? st.open.delete(i) : st.open.add(i);
      draw();
    } else if (b.dataset.ign) {
      await onAccept([b.dataset.ign]);
      runPreflight();
    }
  });

  return {
    show(leave) {
      st.leave = leave;
      draw();
      if (!st.pf && !st.pfBusy) runPreflight(); // the quick part runs as soon as the view opens
    },
  };
}
