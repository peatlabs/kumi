// Accessibility scan: renders every page the way the editor shows it, runs axe-core on each in a hidden frame,
// and lists the problems grouped by page, each with a button that jumps to the element in the layout.
import { parseColor } from '/editor/style-panel.js';
import { plainFor } from '/editor/a11y-plain.js';
// contrast helpers: find the closest color to the text color that passes against its background
const lin = (c) => {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (hex) => {
  const [r, g, b] = rgbOf(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const toHex = (r, g, b) =>
  '#' +
  [r, g, b]
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
// Move the text color toward black or white (whichever gives more contrast) in small steps until it passes.
function suggestFg(fg, bg, need) {
  const target = lum(bg) > 0.18 ? [0, 0, 0] : [255, 255, 255];
  const [r, g, b] = rgbOf(fg);
  for (let t = 0; t <= 1.0001; t += 0.01) {
    const hex = toHex(r + (target[0] - r) * t, g + (target[1] - g) * t, b + (target[2] - b) * t);
    if (ratio(hex, bg) >= need) return hex;
  }
  return toHex(...target);
}
const IMPACT = { critical: 0, serious: 1, moderate: 2, minor: 3 };
const WHAT = { critical: 'Critical', serious: 'Serious', moderate: 'Moderate', minor: 'Minor' };

// headless: run the scan without a window and hand the results to onDone (the Audit view shows them itself).
export async function openA11y({ api, h, getState, goto, headless = false, onProgress, onDone, onlySlug = '' }) {
  const S = getState();
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  if (!headless) document.body.appendChild(ov);
  const close = () => {
    ov.remove();
    host.remove();
  };
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-3000px;top:0;width:1280px;height:900px;overflow:hidden;visibility:hidden';
  document.body.appendChild(host);
  const key = `kumi-a11y-ignore:${S.siteId || ''}`;
  const ignored = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
  const saveIgnored = () => localStorage.setItem(key, JSON.stringify([...ignored]));
  let results = [],
    showIgnored = false,
    only = '';
  const win = (inner) => {
    if (headless) return;
    ov.innerHTML = `<div class="sites-win a11y-win" role="dialog" aria-modal="true" aria-label="Accessibility scan"><header><b>Accessibility scan</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header><div class="sbody">${inner}</div></div>`;
  };
  ov.addEventListener('click', (e) => {
    if (e.target.closest('[data-gostyle]')) {
      close();
      return;
    } // the editor jumps to that Style setting
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'copy') {
      navigator.clipboard?.writeText(b.dataset.hex);
      b.textContent = 'Copied';
      return;
    }
    if (a === 'close') close();
    else if (a === 'rescan') run();
    else if (a === 'show') {
      const r = results[+b.dataset.i];
      close();
      goto(r.slug, r.kind, r.id);
    } else if (a === 'ign') {
      ignored.add(results[+b.dataset.i].sig);
      saveIgnored();
      draw();
    } else if (a === 'unign') {
      ignored.delete(results[+b.dataset.i].sig);
      saveIgnored();
      draw();
    }
  });
  ov.addEventListener('change', (e) => {
    if (e.target.id === 'a11yIgn') {
      showIgnored = e.target.checked;
      draw();
    }
    if (e.target.id === 'a11yImp') {
      only = e.target.value;
      draw();
    }
  });

  // Which Style settings currently hold the failing color? (so the fix is one click away)
  function varsWith(hex) {
    const vals = getState().themeVals || {};
    return Object.entries(vals)
      .filter(([, v]) => /^(#|rgb)/i.test(String(v)) && parseColor(v).hex.toLowerCase() === hex.toLowerCase())
      .map(([k]) => k);
  }
  function contrastHtml(c) {
    const vs = varsWith(c.fg).slice(0, 4);
    return `<div class="a11y-con"><span class="a11y-sw" style="background:${h(c.fg)}" title="Text color now"></span><span><b>${h(c.fg)}</b> on <b>${h(c.bg)}</b> is ${h(String(c.now))}:1. It needs ${c.need}:1.</span><span class="a11y-arrow">→</span><span class="a11y-sw" style="background:${h(c.hex)}" title="Suggested"></span><span>Try <b>${h(c.hex)}</b> (${h(c.after)}:1)</span><button class="btn small" data-a="copy" data-hex="${h(c.hex)}">Copy</button>${vs.length ? `<div class="a11y-vars">Set by: ${vs.map((v) => `<a href="#" data-gostyle="${h(v)}">${h(v.replace(/^@/, ''))}</a>`).join(', ')}</div>` : ''}</div>`;
  }
  function draw() {
    const live = results.filter((r) => !ignored.has(r.sig));
    const shown = results.filter((r) => (showIgnored || !ignored.has(r.sig)) && (!only || r.impact === only));
    const counts = Object.keys(IMPACT).map((k) => [k, live.filter((r) => r.impact === k).length]);
    const byPage = new Map();
    shown.forEach((r) => {
      const k = r.pageTitle;
      (byPage.get(k) || byPage.set(k, []).get(k)).push(r);
    });
    const body = !shown.length
      ? `<p><b>${live.length ? 'Nothing matches the filter.' : 'No problems found.'}</b> ${live.length ? '' : 'The automatic checks passed on every page. These checks catch roughly a third of real accessibility problems, so still try the site with just a keyboard.'}</p>`
      : [...byPage]
          .map(
            ([title, list]) =>
              `<h4 class="a11y-pg">${h(title)} <small>${list.length}</small></h4>${list
                .map(
                  (r) => `<div class="a11y-it ${r.impact} ${ignored.has(r.sig) ? 'ign' : ''}">
          <div class="a11y-hd"><span class="a11y-badge ${r.impact}">${WHAT[r.impact]}</span><b>${h(r.help)}</b>${r.count > 1 ? `<span class="a11y-ct">${r.count} elements</span>` : ''}</div>
          <div class="a11y-where">${h(r.where)}</div>
          ${r.contrast ? contrastHtml(r.contrast) : ''}${plainFor(r.rule) ? `<div class="a11y-fix">${h(plainFor(r.rule).what)}<br><b>What to do:</b> ${h(plainFor(r.rule).fix)}</div>` : ''}<details><summary>Technical details</summary><div class="a11y-fix">${h(r.fix)}<br><a href="${h(r.url)}" target="_blank" rel="noopener">More about this rule ↗</a></div><pre>${h(r.snippet)}</pre></details>
          <div class="a11y-act">${r.id || r.shared ? `<button class="btn small" data-a="show" data-i="${r.i}">Show in layout</button>` : ''}${ignored.has(r.sig) ? `<button class="btn small" data-a="unign" data-i="${r.i}">Stop ignoring</button>` : `<button class="btn small" data-a="ign" data-i="${r.i}" title="Hide this one. It is remembered for this site.">Ignore</button>`}</div></div>`,
                )
                .join('')}`,
          )
          .join('');
    win(`<div class="a11y-sum">${counts.map(([k, n]) => `<span class="a11y-badge ${k}${n ? '' : ' zero'}">${WHAT[k]} ${n}</span>`).join('')}
      <span class="grow"></span>
      <select id="a11yImp" aria-label="Filter by severity"><option value="">All severities</option>${Object.keys(IMPACT)
        .map((k) => `<option value="${k}" ${only === k ? 'selected' : ''}>${WHAT[k]}</option>`)
        .join('')}</select>
      <label class="chk"><input type="checkbox" id="a11yIgn" ${showIgnored ? 'checked' : ''}> Show ignored (${results.length - live.length})</label>
      <button class="btn small" data-a="rescan">Scan again</button></div>${body}`);
  }

  const AXE_OPTS = {
    resultTypes: ['violations'],
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    rules: { 'color-contrast-enhanced': { enabled: false }, 'skip-link': { enabled: false } },
  };
  // Runs inside the sandboxed scan frame: checks the page, works out which layout element each problem belongs to, and sends the result back.
  const RUNNER = `<script src="/vendor/axe.js"></script><script>addEventListener('message',function(ev){if(!ev.data||ev.data.kumiScan!==1)return;setTimeout(function(){axe.run(document,ev.data.opts).then(function(out){out.violations.forEach(function(v){v.nodes.forEach(function(n){var t=Array.isArray(n.target[0])?n.target[0][0]:n.target[0],el=null;try{el=document.querySelector(t)}catch(e){}var own=el&&el.closest('[data-pb-id]'),sh=!own&&el&&el.closest('[data-pb-shared]');n.pb={id:own?own.getAttribute('data-pb-id'):'',label:own?own.getAttribute('data-pb-label')||'':sh?sh.getAttribute('data-pb-label')||'':'',shared:sh?sh.getAttribute('data-pb-shared'):''};})});parent.postMessage({kumiScan:2,out:JSON.parse(JSON.stringify(out))},'*')}).catch(function(e){parent.postMessage({kumiScan:2,error:String(e&&e.message||e)},'*')})},400)})</script>`;

  async function scanOne(frame, html) {
    const { url } = await api('/api/preview', {
      method: 'POST',
      body: JSON.stringify({ html: html.replace('</body>', `${RUNNER}</body>`) }),
    });
    await new Promise((res) => {
      frame.onload = res;
      frame.src = url;
    });
    const out = await new Promise((res, rej) => {
      const timer = setTimeout(() => {
        removeEventListener('message', on);
        rej(new Error('The accessibility checker did not answer.'));
      }, 30000);
      const on = (e) => {
        if (e.source !== frame.contentWindow || e.data?.kumiScan !== 2) return;
        clearTimeout(timer);
        removeEventListener('message', on);
        e.data.error ? rej(new Error(e.data.error)) : res(e.data.out);
      };
      addEventListener('message', on);
      frame.contentWindow.postMessage({ kumiScan: 1, opts: AXE_OPTS }, '*'); // stylesheets, fonts and UIkit settle first (the runner waits 0.4 s)
    });
    const items = [];
    for (const v of out.violations)
      for (const n of v.nodes) {
        let fix = null;
        if (v.id === 'color-contrast') {
          const dt = n.any?.[0]?.data;
          if (dt?.fgColor && dt?.bgColor && /^#[0-9a-f]{6}$/i.test(dt.fgColor) && /^#[0-9a-f]{6}$/i.test(dt.bgColor)) {
            const need = dt.expectedContrastRatio ? parseFloat(dt.expectedContrastRatio) : 4.5;
            const hex = suggestFg(dt.fgColor, dt.bgColor, need);
            fix = { fg: dt.fgColor, bg: dt.bgColor, now: dt.contrastRatio, need, hex, after: ratio(hex, dt.bgColor).toFixed(2) };
          }
        }
        const t = Array.isArray(n.target[0]) ? n.target[0][0] : n.target[0];
        const label = n.pb.label;
        items.push({
          rule: v.id,
          impact: v.impact || 'minor',
          help: v.help,
          url: v.helpUrl,
          fix: (n.failureSummary || v.description).replace(/^Fix (any|all) of the following:\s*/i, ''),
          snippet: (n.html || '').slice(0, 300),
          contrast: fix,
          id: n.pb.id,
          shared: n.pb.shared,
          where: label ? `In: ${label}` : 'Page-level',
          targetKey: t,
        });
      }
    // Several elements failing the same rule inside the same layout element are one problem to fix: show one card with a count.
    const merged = new Map();
    for (const it of items) {
      const k = `${it.rule}|${it.id || it.shared || ''}`;
      const m = merged.get(k);
      if (!m) merged.set(k, { ...it, count: 1, targetKey: it.targetKey });
      else {
        m.count++;
        m.snippet += `\n${it.snippet}`;
      }
    }
    return [...merged.values()];
  }

  async function run() {
    results = [];
    const pages = onlySlug ? S.pages.filter((x) => x.slug === onlySlug) : S.pages;
    const all = [],
      seenShared = new Set();
    const frame = document.createElement('iframe');
    frame.title = 'scan';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.style.cssText = 'width:1280px;height:900px;border:0';
    host.innerHTML = '';
    host.appendChild(frame);
    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i];
      onProgress?.({ done: i, total: pages.length, current: pg.title });
      win(
        `<p>Scanning page ${i + 1} of ${pages.length}: <b>${h(pg.title)}</b>…</p><progress max="${pages.length}" value="${i}" style="width:100%"></progress>`,
      );
      try {
        const doc = S.kind === 'page' && S.slug === pg.slug ? S.doc : await api(`/api/doc/page/${encodeURIComponent(pg.slug)}`);
        const r = await api('/api/render', { method: 'POST', body: JSON.stringify({ kind: 'page', doc, scan: true }) });
        for (const it of await scanOne(frame, r.html)) {
          if (it.shared) {
            const k = `${it.rule}|${it.shared}|${it.targetKey}`;
            if (seenShared.has(k)) continue;
            seenShared.add(k);
          } // the header/footer repeat on every page, so list them once
          const slug = it.shared ? it.shared : pg.slug;
          all.push({
            ...it,
            slug,
            kind: it.shared || 'page',
            pageTitle: it.shared ? (it.shared === 'header' ? 'Header (every page)' : 'Footer (every page)') : pg.title,
            sig: `${it.rule}|${slug}|${it.id || it.targetKey}`,
          });
        }
      } catch (e) {
        all.push({
          rule: 'scan',
          impact: 'minor',
          help: 'This page could not be scanned',
          fix: e.message,
          url: '#',
          snippet: '',
          id: '',
          shared: '',
          where: '',
          slug: pg.slug,
          kind: 'page',
          pageTitle: pg.title,
          sig: `scan|${pg.slug}`,
        });
      }
    }
    all.sort((a, b) => IMPACT[a.impact] - IMPACT[b.impact]);
    all.forEach((r, i) => {
      r.i = i;
    });
    results = all;
    host.innerHTML = '';
    if (headless) {
      onProgress?.({ done: pages.length, total: pages.length, current: '' });
      onDone?.(results.filter((r) => !ignored.has(r.sig)));
      close();
      return;
    }
    draw();
  }
  if (!S.themeVals) {
    try {
      const r = await api('/api/theme-preview', { method: 'POST', body: JSON.stringify(S.styleDraft || S.settings) });
      if (r.values) S.themeVals = r.values;
    } catch {
      /* colors fall back to defaults */
    }
  }
  await run();
}
