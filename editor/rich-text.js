// A small visual (WYSIWYG) editor for text fields, with a Visual / HTML tab switch.
// The <textarea> inside stays the source of truth, so the panel's normal change handling keeps working.
const BLOCKS = /<(p|ul|ol|h[1-6]|div|blockquote|table|figure)[\s>]/i;
let lastTab = 'visual';

export const displayHtml = (s = '', inline = false) => {
  if (!s.trim()) return '';
  if (inline || BLOCKS.test(s)) return s;
  return s.trim().split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
};

// Clean up what the browser's editing commands produce.
function tidy(html, inline = false) {
  const d = document.createElement('div');
  d.innerHTML = html;
  const swap = (from, to) => d.querySelectorAll(from).forEach((el) => { const n = document.createElement(to); n.innerHTML = el.innerHTML; for (const a of el.attributes) n.setAttribute(a.name, a.value); el.replaceWith(n); });
  swap('b', 'strong'); swap('i', 'em'); swap('strike', 's');
  d.querySelectorAll('[style]').forEach((el) => {
    const ta = el.style.textAlign;
    el.removeAttribute('style');
    if (ta && ta !== 'left' && ta !== 'start') el.classList.add(`uk-text-${ta}`);
  });
  d.querySelectorAll('tm-more').forEach((el) => el.removeAttribute('contenteditable'));
  if (inline) d.querySelectorAll('p, div').forEach((el) => { el.replaceWith(...el.childNodes, document.createElement('br')); });
  d.querySelectorAll('font, span:not([class])').forEach((el) => el.replaceWith(...el.childNodes));
  d.querySelectorAll('[class=""]').forEach((el) => el.removeAttribute('class'));
  if (!d.textContent.trim() && !d.querySelector('img, hr, iframe')) return '';
  if (inline) return d.innerHTML.replace(/(<br>)+$/, '').trim();
  return d.innerHTML.replace(/<p><br><\/p>/g, '').replace(/<\/(p|ul|ol|h[1-6]|blockquote|div)>(?=<)/g, '</$1>\n').trim();
}

// Paste: keep structure and links, drop styling and scripts.
function cleanPaste(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, meta, link, title').forEach((x) => x.remove());
  doc.body.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) if (!(['href', 'src', 'alt'].includes(a.name))) el.removeAttribute(a.name);
  });
  return doc.body.innerHTML;
}


const POPUP = `<div class="rte-pop" hidden>
  <b>Read more</b>
  <p class="hint">Everything after this point is hidden until the reader clicks.</p>
  <label>Show as<select name="kind"><option value="link">Text link</option><option value="button">Button</option></select></label>
  <label class="pp-btn">Button style<select name="look-b">${['default', 'primary', 'secondary', 'danger', 'text', 'link'].map((x) => `<option value="${x}">${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label>
  <label class="pp-btn">Button size<select name="size"><option value="">Default</option><option value="small">Small</option><option value="large">Large</option></select></label>
  <label class="pp-link">Link style<select name="look-l"><option value="">Default</option><option value="muted">Muted</option><option value="text">Text</option></select></label>
  <label>Text<input name="label" value="Read More"></label>
  <label>Text when open<input name="less" value="Read Less"></label>
  <label class="pp-link chk"><input type="checkbox" name="inline"> Inline: put the link right after the text, following “…”</label>
  <div class="pp-row"><button type="button" class="btn small primary" data-pp="apply">Apply</button><button type="button" class="btn small" data-pp="cancel">Cancel</button><span class="grow"></span><button type="button" class="btn small danger" data-pp="remove">Remove</button></div>
</div>`;

const BTN = [
  ['bold', 'B', 'Bold', 'b'], ['italic', 'I', 'Italic', 'i'], ['strikeThrough', 'S', 'Strikethrough', 's'], '|',
  ['insertUnorderedList', '• List', 'Bulleted list'], ['insertOrderedList', '1. List', 'Numbered list'], ['quote', '❝', 'Quote'], '|',
  ['justifyLeft', '⇤', 'Align left'], ['justifyCenter', '↔', 'Align centre'], ['justifyRight', '⇥', 'Align right'], '|',
  ['link', '🔗', 'Link'], ['image', '🖼', 'Insert image'], ['hr', '—', 'Horizontal line'], ['removeFormat', 'Tx', 'Clear formatting'],
];

const INLINE_CMDS = new Set(['bold', 'italic', 'strikeThrough', 'link', 'removeFormat']);
export function richField({ id, k, value, rows = 8, h, inline = false, more = false }) {
  const bar = (inline ? BTN.filter((b, i, a) => b === '|' ? a[i - 1] !== '|' && i < a.length - 1 && INLINE_CMDS.has(a[i + 1]?.[0]) : INLINE_CMDS.has(b[0])) : BTN).concat(more && !inline ? ['|', ['more', '⋯', 'Read more: hide everything after this point behind a Read More link or button (one per field)']] : []).map((b) => (b === '|' ? '<span class="rte-sep"></span>' : `<button type="button" class="rte-btn${b[3] ? ` rte-${b[3]}` : ''}" data-cmd="${b[0]}" title="${b[2]}">${b[1]}</button>`)).join('');
  return `<div class="rte${inline ? ' inline' : ''}" data-rte="${k}" data-mode="${lastTab}" ${inline ? 'data-inline="1"' : ''}>
    <div class="rte-tabs"><button type="button" data-rtab="visual">Visual</button><button type="button" data-rtab="code">HTML</button><span class="grow"></span><button type="button" class="rte-full" data-cmd="fullscreen" title="Full screen">⛶</button></div>
    <div class="rte-bar">${inline ? '' : `<select class="rte-block" title="Paragraph style"><option value="p">Paragraph</option>${[2, 3, 4, 5, 6].map((n) => `<option value="h${n}">Heading ${n}</option>`).join('')}</select>`}${bar}
      <select class="rte-chars" title="Special character"><option value="">Ω</option>${['©', '®', '™', '–', '—', '…', '•', '°', '±', '×', '÷', '½', '¼', '¾', '€', '£', '¥', '→', '←', '&nbsp;'].map((c) => `<option value="${c === '&nbsp;' ? ' ' : c}">${c === '&nbsp;' ? 'non-breaking space' : c}</option>`).join('')}</select></div>
    <div class="rte-area" contenteditable="true" spellcheck="true" style="min-height:${inline ? 1.6 : rows * 1.5}em">${displayHtml(value, inline)}</div>
    <textarea id="${id}" data-k="${k}" rows="${inline ? 2 : rows}" class="mono rte-code">${h(value)}</textarea>
    ${more && !inline ? POPUP : ''}
  </div>`;
}

// Wire every .rte inside `root` (call after the panel's HTML is set).
export function mountRich(root, { pickMedia }) {
  root.querySelectorAll('.rte').forEach((box) => {
    if (box._rte) return;
    box._rte = true;
    const area = box.querySelector('.rte-area'), code = box.querySelector('.rte-code'), blockSel = box.querySelector('.rte-block') || document.createElement('select');
    const inline = box.dataset.inline === '1', pop = box.querySelector('.rte-pop');
    const decorate = () => area.querySelectorAll('tm-more').forEach((el) => el.setAttribute('contenteditable', 'false'));
    const moreState = () => { const b = box.querySelector('[data-cmd=more]'); if (b) { const has = !!area.querySelector('tm-more'); b.classList.toggle('on', has); b.title = has ? 'Edit the Read more link or button' : 'Read more: hide everything after this point behind a Read More link or button (one per field)'; } };
    decorate(); moreState();
    let range = null;
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const mode = (m) => { lastTab = m; box.dataset.mode = m; box.querySelectorAll('[data-rtab]').forEach((b) => b.classList.toggle('on', b.dataset.rtab === m)); };
    mode(box.dataset.mode);
    const push = () => { code.value = tidy(area.innerHTML, inline); moreState(); code.dispatchEvent(new Event('input', { bubbles: true })); };
    const pull = () => { area.innerHTML = displayHtml(code.value, inline); decorate(); moreState(); };
    const save = () => { const s = getSelection(); if (s.rangeCount && area.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
    const restore = () => { area.focus(); if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); } };
    const exec = (c, v) => { restore(); document.execCommand(c, false, v); push(); syncBlock(); };
    const syncBlock = () => {
      const s = getSelection(); let n = s.anchorNode;
      while (n && n !== area && !(n.nodeType === 1 && /^(P|H[1-6]|BLOCKQUOTE|LI)$/.test(n.nodeName))) n = n.parentNode;
      blockSel.value = n && /^H[2-6]$/.test(n.nodeName) ? n.nodeName.toLowerCase() : 'p';
    };

    area.addEventListener('input', push);
    area.addEventListener('keyup', () => { save(); syncBlock(); });
    area.addEventListener('mouseup', () => { save(); syncBlock(); });
    area.addEventListener('blur', save);
    if (inline) area.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); document.execCommand('insertLineBreak'); } });
    area.addEventListener('paste', (e) => {
      e.preventDefault();
      if (inline) { document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n+\s*/g, ' ')); return; }
      const html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain');
      document.execCommand(html ? 'insertHTML' : 'insertText', false, html ? cleanPaste(html) : text);
    });
    box.addEventListener('mousedown', (e) => { if (e.target.closest('.rte-btn, [data-cmd]')) e.preventDefault(); });
    blockSel.addEventListener('change', () => exec('formatBlock', blockSel.value === 'p' ? 'P' : blockSel.value.toUpperCase()));
    box.querySelector('.rte-chars').addEventListener('change', (e) => { if (e.target.value) exec('insertText', e.target.value); e.target.value = ''; });
    box.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-rtab]');
      if (t) { if (t.dataset.rtab === 'code') { code.value = tidy(area.innerHTML, inline); } else pull(); mode(t.dataset.rtab); return; }
      const b = e.target.closest('[data-cmd]'); if (!b) return;
      const c = b.dataset.cmd;
      if (c === 'fullscreen') return box.classList.toggle('full');
      if (c === 'more') { save(); return openPop(area.querySelector('tm-more')); }
      if (c === 'quote') return exec('formatBlock', 'BLOCKQUOTE');
      if (c === 'hr') return exec('insertHorizontalRule');
      if (c === 'link') {
        save();
        const cur = range && range.startContainer.parentElement?.closest('a')?.getAttribute('href') || 'https://';
        const url = prompt('Link address (https://…, /page or #anchor). Leave empty to remove the link.', cur);
        if (url == null) return;
        return url.trim() && url.trim() !== 'https://' ? exec('createLink', url.trim()) : exec('unlink');
      }
      if (c === 'image') {
        save();
        const src = await pickMedia();
        if (src) exec('insertHTML', `<img src="${src}" alt="">`);
        return;
      }
      exec(c);
    });
    // ── Read more token ──
    let editing = null;   // the <tm-more> being edited, or null when adding a new one
    const f = (n) => pop.querySelector(`[name="${n}"]`);
    const syncPop = () => { const btn = f('kind').value === 'button'; pop.querySelectorAll('.pp-btn').forEach((x) => (x.style.display = btn ? '' : 'none')); pop.querySelectorAll('.pp-link').forEach((x) => (x.style.display = btn ? 'none' : '')); };
    const openPop = (el) => {
      if (!pop) return;
      editing = el || null;
      const g = (n, d) => (el?.getAttribute(n) ?? d);
      f('kind').value = g('kind', 'link');
      f('look-b').value = f('kind').value === 'button' ? g('look', 'default') || 'default' : 'default';
      f('look-l').value = f('kind').value === 'link' ? g('look', '') : '';
      f('size').value = g('size', '');
      f('label').value = g('label', 'Read More');
      f('less').value = g('less', 'Read Less');
      f('inline').checked = el ? el.hasAttribute('inline') : false;
      pop.querySelector('[data-pp=remove]').style.display = el ? '' : 'none';
      syncPop(); pop.hidden = false;
      f('label').focus();
    };
    if (pop) {
      pop.addEventListener('change', syncPop);
      pop.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pp]'); if (!b) return;
        const act = b.dataset.pp;
        if (act === 'cancel') { pop.hidden = true; return; }
        if (act === 'remove') { editing?.remove(); editing = null; pop.hidden = true; push(); return; }
        const kind = f('kind').value;
        const el = editing || document.createElement('tm-more');
        el.setAttribute('kind', kind);
        el.setAttribute('label', f('label').value.trim() || 'Read More');
        el.setAttribute('less', f('less').value.trim() || 'Read Less');
        const look = kind === 'button' ? f('look-b').value : f('look-l').value;
        look ? el.setAttribute('look', look) : el.removeAttribute('look');
        kind === 'button' && f('size').value ? el.setAttribute('size', f('size').value) : el.removeAttribute('size');
        kind === 'link' && f('inline').checked ? el.setAttribute('inline', '1') : el.removeAttribute('inline');
        el.setAttribute('contenteditable', 'false');
        if (!editing) {
          area.querySelectorAll('tm-more').forEach((x) => x.remove());
          if (range && area.contains(range.commonAncestorContainer)) { range.deleteContents(); range.insertNode(el); }
          else (area.lastElementChild || area).appendChild(el);
          range = null;
        }
        pop.hidden = true; editing = null; push();
      });
      area.addEventListener('click', (e) => { const t = e.target.closest('tm-more'); if (t) openPop(t); });
    }
    // Insert text at the caret (used by the {{ }} variable button).
    box._insert = (text) => {
      if (box.dataset.mode === 'visual') { exec('insertText', text); return true; }
      return false;
    };
  });
}
