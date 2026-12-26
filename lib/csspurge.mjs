// Removes UIkit rules the site can never use, from the built css/theme.css (never from the editor preview).
// A rule goes only when its selector needs a `.uk-…` class that appears nowhere in the pages, the scripts or the site's own CSS,
// and that UIkit's own script can't add by itself. Anything else (your own classes, tags, attributes) is always kept.
// Switch: settings.purgeCss (on unless false).
import fs from 'node:fs';
import path from 'node:path';

const walk = (d, base = '') =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]));

const TOKEN = /uk-[A-Za-z0-9_@-]+/g;

// ── a small CSS reader: top-level rules and at-rules, with strings, comments and nesting respected ──
function skipTo(css, i, stop) {
  // returns the index of the first `stop` character at depth 0 outside strings and comments, or -1
  let depth = 0;
  for (; i < css.length; i++) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const e = css.indexOf('*/', i + 2);
      if (e < 0) return -1;
      i = e + 1;
    } else if (c === '"' || c === "'") {
      for (i++; i < css.length && css[i] !== c; i++) if (css[i] === '\\') i++;
    } else if (c === '\\') i++;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth <= 0 && c === stop) return i;
  }
  return -1;
}
function matchBrace(css, open) {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const e = css.indexOf('*/', i + 2);
      if (e < 0) return -1;
      i = e + 1;
    } else if (c === '"' || c === "'") {
      for (i++; i < css.length && css[i] !== c; i++) if (css[i] === '\\') i++;
    } else if (c === '\\') i++;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}
function splitList(sel) {
  const out = [];
  let from = 0;
  for (;;) {
    const at = skipTo(sel, from, ',');
    if (at < 0) {
      out.push(sel.slice(from));
      return out;
    }
    out.push(sel.slice(from, at));
    from = at + 1;
  }
}
// The `.uk-` classes a selector needs: those outside :not( ), :is( ), :where( ) and :has( ), which may match without them.
function needed(sel) {
  let s = sel;
  for (let n = 0; n < 6; n++) {
    const next = s.replace(/:(?:not|is|where|has|matches|-webkit-any|-moz-any)\((?:[^()]|\([^()]*\))*\)/g, '');
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\[[^\]]*\]/g, '');
  const out = [];
  for (const m of s.matchAll(/\.((?:\\.|[A-Za-z0-9_-])+)/g)) {
    const name = m[1].replace(/\\(.)/g, '$1');
    if (name.startsWith('uk-')) out.push(name);
  }
  return out;
}

const GROUPING = /^@(media|supports|layer|container|document)\b/i;

export function purgeCss(css, known, prefixes, suffixes = []) {
  const live = (c) => known.has(c) || prefixes.some((p) => c.startsWith(p)) || suffixes.some((x) => c.endsWith(x));
  let kept = 0,
    dropped = 0;
  const run = (src) => {
    let out = '';
    let i = 0;
    while (i < src.length) {
      // keep whitespace and comments as they are
      const ws = /^\s+/.exec(src.slice(i, i + 200));
      if (ws) {
        out += ws[0];
        i += ws[0].length;
        continue;
      }
      if (src.startsWith('/*', i)) {
        const e = src.indexOf('*/', i + 2);
        const end = e < 0 ? src.length : e + 2;
        out += src.slice(i, end);
        i = end;
        continue;
      }
      const brace = skipTo(src, i, '{');
      const semi = skipTo(src, i, ';');
      if (brace < 0 || (semi >= 0 && semi < brace)) {
        // a statement with no block (@import, @charset, a stray declaration)
        const end = semi < 0 ? src.length : semi + 1;
        out += src.slice(i, end);
        i = end;
        continue;
      }
      const close = matchBrace(src, brace);
      if (close < 0) {
        out += src.slice(i);
        break;
      }
      const prelude = src.slice(i, brace);
      const body = src.slice(brace + 1, close);
      const head = prelude.trim();
      if (head.startsWith('@')) {
        if (GROUPING.test(head)) {
          const inner = run(body);
          if (inner.trim()) out += `${prelude}{${inner}}`;
        } else out += `${prelude}{${body}}`;
      } else {
        const sels = splitList(prelude);
        const keep = sels.filter((s) => needed(s).every(live));
        if (keep.length) {
          kept++;
          out += `${keep.join(',')}{${body}}`;
        } else dropped++;
      }
      i = close + 1;
    }
    return out;
  };
  const css2 = run(css);
  return { css: css2, kept, dropped };
}

export function purgeUikitCss(dist, settings = {}) {
  const report = { enabled: settings.purgeCss !== false, before: 0, after: 0, dropped: 0 };
  const file = path.join(dist, 'css/theme.css');
  if (!report.enabled || !fs.existsSync(file)) return report;
  const files = walk(dist);
  const known = new Set();
  const prefixes = new Set();
  const addTokens = (text, isUikit) => {
    for (const m of text.matchAll(TOKEN)) {
      known.add(m[0]);
      // a name ending in "-" is built up in code: any class starting with it may appear (UIkit's script only)
      if (isUikit && m[0].endsWith('-') && m[0].length > 5) prefixes.add(m[0]);
    }
  };
  let dropbar = false;
  for (const f of files) {
    if (f === 'css/theme.css' || !/\.(html|js|css|svg|json)$/i.test(f)) continue;
    const text = fs.readFileSync(path.join(dist, f), 'utf8');
    if (/^js\/uikit(-icons|-core)?(\.min)?\.js$/.test(f)) addTokens(text, true);
    else addTokens(text, false);
    if (f.endsWith('.html') && /\bdropbar\s*:/.test(text)) dropbar = true;
  }
  // a class built up in the site's own scripts (a name ending in "-") keeps every class that starts with it
  for (const t of known) if (t.endsWith('-') && t.length > 5) prefixes.add(t);
  const src = fs.readFileSync(file, 'utf8');
  // UIkit builds these two names in code (<name of the drop>-dropbar), so they are never seen written out
  const r = purgeCss(src, known, [...prefixes], dropbar ? ['-dropbar', '-dropbar-large'] : []);
  report.before = Buffer.byteLength(src);
  report.after = Buffer.byteLength(r.css);
  report.dropped = r.dropped;
  fs.writeFileSync(file, r.css);
  return report;
}
