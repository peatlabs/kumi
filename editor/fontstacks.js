// Font choices for the Style panel. A theme font is stored as a CSS font stack, so building a site never changes;
// this only decides what the menu offers: installed fonts, the font sets made in Site settings → Fonts, and system fonts.

export const SYSTEM_STACKS = {
  sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: 'ui-monospace, Menlo, Consolas, monospace',
};
export const FALLBACKS = [
  ['sans', 'Sans-serif'],
  ['serif', 'Serif'],
  ['mono', 'Monospace'],
];

// Same stack, whatever the quote style or spacing
export const sameStack = (a, b) => {
  const n = (x) =>
    String(x || '')
      .replace(/['"]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*,\s*/g, ',')
      .trim()
      .toLowerCase();
  return n(a) === n(b);
};

// The fonts a saved stack starts with, up to the first system/generic one: '"Devant Horgen", "Red Hat Text", -apple-system, Arial' → both names
const SYSTEMISH =
  /^(-apple-system|blinkmacsystemfont|system-ui|ui-[\w-]+|segoe ui|roboto|helvetica( neue)?|arial|sans-serif|serif|monospace|georgia|times new roman|menlo|consolas|cursive|fantasy)$/i;
export const leadingFamilies = (stack) => {
  const out = [];
  for (const raw of String(stack || '').match(/"[^"]*"|'[^']*'|[^,]+/g) || []) {
    const f = raw.trim().replace(/^['"]|['"]$/g, '');
    if (!f || SYSTEMISH.test(f)) break;
    out.push(f);
  }
  return out;
};

// "Font one", "Font two", then the system fallback
export const stackFor = (families, fallback = 'sans') =>
  [...(families || []).filter(Boolean).map((f) => `"${f}"`), SYSTEM_STACKS[fallback] || SYSTEM_STACKS.sans].join(', ');

export const installedFamilies = (s) =>
  [
    ...new Set([
      ...(s.fonts || []).map((f) => f.family),
      ...(s.fontServices || []).flatMap((x) => (x.families || []).map((f) => f.family)),
    ]),
  ].filter(Boolean);

// [{ group, label, value }] for the menu
export function fontChoices(s) {
  const out = [];
  for (const set of s.fontSets || []) {
    if (set.name && (set.families || []).some(Boolean))
      out.push({ group: 'Font sets', label: set.name, value: stackFor(set.families, set.fallback) });
  }
  for (const f of installedFamilies(s)) out.push({ group: 'Your fonts', label: f, value: stackFor([f]) });
  out.push(
    { group: 'System fonts', label: 'System sans-serif', value: SYSTEM_STACKS.sans },
    { group: 'System fonts', label: 'System serif (Georgia)', value: SYSTEM_STACKS.serif },
    { group: 'System fonts', label: 'System monospace', value: SYSTEM_STACKS.mono },
  );
  return out;
}
