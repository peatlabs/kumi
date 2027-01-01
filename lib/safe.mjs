// Keeps saved values that Kumi's own screens would never make (an edited file, a template or pack from someone else)
// from turning into code on a built site. Rich text and custom code stay as typed: those are meant to hold HTML.
import { esc } from './h.mjs';
import { decodeEntities } from './paths.mjs';

// javascript:, vbscript: and data: addresses that are not pictures. Browsers ignore spaces and line breaks inside them.
// The three everyday button scripts (print, go back, do nothing) stay allowed.
const HARMLESS = /^javascript:(void\(0\)|(window\.)?print\(\)|(window\.)?history\.back\(\));?$/i;
export const unsafeUrl = (u) => {
  // eslint-disable-next-line no-control-regex
  const s = String(u ?? '').replace(/[\u0000-\u0020]/g, '');
  return /^(javascript|vbscript):|^data:(?!image\/)/i.test(s) && !HARMLESS.test(s);
};

// UIkit shows a lightbox caption as HTML. Only plain formatting tags, without attributes, stay HTML.
export const captionHtml = (s) => esc(s).replace(/&lt;(\/?(?:b|i|em|strong)|br\s*\/?)&gt;/gi, '<$1>');

const PLAIN = /^[\w@.:/ -]*$/; // what any dropdown choice, current or from an older version, is made of

const choices = (f) => (typeof f.options === 'function' ? f.options() : f.options || []).map((o) => (Array.isArray(o) ? o[1] : o));

// Changes `p` (a copy of an element's settings) in place
export function cleanProps(def, p, warn = () => {}) {
  for (const [k, v] of Object.entries(p)) {
    const f = def.fields?.[k];
    const select = f?.type === 'select';
    // a list or an object where a choice or a class belongs would be turned into text further on, unchecked
    const odd = v !== null && typeof v === 'object';
    if (/(^|_)class$/.test(k)) p[k] = typeof v === 'string' ? v.replace(/["'<>=`]/g, '') : '';
    else if (odd && select) p[k] = def.defaults?.[k] ?? '';
    else if (typeof v !== 'string' || !v) continue;
    else if (select && !choices(f).includes(v) && (k.endsWith('element') || !PLAIN.test(v))) {
      // a tag name (title_element ...) has to be one of the choices, or "script" would become a script
      warn(`a setting (${k}) holds something that is not one of its choices, so it was left out`);
      p[k] = def.defaults?.[k] ?? '';
    }
  }
  return p;
}

// What in a saved page could run as code: script tags, on...= handlers, javascript: links, frames, UIkit tooltips
// (inside a tag, quoted values are stepped over, so a ">" in one doesn't hide what follows it)
const ACTIVE =
  /<script\b|<(?:iframe|object|embed|meta|base)\b|<[a-z](?:"[^"]*"|'[^']*'|[^>"'])*[\s/"']on[a-z]+\s*=|javascript:|(?:^|\n)\s*(?:uk-tooltip|on[a-z]+)\s*=|\{[^}\n]*\bon[a-z]+\s*=/i;
export function hasActiveCode(value) {
  if (typeof value === 'string') {
    // also as a browser reads it: "java&#115;cript:" is a javascript link. Escaped code shown as text (&lt;script) is not code.
    const read = decodeEntities(value.replace(/&(lt|gt);/gi, '~'));
    return ACTIVE.test(value) || ACTIVE.test(read) || /javascript:/i.test(read.replace(/[\t\r\n\0]/g, ''));
  }
  return !!value && typeof value === 'object' && Object.values(value).some(hasActiveCode);
}
