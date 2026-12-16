// "Site settings → Publishing" in a message becomes a way to go there: a "Go there now" button that opens that section.
// The section names are the ones in the Site settings side list.
const SECTIONS = {
  'pages and addresses': 'pages',
  'pages & addresses': 'pages',
  'search and sharing': 'search',
  'search & sharing': 'search',
  performance: 'performance',
  publishing: 'publishing',
  server: 'server',
  general: 'general',
  fonts: 'fonts',
  tokens: 'tokens',
  code: 'code',
  data: 'data',
  media: 'media',
};
const NAMES = Object.keys(SECTIONS).sort((a, b) => b.length - a.length);

// Which Site settings section a message points to, or '' when it names none.
export function settingsTarget(text) {
  const t = String(text || '').toLowerCase();
  const at = t.indexOf('site settings →');
  if (at < 0) return '';
  const rest = t.slice(at + 'site settings →'.length).trimStart();
  const name = NAMES.find((n) => rest.startsWith(n));
  return name ? SECTIONS[name] : '';
}

export const goLink = (id) => ` <a href="#" class="golink" data-gosettings="${id}">Go there now →</a>`;
// A message, escaped, with a Go there now link after it when it points at a setting.
export const withGoLink = (text, h) => {
  const id = settingsTarget(text);
  return h(text) + (id ? goLink(id) : '');
};
