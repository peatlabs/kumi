// Small helpers for paths and addresses that come from a site folder, which may have been made by someone else.
import fs from 'node:fs';
import path from 'node:path';

// The absolute path of rel inside root, or null when it would leave root.
export function inside(root, rel) {
  const base = path.resolve(root);
  const full = path.resolve(base, String(rel).replace(/^[/\\]+/, ''));
  return full.startsWith(base + path.sep) ? full : null;
}

// Like inside, for a file that is read: a link that points out of the folder is refused too. null when the file is missing.
export function insideFile(root, rel) {
  const full = inside(root, rel);
  if (!full) return null;
  try {
    const real = fs.realpathSync(full);
    return real.startsWith(fs.realpathSync(root) + path.sep) && fs.statSync(real).isFile() ? full : null;
  } catch {
    return null;
  }
}

// decodeURI that never throws: a stray "%" (as in "/sale-50%") is left as written.
export function safeDecode(s) {
  return String(s).replace(/(%[0-9a-f]{2})+/gi, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}

// The HTML entities that can appear in an address or in SVG markup.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n', sol: '/' };
export const decodeEntities = (s) =>
  String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, e) => {
    if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? m;
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1);
    return n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });

// url(…) for a style value. Quoted only when the address needs it.
export const cssUrl = (u) => (/[\s()'"]/.test(u) ? `url('${String(u).replace(/'/g, '%27')}')` : `url(${u})`);
