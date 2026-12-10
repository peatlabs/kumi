// "Read more" token: <tm-more kind="link|button" label="Read More" less="Read Less" look="…" size="…" inline></tm-more>
// Everything after the token is hidden behind a toggle (UIkit's uk-toggle, no extra script); the token becomes the
// link or button that shows and hides it.
import crypto from 'node:crypto';
import { esc } from './h.mjs';

const TOKEN = /<tm-more\b([^>]*?)(?:\/>|>\s*<\/tm-more>)/i;
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'wbr', 'area', 'col', 'embed', 'track']);
const unesc = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
const attrsOf = (s) =>
  Object.fromEntries([...s.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], m[2] == null ? true : unesc(m[2])]));

export const hasMore = (html) => TOKEN.test(html || '');

export function expandMore(html, { key = '', editor = false } = {}) {
  const m = TOKEN.exec(html);
  if (!m) return html;
  const a = attrsOf(m[1]);
  let before = html.slice(0, m.index),
    after = html.slice(m.index + m[0].length);
  after = after.replace(TOKEN, ''); // only one token counts

  // Close the tags that are open at the token, and reopen them for the hidden part.
  const stack = [];
  for (const t of before.matchAll(/<(\/)?([a-z][a-z0-9-]*)\b[^>]*?(\/)?>/gi)) {
    const name = t[2].toLowerCase();
    if (VOID.has(name) || t[3]) continue;
    if (t[1]) {
      const i = stack.map((s) => s.name).lastIndexOf(name);
      if (i >= 0) stack.length = i;
    } else stack.push({ name, open: t[0] });
  }
  const empty = /<(p|div|li|ul|ol|blockquote|h[1-6])\b[^>]*>\s*(<br\s*\/?>\s*)*<\/\1>/gi;
  let lead = (
    before +
    [...stack]
      .reverse()
      .map((s) => `</${s.name}>`)
      .join('')
  ).replace(empty, '');
  const rest = (stack.map((s) => s.open).join('') + after).replace(empty, '');
  if (!rest.replace(/<[^>]*>|&nbsp;|\s/g, '') && !/<(img|iframe|video|hr)\b/i.test(rest)) return lead; // nothing to hide

  const id = `more-${
    key
      ? String(key).replace(/[^\w-]/g, '')
      : crypto
          .createHash('sha1')
          .update(lead + rest)
          .digest('hex')
          .slice(0, 7)
  }`;
  const kind = a.kind === 'button' ? 'button' : 'link';
  const inline = kind === 'link' && 'inline' in a && !['false', '0'].includes(a.inline);
  const look = String(a.look || '');
  const cls =
    kind === 'button'
      ? `uk-button uk-button-${/^(default|primary|secondary|danger|text|link)$/.test(look) ? look : 'default'}${a.size === 'small' ? ' uk-button-small' : a.size === 'large' ? ' uk-button-large' : ''}`
      : look === 'muted'
        ? 'uk-link uk-link-muted'
        : look === 'text'
          ? 'uk-link uk-link-text'
          : 'uk-link';
  const open = editor; // in the editor preview everything is shown, so it can be seen and edited
  const targets = [`#${id}-rest`, `#${id}-open`, `#${id}-close`, ...(inline ? [`#${id}-dots`] : [])].join(', ');
  const link = `<a href="#" class="${cls}" role="button" aria-controls="${id}-rest" uk-toggle="target: ${targets}; animation: uk-animation-fade"><span id="${id}-open"${open ? ' hidden' : ''}>${esc(a.label || 'Read More')}</span><span id="${id}-close"${open ? '' : ' hidden'}>${esc(a.less || 'Read Less')}</span></a>`;
  const restDiv = `<div id="${id}-rest"${open ? '' : ' hidden'}>${rest}</div>`;
  if (inline) {
    const dots = `<span id="${id}-dots"${open ? ' hidden' : ''}>…</span> `;
    const at = lead.lastIndexOf('</p>');
    lead = at >= 0 && lead.slice(at) === '</p>' ? `${lead.slice(0, at)}${dots}${link}</p>` : `${lead}${dots}${link}`;
    return lead + restDiv;
  }
  return `${lead}${restDiv}<div class="uk-margin-small-top">${link}</div>`;
}
