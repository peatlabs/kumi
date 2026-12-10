// Source text of an element, prepared for editing in place in the preview.
// {{variables}} become markers the editor turns into pills. Markdown the inline editor can't round-trip
// (tables, images, raw tags, quotes ...) is kept apart as locked blocks, saved back untouched.
import { prose } from './fields.mjs';
import { renderMarkdown } from './markdown.mjs';
import { esc } from './h.mjs';

const VAR = /\{\{\s*([\w.-]+)\s*\}\}/g;
const mark = (s) => s.replace(VAR, (_, k) => `${k}`);

// What a markdown block is, when the inline editor can't edit it (null = plain paragraph / heading / list).
function lockKind(block) {
  const lines = block.split('\n');
  if (lines.some((l) => /^\s*\|/.test(l) || /\|\s*:?-{2,}/.test(l))) return 'table';
  if (/!\[/.test(block)) return 'image';
  if (/<\/?[a-zA-Z]/.test(block)) return 'HTML';
  if (lines.some((l) => /^>/.test(l))) return 'quote';
  if (lines.some((l) => /^(\s{4,}|\t)/.test(l) || /^\s+([-*]|\d+\.)\s/.test(l))) return 'indented block';
  if (lines.some((l) => /^# /.test(l) || /^(-{3,}|\*{3,}|_{3,}|=+)\s*$/.test(l))) return 'heading or rule';
  if (/\{[.#:][^}]*\}/.test(block)) return 'styled block';
  if (lines.some((l) => /^\[[^\]]+\]:\s/.test(l))) return 'reference';
  return null;
}

export function inlineSource({ type, src = '', format = 'html' }) {
  src = String(src);
  if (/<tm-more\b/i.test(src) || /```|~~~/.test(src)) return { unsafe: true };
  if (/\]\([^)]*\{\{/.test(src) || /<[^>]*\{\{/.test(src)) return { unsafe: true }; // a variable inside a link address or a tag
  if (type === 'headline' || type === 'plain') return { html: mark(src) };
  if (format !== 'markdown') return { html: mark(prose(src, 'html')) };
  const locks = [];
  const html = src
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const kind = lockKind(block);
      if (!kind) return mark(renderMarkdown(block));
      locks.push(block);
      const excerpt = block.length > 160 ? `${block.slice(0, 160)}…` : block;
      return `<div class="pb-lock" contenteditable="false" data-lock="${locks.length - 1}"><small>Markdown · ${esc(kind)}</small>${esc(excerpt)}</div>`;
    })
    .join('\n');
  return { html, locks };
}
