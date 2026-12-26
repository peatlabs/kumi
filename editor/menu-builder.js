// Manage menus: drag pages and tools into the menu bar, turn an item into a dropdown, and drag things into its columns.
// Menu item: { type, label, href, target, src, alt, dropdown: { cols, cells } }
const kindOf = (i) => i.type || (!i.href && !i.label ? 'spacer' : /^(https?:|mailto:|tel:|\/\/)/.test(i.href || '') ? 'link' : 'page');
function normalise(items) {
  return (items || []).map((i) => {
    const o = { ...i, type: kindOf(i) };
    if (o.children?.length && !o.dropdown) o.dropdown = { cols: 1, cells: [o.children.map((c) => ({ ...c, type: kindOf(c) }))] };
    delete o.children;
    if (o.dropdown) {
      const cols = Math.min(4, Math.max(1, Number(o.dropdown.cols) || 1));
      o.dropdown = {
        cols,
        cells: Array.from({ length: cols }, (_, n) => (o.dropdown.cells?.[n] || []).map((c) => ({ ...c, type: kindOf(c) }))),
      };
    }
    return o;
  });
}
const NICE = { page: 'Page', link: 'Link', heading: 'Heading', divider: 'Divider', spacer: 'Spacer', image: 'Image' };
const TOOLS = [
  ['link', 'Link'],
  ['heading', 'Heading'],
  ['spacer', 'Spacer'],
  ['divider', 'Divider'],
  ['image', 'Image'],
];

// start: { menu, href } opens that menu with the first item pointing at that address already selected.
export function openMenus({ api, h, toast, menus, pages, pickMedia, onSaved, start }) {
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  const work = {};
  for (const [k, v] of Object.entries(menus || {})) work[k] = normalise(JSON.parse(JSON.stringify(v)));
  if (!Object.keys(work).length) work.main = [];
  const opened = JSON.parse(JSON.stringify(work)); // saving writes only the menus that were changed here
  let cur = start && work[start.menu] ? start.menu : Object.keys(work)[0];
  let sel = null; // { item, list }
  let openTop = null; // the top-level item whose dropdown is being edited
  let mobile = false,
    pageOpen = false,
    moreOpen = false,
    naming = false,
    drag = null,
    dirty = false;
  // Alignment is stored on the header's navbar element(s) that use the menu (props.align). Loaded once, written back on save.
  let header = null;
  const align = {};
  const navbars = (name) => {
    const out = [];
    const w = (a) =>
      (a || []).forEach((n) => {
        if (n.type === 'navbar' && (n.props?.menu || 'main') === name) out.push(n);
        w(n.children);
      });
    w(header?.layout);
    return out;
  };
  const alignOf = (name) => align[name] ?? navbars(name)[0]?.props?.align ?? 'right';
  let migrated = false;
  // Older headers had a built-in button on the navbar. Turn it into a menu item styled as a button.
  api('/api/doc/header')
    .then((d) => {
      header = d;
      const w = (a) =>
        (a || []).forEach((n) => {
          if (n.type === 'navbar' && n.props?.cta_label) {
            const name = n.props.menu || 'main',
              p = n.props;
            if (p.show_cta !== false && work[name])
              work[name].push({
                type: 'link',
                label: p.cta_label,
                href: p.cta_link || '/',
                button: p.cta_style === 'text' ? 'text' : p.cta_style || 'primary',
              });
            for (const k of ['cta_label', 'cta_link', 'cta_style', 'show_cta']) delete p[k];
            migrated = dirty = true;
          }
          w(n.children);
        });
      w(d?.layout);
      draw();
    })
    .catch(() => {});

  const bar = () => work[cur];
  const hrefOf = (p) => (p.slug === 'index' ? '/' : '/' + p.slug);
  const usedHref = (href) => {
    let u = false;
    const w = (a) =>
      a.forEach((x) => {
        if (x.type === 'page' && x.href === href) u = true;
        x.dropdown?.cells.forEach(w);
      });
    w(bar());
    return u;
  };
  const label = (i) => i.label || (i.type === 'image' ? 'Image' : NICE[i.type]);

  ov.innerHTML = `<div class="sites-win mb-win" role="dialog" aria-modal="true" aria-label="Manage menus"><header><b>Manage menus</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header><div class="sbody" id="mbody"></div><div class="sfoot mb-foot"><span class="hint" id="mhint"></span><span class="grow"></span><button class="btn" data-a="close">Cancel</button><button class="btn primary" data-a="save">Save menus</button></div></div>`;
  const body = ov.querySelector('#mbody');

  const chip = (item, text, used) => {
    const d = document.createElement('span');
    d.className = `mb-chip${used ? ' used' : ''}`;
    d.draggable = true;
    if (used) d.title = 'Already in this menu. You can drag it in again to use it twice.';
    d.innerHTML = `<i class="mb-i mb-${item.type}"></i>${h(text)}${used ? '<small>in menu</small>' : ''}`;
    d.ondragstart = (e) => startDrag(e, d, { from: 'tray', item: () => JSON.parse(JSON.stringify(item)) });
    d.ondragend = dragEnd;
    return d;
  };
  const drop = (list, idx) => {
    if (!drag) return;
    let item;
    if (drag.from === 'tray') {
      item = drag.item();
      if (item.type === 'page' && usedHref(item.href)) toast(`“${item.label}” is now in this menu twice.`);
    } else {
      item = drag.list[drag.i];
      if (item === undefined) {
        drag = null;
        return;
      }
      if (drag.list === list && idx > drag.i) idx--;
      // an item can't go inside a dropdown that is itself being moved
      drag.list.splice(drag.i, 1);
    }
    if (idx < 0 || idx > list.length) idx = list.length;
    // only top-level items have dropdowns, so dropping a dropdown item into a cell drops its dropdown
    if (list !== bar() && item.dropdown) delete item.dropdown;
    list.splice(idx, 0, item);
    sel = { item, list };
    if (list === bar()) openTop = item.dropdown ? item : openTop && bar().includes(openTop) ? openTop : null;
    drag = null;
    dirty = true;
    draw();
  };
  // One drop zone per container (the bar, or a dropdown column). The insert position comes from the pointer, the container lights up,
  // and the items next to the gap slide apart so you can see exactly where the item will land.
  const clearGap = () =>
    ov.querySelectorAll('.mb-gap-before,.mb-gap-end,.over').forEach((x) => x.classList.remove('mb-gap-before', 'mb-gap-end', 'over'));
  const zone = (el, list, axis, sel2) => {
    const where = (e) => {
      const kids = [...el.querySelectorAll(sel2)].filter((k) => !k.classList.contains('dragging'));
      let at = kids.length;
      for (let n = 0; n < kids.length; n++) {
        const r = kids[n].getBoundingClientRect();
        if ((axis === 'x' ? e.clientX : e.clientY) < (axis === 'x' ? r.left + r.width / 2 : r.top + r.height / 2)) {
          at = n;
          break;
        }
      }
      const before = kids[at] || null;
      // translate the index among visible kids back to the real list index
      let idx = list.length;
      if (before) idx = Number(before.dataset.i);
      return { idx, before };
    };
    el.ondragover = (e) => {
      if (!drag) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = drag.from === 'tray' ? 'copy' : 'move';
      const w = where(e);
      clearGap();
      el.classList.add('over');
      w.before ? w.before.classList.add('mb-gap-before') : el.classList.add('mb-gap-end');
    };
    el.ondragleave = (e) => {
      if (!el.contains(e.relatedTarget)) clearGap();
    };
    el.ondrop = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const w = where(e);
      clearGap();
      drop(list, w.idx);
    };
  };
  const dragEnd = () => {
    clearGap();
    ov.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging'));
    ov.classList.remove('mb-dragging');
  };
  const startDrag = (e, el, d) => {
    e.stopPropagation();
    drag = d;
    e.dataTransfer.effectAllowed = 'copyMove';
    try {
      e.dataTransfer.setData('text/plain', 'menu');
    } catch {
      /* some browsers refuse */
    }
    setTimeout(() => {
      el.classList.add('dragging');
      ov.classList.add('mb-dragging');
    }, 0);
  };

  const addToEnd = (item) => {
    bar().push(item);
    sel = { item, list: bar() };
    openTop = item.dropdown ? item : null;
    dirty = true;
    draw();
  };
  const drawTray = (t) => {
    t.innerHTML = '';
    // Page: a drop-down of every page. A red dot marks pages already in this menu. Click to add, or drag a row into the bar.
    const pg = document.createElement('span');
    pg.className = 'mb-pg';
    pg.innerHTML = `<button type="button" class="mb-chip mb-pgbtn" aria-haspopup="true" aria-expanded="${pageOpen}"><i class="mb-i mb-page"></i>Page <span class="mb-caret">▾</span></button>`;
    if (pageOpen) {
      const list = document.createElement('div');
      list.className = 'mb-pglist';
      pages.forEach((p) => {
        const row = document.createElement('div');
        row.className = 'mb-pgrow';
        row.draggable = true;
        const used = usedHref(hrefOf(p));
        row.innerHTML = `<span>${h(p.title)}</span>${used ? '<i class="mb-used" title="Already in this menu"></i>' : ''}`;
        row.onclick = () => {
          pageOpen = false;
          addToEnd({ type: 'page', label: p.title, href: hrefOf(p) });
        };
        row.ondragstart = (e) => {
          pageOpen = false;
          startDrag(e, row, { from: 'tray', item: () => ({ type: 'page', label: p.title, href: hrefOf(p) }) });
        };
        row.ondragend = dragEnd;
        list.appendChild(row);
      });
      pg.appendChild(list);
    }
    pg.querySelector('.mb-pgbtn').onclick = (e) => {
      e.stopPropagation();
      pageOpen = !pageOpen;
      drawTray(t);
    };
    t.appendChild(pg);
    TOOLS.forEach(([k, n]) => {
      const item = () => ({
        type: k,
        label: k === 'link' ? 'Link' : k === 'heading' ? 'Heading' : '',
        ...(k === 'link' ? { href: 'https://' } : {}),
        ...(k === 'image' ? { src: '', alt: '' } : {}),
      });
      const c = chip(item(), n);
      c.onclick = () => addToEnd(item());
      t.appendChild(c);
    });
  };

  const topLabel = (i) => {
    if (i.type === 'spacer') return '<span class="mb-sp">↔</span>';
    if (i.type === 'divider') return '<span class="mb-dv"></span>';
    return `${i.button && !i.dropdown ? `<span class="mb-btnlook mb-b-${h(i.button)}">${h(label(i))}</span>` : h(label(i))}${i.dropdown ? ' <span class="mb-caret">▾</span>' : ''}`;
  };
  const drawBar = (b) => {
    b.innerHTML = '';
    if (mobile) {
      const m = document.createElement('div');
      m.className = 'mb-mob';
      bar().forEach((i) => {
        if (i.type === 'spacer') return m.insertAdjacentHTML('beforeend', '<div style="height:18px"></div>');
        if (i.type === 'divider') return m.insertAdjacentHTML('beforeend', '<hr>');
        m.insertAdjacentHTML('beforeend', `<div>${h(label(i))}</div>`);
        i.dropdown?.cells
          .flat()
          .forEach((c) =>
            m.insertAdjacentHTML(
              'beforeend',
              c.type === 'spacer'
                ? '<div style="height:10px"></div>'
                : c.type === 'divider'
                  ? '<hr>'
                  : `<div class="mb-sub ${c.type === 'heading' ? 'hd' : ''}">${h(c.type === 'image' ? '[image]' : label(c))}</div>`,
            ),
          );
      });
      b.appendChild(m);
      return;
    }
    const el = document.createElement('div');
    el.className = `mb-bar al-${alignOf(cur)}`;
    bar().forEach((i, n) => {
      const d = document.createElement('span');
      d.className = `mb-top${sel?.item === i ? ' sel' : ''}${openTop === i ? ' open' : ''}`;
      d.draggable = true;
      d.innerHTML = topLabel(i);
      d.onclick = () => {
        sel = { item: i, list: bar() };
        openTop = i.dropdown ? i : null;
        draw();
      };
      d.dataset.i = n;
      d.ondragstart = (e) => startDrag(e, d, { from: 'bar', list: bar(), i: n });
      d.ondragend = dragEnd;
      el.appendChild(d);
    });
    const end = document.createElement('span');
    end.className = 'mb-end';
    end.textContent = bar().length ? '' : 'Drag pages here to build your menu';
    el.appendChild(end);
    const al = alignOf(cur);
    if (al !== 'left') {
      const f = document.createElement('span');
      f.className = 'mb-end';
      el.insertBefore(f, el.firstChild);
    }
    if (al === 'right' && bar().length) end.style.flex = '0 0 0';
    zone(el, bar(), 'x', '.mb-top');
    b.appendChild(el);
  };

  const drawSlots = (s) => {
    s.innerHTML = '';
    if (mobile || !openTop?.dropdown) return;
    const dd = openTop.dropdown;
    s.insertAdjacentHTML(
      'beforeend',
      `<span class="mb-lbl">${h(label(openTop))} dropdown. Drag pages, links, headings, dividers or images into the columns.</span>`,
    );
    const g = document.createElement('div');
    g.className = 'mb-cols';
    g.style.gridTemplateColumns = `repeat(${dd.cols},minmax(0,1fr))`;
    dd.cells.forEach((cell) => {
      const c = document.createElement('div');
      c.className = 'mb-cell';
      if (!cell.length) c.innerHTML = '<span class="mb-empty">Drop here</span>';
      cell.forEach((x, n) => {
        const it = document.createElement('div');
        it.className = `mb-it${x.type === 'image' ? ' img' : ''}${sel?.item === x ? ' sel' : ''}`;
        it.draggable = true;
        it.innerHTML =
          x.type === 'spacer'
            ? '<span class="mb-dim">Spacer</span>'
            : x.type === 'divider'
              ? '<span class="mb-hr"></span>'
              : x.type === 'image'
                ? x.src
                  ? `<img src="/${h(x.src.replace(/^\//, ''))}" alt="">`
                  : '<span class="mb-dim">Image (choose below)</span>'
                : `<i class="mb-i mb-${x.type}"></i><span>${h(label(x))}</span>`;
        it.onclick = (e) => {
          e.stopPropagation();
          sel = { item: x, list: cell };
          draw();
        };
        it.dataset.i = n;
        it.ondragstart = (e) => startDrag(e, it, { from: 'cell', list: cell, i: n });
        it.ondragend = dragEnd;
        c.appendChild(it);
      });
      zone(c, cell, 'y', '.mb-it');
      g.appendChild(c);
    });
    s.appendChild(g);
  };

  const field = (lbl, inner) => `<label class="mb-f"><span>${lbl}</span>${inner}</label>`;
  const drawSettings = (p) => {
    if (!sel || !sel.list.includes(sel.item)) {
      sel = null;
      p.innerHTML = '<p class="hint">Click an item in the menu to change its settings.</p>';
      return;
    }
    const i = sel.item,
      top = sel.list === bar();
    let f = '';
    if (i.type === 'page')
      f +=
        field('Label', `<input data-f="label" value="${h(i.label || '')}">`) +
        field(
          'Page',
          `<select data-f="href">${pages.map((pg) => `<option value="${h(hrefOf(pg))}" ${hrefOf(pg) === i.href ? 'selected' : ''}>${h(pg.title)}</option>`).join('')}</select>`,
        );
    if (i.type === 'link')
      f +=
        field('Label', `<input data-f="label" value="${h(i.label || '')}">`) +
        field('Address', `<input data-f="href" value="${h(i.href || '')}" placeholder="https://">`) +
        `<label class="chk"><input type="checkbox" data-f="target" ${i.target === '_blank' ? 'checked' : ''}> Open in a new tab</label>`;
    if (i.type === 'heading')
      f +=
        field('Label', `<input data-f="label" value="${h(i.label || '')}">`) +
        '<span class="hint">A label with no link. In the bar it opens its dropdown. Inside a dropdown it groups the items below it.</span>';
    if (i.type === 'image')
      f +=
        `<div class="mb-imgrow">${i.src ? `<img src="/${h(i.src.replace(/^\//, ''))}" alt="">` : ''}<button class="btn small" data-a="img">${i.src ? 'Change image' : 'Choose image'}</button></div>` +
        field(
          'Alt text',
          `<input data-f="alt" value="${h(i.alt || '')}" placeholder="Describe the picture, or leave empty if decorative">`,
        ) +
        field('Links to (optional)', `<input data-f="href" value="${h(i.href || '')}" placeholder="/page or https://">`);
    if (i.type === 'spacer')
      f += `<span class="hint">${top ? 'A gap between menu items. On a phone it becomes vertical space.' : 'A little vertical space.'}</span>`;
    if (i.type === 'divider') f += '<span class="hint">A thin line to separate items.</span>';
    if (top && !i.dropdown && (i.type === 'page' || i.type === 'link')) {
      f += field(
        'Show as',
        `<select data-f="button"><option value="">Plain menu link</option>${[
          ['primary', 'Button: Primary'],
          ['default', 'Button: Default'],
          ['secondary', 'Button: Secondary'],
          ['text', 'Button: Text'],
        ]
          .map(([v, t]) => `<option value="${v}" ${i.button === v ? 'selected' : ''}>${t}</option>`)
          .join('')}</select>`,
      );
    }
    if (top && (i.type === 'page' || i.type === 'link' || i.type === 'heading')) {
      f += `<div class="mb-dd"><label class="chk"><input type="checkbox" data-a="isdd" ${i.dropdown ? 'checked' : ''}> Dropdown</label>${i.dropdown ? `<label class="chk"><input type="checkbox" data-a="caret" ${i.caret ? 'checked' : ''}> Show a ▾ arrow next to the name</label>` : ''}${i.dropdown ? `<label class="mb-f inline"><span>Columns</span><select data-a="cols">${[1, 2, 3, 4].map((n) => `<option ${i.dropdown.cols === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}</div>`;
    }
    p.innerHTML = `<div class="mb-set"><div class="mb-sethead"><b>${h(NICE[i.type])}${i.label ? ': ' + h(i.label) : ''}</b><span class="grow"></span><button class="btn small danger" data-a="rm">Remove from menu</button></div><div class="mb-fields">${f}</div></div>`;
  };

  const seg = (items, on, attr) =>
    `<span class="mb-seg" role="group">${items.map(([k, t]) => `<button type="button" class="${on === k ? 'on' : ''}" ${attr}="${k}">${t}</button>`).join('')}</span>`;
  const drawHead = (hd) => {
    if (naming) {
      hd.innerHTML = `<input id="mname" placeholder="Menu name, e.g. footer" style="width:200px"> <button class="btn small primary" data-a="mkok">Create</button> <button class="btn small" data-a="mkno">Cancel</button>`;
      hd.querySelector('#mname').focus();
      return;
    }
    const noHeader = header && !navbars(cur).length;
    hd.innerHTML = `<select id="msel" class="mb-menusel" aria-label="Menu">${Object.keys(work)
      .map((n) => `<option ${n === cur ? 'selected' : ''}>${h(n)}</option>`)
      .join(
        '',
      )}</select><button type="button" class="mb-ic" data-a="mknew" title="New menu" aria-label="New menu">+</button><span class="grow"></span><span ${noHeader ? 'title="No header uses this menu"' : ''} class="${noHeader ? 'mb-off' : ''}">${seg(
      [
        ['left', 'Left'],
        ['center', 'Center'],
        ['right', 'Right'],
      ],
      alignOf(cur),
      'data-al',
    )}</span>${seg(
      [
        ['desk', 'Desktop'],
        ['mob', 'Mobile'],
      ],
      mobile ? 'mob' : 'desk',
      'data-a',
    )}<span class="mb-more"><button type="button" class="mb-ic" data-a="mkmore" aria-label="More" aria-haspopup="true" aria-expanded="${moreOpen}">⋯</button>${moreOpen ? `<div class="mb-moremenu"><button type="button" class="danger" data-a="mkdel" ${Object.keys(work).length < 2 ? 'disabled title="You need at least one menu"' : ''}>Delete this menu…</button></div>` : ''}</span>`;
  };

  // Live view: everything except the settings panel, so typing in a field doesn't lose focus.
  const live = () => {
    drawTray(body.querySelector('#mtray'));
    drawBar(body.querySelector('#mbar'));
    drawSlots(body.querySelector('#mslots'));
    previewSoon();
  };
  // A strip drawn with the site's own styles, so you see the menu as visitors will. Refreshed shortly after each change.
  let prevTimer = 0;
  const previewSoon = () => {
    clearTimeout(prevTimer);
    prevTimer = setTimeout(async () => {
      const f = body.querySelector('#mprev');
      if (!f) return;
      if (mobile) {
        f.hidden = true;
        return;
      }
      f.hidden = false;
      try {
        const r = await api('/api/menu-preview', { method: 'POST', body: JSON.stringify({ items: clean(bar()), align: alignOf(cur) }) });
        f.src = r.url;
      } catch {
        /* no preview this time */
      }
    }, 200);
  };
  const draw = () => {
    if (!body.querySelector('#mtray'))
      body.innerHTML =
        '<div class="mb-head" id="mhead"></div><span class="mb-lbl">Add to menu. Click to add at the end, or drag to a spot in the bar.</span><div class="mb-tray" id="mtray"></div><span class="mb-lbl" style="margin-top:12px">Menu bar. Drag to reorder, click an item to edit it.</span><div id="mbar"></div><div id="mslots"></div><div id="mset"></div><span class="mb-lbl" style="margin-top:12px">Preview</span><iframe id="mprev" class="mb-prev" title="Menu preview" tabindex="-1"></iframe>';
    drawHead(body.querySelector('#mhead'));
    live();
    drawSettings(body.querySelector('#mset'));
    ov.querySelector('#mhint').textContent = dirty ? 'Unsaved changes' : '';
  };
  if (start && work[cur]) {
    for (const top of work[cur]) {
      if (top.href === start.href) {
        sel = { item: top, list: work[cur] };
        openTop = top.dropdown ? top : null;
        break;
      }
      const cell = top.dropdown?.cells.find((c) => c.some((x) => x.href === start.href));
      if (cell) {
        openTop = top;
        sel = { item: cell.find((x) => x.href === start.href), list: cell };
        break;
      }
    }
  }
  draw();

  const close = async () => {
    if (dirty && !confirm('Close without saving your menu changes?')) return;
    ov.remove();
  };
  const clean = (items) =>
    items.map((i) => {
      const o = { ...i };
      if (o.type !== 'page' && o.type !== 'link' && o.type !== 'image' && o.type !== 'heading') delete o.href;
      if (!o.dropdown) delete o.dropdown;
      if (!o.dropdown || !o.caret) delete o.caret;
      else if (!o.dropdown.cells.some((c) => c.length)) delete o.dropdown;
      else
        o.dropdown = {
          cols: o.dropdown.cols,
          cells: o.dropdown.cells.map((c) =>
            c.map((x) => {
              const y = { ...x };
              delete y.dropdown;
              return y;
            }),
          ),
        };
      if (!o.target) delete o.target;
      if (!o.button || o.dropdown || (o.type !== 'page' && o.type !== 'link')) delete o.button;
      return o;
    });

  ov.addEventListener('click', async (e) => {
    if (pageOpen && !e.target.closest('.mb-pg')) {
      pageOpen = false;
      drawTray(body.querySelector('#mtray'));
    }
    if (moreOpen && !e.target.closest('.mb-more')) {
      moreOpen = false;
      drawHead(body.querySelector('#mhead'));
    }
    const al = e.target.closest('[data-al]');
    if (al && !al.disabled) {
      align[cur] = al.dataset.al;
      dirty = true;
      return draw();
    }
    const b = e.target.closest('[data-a]');
    if (!b) {
      if (e.target === ov) close();
      return;
    }
    const a = b.dataset.a;
    if (a === 'close') return close();
    if (a === 'save') {
      const out = {};
      for (const [k, v] of Object.entries(work)) out[k] = clean(v);
      try {
        const base = {};
        for (const [k, v] of Object.entries(opened)) base[k] = clean(JSON.parse(JSON.stringify(v)));
        const saved = await api('/api/menus', { method: 'PUT', body: JSON.stringify({ $base: base, $next: out }) });
        if (header && (migrated || Object.keys(align).length)) {
          for (const [name, v] of Object.entries(align))
            navbars(name).forEach((n) => {
              n.props ||= {};
              n.props.align = v;
            });
          await api('/api/doc/header', { method: 'PUT', body: JSON.stringify(header) });
        }
        dirty = false;
        ov.remove();
        onSaved(saved.menus);
        toast('Menus saved');
      } catch (err) {
        toast(err.message, true);
      }
      return;
    }
    if (a === 'mknew') {
      naming = true;
      return draw();
    }
    if (a === 'mkno') {
      naming = false;
      return draw();
    }
    if (a === 'mkok') {
      const n = body
        .querySelector('#mname')
        .value.trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      if (!n) return toast('Give the menu a name.', true);
      if (work[n]) return toast('There is already a menu with that name.', true);
      work[n] = [];
      cur = n;
      naming = false;
      sel = null;
      openTop = null;
      dirty = true;
      return draw();
    }
    if (a === 'mkdel') {
      moreOpen = false;
      if (!confirm(`Delete the menu “${cur}”? Headers that use it will show no links.`)) return;
      delete work[cur];
      cur = Object.keys(work)[0];
      sel = null;
      openTop = null;
      dirty = true;
      return draw();
    }
    if (a === 'mkmore') {
      moreOpen = !moreOpen;
      return drawHead(body.querySelector('#mhead'));
    }
    if (a === 'desk' || a === 'mob') {
      mobile = a === 'mob';
      return draw();
    }
    if (a === 'rm' && sel) {
      sel.list.splice(sel.list.indexOf(sel.item), 1);
      if (openTop === sel.item) openTop = null;
      sel = null;
      dirty = true;
      return draw();
    }
    if (a === 'img' && sel) {
      const p = await pickMedia();
      if (p) {
        sel.item.src = p;
        if (!sel.item.alt) sel.item.alt = '';
        dirty = true;
        draw();
      }
      return;
    }
    if (a === 'caret' && sel) {
      sel.item.caret = b.checked;
      dirty = true;
      return draw();
    }
    if (a === 'isdd' && sel) {
      const i = sel.item;
      if (b.checked) {
        i.dropdown = { cols: 1, cells: [[]] };
        openTop = i;
      } else {
        if (i.dropdown.cells.some((c) => c.length) && !confirm('Turn off the dropdown? Its items will be removed from the menu.')) {
          b.checked = true;
          return;
        }
        delete i.dropdown;
        openTop = null;
      }
      dirty = true;
      return draw();
    }
  });
  ov.addEventListener('input', (e) => {
    const f = e.target.dataset?.f;
    if (!f || !sel) return;
    sel.item[f] = f === 'target' ? (e.target.checked ? '_blank' : '') : e.target.value;
    if (f === 'button') draw();
    if (f === 'href' && sel.item.type === 'page' && !sel.item.label)
      sel.item.label = pages.find((p) => hrefOf(p) === e.target.value)?.title || '';
    dirty = true;
    live();
    ov.querySelector('#mhint').textContent = 'Unsaved changes';
  });
  ov.addEventListener('change', (e) => {
    if (e.target.id === 'msel') {
      cur = e.target.value;
      sel = null;
      openTop = null;
      return draw();
    }
    if (e.target.dataset.a === 'cols' && sel?.item.dropdown) {
      const dd = sel.item.dropdown,
        n = Number(e.target.value);
      while (dd.cells.length < n) dd.cells.push([]);
      while (dd.cells.length > n) {
        const x = dd.cells.pop();
        dd.cells[n - 1] = dd.cells[n - 1].concat(x);
      }
      dd.cols = n;
      dirty = true;
      draw();
    }
    if (e.target.dataset.f === 'href' && e.target.tagName === 'SELECT') draw();
  });
  ov.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && naming) ov.querySelector('[data-a="mkok"]').click();
  });
}
