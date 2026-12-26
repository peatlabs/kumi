// Site-wide tags: one list per site (name + color), shared by the editor and the build.
//   <site>/tags.json  { options: { look, color, sep }, tags: { "print": { name: "Print", color: "blue" } } }
// An item keeps its tags as plain text ("Print, Web") so old sites and the filter bar keep working. The list adds
// the color, and the {{tags}} token draws an item's tags as colored pills (or plain text).

// Colors that are readable on their own: every pair has at least 4.5 : 1 contrast (checked by the tests).
export const TAG_COLORS = [
  { id: 'gray', name: 'Gray', bg: '#e5e7eb', fg: '#1f2937' },
  { id: 'red', name: 'Red', bg: '#fde2e2', fg: '#8a1c1c' },
  { id: 'orange', name: 'Orange', bg: '#ffe8cc', fg: '#7a3b00' },
  { id: 'yellow', name: 'Yellow', bg: '#fff3bf', fg: '#5c4700' },
  { id: 'green', name: 'Green', bg: '#d3f3dc', fg: '#145a2c' },
  { id: 'teal', name: 'Teal', bg: '#cdf1ee', fg: '#0f5551' },
  { id: 'blue', name: 'Blue', bg: '#dbe9ff', fg: '#174a8f' },
  { id: 'purple', name: 'Purple', bg: '#e8defa', fg: '#4b2a8c' },
  { id: 'pink', name: 'Pink', bg: '#fadcec', fg: '#8a1f55' },
];
export const colorById = (id) => TAG_COLORS.find((c) => c.id === id) || TAG_COLORS[0];

export const TAG_LOOKS = [
  ['colored', 'Colored pills', 'Each tag keeps its own color'],
  ['one', 'One color', 'Every tag is a pill in the same color'],
  ['plain', 'Plain text', 'Just the words, with a separator'],
];
export const SEPARATORS = [
  [', ', 'Comma'],
  [' / ', 'Slash'],
  [' · ', 'Dot'],
];
export const DEFAULT_TAG_OPTIONS = { look: 'colored', color: 'gray', sep: ', ' };

export const tagSlug = (t) =>
  String(t)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

// "Print, web ,Print" → [{ slug: 'print', label: 'Print' }, { slug: 'web', label: 'web' }] (the first spelling is kept)
export const parseTags = (s) => {
  const seen = new Map();
  for (const raw of String(s || '').split(',')) {
    const label = raw.trim().replace(/\s+/g, ' ');
    const k = tagSlug(label);
    if (k && !seen.has(k)) seen.set(k, label);
  }
  return [...seen].map(([k, label]) => ({ slug: k, label }));
};
export const joinTags = (list) => list.map((t) => t.label).join(', ');

// The tags file as it is used: every part present and valid, whatever was on disk.
export function normalizeTags(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const op = o.options && typeof o.options === 'object' ? o.options : {};
  const options = {
    look: TAG_LOOKS.some(([id]) => id === op.look) ? op.look : DEFAULT_TAG_OPTIONS.look,
    color: TAG_COLORS.some((c) => c.id === op.color) ? op.color : DEFAULT_TAG_OPTIONS.color,
    sep: SEPARATORS.some(([s]) => s === op.sep) ? op.sep : DEFAULT_TAG_OPTIONS.sep,
  };
  const tags = {};
  for (const v of Object.values(o.tags && typeof o.tags === 'object' ? o.tags : {})) {
    const name = String(v?.name ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 60);
    const slug = tagSlug(name);
    if (!slug || tags[slug]) continue;
    tags[slug] = { name, color: TAG_COLORS.some((c) => c.id === v?.color) ? v.color : 'gray' };
  }
  return { options, tags };
}

// The page's CSS for the pills (added to the site theme).
export function tagsLess() {
  const per = TAG_COLORS.map((c) => `.kt-${c.id} { background: ${c.bg}; color: ${c.fg}; }`).join('\n');
  return `.kt { display: inline-block; padding: 1px 10px; border-radius: 999px; font-size: 0.8125rem; line-height: 1.6; font-weight: 500; text-decoration: none; white-space: nowrap; }\n.kt + .kt { margin-left: 4px; }\n${per}\n`;
}

// ── the {{tags}} token ──
// While a page is being drawn the token becomes a private marker holding the item's tag names. When an element is
// finished the markers become pills (in text) or plain words (inside an attribute, where HTML can't go).
const OPEN = '\uE000';
const SPLIT = '\uE002';
const CLOSE = '\uE001';
const MARK = /\uE000([^\uE001]*)\uE001/g;
const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');

// `names` (a Map of slug → name) learns the spelling the item used, for tags the list doesn't know.
export function tagMark(text, names) {
  const list = parseTags(text);
  for (const t of list) if (names && !names.has(t.slug)) names.set(t.slug, t.label);
  return list.length ? OPEN + list.map((t) => t.slug).join(SPLIT) + CLOSE : '';
}

export function expandTags(html, reg, names) {
  if (!html.includes(OPEN)) return html;
  const { options, tags } = reg || normalizeTags();
  const nameOf = (s) => tags[s]?.name || names?.get(s) || s.replace(/-/g, ' ');
  const asText = (slugs) => slugs.map((s) => escText(nameOf(s)));
  const asPills = (slugs) =>
    slugs
      .map((s) => `<span class="kt kt-${options.look === 'one' ? options.color : tags[s]?.color || 'gray'}">${escText(nameOf(s))}</span>`)
      .join(' ');
  return html
    .split(/(<[^>]*>)/)
    .map((part) =>
      part.startsWith('<')
        ? part.replace(MARK, (_, list) =>
            list
              .split(SPLIT)
              .map((s) => escAttr(nameOf(s)))
              .join(options.sep),
          )
        : part.replace(MARK, (_, list) => {
            const slugs = list.split(SPLIT);
            return options.look === 'plain' ? asText(slugs).join(escText(options.sep)) : asPills(slugs);
          }),
    )
    .join('');
}
