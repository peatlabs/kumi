// Keeps saved values that Kumi's own screens would never make (an edited file, a template or pack from someone else)
// from turning into code on a built site. Rich text and custom code stay as typed: those are meant to hold HTML.
import { esc } from './h.mjs';

// javascript:, vbscript: and data: addresses that are not pictures. Browsers ignore spaces and line breaks inside them.
export const unsafeUrl = (u) =>
  // eslint-disable-next-line no-control-regex
  /^(javascript|vbscript):|^data:(?!image\/)/i.test(String(u ?? '').replace(/[\u0000-\u0020]/g, ''));

// UIkit shows a lightbox caption as HTML. Only plain formatting tags, without attributes, stay HTML.
export const captionHtml = (s) => esc(s).replace(/&lt;(\/?(?:b|i|em|strong)|br\s*\/?)&gt;/gi, '<$1>');

const PLAIN = /^[\w@.:/ -]*$/; // what any dropdown choice, current or from an older version, is made of

const choices = (f) => (typeof f.options === 'function' ? f.options() : f.options || []).map((o) => (Array.isArray(o) ? o[1] : o));

// Changes `p` (a copy of an element's settings) in place
export function cleanProps(def, p, warn = () => {}) {
  for (const [k, v] of Object.entries(p)) {
    if (typeof v !== 'string' || !v) continue;
    const f = def.fields?.[k];
    if (/(^|_)class$/.test(k)) p[k] = v.replace(/["'<>=`]/g, '');
    else if (f?.type === 'select' && !choices(f).includes(v) && (k.endsWith('element') || !PLAIN.test(v))) {
      // a tag name (title_element ...) has to be one of the choices, or "script" would become a script
      warn(`a setting (${k}) holds something that is not one of its choices, so it was left out`);
      p[k] = def.defaults?.[k] ?? '';
    }
  }
  return p;
}

// What in a saved page could run as code: script tags, on...= handlers, javascript: links, frames, UIkit tooltips
const ACTIVE = /<script\b|<(?:iframe|object|embed)\b|<[a-z][^>]*[\s/"']on[a-z]+\s*=|javascript:|(?:^|\n)\s*(?:uk-tooltip|on[a-z]+)\s*=/i;
export function hasActiveCode(value) {
  if (typeof value === 'string') return ACTIVE.test(value);
  return !!value && typeof value === 'object' && Object.values(value).some(hasActiveCode);
}
