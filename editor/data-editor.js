import { askText } from '/editor/ask.js';
// Spreadsheet-style editor for <site>/data/*.csv (the Data tab in Site settings).
const CELL = /^(yes|no|\?|[~+] \S.*)( \[[\w,.-]+\])?$/;
const VALUE_COLS = ['save', 'mylib', 'knobs', 'audition', 'find', 'load', 'preview', 'sound', 'tags', 'library', 'design'];

export function mountDataEditor(el, { api, put, toast, h, S }) {
  let tables = [],
    name = null,
    cols = [],
    rows = [],
    sel = { r: -1, c: -1 },
    dirty = false,
    warnings = [],
    filter = '';
  const csvOf = () =>
    [cols, ...rows].map((r) => r.map((v) => (/[",\n\r]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n') + '\n';
  const setDirty = (v) => {
    dirty = v;
    S.dataDirty = v;
    const b = el.querySelector('#dtSave');
    if (b) {
      b.disabled = !v;
      b.textContent = v ? 'Save table' : 'Saved';
    }
  };

  async function loadList(pick) {
    tables = (await api('/api/data')).tables;
    name = pick || (tables.some((t) => t.name === name) ? name : tables[0]?.name) || null;
    if (name && !tables.some((t) => t.name === name)) tables.push({ name, columns: [], rows: 0 });
    if (name) {
      const t = await api(`/api/data/${name}`);
      cols = t.columns;
      rows = t.rows;
      warnings = t.warnings;
    } else {
      cols = [];
      rows = [];
      warnings = [];
    }
    sel = { r: -1, c: -1 };
    setDirty(false);
    draw();
  }

  const badCell = (r, c) => VALUE_COLS.includes(cols[c]) && !CELL.test(rows[r][c] || '') && name === 'plugin-support';
  function draw() {
    const head = `<div class="dt-bar">
      <select id="dtSel" style="width:auto;min-width:200px">${tables.map((t) => `<option ${t.name === name ? 'selected' : ''}>${h(t.name)}</option>`).join('') || '<option>(no tables)</option>'}</select>
      <button class="btn small" id="dtNew">New table</button>
      <button class="btn small" id="dtImport">Import CSV</button>
      <button class="btn small" id="dtExport" ${name ? '' : 'disabled'}>Export CSV</button>
      <button class="btn small danger" id="dtDelete" ${name ? '' : 'disabled'}>Delete table</button>
      <span class="grow"></span>
      <button class="btn primary" id="dtSave" ${dirty ? '' : 'disabled'}>${dirty ? 'Save table' : 'Saved'}</button></div>`;
    if (!name) {
      el.innerHTML =
        head +
        '<div class="empty">No data tables yet. Create one, or import a CSV file. Each table becomes <code>js/data-&lt;name&gt;.js</code> for your page scripts.</div>';
      return;
    }
    const tools = `<div class="dt-bar">
      <input id="dtFilter" placeholder="Filter rows…" value="${h(filter)}" style="width:200px">
      <button class="btn small" id="dtAdd" title="Add a row at the end, copying the last row">+ Row</button>
      <button class="btn small" id="dtAddBelow" title="Insert a copy of the selected row below it">Duplicate row</button>
      <button class="btn small" id="dtFill" title="Copy the cell above into the selected cell (and keep going with repeated clicks)">Fill down ↓</button>
      <button class="btn small" id="dtFillCol" title="Copy the selected cell's value down the column (stops where the maker changes, if there is a maker column)">Fill column ↓↓</button>
      <button class="btn small danger" id="dtDelRow">Delete row</button>
      <button class="btn small" id="dtAddCol">+ Column</button>
      <button class="btn small" id="dtRenCol">Rename column</button>
      <button class="btn small danger" id="dtDelCol">Delete column</button>
      <span class="hint" id="dtCount" style="margin-left:auto"></span></div>`;
    const colLabel = (c, i) => `<th data-hc="${i}" class="${sel.c === i ? 'selc' : ''}">${h(c)}</th>`;
    const body = rows
      .map(
        (r, ri) =>
          `<tr data-r="${ri}" class="${sel.r === ri ? 'selr' : ''}"><td class="rn" data-rn="${ri}">${ri + 1}</td>${cols.map((_, ci) => `<td><input data-r="${ri}" data-c="${ci}" value="${h(r[ci] ?? '')}" ${VALUE_COLS.includes(cols[ci]) ? 'list="dtVals"' : ''} class="${badCell(ri, ci) ? 'bad' : ''}"></td>`).join('')}</tr>`,
      )
      .join('');
    el.innerHTML = `${head}${tools}<div class="dt-wrap"><table class="dt"><thead><tr><th class="rn">#</th>${cols.map(colLabel).join('')}</tr></thead><tbody>${body}</tbody></table></div>
      <datalist id="dtVals"><option value="yes"><option value="no"><option value="?"><option value="~ "><option value="+ "></datalist>
      <div class="hint" style="margin-top:6px">Paste from a spreadsheet into any cell and it fills across and down. Enter / ↑ / ↓ move between rows. ${name === 'plugin-support' ? 'Cells: <code>yes</code>, <code>no</code>, <code>?</code>, <code>~ words</code>, <code>+ words</code>, optional <code>[1]</code> footnote mark. Flags: au3 intel star every.' : ''}</div>
      <div class="err" id="dtWarn">${warnings.map(h).join('\n')}</div>`;
    applyFilter();
  }
  function applyFilter() {
    const q = filter.trim().toLowerCase();
    let shown = 0;
    el.querySelectorAll('tbody tr').forEach((tr) => {
      const hit = !q || rows[+tr.dataset.r].some((v) => String(v).toLowerCase().includes(q));
      tr.hidden = !hit;
      if (hit) shown++;
    });
    const c = el.querySelector('#dtCount');
    if (c) c.textContent = `${shown} of ${rows.length} rows`;
  }

  const blank = () => cols.map(() => '');
  const focusCell = (r, c) => el.querySelector(`input[data-r="${r}"][data-c="${c}"]`)?.focus();
  const rowSel = () => (sel.r >= 0 ? sel.r : rows.length - 1);

  async function save() {
    try {
      const r = await put(`/api/data/${name}`, { columns: cols, rows });
      warnings = r.warnings;
      setDirty(false);
      el.querySelector('#dtWarn').textContent = warnings.join('\n');
      toast(warnings.length ? `Saved with ${warnings.length} warning(s).` : 'Table saved', !!warnings.length);
      tables = (await api('/api/data')).tables;
    } catch (e) {
      toast(e.message, true);
    }
  }

  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'dtFilter') {
      filter = t.value;
      return applyFilter();
    }
    if (t.dataset.r == null) return;
    const r = +t.dataset.r,
      c = +t.dataset.c;
    rows[r][c] = t.value;
    setDirty(true);
    t.classList.toggle('bad', badCell(r, c));
  });
  el.addEventListener('focusin', (e) => {
    const t = e.target;
    if (t.dataset.r == null) return;
    sel = { r: +t.dataset.r, c: +t.dataset.c };
    el.querySelectorAll('tr.selr').forEach((x) => x.classList.remove('selr'));
    t.closest('tr').classList.add('selr');
    el.querySelectorAll('th.selc').forEach((x) => x.classList.remove('selc'));
    el.querySelector(`th[data-hc="${sel.c}"]`)?.classList.add('selc');
  });
  el.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t.dataset.r == null) return;
    const r = +t.dataset.r,
      c = +t.dataset.c;
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      focusCell(r + 1, c);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusCell(r - 1, c);
    } else if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault();
      e.stopPropagation();
      save();
    }
  });
  // Paste a block from a spreadsheet: tab-separated columns, line-separated rows.
  el.addEventListener('paste', (e) => {
    const t = e.target;
    if (t.dataset.r == null) return;
    const text = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(text.replace(/\n$/, ''))) return;
    e.preventDefault();
    const lines = text
      .replace(/\r/g, '')
      .replace(/\n$/, '')
      .split('\n')
      .map((l) => l.split('\t'));
    const r0 = +t.dataset.r,
      c0 = +t.dataset.c;
    lines.forEach((cells, i) => {
      while (rows.length <= r0 + i) rows.push(blank());
      cells.forEach((v, j) => {
        if (c0 + j < cols.length) rows[r0 + i][c0 + j] = v;
      });
    });
    setDirty(true);
    draw();
    focusCell(r0, c0);
  });
  el.addEventListener('change', async (e) => {
    if (e.target.id === 'dtSel') {
      if (dirty && !confirm('This table has unsaved changes. Switch anyway?')) return draw();
      await loadList(e.target.value);
    }
  });

  const fileIn = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,text/csv' });
  fileIn.onchange = async () => {
    const f = fileIn.files[0];
    if (!f) return;
    const { parseCsv } = await import('/editor/csv.js');
    const grid = parseCsv(await f.text());
    if (!grid.length) return toast('That CSV is empty.', true);
    const base =
      f.name
        .replace(/\.csv$/i, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'table';
    const n = await askText('Import CSV', 'Table name (letters, numbers, dashes)', base);
    if (!n) return;
    const [head, ...body] = grid;
    try {
      const exists = tables.some((t) => t.name === n);
      if (exists && !confirm(`Replace the table “${n}” with this file? The old one goes to the site’s trash folder.`)) return;
      await put(`/api/data/${n}${exists ? '?replace=1' : ''}`, {
        columns: head,
        rows: body.map((r) => head.map((_, i) => r[i] ?? '')),
      });
      await loadList(n);
      toast(`Imported “${h(n)}”`);
    } catch (err) {
      toast(err.message, true);
    }
    fileIn.value = '';
  };

  el.addEventListener('click', async (e) => {
    const id = e.target.id;
    const hc = e.target.closest('[data-hc]'),
      rn = e.target.closest('[data-rn]');
    if (hc) {
      sel.c = +hc.dataset.hc;
      el.querySelectorAll('th.selc').forEach((x) => x.classList.remove('selc'));
      hc.classList.add('selc');
      return;
    }
    if (rn) {
      sel.r = +rn.dataset.rn;
      el.querySelectorAll('tr.selr').forEach((x) => x.classList.remove('selr'));
      rn.closest('tr').classList.add('selr');
      return;
    }
    if (id === 'dtNew') {
      const n = await askText('New table', 'Table name (lowercase letters, numbers, dashes)');
      if (!n) return;
      const colsText = await askText('New table', 'Column names, separated by commas', 'name,value');
      if (!colsText) return;
      try {
        await put(`/api/data/${n}?new=1`, {
          columns: colsText
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
          rows: [],
        });
        await loadList(n);
      } catch (err) {
        toast(err.message, true);
      }
    } else if (id === 'dtImport') fileIn.click();
    else if (id === 'dtExport') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csvOf()], { type: 'text/csv' }));
      a.download = `${name}.csv`;
      a.click();
    } else if (id === 'dtDelete') {
      if (confirm(`Delete table “${name}”? This cannot be undone.`)) {
        await api(`/api/data/${name}`, { method: 'DELETE' });
        name = null;
        await loadList();
      }
    } else if (id === 'dtSave') save();
    else if (id === 'dtAdd') {
      rows.push(rows.length ? [...rows[rows.length - 1]] : blank());
      setDirty(true);
      draw();
      el.querySelector('.dt-wrap').scrollTop = 1e9;
      focusCell(rows.length - 1, 0);
    } else if (id === 'dtAddBelow') {
      const r = rowSel();
      if (r < 0) return;
      rows.splice(r + 1, 0, [...rows[r]]);
      setDirty(true);
      sel.r = r + 1;
      draw();
      focusCell(r + 1, Math.max(sel.c, 0));
    } else if (id === 'dtDelRow') {
      if (sel.r < 0) return toast('Click a row number first.', true);
      rows.splice(sel.r, 1);
      sel.r = -1;
      setDirty(true);
      draw();
    } else if (id === 'dtFill') {
      const { r, c } = sel;
      if (r > 0 && c >= 0) {
        rows[r][c] = rows[r - 1][c];
        setDirty(true);
        const i = el.querySelector(`input[data-r="${r}"][data-c="${c}"]`);
        i.value = rows[r][c];
        i.classList.toggle('bad', badCell(r, c));
        focusCell(Math.min(r + 1, rows.length - 1), c);
      }
    } else if (id === 'dtFillCol') {
      const { r, c } = sel;
      if (r < 0 || c < 0) return toast('Click a cell first.', true);
      const mi = cols.indexOf('maker');
      for (let i = r + 1; i < rows.length; i++) {
        if (mi >= 0 && rows[i][mi] !== rows[r][mi]) break;
        rows[i][c] = rows[r][c];
      }
      setDirty(true);
      draw();
      focusCell(r, c);
    } else if (id === 'dtAddCol') {
      const n = await askText('Add column', 'Column name');
      if (!n) return;
      cols.push(n.trim());
      rows.forEach((r) => r.push(''));
      setDirty(true);
      draw();
    } else if (id === 'dtRenCol') {
      if (sel.c < 0) return toast('Click a column heading first.', true);
      const n = await askText('Rename column', 'Column name', cols[sel.c]);
      if (!n) return;
      cols[sel.c] = n.trim();
      setDirty(true);
      draw();
    } else if (id === 'dtDelCol') {
      if (sel.c < 0) return toast('Click a column heading first.', true);
      if (!confirm(`Delete column “${cols[sel.c]}”?`)) return;
      cols.splice(sel.c, 1);
      rows.forEach((r) => r.splice(sel.c, 1));
      sel.c = -1;
      setDirty(true);
      draw();
    }
  });

  loadList();
  return { dirty: () => dirty };
}
