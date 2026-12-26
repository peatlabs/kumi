// Page addresses: the address of each page on the site. "services/branding" is a page inside a services folder.
const SLUG_OK = /^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\/[a-z0-9]+(?:[-_][a-z0-9]+)*)*$/;
const RESERVED = new Set(['media', 'css', 'js', 'fonts', 'static', 'node_modules', 'dist', 'index']);

export function openAddresses({ api, h, toast, pages, menus, settings, onSaved }) {
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  const rows = pages.map((p) => ({ slug: p.slug, title: p.title, val: p.slug, fixed: p.slug === 'index' || p.slug === '404' }));
  let style = settings.urlStyle === 'flat' ? 'flat' : 'folders';
  let redirect = true;
  const clean = (v) =>
    String(v || '')
      .trim()
      .toLowerCase()
      .replace(/^\/+|\/+$/g, '')
      .replace(/\.html$/, '');
  const changed = () => rows.filter((r) => !r.fixed && clean(r.val) !== r.slug);
  const problem = (r) => {
    const v = clean(r.val);
    if (r.fixed) return '';
    if (!v) return 'Needs an address.';
    if (!SLUG_OK.test(v)) return 'Use lowercase letters, numbers and hyphens, with / between folders.';
    if (RESERVED.has(v.split('/')[0])) return `“${v.split('/')[0]}” is used for the site's own files.`;
    if (rows.some((o) => o !== r && (o.fixed ? o.slug : clean(o.val)) === v)) return 'Another page already has this address.';
    return '';
  };
  const file = (r) => {
    const v = r.fixed ? r.slug : clean(r.val);
    return v === 'index' ? 'index.html' : v === '404' ? '404.html' : style === 'flat' ? `${v}.html` : `${v}/index.html`;
  };

  const draw = () => {
    const list = rows
      .slice()
      .sort((a, b) =>
        a.slug === 'index' ? -1 : b.slug === 'index' ? 1 : (a.fixed ? a.slug : clean(a.val)).localeCompare(b.fixed ? b.slug : clean(b.val)),
      );
    const bad = rows.some((r) => problem(r));
    ov.innerHTML = `<div class="sites-win ad-win" role="dialog" aria-modal="true" aria-label="Page addresses"><header><b>Page addresses</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header>
      <div class="sbody"><p class="hint" style="margin-top:0">Each page lives at an address. Type <code>services/branding</code> and the page sits inside a <b>services</b> folder. The menu and the addresses are separate: nesting in the menu never moves a page.</p>
      <div class="ad-top"><label class="chk"><input type="checkbox" id="adredir" ${redirect ? 'checked' : ''}> Leave a forwarding page at old addresses</label><span class="grow"></span><label>Files<select id="adstyle"><option value="folders" ${style === 'folders' ? 'selected' : ''}>Folders (about/index.html)</option><option value="flat" ${style === 'flat' ? 'selected' : ''}>Flat (about.html)</option></select></label><button class="btn small" data-a="menu" title="Put pages that sit in a menu dropdown inside their parent's folder">Match the menu</button></div>
      <div class="ad-list">${list
        .map((r) => {
          const i = rows.indexOf(r),
            v = r.fixed ? r.slug : clean(r.val),
            depth = v === 'index' ? 0 : v.split('/').length - 1,
            pr = problem(r);
          return `<div class="ad-row${pr ? ' bad' : ''}${!r.fixed && clean(r.val) !== r.slug ? ' chg' : ''}"><span class="ad-t" style="padding-left:${depth * 18}px">${h(r.title)}</span><span class="ad-in"><span class="ad-pre">/</span><input data-i="${i}" value="${h(r.fixed ? (r.slug === 'index' ? '' : r.slug) : r.val)}" ${r.fixed ? 'disabled placeholder="home page"' : ''} aria-label="Address for ${h(r.title)}"></span><span class="ad-f">${h(file(r))}</span>${pr ? `<span class="ad-err">${h(pr)}</span>` : ''}</div>`;
        })
        .join('')}</div>
      <div class="sfoot"><span class="hint" id="adn">${changed().length ? `${changed().length} change${changed().length > 1 ? 's' : ''}. Links and menus that point at them update too.` : ''}</span><span class="grow"></span><button class="btn" data-a="close">Cancel</button><button class="btn primary" data-a="save" ${bad || (!changed().length && style === (settings.urlStyle === 'flat' ? 'flat' : 'folders')) ? 'disabled' : ''}>Save addresses</button></div></div></div>`;
  };
  draw();

  const suggest = () => {
    const slugOf = (href) => (href === '/' ? 'index' : String(href || '').replace(/^\//, ''));
    let n = 0;
    const done = new Set();
    for (const items of Object.values(menus || {}))
      for (const top of items) {
        const parent = slugOf(top.href);
        if (top.type === 'link' || !parent || parent === 'index' || !rows.some((r) => r.slug === parent)) continue;
        const pr = rows.find((r) => r.slug === parent),
          base = pr.fixed ? pr.slug : clean(pr.val);
        for (const c of (top.dropdown?.cells || (top.children ? [top.children] : [])).flat()) {
          if (c.type && c.type !== 'page') continue;
          const r = rows.find((x) => x.slug === slugOf(c.href));
          if (!r || r.fixed || r === pr || done.has(r)) continue;
          const last = clean(r.val).split('/').pop();
          const want = `${base}/${last}`;
          if (clean(r.val) !== want) {
            r.val = want;
            n++;
          }
          done.add(r);
        }
      }
    toast(
      n
        ? `Moved ${n} page${n > 1 ? 's' : ''} into their parent's folder. Check them, then save.`
        : "Nothing to move: no menu dropdown holds pages that aren't already in place.",
    );
    draw();
  };

  ov.addEventListener('input', (e) => {
    if (e.target.dataset.i === undefined) return;
    const r = rows[Number(e.target.dataset.i)];
    r.val = e.target.value;
    const pos = e.target.selectionStart,
      idx = e.target.dataset.i;
    draw();
    const n = ov.querySelector(`input[data-i="${idx}"]`);
    if (n) {
      n.focus();
      n.setSelectionRange(pos, pos);
    }
  });
  ov.addEventListener('change', (e) => {
    if (e.target.id === 'adstyle') {
      style = e.target.value;
      draw();
    }
    if (e.target.id === 'adredir') redirect = e.target.checked;
  });
  ov.addEventListener('click', async (e) => {
    if (e.target === ov) {
      ov.remove();
      return;
    }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'close') return ov.remove();
    if (a === 'menu') return suggest();
    if (a === 'save') {
      try {
        if (style !== (settings.urlStyle === 'flat' ? 'flat' : 'folders'))
          await api('/api/settings', {
            method: 'PUT',
            body: JSON.stringify({ $base: settings, $next: { ...settings, urlStyle: style } }),
          });
        const r = changed().length
          ? await api('/api/addresses', {
              method: 'POST',
              body: JSON.stringify({ changes: changed().map((x) => ({ from: x.slug, to: clean(x.val) })), redirect }),
            })
          : { map: {} };
        ov.remove();
        onSaved(r.map || {});
        toast(changed().length ? 'Addresses saved' : 'Saved');
      } catch (err) {
        toast(err.message, true);
      }
    }
  });
}
