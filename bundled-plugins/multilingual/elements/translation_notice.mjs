import { pageLang, languagesOf } from '../editor/shared.js';

export const DEFAULT_NOTICE = 'This page was translated by AI and may contain mistakes.';

// A small line for the footer. It shows only on pages in a language that has the notice switched on in Site settings → Languages,
// and only while the page is marked as written by AI (or always, if the site keeps it after review).
export default (kit) => ({
  id: 'translation_notice',
  title: 'Translation notice',
  defaults: {},
  fields: { class: kit.COMMON_FIELDS.class },
  render(p, ctx) {
    const s = ctx.site.settings;
    const code = pageLang(ctx.page || {}, s);
    const entry = (s.languages || []).find((l) => l.code === code);
    if (!entry?.notice || !languagesOf(s).length)
      return ctx.editor
        ? '<p class="uk-text-muted uk-text-small">The translation notice shows on pages in a language that has it turned on.</p>'
        : '';
    const flagged = !!ctx.page?.machineTranslated || s.aiNoticeKeep === true;
    if (!flagged && !ctx.editor) return '';
    return `<p class="${kit.cx('uk-text-meta uk-margin-remove', p.class)}" lang="${kit.esc(code)}">${kit.esc(entry.noticeText || DEFAULT_NOTICE)}</p>`;
  },
});
