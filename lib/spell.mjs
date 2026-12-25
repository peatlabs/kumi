// Spell check for the visible text of built pages. English only for now (US or UK dictionary, chosen from the site language).
// Words the check should accept (names, product terms) live in the site settings as `spellIgnore`, one per line.
import nspell from 'nspell';
import us from 'dictionary-en';
import gb from 'dictionary-en-gb';

const cache = {};
const UK = /^en[-_](gb|au|nz|za|ie|in)\b/i;

// The checker for a site language, or null when the language isn't English.
export function speller(lang = 'en') {
  if (!/^en\b/i.test(String(lang || 'en').replace('_', '-'))) return null;
  const key = UK.test(lang) ? 'gb' : 'us';
  return (cache[key] ||= nspell(key === 'gb' ? gb : us));
}

const NAMED = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
};
const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);

// The words a visitor reads: the page body without scripts, styles, code samples, icons and hidden parts.
export function visibleText(html) {
  const body = (html.match(/<body[\s\S]*<\/body>/i) || [html])[0];
  return decode(
    body
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|code|pre|kbd|samp|svg|noscript|template|textarea)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  );
}

export const parseIgnore = (v) =>
  new Set((Array.isArray(v) ? v : String(v || '').split(/[\n,]+/)).map((w) => w.trim().toLowerCase()).filter(Boolean));

// Email and web addresses are not words: "brian@example.dev" must not report "brian" and "dev"
const ADDRESS =
  /[^\s@<>()]+@[^\s@<>()]+\.\p{L}{2,}|\b(?:https?:\/\/|www\.)[^\s<>]+|\b(?:[\p{L}\p{N}-]+\.)+(?:com|net|org|dev|io|app|co|us|uk|ca|au|de|info|biz|edu|gov|me|ai|design|studio|art)\b(?:\/[^\s<>]*)?/gu;

// Misspelt words in a block of text: [{ word, count, suggestions }], most frequent first.
// `ignore` is a Set of lower-case words to accept; `suggest` caps how many words get suggestions (they are slow to compute).
export function misspelt(text, spell, { ignore = new Set(), suggest = 12 } = {}) {
  const found = new Map();
  for (const m of text.replace(ADDRESS, ' ').matchAll(/[\p{L}\p{N}_][\p{L}\p{N}_'’-]*/gu)) {
    let tok = m[0].replace(/[’]/g, "'").replace(/^['-]+|['-]+$/g, '');
    if (tok.length < 3 || /[\p{N}_]/u.test(tok)) continue; // numbers, ids, short words
    if (tok === tok.toUpperCase()) continue; // acronyms
    if (/\p{Lu}/u.test(tok.slice(1))) continue; // camelCase and product names such as PresetRelay or UIkit
    for (let part of tok.split('-')) {
      part = part.replace(/'s$/i, '');
      if (part.length < 3 || ignore.has(part.toLowerCase())) continue;
      if (spell.correct(part) || spell.correct(part.toLowerCase())) continue;
      const e = found.get(part.toLowerCase()) || { word: part, count: 0 };
      e.count++;
      found.set(part.toLowerCase(), e);
    }
  }
  const out = [...found.values()].sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
  out.slice(0, suggest).forEach((e) => (e.suggestions = spell.suggest(e.word).slice(0, 3)));
  return out;
}
