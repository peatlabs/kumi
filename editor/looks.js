// Looks: ready-made designs for navigation controls (tabs, pills, subnav). A Look is a name, the UIkit style it builds on,
// and a few lines of Less written with the site's own settings, so it follows the site's colors and corners.
// An element only remembers the Look's id (`look: "pill-soft"`), never a copy, so nothing is locked in and a missing Look
// simply falls back to the plain style. Shared by the build (lib/styles.mjs, lib/elements*.mjs) and the editor's picker.
//
// To add a Look: add an entry to LOOKS below. `css(c)` returns Less for one list, with `&` standing for the list itself;
// `c` holds the colors to use (light and dark pages are written from the same rules) and R is the site's corner radius.
//   id      lowercase letters, numbers and hyphens
//   base    the plain style it builds on: tab, subnav, subnav-pill, subnav-divider (switcher or menu)
//   groups  which elements offer it: 'switcher', 'menu', 'filter' (grid filter bar) and/or 'subnav'

const R = '@button-border-radius';

export const LOOKS = [
  {
    id: 'pill-soft',
    name: 'Soft pills',
    note: 'Tinted pills; the active one is filled like a primary button.',
    base: 'subnav-pill',
    groups: ['switcher', 'menu', 'filter', 'subnav'],
    css: (c) => `
      > * > a { text-decoration: none; padding: 8px 18px; border-radius: ${R}; background: ${c.tint}; color: ${c.text}; font-weight: 500; }
      > * > a:hover { text-decoration: none; background: ${c.tint2}; color: ${c.hover}; }
      > .uk-active > a { background: ${c.on}; color: ${c.onText}; }`,
  },
  {
    id: 'pill-round',
    name: 'Round pills',
    note: 'Always fully rounded, whatever the site’s corners.',
    base: 'subnav-pill',
    groups: ['switcher', 'menu', 'filter', 'subnav'],
    css: (c) => `
      > * > a { text-decoration: none; padding: 8px 20px; border-radius: 999px; background: ${c.tint}; color: ${c.text}; font-weight: 500; }
      > * > a:hover { text-decoration: none; background: ${c.tint2}; color: ${c.hover}; }
      > .uk-active > a { background: ${c.on}; color: ${c.onText}; }`,
  },
  {
    id: 'pill-outline',
    name: 'Outline pills',
    note: 'A thin outline; the active one is filled.',
    base: 'subnav-pill',
    groups: ['switcher', 'menu', 'filter', 'subnav'],
    css: (c) => `
      > * > a { text-decoration: none; padding: 7px 17px; border: 1px solid ${c.line}; border-radius: ${R}; background: transparent; color: ${c.text}; }
      > * > a:hover { text-decoration: none; border-color: ${c.hover}; background: transparent; color: ${c.hover}; }
      > .uk-active > a { border-color: ${c.on}; background: ${c.on}; color: ${c.onText}; }`,
  },
  {
    id: 'tabs-underline',
    name: 'Underline tabs',
    note: 'Roomy text tabs with a bold line under the active one.',
    base: 'tab',
    groups: ['switcher', 'filter'],
    css: (c) => `
      > * > a { text-decoration: none; padding: 12px 4px; border-bottom-width: 3px; color: ${c.text}; font-weight: 500; text-transform: none; }
      > * > a:hover { text-decoration: none; color: ${c.hover}; }
      > .uk-active > a { border-bottom-color: ${c.accent}; color: ${c.hover}; }`,
  },
  {
    id: 'tabs-boxed',
    name: 'Boxed tabs',
    note: 'Classic folder tabs that join the panel below.',
    base: 'tab',
    groups: ['switcher', 'filter'],
    css: (c) => `
      margin-left: -6px;
      > * { padding-left: 6px; }
      > * > a { text-decoration: none; padding: 10px 20px; border: 1px solid ${c.line}; border-radius: ${R} ${R} 0 0; background: ${c.tint}; color: ${c.text}; text-transform: none; }
      > * > a:hover { text-decoration: none; background: ${c.tint2}; color: ${c.hover}; }
      > .uk-active > a { border-color: ${c.line}; border-bottom-color: ${c.bg}; background: ${c.bg}; color: ${c.hover}; box-shadow: inset 0 3px 0 ${c.accent}; }`,
  },
  {
    id: 'links-underline',
    name: 'Underlined links',
    note: 'Plain links; a line marks the active one.',
    base: 'subnav',
    groups: ['switcher', 'menu', 'filter', 'subnav'],
    css: (c) => `
      > * > a { text-decoration: none; padding: 6px 0; border-bottom: 2px solid transparent; color: ${c.text}; text-transform: none; }
      > * > a:hover { text-decoration: none; color: ${c.hover}; text-decoration: none; }
      > .uk-active > a { border-bottom-color: ${c.accent}; color: ${c.hover}; }`,
  },
  {
    id: 'pill-switch',
    name: 'Pill switch',
    note: 'A rounded track with a raised pill under the active choice, like Apple’s product pages.',
    base: 'subnav-pill',
    baseRole: 'default', // the raised pill is white until another color role is chosen
    groups: ['switcher', 'menu', 'filter', 'subnav'],
    css: (c) => `
      display: flex; flex-wrap: nowrap; width: fit-content; max-width: 100%; overflow-x: auto; margin-left: 0; padding: 4px; border-radius: 999px; background: ${c.track};
      &.uk-flex-center { margin-left: auto; margin-right: auto; }
      &.uk-flex-right { margin-left: auto; }
      > * { padding-left: 0; flex: none; }
      > * > a { text-decoration: none; padding: 9px 22px; border-radius: 999px; background: transparent; color: ${c.text}; font-weight: 500; text-transform: none; white-space: nowrap; transition: background .2s, color .2s; }
      > * > a:hover { text-decoration: none; background: transparent; color: ${c.hover}; }
      > .uk-active > a { background: ${c.raised}; color: ${c.raisedText}; box-shadow: 0 1px 3px fade(#000, 22%); }
      ${c.filled}`,
  },
  {
    id: 'segmented',
    name: 'Segmented bar',
    note: 'Joined buttons in one bar, like a toggle.',
    base: 'subnav',
    groups: ['switcher', 'menu', 'filter', 'subnav'],
    css: (c) => `
      display: inline-flex; margin-left: 0; border: 1px solid ${c.line}; border-radius: ${R}; overflow: hidden;
      > * { padding-left: 0; }
      > * > a { text-decoration: none; padding: 8px 18px; border-right: 1px solid ${c.line}; color: ${c.text}; text-transform: none; }
      > :last-child > a { border-right: 0; }
      > * > a:hover { text-decoration: none; background: ${c.tint}; color: ${c.hover}; text-decoration: none; }
      > .uk-active > a { background: ${c.on}; color: ${c.onText}; }`,
  },
];

// The plain styles, as the picker lists them first.
export const PLAIN = {
  switcher: [
    ['tab', 'Tabs'],
    ['subnav', 'Subnav'],
    ['subnav-pill', 'Subnav pill'],
    ['subnav-divider', 'Subnav divider'],
    ['selector', 'Selector list (vertical, highlighted)'],
    ['nav', 'Vertical nav list'],
  ],
  filter: [
    ['tab', 'Tabs'],
    ['subnav', 'Subnav'],
    ['subnav-divider', 'Subnav divider'],
    ['subnav-pill', 'Subnav pill'],
  ],
  subnav: [
    ['subnav', 'Subnav'],
    ['subnav-divider', 'Subnav divider'],
    ['subnav-pill', 'Subnav pill'],
  ],
  menu: [
    ['subnav', 'Subnav'],
    ['subnav-divider', 'Subnav divider'],
    ['subnav-pill', 'Subnav pill'],
    ['nav-default', 'Nav default'],
    ['nav-primary', 'Nav primary'],
  ],
};

// A Look is drawn in one of the site's color roles. Primary is what Looks always used; the others swap the "on" colors.
// A list remembers its Look and role as one text: `pill-soft` (Primary) or `pill-soft@secondary`.
// A Look with `baseRole` starts in that role instead, so its plain form is `pill-switch` (white) and Primary is `pill-switch@primary`.
export const baseRole = (id) => LOOKS.find((l) => l.id === id)?.baseRole || 'primary';
export const ROLES = [
  ['primary', 'Primary'],
  ['secondary', 'Secondary'],
  ['default', 'Default'],
  ['muted', 'Muted'],
];
export const parseLook = (v) => {
  const [id, role = ''] = String(v || '').split('@');
  return { id, role: ROLES.some(([r]) => r === role) && role !== baseRole(id) ? role : '' };
};
export const lookValue = (id, role) => (id ? (role && role !== baseRole(id) ? `${id}@${role}` : id) : '');

// Every Look color is worked out from the site's own colors: the filled part follows the Look's role (Theme → color roles).
// The colors that change with the role: the filled (active) part, its text, and the accent line. A Look is written once with
// these as custom properties (falling back to Primary). A role is a tiny class that sets them. Dark areas use their own colors.
const PRIMARY = {
  on: '@button-primary-background',
  onText: '@button-primary-color',
  accent: '@global-primary-background',
};
const ROLE_COLORS = {
  secondary: { on: '@button-secondary-background', onText: '@button-secondary-color', accent: '@global-secondary-background' },
  default: { on: '@global-emphasis-color', onText: '@global-background', accent: '@global-emphasis-color' },
  muted: { on: '@global-muted-color', onText: '@global-muted-background', accent: '@global-muted-color' },
};
// The same on dark pages and dark sections (Theme colors for dark areas). The text stays near-black unless that role's text is set.
const darkText = (r) => `if((@role-${r}-dark-text = auto), #1a1a1a, @role-${r}-dark-text)`;
const DARK_PRIMARY = {
  on: '@role-primary-dark',
  onText: darkText('primary'),
};
const DARK_ROLES = {
  secondary: { on: '@role-secondary-dark', onText: darkText('secondary') },
  default: { on: '#fff', onText: '#1a1a1a' },
  muted: { on: '#fff', onText: '#1a1a1a' },
};
// The active pill of a Look that starts white (Pill switch), once a color role is chosen. On dark areas it takes the colors
// of that role's button, so it matches the buttons on the page.
const filled = (sel, bg, text) => `&${sel} > .uk-active > a { background: ${bg}; color: ${text}; }`;
const lightColors = () => ({
  filled: filled('.kl-fill', `var(--kl-on, ${PRIMARY.on})`, `var(--kl-on-text, ${PRIMARY.onText})`),
  text: '@global-muted-color',
  hover: '@global-emphasis-color',
  tint: 'fade(@global-emphasis-color, 6%)',
  tint2: 'fade(@global-emphasis-color, 12%)',
  line: '@global-border',
  on: `var(--kl-on, ${PRIMARY.on})`,
  onText: `var(--kl-on-text, ${PRIMARY.onText})`,
  accent: `var(--kl-accent, ${PRIMARY.accent})`,
  bg: '@global-background',
  track: 'fade(@global-emphasis-color, 9%)',
  raised: '#fff',
  raisedText: '@global-emphasis-color',
});
const COLORS = {
  light: lightColors(),
  dark: {
    filled: [
      filled('.kl-fill', '@inverse-button-primary-background', '@inverse-button-primary-color'),
      filled('.kl-fill.kl-r-secondary', '@inverse-button-secondary-background', '@inverse-button-secondary-color'),
      filled('.kl-fill.kl-r-muted', '#fff', '#1a1a1a'),
    ].join('\n      '),
    text: '@inverse-global-muted-color',
    hover: '@inverse-global-emphasis-color',
    tint: 'fade(#fff, 10%)',
    tint2: 'fade(#fff, 18%)',
    line: 'fade(#fff, 30%)',
    on: `var(--kl-dark-on, ${DARK_PRIMARY.on})`,
    onText: `var(--kl-dark-on-text, ${DARK_PRIMARY.onText})`,
    accent: `var(--kl-dark-on, ${DARK_PRIMARY.on})`,
    bg: 'transparent',
    track: 'fade(#fff, 14%)',
    raised: '#fff',
    raisedText: '#1a1a1a',
  },
};
const DARK_SCOPES = [
  '.uk-light',
  '.uk-section-primary:not(.uk-preserve-color)',
  '.uk-section-secondary:not(.uk-preserve-color)',
  '.uk-card-primary:not(.uk-preserve-color)',
  '.uk-card-secondary:not(.uk-preserve-color)',
];

// Less for every Look. The class is tripled so it beats UIkit's own rules and the site's plain-link rules whatever order they come in.
export function looksLess() {
  const roles = Object.entries(ROLE_COLORS)
    .map(
      ([r, c]) =>
        `.kl-r-${r}.kl-r-${r}.kl-r-${r} { --kl-on: ${c.on}; --kl-on-text: ${c.onText}; --kl-accent: ${c.accent}; --kl-dark-on: ${DARK_ROLES[r].on}; --kl-dark-on-text: ${DARK_ROLES[r].onText}; }`,
    )
    .join('\n');
  return `${roles}\n${LOOKS.map((l) => {
    const sel = `.kl-${l.id}.kl-${l.id}.kl-${l.id}`;
    return `${sel} {${l.css(COLORS.light)}\n}\n${DARK_SCOPES.map((sc) => `${sc} ${sel}`).join(', ')} {${l.css(COLORS.dark)}\n}`;
  }).join('\n')}`;
}

export const lookById = (v) => LOOKS.find((l) => l.id === parseLook(v).id) || null;
export const looksFor = (group) => LOOKS.filter((l) => l.groups.includes(group));
// The class a list gets for a Look, only when the Look still exists and builds on the style the element uses.
export const lookClass = (v, style) => {
  const l = lookById(v);
  if (!l || l.base !== style) return '';
  const { role } = parseLook(v);
  return `kl-${l.id}${role ? ` kl-r-${role}` : ''}${role && l.baseRole ? ' kl-fill' : ''}`;
};
// Add the Look's class to the first list (<ul class="...">) in some markup.
export const withLook = (html, id, style) => {
  const c = lookClass(id, style);
  return c ? String(html).replace(/(<ul\b[^>]*\sclass=")([^"]*)"/, (_, a, b) => `${a}${b} ${c}"`) : html;
};

// A small static sample of one style, for the picker.
const SAMPLE_ITEMS = ['One', 'Two', 'Three'];
const LISTS = {
  tab: 'uk-tab',
  subnav: 'uk-subnav',
  'subnav-pill': 'uk-subnav uk-subnav-pill',
  'subnav-divider': 'uk-subnav uk-subnav-divider',
  selector: 'uk-nav tm-nav-selector',
  nav: 'uk-nav',
  'nav-default': 'uk-nav uk-nav-default',
  'nav-primary': 'uk-nav uk-nav-primary',
};
export const sampleHtml = (base, lookId = '') => {
  const cls = `${LISTS[base] || 'uk-subnav'}${lookClass(lookId, base) ? ` ${lookClass(lookId, base)}` : ''}`;
  return `<ul class="${cls}">${SAMPLE_ITEMS.map((t, i) => `<li${i === 0 ? ' class="uk-active"' : ''}><a href="#" tabindex="-1">${t}</a></li>`).join('')}</ul>`;
};

// Where the picker replaces a drop-down: which element and setting, which group of choices, and where the Look is kept.
// `fromBase` / `toBase` convert between the setting's own value and the base style (the Subnav element stores '', 'divider', 'pill').
const SUBNAV = { '': 'subnav', divider: 'subnav-divider', pill: 'subnav-pill' };
export function pickerFor(type, key) {
  if (key === 'style' && (type === 'switcher' || type === 'menu'))
    return { group: type, look: 'look', toBase: (v) => v, fromBase: (b) => b };
  if (key === 'filter_style') return { group: 'filter', look: 'filter_look', toBase: (v) => v || 'tab', fromBase: (b) => b };
  if (key === 'style' && type === 'subnav')
    return {
      group: 'subnav',
      look: 'look',
      toBase: (v) => SUBNAV[v || ''] || 'subnav',
      fromBase: (b) => Object.keys(SUBNAV).find((k) => SUBNAV[k] === b) ?? '',
    };
  return null;
}
