// Replace one element with another, carrying over what both have in common.
// Pure functions (no DOM), so the tests can run them too.
//
// Every element names the props that play a common role: a title, some text, an image, an icon...
// 'p' = plain text, 'h' = rich text in paragraphs, 'i' = rich inline text (a headline), 'v' = copied as it is.
const S = {
  headline: { title: ['title', 'i'], title_element: ['title_element', 'v'] },
  text: { text: ['content', 'h'] },
  image: { image: ['src', 'v'], alt: ['alt', 'p'], link: ['link', 'v'], link_target: ['link_target', 'v'] },
  icon: { icon: ['icon', 'v'], title: ['label', 'p'], link: ['link', 'v'], link_target: ['link_target', 'v'] },
  panel: {
    image: ['image', 'v'],
    alt: ['alt', 'p'],
    title: ['title', 'p'],
    meta: ['meta', 'p'],
    text: ['content', 'h'],
    link: ['link', 'v'],
    link_text: ['link_text', 'p'],
    link_target: ['link_target', 'v'],
    title_element: ['title_element', 'v'],
  },
  overlay: {
    image: ['image', 'v'],
    alt: ['alt', 'p'],
    title: ['title', 'p'],
    text: ['content', 'h'],
    link: ['link', 'v'],
    title_element: ['title_element', 'v'],
  },
  placeholder: { title: ['title', 'p'], text: ['note', 'p'] },
  video: { title: ['title', 'p'] },
  // items
  button_item: { title: ['content', 'p'], link: ['link', 'v'], link_target: ['link_target', 'v'] },
  list_item: { title: ['content', 'p'], icon: ['icon', 'v'], link: ['link', 'v'], link_target: ['link_target', 'v'] },
  accordion_item: { title: ['title', 'p'], text: ['content', 'h'] },
  grid_item: {
    image: ['image', 'v'],
    alt: ['alt', 'p'],
    meta: ['meta', 'p'],
    title: ['title', 'p'],
    text: ['content', 'h'],
    link: ['link', 'v'],
    link_text: ['link_text', 'p'],
  },
  gallery_item: { image: ['image', 'v'], alt: ['alt', 'p'], title: ['caption', 'p'] },
  slideshow_item: { image: ['image', 'v'], alt: ['alt', 'p'], title: ['title', 'p'], text: ['content', 'h'] },
  panel_slider_item: {
    title: ['title', 'p'],
    meta: ['meta', 'p'],
    text: ['content', 'h'],
    image: ['image', 'v'],
    alt: ['alt', 'p'],
    link: ['link', 'v'],
    link_text: ['link_text', 'p'],
  },
  overlay_slider_item: {
    image: ['image', 'v'],
    alt: ['alt', 'p'],
    title: ['title', 'p'],
    meta: ['meta', 'p'],
    text: ['content', 'p'],
    link: ['link', 'v'],
  },
  process_item: { title: ['title', 'p'], text: ['content', 'h'] },
  switcher_item: { title: ['title', 'p'], text: ['subtitle', 'p'] },
  description_list_item: { title: ['title', 'p'], text: ['content', 'h'] },
  nav_item: { title: ['label', 'p'], link: ['link', 'v'] },
  subnav_item: { title: ['label', 'p'], link: ['link', 'v'] },
};

// settings every element shares (spacing, alignment, animation...): kept when the new element has them too
const COMMON = [
  'name',
  'hidden',
  'margin_top',
  'margin_bottom',
  'line_above',
  'box_width',
  'box_width_from',
  'box_align',
  'box_align_small',
  'text_align',
  'text_align_small',
  'hide_on',
  'animation',
  'position',
  'offset_left',
  'offset_right',
  'offset_top',
  'offset_bottom',
  'z_index',
  'anchor',
  'class',
];

const LABEL = {
  title: 'title',
  text: 'text',
  meta: 'meta line',
  icon: 'icon',
  image: 'image',
  alt: 'alt text',
  link: 'link',
  link_text: 'link text',
  marker: 'list marker style',
  itemicon: 'item icons',
};

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const toPlain = (html) =>
  String(html)
    .replace(/<\/(p|div|li|h[1-6])>\s*/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENT[m])
    .replace(/\s+/g, ' ')
    .trim();
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function convertValue(v, from, to) {
  if (to === 'v' || from === 'v') return v;
  const rich = (k) => k === 'h' || k === 'i';
  if (from === to) return v;
  if (!rich(from)) return to === 'h' ? `<p>${esc(v)}</p>` : esc(v); // plain -> rich
  if (to === 'h') return from === 'h' ? v : `<p>${esc(toPlain(v))}</p>`; // inline -> block
  return to === 'i' ? esc(toPlain(v)) : toPlain(v); // block or inline -> inline or plain
}

// ---- text <-> list: a Text that is only a bulleted or numbered list becomes a List, and a List becomes list HTML in a Text ----
const ampEsc = (t) => String(t).replace(/&(?!#?\w+;)/g, '&amp;');
const mdInline = (t) =>
  ampEsc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (m, a, b) => `<strong>${a ?? b}</strong>`)
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, url) => `<a href="${url.replace(/"/g, '%22')}">${txt}</a>`);

// → { items: [inline html], ordered } when the whole content is one flat list, else null
export function parseListContent(content, format) {
  const src = String(content ?? '').trim();
  if (!src) return null;
  if (format === 'markdown') {
    const items = [];
    let ordered = null;
    for (const line of src.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const m = line.match(/^([-*+]|\d+[.)])\s+(.*)$/);
      if (m) {
        const isOrd = /\d/.test(m[1]);
        if (ordered === null) ordered = isOrd;
        else if (ordered !== isOrd) return null; // mixed kinds
        items.push(m[2].trim());
      } else if (/^\s+\S/.test(line) && items.length && !/^\s+([-*+]|\d+[.)])\s/.test(line)) {
        items[items.length - 1] += ' ' + line.trim(); // a wrapped line continues the item above
      } else return null; // a paragraph, a heading, a nested bullet...
    }
    return items.length ? { items: items.map(mdInline), ordered: !!ordered } : null;
  }
  const m = src.match(/^<(ul|ol)\b[^>]*>([\s\S]*)<\/\1>$/i);
  if (!m || /<(ul|ol)\b/i.test(m[2])) return null; // not one list, or it has a nested list
  const items = [];
  const rest = m[2].replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (x, inner) => {
    items.push(inner.replace(/^\s*<p>([\s\S]*)<\/p>\s*$/i, '$1').trim());
    return '';
  });
  return items.length && !rest.trim() ? { items, ordered: m[1].toLowerCase() === 'ol' } : null;
}

const attrEsc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
// a List's items as <ul>/<ol> HTML, plus what that HTML cannot hold
function listToHtml(node) {
  const lost = new Set();
  const style = node.props?.style;
  const tagName = style === 'decimal' ? 'ol' : 'ul';
  if (style && !['disc', 'decimal'].includes(style)) lost.add('marker');
  const lis = (node.children || []).map((it) => {
    let c = it.props?.content ?? '';
    if (it.props?.link) c = `<a href="${attrEsc(it.props.link)}">${c}</a>`;
    if (it.props?.icon) lost.add('itemicon');
    return `<li>${c}</li>`;
  });
  return { html: `<${tagName}>\n${lis.join('\n')}\n</${tagName}>`, lost };
}

// what an element's props say, by role
function extract(type, props) {
  const out = {};
  for (const [role, [key, kind]] of Object.entries(S[type] || {})) {
    const v = props?.[key];
    if (v != null && v !== '') out[role] = { v, kind };
  }
  return out;
}

// write roles into a new element's props; returns the roles that had no place to go
function inject(type, roles, props) {
  const slots = S[type] || {};
  const used = new Set();
  const put = (role, from) => {
    const [key, kind] = slots[role];
    props[key] = convertValue(roles[from].v, roles[from].kind, kind);
    used.add(from);
  };
  for (const role of Object.keys(roles)) if (slots[role]) put(role, role);
  // a text-only element (text) and a title-only element (headline) still swap their words
  if (slots.title && !used.has('title') && !('title' in roles) && roles.text && !used.has('text')) put('title', 'text');
  if (slots.text && !used.has('text') && !('text' in roles) && roles.title && !used.has('title')) put('text', 'title');
  return Object.keys(roles).filter((r) => !used.has(r) && LABEL[r]);
}

const itemTypeOf = (type, schema) => (schema[type]?.accepts || []).find((a) => schema[a]?.item) || null;

export function canReplace(type, schema) {
  const d = schema[type];
  return !!d && !d.item && !d.structural && !['section', 'row', 'column'].includes(type);
}

// Returns { node, lost: ['icon', ...], dropped: n items or contents that cannot come along }
export function convertNode(node, toType, { schema, makeNode }) {
  const from = node.type;
  const props = {};
  for (const k of COMMON) if (node.props?.[k] != null && schema[toType]?.fields?.[k]) props[k] = node.props[k];
  const fromItem = itemTypeOf(from, schema);
  const toItem = itemTypeOf(toType, schema);
  const lost = new Set();
  let dropped = 0;

  if (from === 'text' && toType === 'list') {
    const parsed = parseListContent(node.props?.content, node.props?.format);
    if (parsed) {
      const out = makeNode('list', parsed.ordered ? { ...props, style: 'decimal' } : props);
      out.children = parsed.items.map((c) => makeNode('list_item', { content: c }));
      return { node: out, lost: [], dropped: 0 };
    }
  }
  if (from === 'list' && toType === 'text') {
    const { html, lost: l } = listToHtml(node);
    return { node: makeNode('text', { ...props, content: html }), lost: [...l].map((r) => LABEL[r]), dropped: 0 };
  }

  const rolesOfSource = [];
  if (fromItem) {
    const items = (node.children || []).filter((c) => schema[c.type]?.item);
    dropped += (node.children || []).filter((c) => schema[c.type]?.slot).reduce((t, c) => t + (c.children?.length || 0), 0);
    for (const it of items) rolesOfSource.push({ item: it, roles: extract(it.type, it.props) });
  } else rolesOfSource.push({ item: null, roles: extract(from, node.props) });
  if (!fromItem && !S[from]) dropped += (node.children || []).length; // table, navbar...: their insides do not carry

  let out;
  if (toItem) {
    out = makeNode(toType, props);
    const made = [];
    for (const { item, roles } of rolesOfSource) {
      const ip = {};
      inject(toItem, roles, ip).forEach((r) => lost.add(r));
      const n = makeNode(toItem, ip);
      if (item?.children?.length) {
        if (schema[toItem]?.accepts?.length && schema[fromItem]?.accepts?.length) {
          // switcher panel -> switcher panel. What the new item can't hold (a Row in a Process step) is left out
          const holds = schema[toItem].accepts;
          n.children = item.children.filter((c) => holds.includes('*') || holds.includes(c.type));
          dropped += item.children.length - n.children.length;
        } else dropped += item.children.length;
      }
      made.push(n);
    }
    if (made.length) out.children = made;
  } else {
    const first = rolesOfSource[0] || { roles: {} };
    inject(toType, first.roles, props).forEach((r) => lost.add(r));
    out = makeNode(toType, props);
    if (rolesOfSource.length > 1) dropped += rolesOfSource.length - 1;
  }
  if (from === 'placeholder') lost.clear(); // its words are only stand-ins
  return { node: out, lost: [...lost].map((r) => LABEL[r]), dropped };
}
