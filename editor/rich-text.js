// A small visual (WYSIWYG) editor for text fields, with a Visual / HTML tab switch.
// The <textarea> inside stays the source of truth, so the panel's normal change handling keeps working.
const BLOCKS = /<(p|ul|ol|h[1-6]|div|blockquote|table|figure)[\s>]/i;
let lastTab = 'visual';

export const displayHtml = (s = '') => {
  if (!s.trim()) return '';
  if (BLOCKS.test(s)) return s;
  return s.trim().split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
};

// Clean up what the browser's editing commands produce.
function tidy(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  const swap = (from, to) => d.querySelectorAll(from).forEach((el) => { const n = document.createElement(to); n.innerHTML = el.innerHTML; for (const a of el.attributes) n.setAttribute(a.name, a.value); el.replaceWith(n); });
  swap('b', 'strong'); swap('i', 'em'); swap('strike', 's');
  d.querySelectorAll('[style]').forEach((el) => {
    const ta = el.style.textAlign;
    el.removeAttribute('style');
    if (ta && ta !== 'left' && ta !== 'start') el.classList.add(`uk-text-${ta}`);
  });
  d.querySelectorAll('font, span:not([class])').forEach((el) => el.replaceWith(...el.childNodes));
  d.querySelectorAll('[class=""]').forEach((el) => el.removeAttribute('class'));
  if (!d.textContent.trim() && !d.querySelector('img, hr, iframe')) return '';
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

const BTN = [
  ['bold', 'B', 'Bold', 'b'], ['italic', 'I', 'Italic', 'i'], ['strikeThrough', 'S', 'Strikethrough', 's'], '|',
  ['insertUnorderedList', '• List', 'Bulleted list'], ['insertOrderedList', '1. List', 'Numbered list'], ['quote', '❝', 'Quote'], '|',
  ['justifyLeft', '⇤', 'Align left'], ['justifyCenter', '↔', 'Align centre'], ['justifyRight', '⇥', 'Align right'], '|',
  ['link', '🔗', 'Link'], ['image', '🖼', 'Insert image'], ['hr', '—', 'Horizontal line'], ['removeFormat', 'Tx', 'Clear formatting'],
];

export function richField({ id, k, value, rows = 8, h }) {
  const bar = BTN.map((b) => (b === '|' ? '<span class="rte-sep"></span>' : `<button type="button" class="rte-btn${b[3] ? ` rte-${b[3]}` : ''}" data-cmd="${b[0]}" title="${b[2]}">${b[1]}</button>`)).join('');
  return `<div class="rte" data-rte="${k}" data-mode="${lastTab}">
    <div class="rte-tabs"><button type="button" data-rtab="visual">Visual</button><button type="button" data-rtab="code">HTML</button><span class="grow"></span><button type="button" class="rte-full" data-cmd="fullscreen" title="Full screen">⛶</button></div>
    <div class="rte-bar"><select class="rte-block" title="Paragraph style"><option value="p">Paragraph</option>${[2, 3, 4, 5, 6].map((n) => `<option value="h${n}">Heading ${n}</option>`).join('')}</select>${bar}
      <select class="rte-chars" title="Special character"><option value="">Ω</option>${['©', '®', '™', '–', '—', '…', '•', '°', '±', '×', '÷', '½', '¼', '¾', '€', '£', '¥', '→', '←', '&nbsp;'].map((c) => `<option value="${c === '&nbsp;' ? ' ' : c}">${c === '&nbsp;' ? 'non-breaking space' : c}</option>`).join('')}</select></div>
    <div class="rte-area" contenteditable="true" spellcheck="true" style="min-height:${rows * 1.5}em">${displayHtml(value)}</div>
    <textarea id="${id}" data-k="${k}" rows="${rows}" class="mono rte-code">${h(value)}</textarea>
  </div>`;
}

// Wire every .rte inside `root` (call after the panel's HTML is set).
export function mountRich(root, { pickMedia }) {
  root.querySelectorAll('.rte').forEach((box) => {
    if (box._rte) return;
    box._rte = true;
    const area = box.querySelector('.rte-area'), code = box.querySelector('.rte-code'), blockSel = box.querySelector('.rte-block');
    let range = null;
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const mode = (m) => { lastTab = m; box.dataset.mode = m; box.querySelectorAll('[data-rtab]').forEach((b) => b.classList.toggle('on', b.dataset.rtab === m)); };
    mode(box.dataset.mode);
    const push = () => { code.value = tidy(area.innerHTML); code.dispatchEvent(new Event('input', { bubbles: true })); };
    const pull = () => { area.innerHTML = displayHtml(code.value); };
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
    area.addEventListener('paste', (e) => {
      e.preventDefault();
      const html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain');
      document.execCommand(html ? 'insertHTML' : 'insertText', false, html ? cleanPaste(html) : text);
    });
    box.addEventListener('mousedown', (e) => { if (e.target.closest('.rte-btn, [data-cmd]')) e.preventDefault(); });
    blockSel.addEventListener('change', () => exec('formatBlock', blockSel.value === 'p' ? 'P' : blockSel.value.toUpperCase()));
    box.querySelector('.rte-chars').addEventListener('change', (e) => { if (e.target.value) exec('insertText', e.target.value); e.target.value = ''; });
    box.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-rtab]');
      if (t) { if (t.dataset.rtab === 'code') { code.value = tidy(area.innerHTML) || (BLOCKS.test(code.value) ? code.value : code.value); } else pull(); mode(t.dataset.rtab); return; }
      const b = e.target.closest('[data-cmd]'); if (!b) return;
      const c = b.dataset.cmd;
      if (c === 'fullscreen') return box.classList.toggle('full');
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
    // Insert text at the caret (used by the {{ }} variable button).
    box._insert = (text) => {
      if (box.dataset.mode === 'visual') { exec('insertText', text); return true; }
      return false;
    };
  });
}
