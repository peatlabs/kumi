// Tiny HTML helpers shared by all element renderers.

export const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Class list builder: strings, arrays, and { 'class': condition } objects.
export function cx(...args) {
  const out = [];
  const walk = (a) => {
    if (!a) return;
    if (Array.isArray(a)) a.forEach(walk);
    else if (typeof a === 'object') Object.entries(a).forEach(([k, v]) => v && out.push(k));
    else out.push(String(a));
  };
  args.forEach(walk);
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

export function attrs(o = {}) {
  return Object.entries(o)
    .filter(([k, v]) => v !== false && v != null && (v !== '' || k === 'alt'))
    .map(([k, v]) => (v === true ? k : `${k}="${esc(v)}"`))
    .join(' ');
}

const VOID = new Set(['img', 'br', 'hr', 'input', 'meta', 'link']);

export function tag(name, a = {}, inner = '') {
  const at = attrs(a);
  const open = `<${name}${at ? ' ' + at : ''}>`;
  return VOID.has(name) ? open : `${open}${inner}</${name}>`;
}

// Breakpoint-aware UIkit class helper: `uk-width-1-2@m`
export const bp = (base, value, suffix = '') => (value ? `${base}-${value}${suffix}` : '');
