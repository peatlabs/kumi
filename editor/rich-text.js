// A small visual (WYSIWYG) editor for text fields, with a Visual / HTML tab switch.
// The <textarea> inside stays the source of truth, so the panel's normal change handling keeps working.
const BLOCKS = /<(p|ul|ol|h[1-6]|div|blockquote|table|figure)[\s>]/i;
let lastTab = 'visual';

// Curated UIkit classes for the Style menu. scope 'span' wraps the selected text; scope 'block' styles the paragraph.
// Items in one group replace each other (you can't be both Badge and Label).
const STYLES = [
  {
    label: 'Text color',
    scope: 'span',
    group: 'color',
    items: [
      ['Muted', 'uk-text-muted'],
      ['Emphasis', 'uk-text-emphasis'],
      ['Primary', 'uk-text-primary'],
      ['Secondary', 'uk-text-secondary'],
      ['Success', 'uk-text-success'],
      ['Warning', 'uk-text-warning'],
      ['Danger', 'uk-text-danger'],
    ],
  },
  {
    label: 'Badge and label',
    scope: 'span',
    group: 'tag',
    items: [
      ['Badge', 'uk-badge'],
      ['Label', 'uk-label'],
      ['Label · success', 'uk-label uk-label-success'],
      ['Label · warning', 'uk-label uk-label-warning'],
      ['Label · danger', 'uk-label uk-label-danger'],
    ],
  },
  {
    label: 'Size',
    scope: 'span',
    group: 'size',
    items: [
      ['Small', 'uk-text-small'],
      ['Large', 'uk-text-large'],
      ['Lead', 'uk-text-lead'],
      ['Meta', 'uk-text-meta'],
    ],
  },
  {
    label: 'Weight',
    scope: 'span',
    group: 'weight',
    items: [
      ['Bold', 'uk-text-bold'],
      ['Light', 'uk-text-light'],
    ],
  },
  {
    label: 'Letter case',
    scope: 'span',
    group: 'case',
    items: [
      ['Uppercase', 'uk-text-uppercase'],
      ['Capitalize', 'uk-text-capitalize'],
      ['Lowercase', 'uk-text-lowercase'],
    ],
  },
  {
    label: 'Wrapping',
    scope: 'span',
    group: 'wrap',
    items: [
      ['Keep on one line', 'uk-text-nowrap'],
      ['Break long words', 'uk-text-break'],
    ],
  },
  {
    label: 'Paragraph size',
    scope: 'block',
    group: 'bsize',
    items: [
      ['Lead paragraph', 'uk-text-lead'],
      ['Meta text', 'uk-text-meta'],
      ['Small text', 'uk-text-small'],
      ['Large text', 'uk-text-large'],
    ],
  },
  {
    label: 'Paragraph spacing',
    scope: 'block',
    group: 'bspace',
    items: [
      ['No space above', 'uk-margin-remove-top'],
      ['No space below', 'uk-margin-remove-bottom'],
      ['More space above', 'uk-margin-medium-top'],
      ['More space below', 'uk-margin-medium-bottom'],
    ],
  },
];
const NAME = {};
STYLES.forEach((g) =>
  g.items.forEach(([n, c]) => {
    if (!c.includes(' ')) NAME[c] = n;
  }),
);
Object.assign(NAME, { 'uk-label-success': 'Success', 'uk-label-warning': 'Warning', 'uk-label-danger': 'Danger' });
const ALL_CLASSES = [
  ...new Set(
    STYLES.flatMap((g) => g.items.flatMap(([, c]) => c.split(' '))).concat([
      'uk-text-center',
      'uk-text-right',
      'uk-text-justify',
      'uk-margin-small-top',
      'uk-margin-small-bottom',
      'uk-margin-large-top',
      'uk-margin-large-bottom',
      'uk-text-top',
      'uk-text-middle',
      'uk-text-bottom',
      'uk-text-background',
      'uk-heading-bullet',
      'uk-link-muted',
      'uk-link-text',
      'uk-link-reset',
      'uk-icon-link',
      'uk-text-truncate',
    ]),
  ),
];
const groupClasses = (g) => [...new Set(g.items.flatMap(([, c]) => c.split(' ')))];
const styleSelect = (inline) =>
  `<select class="rte-style" title="Style: wrap the selected text in a span with UIkit classes"><option value="">Style</option>${STYLES.map((g, gi) => (inline && g.scope === 'block' ? '' : `<optgroup label="${g.label}">${g.items.map(([n], ii) => `<option value="${gi}.${ii}">${n}</option>`).join('')}</optgroup>`)).join('')}</select>`;
const BLOCK_SEL = 'p, h1, h2, h3, h4, h5, h6, li, blockquote';

const displayHtml = (s = '', inline = false) => {
  if (!s.trim()) return '';
  if (inline || BLOCKS.test(s)) return s;
  return s
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
};

// Two neighbouring spans with exactly the same classes become one.
function mergeSpans(root) {
  root.querySelectorAll('span[class]').forEach((el) => {
    let n = el.nextSibling;
    while (el.isConnected && n && n.nodeType === 1 && n.nodeName === 'SPAN' && n.className === el.className) {
      if (n.hasAttribute('data-rte-sel')) el.setAttribute('data-rte-sel', '1');
      el.append(...n.childNodes);
      n.remove();
      n = el.nextSibling;
    }
  });
}

// Clean up what the browser's editing commands produce.
function tidy(html, inline = false) {
  const d = document.createElement('div');
  d.innerHTML = html;
  const swap = (from, to) =>
    d.querySelectorAll(from).forEach((el) => {
      const n = document.createElement(to);
      n.innerHTML = el.innerHTML;
      for (const a of el.attributes) n.setAttribute(a.name, a.value);
      el.replaceWith(n);
    });
  d.querySelectorAll('.pb-var').forEach((el) => el.replaceWith(document.createTextNode(`{{${el.dataset.pbvar}}}`)));
  swap('b', 'strong');
  swap('i', 'em');
  swap('strike', 's');
  d.querySelectorAll('[style]').forEach((el) => {
    const ta = el.style.textAlign;
    el.removeAttribute('style');
    if (ta && ta !== 'left' && ta !== 'start') el.classList.add(`uk-text-${ta}`);
  });
  d.querySelectorAll('tm-more').forEach((el) => el.removeAttribute('contenteditable'));
  if (inline)
    d.querySelectorAll('p, div').forEach((el) => {
      el.replaceWith(...el.childNodes, document.createElement('br'));
    });
  d.querySelectorAll('[class=""]').forEach((el) => el.removeAttribute('class'));
  d.querySelectorAll('[data-rte-sel]').forEach((el) => el.removeAttribute('data-rte-sel'));
  d.querySelectorAll('font, span:not([class])').forEach((el) => el.replaceWith(...el.childNodes));
  mergeSpans(d);
  d.querySelectorAll('span[class]').forEach((el) => {
    if (!el.textContent && !el.querySelector('img, br')) el.remove();
  });
  if (!d.textContent.trim() && !d.querySelector('img, hr, iframe')) return '';
  if (inline) return d.innerHTML.replace(/(<br>)+$/, '').trim();
  return d.innerHTML
    .replace(/<p><br><\/p>/g, '')
    .replace(/<\/(p|ul|ol|h[1-6]|blockquote|div)>(?=<)/g, '</$1>\n')
    .trim();
}

// Paste: keep structure and links, drop styling and scripts.
function cleanPaste(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, meta, link, title').forEach((x) => x.remove());
  doc.body.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) if (!['href', 'src', 'alt'].includes(a.name)) el.removeAttribute(a.name);
  });
  return doc.body.innerHTML;
}

// {{name}} shows as a pill in the visual editor and is saved back as plain {{name}}.
const VARRE = /\{\{\s*([\w.-]+)\s*\}\}/g;
const escText = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export const pillHtml = (name, known = []) =>
  `<span class="pb-var${known.length && !known.includes(name) ? ' bad' : ''}" contenteditable="false" data-pbvar="${escText(name)}" title="${escText(`{{${name}}}`)}">${escText(name)}</span>`;
function pillify(root, known = [], skip = null) {
  let changed = false;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    hits = [];
  while (w.nextNode()) {
    const n = w.currentNode;
    if (n !== skip && VARRE.test(n.nodeValue) && !n.parentNode.closest('.pb-var, tm-more, [contenteditable="false"]')) hits.push(n);
    VARRE.lastIndex = 0;
  }
  hits.forEach((n) => {
    const parts = n.nodeValue.split(VARRE),
      frag = document.createDocumentFragment();
    parts.forEach((p, i) => {
      if (i % 2) {
        const t = document.createElement('template');
        t.innerHTML = pillHtml(p, known);
        frag.appendChild(t.content.firstChild);
      } else if (p) frag.appendChild(document.createTextNode(p));
    });
    n.replaceWith(frag);
    changed = true;
  });
  return changed;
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

const svg = (d) =>
  `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON_LINK = svg(
  '<path d="M6.6 9.4a2.6 2.6 0 003.7 0l2.4-2.4a2.6 2.6 0 00-3.7-3.7l-.8.8M9.4 6.6a2.6 2.6 0 00-3.7 0L3.3 9a2.6 2.6 0 003.7 3.7l.8-.8"/>',
);
const ICON_INDENT = svg('<path d="M2.5 3.5h11M8 7h5.5M8 10.5h5.5M2.5 14h11M2.5 6.2L5 8.5 2.5 10.8"/>');
const ICON_OUTDENT = svg('<path d="M2.5 3.5h11M8 7h5.5M8 10.5h5.5M2.5 14h11M5 6.2L2.5 8.5 5 10.8"/>');
const ICON_IMG = svg(
  '<rect x="2" y="3" width="12" height="10" rx="1.6"/><circle cx="5.7" cy="6.5" r="1.1"/><path d="M2.6 12l3.6-3.4 2.6 2.4 2-1.8 2.6 2.6"/>',
);
const BTN = [
  ['bold', 'B', 'Bold', 'b'],
  ['italic', 'I', 'Italic', 'i'],
  ['strikeThrough', 'S', 'Strikethrough', 's'],
  '|',
  ['insertUnorderedList', '• List', 'Bulleted list'],
  ['insertOrderedList', '1. List', 'Numbered list'],
  ['quote', '❝', 'Quote'],
  '|',
  ['justifyLeft', '⇤', 'Align left'],
  ['justifyCenter', '↔', 'Align centre'],
  ['justifyRight', '⇥', 'Align right'],
  '|',
  ['outdent', ICON_OUTDENT, 'Indent left (pull back)'],
  ['indent', ICON_INDENT, 'Indent right'],
  '|',
  ['link', ICON_LINK, 'Link'],
  ['image', ICON_IMG, 'Insert image'],
  ['hr', '—', 'Horizontal line'],
  ['removeFormat', 'Tx', 'Clear formatting'],
  ['variable', '{ }', 'Insert a {{token}}'],
];

const INLINE_CMDS = new Set(['bold', 'italic', 'strikeThrough', 'link', 'removeFormat', 'variable']);
export function richField({ id, k, value, rows = 8, h, inline = false, more = false, md = false, mdOn = false }) {
  const bar = (
    inline
      ? BTN.filter((b, i, a) =>
          b === '|' ? a[i - 1] !== '|' && i < a.length - 1 && INLINE_CMDS.has(a[i + 1]?.[0]) : INLINE_CMDS.has(b[0]),
        )
      : BTN
  )
    .concat(
      more && !inline
        ? ['|', ['more', '⋯', 'Read more: hide everything after this point behind a Read More link or button (one per field)']]
        : [],
    )
    .map((b) =>
      b === '|'
        ? '<span class="rte-sep"></span>'
        : `<button type="button" class="rte-btn${b[3] ? ` rte-${b[3]}` : ''}" data-cmd="${b[0]}" title="${b[2]}">${b[1]}</button>`,
    )
    .join('');
  return `<div class="rte${inline ? ' inline' : ''}" data-rte="${k}" data-mode="${mdOn ? 'md' : lastTab}" ${inline ? 'data-inline="1"' : ''}>
    <div class="rte-tabs"><button type="button" data-rtab="visual">Visual</button><button type="button" data-rtab="code">HTML</button>${md ? '<button type="button" data-rtab="md">Markdown</button>' : ''}<span class="grow"></span><button type="button" class="rte-full" data-cmd="fullscreen" title="Full screen">⛶</button></div>
    <div class="rte-bar">${inline ? '' : `<select class="rte-block" title="Paragraph style"><option value="p">Paragraph</option>${[2, 3, 4, 5, 6].map((n) => `<option value="h${n}">Heading ${n}</option>`).join('')}</select>`}${styleSelect(inline)}${bar}
      <select class="rte-chars" title="Special character"><option value="">Ω</option>${['©', '®', '™', '–', '—', '…', '•', '°', '±', '×', '÷', '½', '¼', '¾', '€', '£', '¥', '→', '←', '&nbsp;'].map((c) => `<option value="${c === '&nbsp;' ? ' ' : c}">${c === '&nbsp;' ? 'non-breaking space' : c}</option>`).join('')}</select></div>
    <div class="rte-sbar" hidden><b class="sb-k"></b><span class="sb-chips"></span><input class="sb-add" list="rte-classes" placeholder="+ add class" autocomplete="off" spellcheck="false"><button type="button" class="btn small" data-sb="add">Add</button><span class="grow"></span><button type="button" class="btn small" data-sb="clear"></button></div>
    <div class="rte-area" contenteditable="true" spellcheck="true" style="min-height:${inline && rows <= 2 ? 1.6 : rows * 1.5}em">${mdOn ? '' : displayHtml(value, inline)}</div>
    <textarea id="${id}" data-k="${k}" rows="${inline ? 2 : rows}" class="mono rte-code">${h(value)}</textarea>
    ${more && !inline ? POPUP : ''}
    <div class="rte-pop rte-linkpop" hidden>
      <b>Link</b>
      <label>Address<input name="href" list="pagelist" placeholder="https://…, /page or #anchor" autocomplete="off" spellcheck="false"></label>
      <label class="chk"><input type="checkbox" name="blank"> Open in a new tab</label>
      <div class="pp-row"><button type="button" class="btn small primary" data-lp="apply">Apply</button><button type="button" class="btn small" data-lp="cancel">Cancel</button><span class="grow"></span><button type="button" class="btn small danger" data-lp="remove">Remove link</button></div>
    </div>
    <datalist id="rte-classes">${ALL_CLASSES.map((c) => `<option value="${c}">`).join('')}</datalist>
  </div>`;
}

// Wire every .rte inside `root` (call after the panel's HTML is set).
export function mountRich(root, { pickMedia, mdTools = null, vars = () => [], pickVariable = null }) {
  root.querySelectorAll('.rte').forEach((box) => {
    if (box._rte) return;
    box._rte = true;
    // A listener on the whole document outlives the panel that made it, so each removes itself once its box has left the page.
    const onDoc = (type, fn) => {
      const l = (e) => {
        if (!box.isConnected) return document.removeEventListener(type, l);
        fn(e);
      };
      document.addEventListener(type, l);
    };
    const area = box.querySelector('.rte-area'),
      code = box.querySelector('.rte-code'),
      blockSel = box.querySelector('.rte-block') || document.createElement('select');
    const inline = box.dataset.inline === '1',
      pop = box.querySelector('.rte-pop:not(.rte-linkpop)'),
      lpop = box.querySelector('.rte-linkpop');
    const decorate = () => {
      area.querySelectorAll('tm-more').forEach((el) => el.setAttribute('contenteditable', 'false'));
      pillify(area, vars());
    };
    const moreState = () => {
      const b = box.querySelector('[data-cmd=more]');
      if (b) {
        const has = !!area.querySelector('tm-more');
        b.classList.toggle('on', has);
        b.title = has
          ? 'Edit the Read more link or button'
          : 'Read more: hide everything after this point behind a Read More link or button (one per field)';
      }
    };
    decorate();
    moreState();
    let range = null;
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const mode = (m) => {
      if (m !== 'md') lastTab = m;
      box.dataset.mode = m;
      box.querySelectorAll('[data-rtab]').forEach((b) => b.classList.toggle('on', b.dataset.rtab === m));
    };
    mode(box.dataset.mode);
    const push = () => {
      code.value = tidy(area.innerHTML, inline);
      moreState();
      code.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const pull = () => {
      area.innerHTML = displayHtml(code.value, inline);
      decorate();
      moreState();
    };
    const save = () => {
      const s = getSelection();
      if (s.rangeCount && area.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange();
    };
    const restore = () => {
      // A button press leaves the text focused with its selection intact: use that. The saved range can be stale,
      // because a format change splits the text and the old range collapses (that made the second button press fail).
      const cur = getSelection();
      if (document.activeElement === area && cur.rangeCount && area.contains(cur.anchorNode) && area.contains(cur.focusNode)) return;
      area.focus();
      if (range) {
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(range);
      }
    };
    const exec = (c, v) => {
      restore();
      document.execCommand(c, false, v);
      push();
      save(); // keep the selection that the command left, so the next press works on it too
      syncBlock();
    };
    // Indent moves whole paragraphs by the Text element's "Indent distance": a tm-indent-N class, up to six steps.
    const indentBlocks = (dir) => {
      restore();
      const sel = getSelection();
      if (!sel.rangeCount || !area.contains(sel.anchorNode)) return;
      const range = sel.getRangeAt(0);
      const pick = () =>
        [...area.querySelectorAll('p, h1, h2, h3, h4, h5, h6, blockquote, li, div')].filter((el) => range.intersectsNode(el));
      let els = pick();
      if (!els.length) {
        document.execCommand('formatBlock', false, 'p');
        els = pick();
      }
      els = els.filter((el) => !els.some((o) => o !== el && el.contains(o)));
      for (const el of els) {
        const cur = Number(/tm-indent-(\d)/.exec(el.className)?.[1] || 0);
        const next = Math.max(0, Math.min(6, cur + dir));
        el.className = el.className.replace(/\btm-indent-\d\b/g, '').trim();
        if (next) el.classList.add(`tm-indent-${next}`);
        if (!el.className) el.removeAttribute('class');
      }
      push();
    };
    const syncBlock = () => {
      const s = getSelection();
      let n = s.anchorNode;
      while (n && n !== area && !(n.nodeType === 1 && /^(P|H[1-6]|BLOCKQUOTE|LI)$/.test(n.nodeName))) n = n.parentNode;
      blockSel.value = n && /^H[2-6]$/.test(n.nodeName) ? n.nodeName.toLowerCase() : 'p';
    };

    // Style menu and the class bar
    const bar = box.querySelector('.rte-sbar'),
      chips = bar.querySelector('.sb-chips'),
      addIn = bar.querySelector('.sb-add');
    let cur = null,
      msgTimer = 0; // cur: the span (or paragraph) the bar is editing
    const elOf = (n) => (n.nodeType === 3 ? n.parentNode : n);
    const targetAt = () => {
      const s = getSelection();
      if (!s.rangeCount || !area.contains(s.anchorNode)) return null;
      const r = s.getRangeAt(0),
        a = elOf(r.startContainer),
        b = elOf(r.endContainer);
      const sa = a.closest('span[class]:not(.pb-var)'),
        sb = b.closest('span[class]:not(.pb-var)');
      if (sa && sa === sb && area.contains(sa) && !sa.closest('tm-more')) return sa;
      const ba = a.closest(BLOCK_SEL);
      return !inline && ba && ba === b.closest(BLOCK_SEL) && area.contains(ba) && ba.classList.length ? ba : null;
    };
    const drawBar = () => {
      if (!cur || !cur.isConnected) {
        cur = null;
        bar.hidden = true;
        return;
      }
      const isSpan = cur.nodeName === 'SPAN';
      bar.querySelector('.sb-k').textContent = isSpan ? 'Span' : 'Paragraph';
      bar.querySelector('[data-sb=clear]').textContent = isSpan ? 'Remove span' : 'Clear classes';
      chips.innerHTML = [...cur.classList]
        .map(
          (c) =>
            `<span class="sb-chip" title="${c}">${NAME[c] || c}<button type="button" data-sb="del" data-c="${c}" aria-label="Remove ${c}">×</button></span>`,
        )
        .join('');
      bar.hidden = false;
    };
    const syncBar = () => {
      if (bar.contains(document.activeElement) && document.activeElement === addIn) return;
      cur = targetAt();
      drawBar();
    };
    const say = (msg) => {
      chips.innerHTML = `<span class="sb-msg">${msg}</span>`;
      bar.querySelector('.sb-k').textContent = '';
      bar.querySelector('[data-sb=clear]').textContent = '';
      bar.hidden = false;
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => {
        cur = targetAt();
        drawBar();
      }, 2200);
    };
    onDoc('selectionchange', () => {
      if (box.dataset.mode === 'visual' && area.contains(getSelection().anchorNode)) syncBar();
    });
    const unwrap = (el) => el.replaceWith(...el.childNodes);
    // the text pieces inside the selection (split at the edges so each one is wholly selected)
    const pieces = (r) => {
      const root = r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode : r.commonAncestorContainer;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
        nodes = [];
      while (w.nextNode()) {
        const n = w.currentNode;
        if (r.intersectsNode(n) && n.nodeValue.length && !n.parentNode.closest('tm-more, .pb-var')) nodes.push(n);
      }
      const made = [];
      nodes.forEach((n) => {
        let st = 0,
          en = n.nodeValue.length;
        if (n === r.startContainer) st = r.startOffset;
        if (n === r.endContainer) en = r.endOffset;
        if (en <= st) return;
        let mid = n;
        if (st > 0) mid = n.splitText(st);
        if (en - st < mid.nodeValue.length) mid.splitText(en - st);
        if (!mid.nodeValue.trim() && (mid.parentNode === area || /^(UL|OL|TABLE|TBODY|TR)$/.test(mid.parentNode.nodeName))) return;
        made.push(mid);
      });
      return made;
    };
    const reselect = () => {
      const m = area.querySelectorAll('[data-rte-sel]');
      if (!m.length) return null;
      const r = document.createRange();
      r.setStartBefore(m[0]);
      r.setEndAfter(m[m.length - 1]);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      m.forEach((x) => x.removeAttribute('data-rte-sel'));
      return r;
    };
    const applyStyle = (value) => {
      const [gi, ii] = value.split('.').map(Number),
        g = STYLES[gi],
        classes = g.items[ii][1].split(' '),
        gc = groupClasses(g);
      restore();
      const s = getSelection();
      if (!s.rangeCount) return;
      let r = s.getRangeAt(0);
      const flip = (el) => {
        // toggle: all there → remove; otherwise swap out the group's others and add
        if (classes.every((c) => el.classList.contains(c))) el.classList.remove(...classes);
        else {
          el.classList.remove(...gc);
          el.classList.add(...classes);
        }
        if (!el.classList.length) {
          el.removeAttribute('class');
          if (el.nodeName === 'SPAN') unwrap(el);
        }
      };
      if (g.scope === 'block') {
        const blocks = [...area.querySelectorAll(BLOCK_SEL)].filter((b) => r.intersectsNode(b) && !b.querySelector(BLOCK_SEL));
        if (!blocks.length) return say('Click in a paragraph first.');
        const all = blocks.every((b) => classes.every((c) => b.classList.contains(c)));
        blocks.forEach((b) => {
          if (all) b.classList.remove(...classes);
          else {
            b.classList.remove(...gc);
            b.classList.add(...classes);
          }
          if (!b.classList.length) b.removeAttribute('class');
        });
      } else {
        const inSpan = targetAt();
        const covers = inSpan && inSpan.nodeName === 'SPAN' && (r.collapsed || r.toString().trim() === inSpan.textContent.trim());
        if (covers) flip(inSpan);
        else if (r.collapsed) return say('Select some text first.');
        else {
          const ps = pieces(r);
          // text that already sits alone in a styled span reuses that span; the rest gets a new one
          const host = (t) =>
            t.parentNode.nodeName === 'SPAN' && t.parentNode.classList.length && t.parentNode.childNodes.length === 1 ? t.parentNode : null;
          const allHave = ps.length && ps.every((t) => host(t) && classes.every((c) => host(t).classList.contains(c)));
          ps.forEach((t) => {
            let el = host(t);
            if (allHave) {
              el.classList.remove(...classes);
              if (!el.classList.length) {
                el.removeAttribute('class');
                el.replaceWith(el.firstChild);
              }
              return;
            }
            if (!el) {
              el = document.createElement('span');
              t.replaceWith(el);
              el.appendChild(t);
            }
            el.classList.remove(...gc);
            el.classList.add(...classes);
            el.setAttribute('data-rte-sel', '1');
          });
          mergeSpans(area);
          r = reselect() || r;
        }
      }
      push();
      cur = targetAt();
      drawBar();
    };
    box.querySelector('.rte-style').addEventListener('change', (e) => {
      const v = e.target.value;
      e.target.value = '';
      if (v) applyStyle(v);
    });
    bar.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) e.preventDefault();
    });
    const addClasses = () => {
      const toks = addIn.value.split(/[\s,]+/).filter((t) => /^[A-Za-z_][\w-]*$/.test(t));
      if (cur && toks.length) {
        cur.classList.add(...toks);
        push();
      }
      addIn.value = '';
      drawBar();
    };
    addIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addClasses();
      }
    });
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sb]');
      if (!b || !cur) return;
      const a = b.dataset.sb;
      if (a === 'add') return addClasses();
      if (a === 'del') {
        cur.classList.remove(b.dataset.c);
        if (!cur.classList.length) {
          cur.removeAttribute('class');
          if (cur.nodeName === 'SPAN') {
            unwrap(cur);
            cur = null;
          }
        }
        push();
        return drawBar();
      }
      if (a === 'clear') {
        if (cur.nodeName === 'SPAN') unwrap(cur);
        else cur.removeAttribute('class');
        cur = null;
        push();
        return drawBar();
      }
    });

    // Tabs: Visual / HTML / Markdown
    const needsWarn = (html) => /\sclass="|<tm-more|<table|<img|<hr|<blockquote|<iframe|<(u|s|sub|sup)\b/i.test(html);
    const fire = () => code.dispatchEvent(new Event('input', { bubbles: true }));
    const switchTab = async (to) => {
      const from = box.dataset.mode;
      if (to === from) return;
      if (to === 'md') {
        if (!mdTools) return;
        const html = from === 'code' ? code.value : tidy(area.innerHTML, inline);
        if (
          needsWarn(html) &&
          !confirm(
            'Markdown can’t keep everything: colors, Style menu classes, tables, images and “read more” points are dropped when converting. Switch to Markdown anyway?',
          )
        )
          return;
        code.value = mdTools.toMarkdown(html);
        mdTools.setFormat('markdown');
        area.innerHTML = '';
        mode('md');
        fire();
        return;
      }
      if (from === 'md') {
        let html;
        try {
          html = await mdTools.toHtml(code.value);
        } catch (e) {
          return alert(`Couldn't convert the Markdown: ${e.message}`);
        }
        code.value = html.trim();
        mdTools.setFormat('html');
        area.innerHTML = displayHtml(code.value, inline);
        decorate();
        moreState();
        mode(to);
        fire();
        return;
      }
      if (to === 'code') code.value = tidy(area.innerHTML, inline);
      else pull();
      mode(to);
    };

    // Link popover (the desktop app has no prompt box)
    let editingA = null;
    const escA = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const lf = (n) => lpop.querySelector(`[name="${n}"]`);
    const placePop = (p) => {
      const bar = box.querySelector('.rte-bar');
      p.style.top = `${(bar ? bar.offsetTop + bar.offsetHeight : 40) + 6}px`;
    };
    const openLink = () => {
      const a0 = range && (range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer)?.closest?.('a');
      editingA = a0 && area.contains(a0) ? a0 : null;
      lf('href').value = editingA ? editingA.getAttribute('href') || '' : '';
      lf('blank').checked = !!editingA && editingA.target === '_blank';
      lpop.querySelector('[data-lp=remove]').style.display = editingA ? '' : 'none';
      placePop(lpop);
      lpop.hidden = false;
      lf('href').focus();
    };
    const closeLink = () => {
      lpop.hidden = true;
    };
    const applyLink = () => {
      const url = lf('href').value.trim(),
        blank = lf('blank').checked;
      if (!url) {
        if (editingA) {
          restore();
          const r = document.createRange();
          r.selectNodeContents(editingA);
          const s = getSelection();
          s.removeAllRanges();
          s.addRange(r);
          exec('unlink');
        }
        closeLink();
        return;
      }
      if (editingA) {
        editingA.setAttribute('href', url);
        if (blank) {
          editingA.setAttribute('target', '_blank');
          editingA.setAttribute('rel', 'noopener');
        } else {
          editingA.removeAttribute('target');
          editingA.removeAttribute('rel');
        }
        push();
        closeLink();
        return;
      }
      restore();
      const s = getSelection();
      const collapsed = !s.rangeCount || s.getRangeAt(0).collapsed;
      if (collapsed)
        document.execCommand(
          'insertHTML',
          false,
          `<a href="${escA(url)}"${blank ? ' target="_blank" rel="noopener"' : ''}>${escA(url)}</a>`,
        );
      else {
        document.execCommand('createLink', false, url);
        if (blank && s.rangeCount) {
          const r = s.getRangeAt(0);
          area.querySelectorAll('a').forEach((a) => {
            if (r.intersectsNode(a)) {
              a.setAttribute('target', '_blank');
              a.setAttribute('rel', 'noopener');
            }
          });
        }
      }
      push();
      syncBlock();
      closeLink();
    };
    lpop.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lp]');
      if (!b) return;
      const a = b.dataset.lp;
      if (a === 'apply') applyLink();
      else if (a === 'cancel') closeLink();
      else if (a === 'remove') {
        lf('href').value = '';
        applyLink();
      }
    });
    lpop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyLink();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeLink();
      }
    });

    // Variable pills
    let vpop = null;
    const closeVar = () => {
      vpop?.remove();
      vpop = null;
    };
    const caretNode = () => {
      const s = getSelection();
      return s.rangeCount && s.isCollapsed ? s.anchorNode : null;
    };
    // {{name}} typed (and just closed) right before the caret becomes a pill
    const autopill = () => {
      const s = getSelection();
      if (!s.rangeCount || !s.isCollapsed) return;
      const n = s.anchorNode;
      if (!n || n.nodeType !== 3 || !area.contains(n) || n.parentNode.closest('.pb-var, tm-more')) return;
      const before = n.nodeValue.slice(0, s.anchorOffset),
        m = before.match(/\{\{\s*([\w.-]+)\s*\}\}$/);
      if (!m) return;
      const r = document.createRange();
      r.setStart(n, s.anchorOffset - m[0].length);
      r.setEnd(n, s.anchorOffset);
      r.deleteContents();
      const t = document.createElement('template');
      t.innerHTML = pillHtml(m[1], vars());
      const pill = t.content.firstChild;
      r.insertNode(pill);
      const c = document.createRange();
      c.setStartAfter(pill);
      c.collapse(true);
      s.removeAllRanges();
      s.addRange(c);
    };
    // finished {{name}} text elsewhere in the field (not the piece being typed in) turns into pills too
    const settle = () => {
      if (box.dataset.mode !== 'visual') return;
      const c = caretNode();
      if (pillify(area, vars(), c)) push();
    };
    onDoc('selectionchange', () => {
      if (area.contains(getSelection().anchorNode)) settle();
    });
    area.addEventListener('blur', () => {
      setTimeout(() => {
        if (box.dataset.mode === 'visual') {
          if (pillify(area, vars())) push();
        }
      }, 0);
    });
    area.addEventListener('click', (e) => {
      const p = e.target.closest('.pb-var');
      if (!p) {
        closeVar();
        return;
      }
      closeVar();
      const name = p.dataset.pbvar,
        all = [...new Set([name, ...vars()])];
      vpop = document.createElement('div');
      vpop.className = 'rte-pop rte-varpop';
      vpop.innerHTML = `<b>{{${escA(name)}}}</b><div class="vp-list">${all.map((v) => `<button type="button" class="${v === name ? 'on' : ''}" data-v="${escA(v)}">${escA(v)}</button>`).join('')}</div><div class="pp-row"><button type="button" class="btn small" data-vp="edit">Edit the text</button><span class="grow"></span><button type="button" class="btn small" data-vp="close">Close</button></div>`;
      box.appendChild(vpop);
      const br = box.getBoundingClientRect(),
        pr = p.getBoundingClientRect();
      vpop.style.top = `${pr.bottom - br.top + 6}px`;
      vpop.addEventListener('mousedown', (ev) => ev.preventDefault());
      vpop.addEventListener('click', (ev) => {
        const v = ev.target.closest('[data-v]'),
          a = ev.target.closest('[data-vp]');
        if (v) {
          const t = document.createElement('template');
          t.innerHTML = pillHtml(v.dataset.v, vars());
          p.replaceWith(t.content.firstChild);
          closeVar();
          push();
        } else if (a?.dataset.vp === 'edit') {
          const tn = document.createTextNode(`{{${name}}}`);
          p.replaceWith(tn);
          closeVar();
          area.focus();
          const r = document.createRange();
          r.setStart(tn, tn.nodeValue.length - 2);
          r.collapse(true);
          const s = getSelection();
          s.removeAllRanges();
          s.addRange(r);
          push();
        } else if (a) closeVar();
      });
    });
    onDoc('mousedown', (e) => {
      if (vpop && !vpop.contains(e.target) && !e.target.closest('.pb-var')) closeVar();
    });
    area.addEventListener('input', () => {
      autopill();
      push();
    });
    area.addEventListener('keyup', () => {
      save();
      syncBlock();
    });
    area.addEventListener('mouseup', () => {
      save();
      syncBlock();
    });
    area.addEventListener('blur', save);
    area.addEventListener('input', save);
    if (inline)
      area.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          document.execCommand('insertLineBreak');
        }
      });
    area.addEventListener('paste', (e) => {
      e.preventDefault();
      if (inline) {
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n+\s*/g, ' '));
        save();
        return;
      }
      const html = e.clipboardData.getData('text/html'),
        text = e.clipboardData.getData('text/plain');
      document.execCommand(html ? 'insertHTML' : 'insertText', false, html ? cleanPaste(html) : text);
      save();
      setTimeout(() => {
        if (pillify(area, vars())) push();
        save();
      }, 0);
    });
    box.addEventListener('mousedown', (e) => {
      if (e.target.closest('.rte-btn, [data-cmd]')) e.preventDefault();
    });
    blockSel.addEventListener('change', () => exec('formatBlock', blockSel.value === 'p' ? 'P' : blockSel.value.toUpperCase()));
    box.querySelector('.rte-chars').addEventListener('change', (e) => {
      if (e.target.value) exec('insertText', e.target.value);
      e.target.value = '';
    });
    box.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-rtab]');
      if (t) return switchTab(t.dataset.rtab);
      const b = e.target.closest('[data-cmd]');
      if (!b) return;
      const c = b.dataset.cmd;
      if (c === 'fullscreen') return box.classList.toggle('full');
      if (c === 'more') {
        save();
        return openPop(area.querySelector('tm-more'));
      }
      if (c === 'quote') return exec('formatBlock', 'BLOCKQUOTE');
      if (c === 'indent' || c === 'outdent') return indentBlocks(c === 'indent' ? 1 : -1);
      if (c === 'hr') return exec('insertHorizontalRule');
      if (c === 'link') {
        save();
        return openLink();
      }
      if (c === 'variable') {
        save();
        if (!pickVariable) return;
        const name = await pickVariable();
        if (name != null) {
          if (box.dataset.mode === 'visual') exec('insertHTML', pillHtml(name, vars()));
          else if (box._insert) box._insert(`{{${name}}}`);
        }
        return;
      }
      if (c === 'image') {
        save();
        const src = await pickMedia();
        if (src) exec('insertHTML', `<img src="${src}" alt="">`);
        return;
      }
      if (c === 'removeFormat') {
        restore();
        const r = getSelection().rangeCount ? getSelection().getRangeAt(0) : null;
        if (r)
          area.querySelectorAll('span[class]:not(.pb-var)').forEach((x) => {
            if (r.intersectsNode(x)) x.replaceWith(...x.childNodes);
          });
      }
      exec(c);
    });
    // Read more token
    let editing = null; // the <tm-more> being edited, or null when adding a new one
    const f = (n) => pop.querySelector(`[name="${n}"]`);
    const syncPop = () => {
      const btn = f('kind').value === 'button';
      pop.querySelectorAll('.pp-btn').forEach((x) => (x.style.display = btn ? '' : 'none'));
      pop.querySelectorAll('.pp-link').forEach((x) => (x.style.display = btn ? 'none' : ''));
    };
    const openPop = (el) => {
      if (!pop) return;
      editing = el || null;
      const g = (n, d) => el?.getAttribute(n) ?? d;
      f('kind').value = g('kind', 'link');
      f('look-b').value = f('kind').value === 'button' ? g('look', 'default') || 'default' : 'default';
      f('look-l').value = f('kind').value === 'link' ? g('look', '') : '';
      f('size').value = g('size', '');
      f('label').value = g('label', 'Read More');
      f('less').value = g('less', 'Read Less');
      f('inline').checked = el ? el.hasAttribute('inline') : false;
      pop.querySelector('[data-pp=remove]').style.display = el ? '' : 'none';
      syncPop();
      pop.hidden = false;
      f('label').focus();
    };
    if (pop) {
      pop.addEventListener('change', syncPop);
      pop.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pp]');
        if (!b) return;
        const act = b.dataset.pp;
        if (act === 'cancel') {
          pop.hidden = true;
          return;
        }
        if (act === 'remove') {
          editing?.remove();
          editing = null;
          pop.hidden = true;
          push();
          return;
        }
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
          if (range && area.contains(range.commonAncestorContainer)) {
            range.deleteContents();
            range.insertNode(el);
          } else (area.lastElementChild || area).appendChild(el);
          range = null;
        }
        pop.hidden = true;
        editing = null;
        push();
      });
      area.addEventListener('click', (e) => {
        const t = e.target.closest('tm-more');
        if (t) openPop(t);
      });
    }
    // Insert text at the caret (used by the {{ }} variable button).
    box._insert = (text) => {
      if (box.dataset.mode === 'visual') {
        const m = text.match(/^\{\{\s*([\w.-]+)\s*\}\}$/);
        exec(m ? 'insertHTML' : 'insertText', m ? pillHtml(m[1], vars()) : text);
        return true;
      }
      return false;
    };
  });
}
