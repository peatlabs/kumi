// Per-element style overrides: the few settings an element can change from the site's own, written as one small scoped
// stylesheet rule per distinct set. Shared by the editor (which rows to show) and the build (what to write).
//   props.ov_on   the "Override site style settings" box
//   props.ov      { key: value }  a color is a CSS color or the name of a site color variable ("@global-primary-background")
// Nothing is written unless the box is checked and at least one value is set. Values are kept when the box is cleared.

const HEADINGS = ':is(h1,h2,h3,h4,h5,h6,.uk-h1,.uk-h2,.uk-h3,.uk-h4,.uk-h5,.uk-h6)';
const WIDTHS = [
  ['Thin', '1px'],
  ['Medium', '2px'],
  ['Thick', '4px'],
];

// type: 'color' | 'select' | 'size' (an exact length such as 18px or 1.2rem). rules(v) → [[selector with & for the element, declarations]]. For colors `v` is already a safe CSS value.
export const OV = {
  bg: { label: 'Background', type: 'color', rules: (v) => [['&', `background-color:${v}`]] },
  text: {
    label: 'Text color',
    type: 'color',
    // headings inside carry their own color, so they are told to take this one (unless given a color of their own)
    rules: (v) => [
      ['&', `color:${v}`],
      [`& ${HEADINGS}:not([class*="uk-text-"])`, 'color:inherit'],
    ],
  },
  link: {
    label: 'Link color',
    type: 'color',
    rules: (v) => [['& a:not([class])', `color:${v}`]],
  },
  border_color: {
    label: 'Border color',
    type: 'color',
    rules: (v) => [['&', `border-style:solid;border-width:1px;border-color:${v}`]],
  },
  border_width: {
    label: 'Border thickness',
    type: 'select',
    options: WIDTHS,
    rules: (v) => [['&', `border-style:solid;border-width:${v}`]],
  },
  weight: {
    label: 'Font weight',
    type: 'select',
    options: [
      ['Normal', '400'],
      ['Medium', '500'],
      ['Semibold', '600'],
      ['Bold', '700'],
    ],
    rules: (v) => [['&', `font-weight:${v}`]],
  },
  leading: {
    label: 'Line height',
    type: 'select',
    options: [
      ['Tight', '1.2'],
      ['Snug', '1.4'],
      ['Normal', '1.6'],
      ['Relaxed', '1.8'],
    ],
    rules: (v) => [['&', `line-height:${v}`]],
  },
  font_size: { label: 'Text size', type: 'size', rules: (v) => [['&', `font-size:${v}`]] },
  pad: { label: 'Padding', type: 'size', rules: (v) => [['&', `padding:${v}`]] },
  btn_bg: { label: 'Button fill', type: 'color', rules: (v) => [['& .uk-button', `background-color:${v}`]] },
  btn_text: { label: 'Button text', type: 'color', rules: (v) => [['& .uk-button', `color:${v}`]] },
  btn_hover: {
    label: 'Button fill on hover',
    type: 'color',
    rules: (v) => [['& .uk-button:hover,& .uk-button:focus', `background-color:${v}`]],
  },
  btn_radius: {
    label: 'Button corners',
    type: 'select',
    options: [
      ['Square', '0'],
      ['Slightly rounded', '4px'],
      ['Rounded', '10px'],
      ['Pill', '999px'],
    ],
    rules: (v) => [['& .uk-button', `border-radius:${v}`]],
  },
  rule_color: { label: 'Line color', type: 'color', rules: (v) => [['&', `border-top-color:${v}`]] },
  rule_width: {
    label: 'Line thickness',
    type: 'select',
    options: WIDTHS,
    rules: (v) => [['&', `border-top-width:${v}`]],
  },
  look_on: {
    label: 'Active color',
    type: 'color',
    // a Look reads these; the Look's own role class sits on the list itself, so the list is the target
    rules: (v) => [['& [class*="kl-"]', `--kl-on:${v};--kl-dark-on:${v};--kl-accent:${v}`]],
  },
  look_text: {
    label: 'Active text',
    type: 'color',
    rules: (v) => [['& [class*="kl-"]', `--kl-on-text:${v};--kl-dark-on-text:${v}`]],
  },
};

// Which element gets which rows. Anything an element already offers in its Settings tab is left out.
export const OV_FOR = {
  section: ['text', 'link'],
  column: ['bg', 'text', 'pad', 'border_color', 'border_width'],
  panel: ['bg', 'text', 'pad', 'border_color', 'border_width'],
  image: ['border_color', 'border_width'],
  headline: ['font_size', 'weight', 'leading'],
  text: ['link', 'font_size', 'leading'],
  button: ['btn_bg', 'btn_text', 'btn_hover', 'btn_radius'],
  divider: ['rule_color', 'rule_width'],
  menu: ['look_on', 'look_text'],
  subnav: ['look_on', 'look_text'],
  switcher: ['look_on', 'look_text'],
  list: ['text', 'link', 'font_size', 'leading'],
  description_list: ['text', 'link', 'font_size', 'leading'],
  accordion: ['text', 'link', 'font_size', 'border_color'],
  grid: ['text', 'link', 'font_size'],
  table: ['bg', 'text', 'font_size', 'border_color'],
  form: ['text', 'link', 'pad', 'border_color', 'border_width'],
  breadcrumb: ['link', 'font_size'],
};
// Rows that only make sense once the element has a Look chosen
export const OV_NEEDS_LOOK = new Set(['look_on', 'look_text']);

export const ovKeys = (type) => OV_FOR[type] || [];

const COLOR = /^(#[0-9a-f]{3,8}|(?:rgb|hsl)a?\([0-9.,%\s/-]+\)|transparent|currentcolor|[a-z]{3,20})$/i;
const VAR = /^@[a-z0-9-]+$/;
export const isVarRef = (v) => VAR.test(String(v ?? ''));
// A site color variable becomes a custom property the theme stylesheet defines (only for the ones used)
export const varProp = (name) => `--kv-${name.slice(1)}`;
// An exact length: 18, 18px, 1.2rem, 120% … (a bare number is pixels). Anything else is dropped.
export const sizeValue = (v) => {
  v = String(v ?? '')
    .trim()
    .toLowerCase();
  const m = /^(\d{0,4}\.?\d{1,4})(px|rem|em|%|vw|vh|ch)?$/.exec(v);
  return m ? `${m[1]}${m[2] || 'px'}` : '';
};
// Overrides that stand in for a setting the element already has on its Settings tab. The override applies instead of the setting
export const OV_REPLACES = {
  text: { font_size: 'Text size' },
  list: { text: 'Color', font_size: 'Size' },
  column: { text: 'Text color', pad: 'Padding' },
  panel: { pad: 'Padding' },
};
export const colorValue = (v) => {
  v = String(v ?? '').trim();
  if (VAR.test(v)) return `var(${varProp(v)})`;
  return COLOR.test(v) ? v : '';
};

// The overrides an element currently applies, [key, safe value] pairs in the order of its rows
export function activeOverrides(type, p = {}) {
  if (!p.ov_on || !p.ov || typeof p.ov !== 'object') return [];
  const out = [];
  for (const k of ovKeys(type)) {
    const d = OV[k];
    const raw = p.ov[k];
    if (!d || raw == null || raw === '') continue;
    if (OV_NEEDS_LOOK.has(k) && !p.look) continue;
    const v =
      d.type === 'color'
        ? colorValue(raw)
        : d.type === 'size'
          ? sizeValue(raw)
          : d.options.some(([, o]) => o === String(raw))
            ? String(raw)
            : '';
    if (v) out.push([k, v]);
  }
  return out;
}

// The scoped rules for an element: [[selector with &, declarations]], declarations of one selector merged
export function overrideRules(type, p) {
  const by = new Map();
  for (const [k, v] of activeOverrides(type, p)) for (const [sel, css] of OV[k].rules(v)) by.set(sel, `${by.get(sel) || ''}${css};`);
  return [...by];
}

// Site color variables an element's overrides link to (so the theme stylesheet can define them)
export function overrideVars(type, p = {}) {
  if (!p.ov_on || !p.ov) return [];
  return ovKeys(type)
    .map((k) => p.ov[k])
    .filter((v) => isVarRef(v));
}
