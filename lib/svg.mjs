// Inline an SVG file into a page: strip anything active, keep ids and styles from leaking into the page,
// and give it an accessible name. Returns null when the file can't be used safely (the caller falls back to <img>).

import { decodeEntities } from './paths.mjs';

const MAX_BYTES = 512 * 1024;
const ACTIVE =
  /<script|<foreignObject|<iframe|<embed|<object|<animate[^>]*attributeName=["']?(href|xlink:href)|<set[^>]*attributeName=["']?(href|xlink:href)|[\s/"']on[a-z]+\s*=|javascript:|data:text\/html|@import/i;

const attr = (open, name) => open.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
const setAttr = (open, name, value) => {
  const re = new RegExp(`\\s${name}\\s*=\\s*("[^"]*"|'[^']*')`, 'i');
  const next = value === null ? '' : ` ${name}="${String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`;
  return re.test(open) ? open.replace(re, next) : value === null ? open : open.replace(/^<svg/i, `<svg${next}`);
};

// Put every rule of a <style> block under #scope so it only affects this SVG.
function scopeCss(css, scope, rename) {
  return css.replace(/([^{}@]+)\{([^{}]*)\}/g, (m, sel, body) => {
    if (/^\s*(from|to|\d+(\.\d+)?%)/i.test(sel)) return m;
    const scoped = sel
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => `#${scope} ${rename(s)}`)
      .join(',');
    return `${scoped}{${body}}`;
  });
}

export function inlineSvg(source, { scope, alt = '', decorative = false, width = '' } = {}) {
  if (typeof source !== 'string' || source.length > MAX_BYTES) return null;
  let s = source
    .replace(/^\uFEFF/, '')
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
  if (!/^<svg[\s>]/i.test(s) || !/<\/svg>\s*$/i.test(s)) return null;
  // also as a browser reads it: entities decoded, and no line breaks or tabs inside "javascript:"
  if (ACTIVE.test(s) || ACTIVE.test(decodeEntities(s)) || /javascript:/i.test(decodeEntities(s).replace(/[\t\r\n\0]/g, ''))) return null;
  // external references would be fetched from the visitor's browser
  if (
    /(?:href|src)\s*=(?!\s*["']?\s*(?:#|data:image\/))/i.test(s) ||
    /url\(\s*["']?(?!#|data:image\/)/i.test(s.replace(/<style[\s\S]*?<\/style>/gi, ''))
  )
    return null;

  // unique ids: <svg id>, url(#x), href="#x", aria-labelledby="a b", and #x inside <style>
  const ids = [...s.matchAll(/\sid\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const re = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rename = (text) => ids.reduce((t, id) => t.replace(new RegExp(`#${re(id)}(?![\\w-])`, 'g'), `#${scope}-${id}`), text);
  s = s.replace(/\sid\s*=\s*(["'])([^"']+)\1/g, (m, q, id) => ` id=${q}${scope}-${id}${q}`);
  s = s.replace(/url\(\s*(["']?)#([^)"']+)\1\s*\)/g, (m, q, id) => `url(#${ids.includes(id) ? `${scope}-${id}` : id})`);
  s = s.replace(/((?:xlink:)?href\s*=\s*)(["'])#([^"']+)\2/g, (m, a, q, id) => `${a}${q}#${ids.includes(id) ? `${scope}-${id}` : id}${q}`);
  s = s.replace(
    /(aria-(?:labelledby|describedby)\s*=\s*)(["'])([^"']*)\2/g,
    (m, a, q, list) =>
      `${a}${q}${list
        .split(/\s+/)
        .map((id) => (ids.includes(id) ? `${scope}-${id}` : id))
        .join(' ')}${q}`,
  );
  s = s.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (m, css) => `<style>${scopeCss(rename(css), scope, (x) => x)}</style>`);

  // the root element
  const rootOpen = s.match(/^<svg[^>]*>/i)[0];
  let open = rootOpen;
  const hasTitle = /<title[\s>]/i.test(s);
  open = setAttr(open, 'id', scope);
  if (!attr(open, 'xmlns')) open = setAttr(open, 'xmlns', 'http://www.w3.org/2000/svg');
  if (width) open = setAttr(setAttr(open, 'width', width), 'height', null);
  else if (attr(open, 'viewBox')) open = setAttr(setAttr(open, 'width', null), 'height', null);
  open = setAttr(open, 'focusable', 'false');
  if (decorative) {
    open = setAttr(setAttr(setAttr(open, 'role', null), 'aria-labelledby', null), 'aria-hidden', 'true');
    s = s.replace(/<title[\s\S]*?<\/title>|<desc[\s\S]*?<\/desc>/gi, '');
  } else {
    open = setAttr(open, 'role', 'img');
    if (alt) open = setAttr(setAttr(open, 'aria-labelledby', null), 'aria-label', alt);
  }
  s = open + s.slice(rootOpen.length);
  return { html: s, named: !decorative && (!!alt || hasTitle) };
}
