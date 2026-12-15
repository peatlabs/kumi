// Browser titles and the {{tokens}} allowed in page meta fields.
// Plain JavaScript with no imports, so the editor (in the browser) and the build (in Node) use exactly the same rules.

export const DEFAULT_TITLES = { home: '{{site.title}}', page: '{{page.title}} – {{site.title}}' };
export const TITLE_LIMIT = 60; // roughly where search results start cutting a title off
export const SEPARATORS = ['–', '|', '·', '»', '—', '-'];

const TOKEN = /\{\{\s*([\w.-]+)\s*\}\}/g;
const SEP = '\\-–—|·»•:/';

// Replace {{tokens}} using vars. Unknown ones become '' (or stay as written with keep). Calls onUnknown(name) for each unknown one.
// Returns the text; use the second form below when you also need to know whether anything came out empty.
export function fillTokens(text, vars, { keep = false, onUnknown } = {}) {
  return fillDetailed(text, vars, { keep, onUnknown }).text;
}
function fillDetailed(text, vars, { keep, onUnknown }) {
  let emptied = false;
  const out = String(text ?? '').replace(TOKEN, (whole, k) => {
    if (k in vars) {
      const v = String(vars[k] ?? '');
      if (!v.trim()) emptied = true;
      return v;
    }
    onUnknown?.(k);
    if (keep) return whole;
    emptied = true;
    return '';
  });
  return { text: out, emptied };
}

// When a token came out empty, remove the separator it leaves behind: " – Site" becomes "Site"
export function tidyTitle(s) {
  return String(s)
    .replace(new RegExp(`\\s*([${SEP}])(?:\\s*[${SEP}])+\\s*`, 'g'), ' $1 ')
    .replace(new RegExp(`^[\\s${SEP}]+|[\\s${SEP}]+$`, 'g'), '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export const titleFormats = (settings = {}) => ({
  home: String(settings.titleHome ?? '').trim() || DEFAULT_TITLES.home,
  page: String(settings.titleFormat ?? '').trim() || DEFAULT_TITLES.page,
});

// The browser title of one page. A page's own "Browser title" replaces the format (and may contain tokens too).
export function pageTitleText(page, settings, vars, opts = {}) {
  const own = String(page?.pageTitle || '').trim();
  const f = titleFormats(settings);
  const raw = own || (page?.slug === 'index' ? f.home : f.page);
  const r = fillDetailed(raw, vars, opts);
  const text = r.emptied ? tidyTitle(r.text) : r.text.trim();
  return text || settings?.title || page?.title || '';
}

// The title for the plain "page" part of a share card: the page's own title (the site name travels separately as og:site_name)
export const plainTitle = (page, settings) => (page?.slug === 'index' ? settings?.title : page?.title) || settings?.title || '';
