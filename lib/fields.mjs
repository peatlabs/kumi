// Field-definition helpers and shared option lists used by the element registry.
import { cx, esc, tag } from './h.mjs';
import { renderMarkdown } from './markdown.mjs';

export const sel = (label, options, extra = {}) => ({ type: 'select', label, options, ...extra });
export const txt = (label, extra = {}) => ({ type: 'text', label, ...extra });
export const area = (label, extra = {}) => ({ type: 'textarea', label, ...extra });
export const chk = (label, extra = {}) => ({ type: 'checkbox', label, ...extra });
export const num = (label, extra = {}) => ({ type: 'number', label, ...extra });
export const img = (label, extra = {}) => ({ type: 'image', label, ...extra });
export const link = (label, extra = {}) => ({ type: 'link', label, ...extra });
export const color = (label, extra = {}) => ({ type: 'color', label, ...extra });

export const GAPS = [['Default', ''], ['Small', 'small'], ['Medium', 'medium'], ['Large', 'large'], ['Collapse', 'collapse']];
export const TEXT_COLORS = [['None', ''], ['Muted', 'muted'], ['Emphasis', 'emphasis'], ['Primary', 'primary'], ['Secondary', 'secondary'], ['Success', 'success'], ['Warning', 'warning'], ['Danger', 'danger']];
export const WIDTHS = [['Auto', ''], ['1-1', '1-1'], ['5-6', '5-6'], ['4-5', '4-5'], ['3-4', '3-4'], ['2-3', '2-3'], ['3-5', '3-5'], ['1-2', '1-2'], ['2-5', '2-5'], ['1-3', '1-3'], ['1-4', '1-4'], ['1-5', '1-5'], ['1-6', '1-6'], ['Expand', 'expand'], ['Fit content', 'auto']];
export const ALIGN = [['Inherit', ''], ['Left', 'left'], ['Center', 'center'], ['Right', 'right']];
export const LINK_TARGET = [['Same window', ''], ['New window', '_blank']];

// Fields every content element gets in its "Advanced" tab.
export const COMMON_FIELDS = {
  margin: sel('Margin', [['Default', 'default'], ['Small', 'small'], ['Medium', 'medium'], ['Large', 'large'], ['X-Large', 'xlarge'], ['None', 'remove'], ['Keep inherited', 'inherit']], { tab: 'advanced' }),
  text_align: sel('Text alignment', [['Inherit', ''], ['Left', 'left'], ['Center', 'center'], ['Right', 'right'], ['Justify', 'justify']], { tab: 'advanced' }),
  visibility: sel('Visibility', [['Always', ''], ['Hidden on mobile (< m)', 'uk-visible@m'], ['Hidden on desktop (≥ m)', 'uk-hidden@m'], ['Hidden on small (< l)', 'uk-visible@l'], ['Hidden ≥ l', 'uk-hidden@l']], { tab: 'advanced' }),
  animation: sel('Scroll animation', [['None', ''], ['Fade', 'fade'], ['Scale up', 'scale-up'], ['Slide top (small)', 'slide-top-small'], ['Slide bottom (small)', 'slide-bottom-small'], ['Slide left (small)', 'slide-left-small'], ['Slide right (small)', 'slide-right-small']], { tab: 'advanced' }),
  anchor: txt('Anchor / ID', { tab: 'advanced' }),
  class: txt('CSS classes', { tab: 'advanced' }),
};
export const COMMON_DEFAULTS = { margin: 'default' };

export function common(p) {
  return {
    cls: cx(
      p.margin === 'default' && 'uk-margin',
      p.margin && !['default', 'inherit'].includes(p.margin) && (p.margin === 'remove' ? 'uk-margin-remove' : `uk-margin-${p.margin}`),
      p.text_align && `uk-text-${p.text_align}`,
      p.visibility,
      p.class,
    ),
    attrs: {
      id: p.anchor,
      'uk-scrollspy': p.animation ? `cls: uk-animation-${p.animation}; repeat: false` : false,
    },
  };
}

// Root element of a content element, with the shared advanced options applied.
export function root(p, name, cls, extra = {}, inner = '') {
  const c = common(p);
  return tag(name, { class: cx(cls, c.cls), ...c.attrs, ...extra }, inner);
}

// Wrap loose paragraphs in <p> when the author typed plain text.
export function prose(s = '', format = 'html') {
  if (!s.trim()) return '';
  if (format === 'markdown') return renderMarkdown(s);
  if (/<(p|ul|ol|h[1-6]|div|blockquote|table|figure)[\s>]/i.test(s)) return s;
  return s.trim().split(/\n{2,}/).map((para) => `<p>${para.replace(/\n/g, '<br>')}</p>`).join('\n');
}

export const btnClass = (s) => (s === 'link' ? 'uk-button uk-button-link' : `uk-button uk-button-${s || 'default'}`);

