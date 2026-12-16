// Table Builder editor: a full-screen overlay with a Content mode and a Style mode.
// Data model (props.data): { rows, cols, cells[r][c], rowStyle[r], colStyle[c] }
//   cell = { t: ''|'text'|'icon'|'text_icon'|'image'|'button', text, icon, pos, image, alt, link, btn, btnsmall,
//            style:{size,bold,italic,align,valign,color,bg,nowrap,width,transform}, cs, rs, cover }
// A merged cell keeps cs/rs on its top-left cell; the cells it covers are { cover: true }.

const ICONS =
  'album arrow-down arrow-left arrow-right arrow-up bag ban bell bolt bookmark calendar camera cart check chevron-down chevron-left chevron-right chevron-up clock close cloud-download cloud-upload code cog comment copy credit-card database desktop download expand eye file file-pdf file-text folder future git-branch grid happy heart history home image info laptop link link-external list location lock mail menu minus minus-circle more nut pencil phone play plus plus-circle print question refresh search server settings star tag thumbnails trash triangle-down triangle-up unlock upload user users video-camera warning world'.split(
    ' ',
  );

const empty = () => ({});
export const blankData = (rows = 3, cols = 3) => ({
  rows,
  cols,
  cells: Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (r === 0 ? { t: 'text', text: `Heading ${c + 1}` } : { t: 'text', text: '' })),
  ),
  rowStyle: [],
  colStyle: [],
});

// structure helpers (pure)
const clone = (x) => JSON.parse(JSON.stringify(x));
function anchorOf(cells, r, c) {
  if (!cells[r][c].cover) return [r, c];
  for (let r0 = r; r0 >= 0; r0--)
    for (let c0 = c; c0 >= 0; c0--) {
      const x = cells[r0][c0];
      if (!x.cover && r0 + (x.rs || 1) > r && c0 + (x.cs || 1) > c) return [r0, c0];
    }
  return [r, c];
}
// Grow a rectangle until it no longer cuts through a merged cell.
function expand(cells, rc) {
  let { r1, c1, r2, c2 } = rc,
    again = true;
  while (again) {
    again = false;
    for (let r = r1; r <= r2; r++)
      for (let c = c1; c <= c2; c++) {
        const [ar, ac] = anchorOf(cells, r, c),
          a = cells[ar][ac];
        const er = ar + (a.rs || 1) - 1,
          ec = ac + (a.cs || 1) - 1;
        if (ar < r1) {
          r1 = ar;
          again = true;
        }
        if (ac < c1) {
          c1 = ac;
          again = true;
        }
        if (er > r2) {
          r2 = er;
          again = true;
        }
        if (ec > c2) {
          c2 = ec;
          again = true;
        }
      }
  }
  return { r1, c1, r2, c2 };
}
function transpose(d) {
  const cells = Array.from({ length: d.cols }, (_, c) =>
    Array.from({ length: d.rows }, (_, r) => {
      const x = { ...d.cells[r][c] };
      const cs = x.cs,
        rs = x.rs;
      delete x.cs;
      delete x.rs;
      if (rs > 1) x.cs = rs;
      if (cs > 1) x.rs = cs;
      return x;
    }),
  );
  return { rows: d.cols, cols: d.rows, cells, rowStyle: d.colStyle || [], colStyle: d.rowStyle || [] };
}
function insertRow(d, at) {
  const cover = new Set();
  const row = Array.from({ length: d.cols }, () => empty());
  if (at > 0 && at < d.rows) {
    for (let c = 0; c < d.cols; c++) {
      if (d.cells[at][c].cover) {
        const [ar, ac] = anchorOf(d.cells, at, c);
        if (ar < at) {
          cover.add(`${ar},${ac}`);
          row[c] = { cover: true };
        }
      }
    }
    for (const k of cover) {
      const [ar, ac] = k.split(',').map(Number);
      d.cells[ar][ac].rs = (d.cells[ar][ac].rs || 1) + 1;
    }
  }
  d.cells.splice(at, 0, row);
  d.rowStyle.splice(at, 0, undefined);
  d.rows++;
}
function deleteRow(d, at) {
  if (d.rows <= 1) return;
  const touched = new Set();
  for (let c = 0; c < d.cols; c++) {
    const x = d.cells[at][c];
    if (x.cover) {
      const [ar, ac] = anchorOf(d.cells, at, c);
      const k = `${ar},${ac}`;
      if (!touched.has(k)) {
        touched.add(k);
        d.cells[ar][ac].rs--;
        if (d.cells[ar][ac].rs <= 1) delete d.cells[ar][ac].rs;
      }
    } else if ((x.rs || 1) > 1) {
      const n = { ...x, rs: x.rs - 1 };
      if (n.rs <= 1) delete n.rs;
      delete n.cover;
      d.cells[at + 1][c] = n;
    }
  }
  d.cells.splice(at, 1);
  d.rowStyle.splice(at, 1);
  d.rows--;
}
const insertCol = (d, at) => {
  const t = transpose(d);
  insertRow(t, at);
  Object.assign(d, transpose(t));
};
const deleteCol = (d, at) => {
  const t = transpose(d);
  deleteRow(t, at);
  Object.assign(d, transpose(t));
};
function merge(d, rc) {
  const { r1, c1, r2, c2 } = expand(d.cells, rc);
  if (r1 === r2 && c1 === c2) return null;
  const a = d.cells[r1][c1];
  for (let r = r1; r <= r2; r++)
    for (let c = c1; c <= c2; c++) {
      if (r === r1 && c === c1) continue;
      const x = d.cells[r][c];
      if (!x.cover && !a.t && x.t) Object.assign(a, { ...x, cs: 0, rs: 0 });
      d.cells[r][c] = { cover: true };
    }
  a.cs = c2 - c1 + 1;
  a.rs = r2 - r1 + 1;
  if (a.cs === 1) delete a.cs;
  if (a.rs === 1) delete a.rs;
  return { r1, c1, r2, c2 };
}
function split(d, r, c) {
  const [ar, ac] = anchorOf(d.cells, r, c),
    a = d.cells[ar][ac];
  const cs = a.cs || 1,
    rs = a.rs || 1;
  for (let rr = ar; rr < ar + rs; rr++) for (let cc = ac; cc < ac + cs; cc++) if (rr !== ar || cc !== ac) d.cells[rr][cc] = empty();
  delete a.cs;
  delete a.rs;
}

// mount
export function openTableEditor({ data, headerRows = 0, headerCols = 0, pickMedia, h, onApply }) {
  const D = clone(data && data.cells ? data : blankData());
  D.rowStyle ||= [];
  D.colStyle ||= [];
  let mode = 'content';
  let sel = { r1: 0, c1: 0, r2: 0, c2: 0, kind: 'cell' }; // kind: cell | row | col | all
  let dirty = false,
    dragging = false;

  const ov = document.createElement('div');
  ov.id = 'tbl-ov';
  document.body.appendChild(ov);
  ov.innerHTML = `<div class="tb-win" role="dialog" aria-modal="true" aria-label="Table editor">
    <header>
      <b>Table</b>
      <div class="seg" id="tb-mode"><button data-mode="content" class="on">Content</button><button data-mode="style">Style</button></div>
      <span class="sep"></span>
      <div class="tb-tools" id="tb-tools"></div>
      <span class="grow"></span>
      <button class="btn" id="tb-cancel">Cancel</button><button class="btn primary" id="tb-apply">Apply</button>
    </header>
    <div class="tb-main"><div class="tb-gridwrap" id="tb-grid"></div><aside class="tb-insp" id="tb-insp"></aside></div>
  </div>`;
  const $ = (s) => ov.querySelector(s);

  const colName = (c) => {
    let s = '',
      n = c;
    do {
      s = String.fromCharCode(65 + (n % 26)) + s;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return s;
  };
  const inSel = (r, c) => r >= sel.r1 && r <= sel.r2 && c >= sel.c1 && c <= sel.c2;
  const eff = (r, c) => ({ ...(D.colStyle[c] || {}), ...(D.rowStyle[r] || {}), ...(D.cells[r][c].style || {}) });
  const firstCell = () => {
    const [ar, ac] = anchorOf(D.cells, sel.r1, sel.c1);
    return { r: ar, c: ac, cell: D.cells[ar][ac] };
  };
  const touch = () => {
    dirty = true;
  };

  /* grid */
  const BG = { default: '#fff', muted: '#f8f8f8', primary: '#1e87f0', secondary: '#222' };
  const TINT = {
    primary: 'rgba(30,135,240,.14)',
    success: 'rgba(50,210,150,.16)',
    warning: 'rgba(250,160,90,.18)',
    danger: 'rgba(240,80,110,.14)',
  };
  const TXT = {
    muted: '#999',
    emphasis: '#333',
    primary: '#1e87f0',
    secondary: '#222',
    success: '#32d296',
    warning: '#faa05a',
    danger: '#f0506e',
  };
  function preview(cell) {
    const t = cell.t;
    const ic = (n) => `<span class="ico" uk-icon="icon: ${h(n)}; ratio: .85"></span>`;
    const tx = h(cell.text || '').replace(/\n/g, '<br>');
    if (t === 'text') return tx || '<i class="mute">empty</i>';
    if (t === 'icon') return cell.icon ? ic(cell.icon) : '<i class="mute">no icon</i>';
    if (t === 'text_icon')
      return cell.pos === 'right' ? `${tx} ${cell.icon ? ic(cell.icon) : ''}` : `${cell.icon ? ic(cell.icon) : ''} ${tx}`;
    if (t === 'image')
      return cell.image ? `<img src="/${h(cell.image)}" alt="" style="max-height:28px;max-width:100%">` : '<i class="mute">no image</i>';
    if (t === 'button') return `<span class="fakebtn b-${h(cell.btn || 'default')}">${tx || 'Button'}</span>`;
    return '';
  }
  function drawGrid() {
    let html = `<table class="tb-grid"><thead><tr><th class="corner" data-all title="Select all"></th>${Array.from({ length: D.cols }, (_, c) => `<th class="ch ${sel.kind === 'col' && c >= sel.c1 && c <= sel.c2 ? 'on' : ''}" data-ch="${c}">${colName(c)}</th>`).join('')}</tr></thead><tbody>`;
    for (let r = 0; r < D.rows; r++) {
      html += `<tr><th class="rh ${sel.kind === 'row' && r >= sel.r1 && r <= sel.r2 ? 'on' : ''}" data-rh="${r}">${r + 1}</th>`;
      for (let c = 0; c < D.cols; c++) {
        const cell = D.cells[r][c];
        if (cell.cover) continue;
        const st = eff(r, c);
        const css = [
          st.bg && `background:${BG[st.bg]}`,
          st.tint && `box-shadow:inset 0 0 0 999px ${TINT[st.tint]}`,
          st.accent && `border-bottom:2px solid ${TXT[st.accent]}`,
          st.edge && 'border-left:2px solid #99a',
          (st.bg === 'primary' || st.bg === 'secondary') && 'color:#fff',
          st.color && `color:${TXT[st.color]}`,
          st.bold === 'bold' && 'font-weight:700',
          st.italic && 'font-style:italic',
          st.align && `text-align:${st.align}`,
          st.valign && `vertical-align:${st.valign}`,
          st.size === 'small' && 'font-size:11px',
          st.size === 'large' && 'font-size:16px',
          st.nowrap && 'white-space:nowrap',
        ]
          .filter(Boolean)
          .join(';');
        const head = r < headerRows || c < headerCols;
        html += `<td data-r="${r}" data-c="${c}" ${cell.cs > 1 ? `colspan="${cell.cs}"` : ''} ${cell.rs > 1 ? `rowspan="${cell.rs}"` : ''} class="${head ? 'hd' : ''} ${inSel(r, c) ? 'sel' : ''}" style="${css}">${preview(cell)}</td>`;
      }
      html += '</tr>';
    }
    $('#tb-grid').innerHTML = html + '</tbody></table>';
    window.UIkit?.update?.($('#tb-grid'));
  }

  /* toolbar */
  function drawTools() {
    const a = firstCell();
    const merged = (a.cell.cs || 1) > 1 || (a.cell.rs || 1) > 1;
    const multi = sel.r1 !== sel.r2 || sel.c1 !== sel.c2;
    $('#tb-tools').innerHTML = `
      <button class="btn small" data-op="rowAbove">+ Row above</button><button class="btn small" data-op="rowBelow">+ Row below</button><button class="btn small" data-op="delRow" ${D.rows < 2 ? 'disabled' : ''}>Delete row</button>
      <span class="sep"></span>
      <button class="btn small" data-op="colLeft">+ Col left</button><button class="btn small" data-op="colRight">+ Col right</button><button class="btn small" data-op="delCol" ${D.cols < 2 ? 'disabled' : ''}>Delete col</button>
      <span class="sep"></span>
      <button class="btn small" data-op="merge" ${multi ? '' : 'disabled'}>Merge</button><button class="btn small" data-op="split" ${merged ? '' : 'disabled'}>Split</button>`;
  }

  /* inspector */
  const opt = (v, cur, label) => `<option value="${h(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${h(label)}</option>`;
  function selLabel() {
    if (sel.kind === 'all') return 'Whole table (all columns)';
    if (sel.kind === 'row') return sel.r1 === sel.r2 ? `Row ${sel.r1 + 1}` : `Rows ${sel.r1 + 1}–${sel.r2 + 1}`;
    if (sel.kind === 'col') return sel.c1 === sel.c2 ? `Column ${colName(sel.c1)}` : `Columns ${colName(sel.c1)}–${colName(sel.c2)}`;
    if (sel.r1 === sel.r2 && sel.c1 === sel.c2) return `Cell ${colName(sel.c1)}${sel.r1 + 1}`;
    return `Cells ${colName(sel.c1)}${sel.r1 + 1}:${colName(sel.c2)}${sel.r2 + 1}`;
  }
  function drawInspector() {
    const el = $('#tb-insp');
    if (mode === 'content') {
      const { r, c, cell } = firstCell();
      const t = cell.t || '';
      const needText = ['text', 'text_icon', 'button'].includes(t);
      const needIcon = ['icon', 'text_icon'].includes(t);
      el.innerHTML = `<div class="ti-h">${h(`Cell ${colName(c)}${r + 1}`)}${cell.cs > 1 || cell.rs > 1 ? ` <small>merged ${cell.cs || 1}×${cell.rs || 1}</small>` : ''}</div>
        <label>Content<select data-f="t">${[
          ['', 'Empty'],
          ['text', 'Text'],
          ['icon', 'Icon'],
          ['text_icon', 'Text with icon'],
          ['image', 'Image'],
          ['button', 'Button'],
        ]
          .map(([v, l]) => opt(v, t, l))
          .join('')}</select></label>
        ${needText ? `<label>${t === 'button' ? 'Button label' : 'Text'}<textarea data-f="text" rows="${t === 'button' ? 1 : 4}">${h(cell.text || '')}</textarea></label>${t !== 'button' ? '<div class="hint">Plain text; simple HTML such as &lt;strong&gt; or &lt;a&gt; works, and {{variables}} are filled in on build.</div>' : ''}` : ''}
        ${
          needIcon
            ? `<label>Icon<input data-f="icon" list="tb-icons" value="${h(cell.icon || '')}" placeholder="check, close, star…"></label>
          <div class="iconpick">${ICONS.map((n) => `<button type="button" data-icon="${n}" title="${n}" class="${cell.icon === n ? 'on' : ''}"><span uk-icon="icon: ${n}; ratio: .85"></span></button>`).join('')}</div>
          <datalist id="tb-icons">${ICONS.map((n) => `<option value="${n}">`).join('')}</datalist>`
            : ''
        }
        ${t === 'text_icon' ? `<label>Icon position<select data-f="pos">${opt('', cell.pos, 'Before the text')}${opt('right', cell.pos, 'After the text')}</select></label>` : ''}
        ${t === 'icon' ? `<label>Accessible name<input data-f="alt" value="${h(cell.alt || '')}" placeholder="e.g. Supported (leave empty if decorative)"></label>` : ''}
        ${
          t === 'image'
            ? `<label>Image<div class="row2">${cell.image ? `<img class="thumb" src="/${h(cell.image)}" alt="">` : ''}<input data-f="image" value="${h(cell.image || '')}" placeholder="media/…"><button class="btn small" type="button" data-pickimg>Choose</button></div></label>
          <label>Alt text<input data-f="alt" value="${h(cell.alt || '')}"></label>
          <label>Width (px, optional)<input data-f="imgw" type="number" value="${h(cell.imgw || '')}"></label>`
            : ''
        }
        ${
          t === 'button'
            ? `<label>Link<input data-f="link" value="${h(cell.link || '')}" placeholder="/page, https://…"></label>
          <label>Button style<select data-f="btn">${['default', 'primary', 'secondary', 'danger', 'text', 'link'].map((v) => opt(v, cell.btn || 'default', v[0].toUpperCase() + v.slice(1))).join('')}</select></label>
          <label class="chk"><input type="checkbox" data-f="btnsmall" ${cell.btnsmall ? 'checked' : ''}> Small button</label>`
            : ''
        }
        <div class="hint" style="margin-top:14px">Switch to <b>Style</b> to change look (size, bold, alignment, colours, widths) for a cell, a range, a row or a column. Click a row number or column letter to select the whole row or column.</div>`;
      window.UIkit?.update?.(el);
    } else {
      const target = sel.kind === 'row' ? 'row' : sel.kind === 'col' || sel.kind === 'all' ? 'col' : 'cell';
      const st = currentStyle();
      const S = (k, label, options) =>
        `<label>${label}<select data-s="${k}">${opt('', st[k], '— inherit —')}${options.map(([v, l]) => opt(v, st[k], l)).join('')}</select></label>`;
      el.innerHTML = `<div class="ti-h">Style · ${h(selLabel())}</div>
        <div class="hint" style="margin:0 0 10px">${target === 'cell' ? 'Applies to the selected cell(s) only and overrides row and column styles.' : target === 'row' ? 'Applies to every cell in the row. Cell styles override it.' : 'Applies to every cell in the column. Row and cell styles override it.'}</div>
        ${S('size', 'Text size', [
          ['small', 'Small'],
          ['large', 'Large'],
        ])}
        ${S('bold', 'Weight', [
          ['bold', 'Bold'],
          ['normal', 'Normal'],
        ])}
        <label class="chk"><input type="checkbox" data-s="italic" ${st.italic ? 'checked' : ''}> Italic</label>
        <label class="chk"><input type="checkbox" data-s="nowrap" ${st.nowrap ? 'checked' : ''}> No line wrapping</label>
        ${S('transform', 'Letter case', [
          ['uppercase', 'Uppercase'],
          ['lowercase', 'Lowercase'],
          ['capitalize', 'Capitalize'],
        ])}
        ${S('align', 'Horizontal alignment', [
          ['left', 'Left'],
          ['center', 'Center'],
          ['right', 'Right'],
        ])}
        ${S('valign', 'Vertical alignment', [
          ['top', 'Top'],
          ['middle', 'Middle'],
          ['bottom', 'Bottom'],
        ])}
        ${S('color', 'Text colour', [
          ['muted', 'Muted'],
          ['emphasis', 'Emphasis'],
          ['primary', 'Primary'],
          ['secondary', 'Secondary'],
          ['success', 'Success'],
          ['warning', 'Warning'],
          ['danger', 'Danger'],
        ])}
        ${S('bg', 'Background', [
          ['default', 'Default'],
          ['muted', 'Muted'],
          ['primary', 'Primary'],
          ['secondary', 'Secondary'],
        ])}
        ${S('tint', 'Tint (soft colour wash)', [
          ['primary', 'Primary'],
          ['success', 'Success'],
          ['warning', 'Warning'],
          ['danger', 'Danger'],
        ])}
        ${S('accent', 'Coloured line under the cell', [
          ['primary', 'Primary'],
          ['success', 'Success'],
          ['warning', 'Warning'],
          ['danger', 'Danger'],
        ])}
        <label class="chk"><input type="checkbox" data-s="edge" ${st.edge ? 'checked' : ''}> Divider line on the left edge</label>
        ${
          target === 'col' || (sel.kind === 'cell' && sel.r1 === 0)
            ? S('width', target === 'col' ? 'Column width' : 'Column width (set on the column)', [
                ['shrink', 'Shrink to content'],
                ['expand', 'Expand'],
                ['1-2', '1/2'],
                ['1-3', '1/3'],
                ['2-3', '2/3'],
                ['1-4', '1/4'],
                ['3-4', '3/4'],
                ['1-5', '1/5'],
                ['1-6', '1/6'],
              ])
            : ''
        }
        <button class="btn small" id="tb-clearstyle" style="margin-top:12px">Clear style of selection</button>`;
    }
  }

  /* style read/write for the current selection */
  function styleTargets() {
    const out = [];
    if (sel.kind === 'row')
      for (let r = sel.r1; r <= sel.r2; r++)
        out.push({
          get: () => D.rowStyle[r] || {},
          set: (s) => {
            D.rowStyle[r] = s;
          },
        });
    else if (sel.kind === 'col' || sel.kind === 'all')
      for (let c = sel.c1; c <= sel.c2; c++)
        out.push({
          get: () => D.colStyle[c] || {},
          set: (s) => {
            D.colStyle[c] = s;
          },
        });
    else {
      const seen = new Set();
      for (let r = sel.r1; r <= sel.r2; r++)
        for (let c = sel.c1; c <= sel.c2; c++) {
          const [ar, ac] = anchorOf(D.cells, r, c),
            k = `${ar},${ac}`;
          if (seen.has(k)) continue;
          seen.add(k);
          out.push({
            get: () => D.cells[ar][ac].style || {},
            set: (s) => {
              D.cells[ar][ac].style = s;
            },
          });
        }
    }
    return out;
  }
  function currentStyle() {
    const t = styleTargets();
    return t.length ? t[0].get() : {};
  }
  function setStyle(key, val) {
    for (const t of styleTargets()) {
      const s = { ...t.get() };
      if (val === '' || val === false || val == null) delete s[key];
      else s[key] = val;
      t.set(s);
    }
    touch();
    drawGrid();
  }

  /* selection */
  function setSel(r1, c1, r2, c2, kind = 'cell') {
    const n = { r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2), kind };
    sel = kind === 'cell' ? { ...expand(D.cells, n), kind } : n;
    drawGrid();
    drawTools();
    drawInspector();
  }

  /* structural operations */
  function op(name) {
    const { r: ar, c: ac } = firstCell();
    switch (name) {
      case 'rowAbove':
        insertRow(D, sel.r1);
        setSel(sel.r1, sel.c1, sel.r1, sel.c2, sel.kind === 'row' ? 'row' : 'cell');
        break;
      case 'rowBelow':
        insertRow(D, sel.r2 + 1);
        setSel(sel.r2 + 1, sel.c1, sel.r2 + 1, sel.c2, sel.kind === 'row' ? 'row' : 'cell');
        break;
      case 'colLeft':
        insertCol(D, sel.c1);
        setSel(sel.r1, sel.c1, sel.r2, sel.c1, sel.kind === 'col' ? 'col' : 'cell');
        break;
      case 'colRight':
        insertCol(D, sel.c2 + 1);
        setSel(sel.r1, sel.c2 + 1, sel.r2, sel.c2 + 1, sel.kind === 'col' ? 'col' : 'cell');
        break;
      case 'delRow':
        for (let r = sel.r2; r >= sel.r1; r--) deleteRow(D, r);
        setSel(Math.min(sel.r1, D.rows - 1), sel.c1, Math.min(sel.r1, D.rows - 1), sel.c2, 'cell');
        break;
      case 'delCol':
        for (let c = sel.c2; c >= sel.c1; c--) deleteCol(D, c);
        setSel(sel.r1, Math.min(sel.c1, D.cols - 1), sel.r2, Math.min(sel.c1, D.cols - 1), 'cell');
        break;
      case 'merge': {
        const m = merge(D, sel);
        if (m) setSel(m.r1, m.c1, m.r1, m.c1);
        break;
      }
      case 'split':
        split(D, ar, ac);
        setSel(ar, ac, ar, ac);
        break;
    }
    touch();
  }

  /* events */
  ov.addEventListener('mousedown', (e) => {
    const td = e.target.closest('td[data-r]');
    if (td) {
      const r = +td.dataset.r,
        c = +td.dataset.c;
      if (e.shiftKey) setSel(sel.r1, sel.c1, r, c);
      else setSel(r, c, r, c);
      dragging = { r, c };
      return;
    }
    const rh = e.target.closest('[data-rh]');
    if (rh) {
      const r = +rh.dataset.rh;
      const a = e.shiftKey ? sel.r1 : r;
      setSel(a, 0, r, D.cols - 1, 'row');
      return;
    }
    const ch = e.target.closest('[data-ch]');
    if (ch) {
      const c = +ch.dataset.ch;
      const a = e.shiftKey ? sel.c1 : c;
      setSel(0, a, D.rows - 1, c, 'col');
      return;
    }
    if (e.target.closest('[data-all]')) setSel(0, 0, D.rows - 1, D.cols - 1, 'all');
  });
  ov.addEventListener('mouseover', (e) => {
    if (!dragging) return;
    const td = e.target.closest('td[data-r]');
    if (td && sel.kind === 'cell') {
      const r = +td.dataset.r,
        c = +td.dataset.c;
      const n = expand(D.cells, {
        r1: Math.min(dragging.r, r),
        c1: Math.min(dragging.c, c),
        r2: Math.max(dragging.r, r),
        c2: Math.max(dragging.c, c),
      });
      if (n.r1 !== sel.r1 || n.c1 !== sel.c1 || n.r2 !== sel.r2 || n.c2 !== sel.c2) {
        sel = { ...n, kind: 'cell' };
        drawGrid();
        drawTools();
        drawInspector();
      }
    }
  });
  const onUp = () => {
    dragging = false;
  };
  window.addEventListener('mouseup', onUp);
  const cleanup = () => {
    window.removeEventListener('mouseup', onUp);
    document.removeEventListener('keydown', onKey, true);
    ov.remove();
  };

  ov.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) {
      mode = m.dataset.mode;
      ov.querySelectorAll('#tb-mode button').forEach((b) => b.classList.toggle('on', b === m));
      drawInspector();
      return;
    }
    const o = e.target.closest('[data-op]');
    if (o) {
      op(o.dataset.op);
      return;
    }
    const ib = e.target.closest('[data-icon]');
    if (ib) {
      firstCell().cell.icon = ib.dataset.icon;
      touch();
      drawGrid();
      drawInspector();
      return;
    }
    if (e.target.closest('[data-pickimg]')) {
      const v = await pickMedia();
      if (v) {
        firstCell().cell.image = v;
        touch();
        drawGrid();
        drawInspector();
      }
      return;
    }
    if (e.target.id === 'tb-clearstyle') {
      for (const t of styleTargets()) t.set({});
      touch();
      drawGrid();
      drawInspector();
      return;
    }
    if (e.target.id === 'tb-cancel') {
      if (dirty && !confirm('Discard your changes to this table?')) return;
      cleanup();
      return;
    }
    if (e.target.id === 'tb-apply') {
      onApply(clone(D));
      cleanup();
    }
  });
  // Content fields
  ov.addEventListener('input', (e) => {
    const f = e.target.dataset.f;
    if (!f) return;
    const cell = firstCell().cell;
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (f === 't') return; // handled on change
    if (v === '' || v === false) delete cell[f];
    else cell[f] = f === 'imgw' ? Number(v) : v;
    touch();
    drawGrid();
  });
  ov.addEventListener('change', (e) => {
    const f = e.target.dataset.f,
      s = e.target.dataset.s;
    if (f === 't') {
      const cell = firstCell().cell;
      cell.t = e.target.value;
      if (!cell.t) {
        for (const k of ['text', 'icon', 'pos', 'image', 'alt', 'link', 'btn', 'btnsmall', 'imgw']) delete cell[k];
      }
      touch();
      drawGrid();
      drawInspector();
    } else if (f && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) {
      const cell = firstCell().cell,
        v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (v === '' || v === false) delete cell[f];
      else cell[f] = v;
      touch();
      drawGrid();
    } else if (s) {
      setStyle(s, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
    }
  });
  ov.addEventListener('dblclick', (e) => {
    if (e.target.closest('td[data-r]')) {
      mode = 'content';
      ov.querySelectorAll('#tb-mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === 'content'));
      drawInspector();
      ov.querySelector('#tb-insp textarea,#tb-insp input[data-f]')?.focus();
    }
  });
  function onKey(e) {
    if (e.target.matches('input,textarea,select')) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    const k = e.key;
    if (k === 'Escape') {
      ov.querySelector('#tb-cancel').click();
      e.stopPropagation();
      return;
    }
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    let r = d[0] > 0 ? sel.r2 : sel.r1,
      c = d[1] > 0 ? sel.c2 : sel.c1;
    r = Math.max(0, Math.min(D.rows - 1, r + d[0]));
    c = Math.max(0, Math.min(D.cols - 1, c + d[1]));
    if (e.shiftKey) setSel(sel.r1, sel.c1, r, c);
    else setSel(r, c, r, c);
  }
  document.addEventListener('keydown', onKey, true);

  // Real icons in the editor: load UIkit once.
  const needUIkit = !window.UIkit;
  const loadScript = (src) =>
    new Promise((res) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = res;
      document.head.appendChild(s);
    });
  setSel(0, 0, 0, 0);
  if (needUIkit)
    loadScript('/js/uikit.min.js')
      .then(() => loadScript('/js/uikit-icons.min.js'))
      .then(() => {
        drawGrid();
        drawInspector();
      });
}
