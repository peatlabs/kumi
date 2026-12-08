// Search and sharing: the tags in each page's head, plus sitemap.xml, robots.txt, redirects and security headers.
// Settings (Site settings → Search & sharing): siteUrl, shareImage, themeColor, noindexSite, seoFiles, securityHeaders, redirects.
// Per page: noindex, canonical, shareTitle, shareDescription, shareImage.
import { esc } from './h.mjs';
import { pageHref } from './render.mjs';

// The public address, without a trailing slash; '' when it isn't set or doesn't look like a web address.
export const siteBase = (s) => {
  const u = String(s.siteUrl || '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(u) ? u : '';
};
export const isNotFound = (page) => page.slug === '404';
export const isHidden = (site, page) => !!(page.noindex || site.settings.noindexSite || isNotFound(page));

// Where a page lives once published, as a full address ('' without a site address).
export function pageUrl(site, page) {
  const base = siteBase(site.settings);
  if (!base) return '';
  if (isNotFound(page)) return `${base}/404.html`;
  const s = site.settings;
  if (page.slug === 'index') return `${base}/`;   // the home page's address is the site address itself
  return pageHref(page.slug, { root: `${base}/`, flat: s.urlStyle === 'flat', prettyUrls: !!s.prettyUrls });
}

const absolute = (site, u) => {
  u = String(u || '').trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  const base = siteBase(site.settings);
  return base ? `${base}/${u.replace(/^\/+/, '')}` : '';
};

// The extra <head> tags for one page. Nothing is added in the editor preview.
export function headTags(site, page, title, warnings) {
  const s = site.settings, out = [];
  const url = pageUrl(site, page);
  if (isHidden(site, page)) out.push('<meta name="robots" content="noindex">');
  const canonical = absolute(site, page.canonical) || (isNotFound(page) ? '' : url);
  if (canonical) out.push(`<link rel="canonical" href="${esc(canonical)}">`);
  if (s.themeColor) out.push(`<meta name="theme-color" content="${esc(s.themeColor)}">`);
  const desc = page.shareDescription || page.description || '';
  const image = absolute(site, page.shareImage || s.shareImage);
  // Warn once for the site-wide image (on the home page), and for a page's own image on that page. The build adds the page name.
  const own = page.shareImage ? image : '', siteWide = !page.shareImage && page.slug === 'index' ? image : '';
  if (warnings && (page.shareImage || (s.shareImage && page.slug === 'index')) && !image) warnings.push('a share image is set, but share images need the site address (Site settings → Search & sharing).');
  if (warnings && /\.svg(\?|$)/i.test(own || siteWide)) warnings.push('the share image is an SVG, which Facebook, LinkedIn and others won\'t show. Use a JPG or PNG.');
  out.push(
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${esc(s.title || '')}">`,
    `<meta property="og:title" content="${esc(page.shareTitle || title)}">`,
    desc && `<meta property="og:description" content="${esc(desc)}">`,
    url && `<meta property="og:url" content="${esc(canonical || url)}">`,
    image && `<meta property="og:image" content="${esc(image)}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
  );
  return out.filter(Boolean).join('\n');
}

const SECURITY = [
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['X-Frame-Options', 'SAMEORIGIN'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=()'],
];
export const securityHeaders = (s) => (s.securityHeaders === false ? [] : SECURITY);

// "/old-page  /new-page" (or with "->") per line → [{ from, to }]
export function parseRedirects(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [from, to] = l.split(/\s*(?:->|→|\s)\s*/).filter(Boolean);
    return { from, to };
  }).filter((r) => r.from && r.to && /^\//.test(r.from));
}

// Files written next to the pages: { 'path in the site': text }.
export function extraFiles(site, warnings) {
  const s = site.settings, files = {}, base = siteBase(s);
  const flat = s.urlStyle === 'flat', pretty = !!s.prettyUrls;

  if (s.seoFiles !== false) {
    const listed = site.pages.filter((p) => !isHidden(site, p));
    if (base) {
      files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((p) => `  <url><loc>${esc(pageUrl(site, p))}</loc></url>`).join('\n')}\n</urlset>\n`;
    } else if (!s.noindexSite) warnings.push('No sitemap.xml: set the site address in Site settings → Search & sharing.');
    files['robots.txt'] = `User-agent: *\n${s.noindexSite ? 'Disallow: /' : 'Allow: /'}\n${base && !s.noindexSite ? `\nSitemap: ${base}/sitemap.xml\n` : ''}`;
  }

  const hdr = securityHeaders(s);
  if (hdr.length) files['_headers'] = `/*\n${hdr.map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`;   // Netlify and Cloudflare Pages read this file

  const redirects = [];
  const slugs = new Set(site.pages.map((p) => p.slug));
  for (const { from, to } of parseRedirects(s.redirects)) {
    const slug = from.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
    if (!slug || slugs.has(slug)) { warnings.push(`Redirect from ${from} ignored: ${slug ? 'a page already has that address' : 'it is the home page'}.`); continue; }
    const file = flat || from.endsWith('.html') ? `${slug}.html` : `${slug}/index.html`;
    const depth = file.split('/').length - 1;
    const target = /^https?:\/\//i.test(to) ? to : /^\//.test(to) ? pageHref(to.replace(/^\/+/, '') || 'index', { root: '../'.repeat(depth), flat, prettyUrls: pretty }) : '';
    if (!target) { warnings.push(`Redirect from ${from}: “${to}” is not an address (use /page or https://…).`); continue; }
    const real = /^https?:\/\//i.test(to) ? to : pageHref(to.replace(/^\/+/, '') || 'index', { root: '/', flat, prettyUrls: pretty });   // the target's real address
    redirects.push({ from, to: real });
    const canon = /^https?:\/\//i.test(to) ? to : base ? `${base}${real}` : '';
    files[file] = `<!DOCTYPE html>\n<html lang="${esc(s.lang || 'en')}"><head><meta charset="utf-8"><title>Moved</title><meta name="robots" content="noindex">${canon ? `<link rel="canonical" href="${esc(canon)}">` : ''}<meta http-equiv="refresh" content="0; url=${esc(target)}"></head><body><p>This page has moved to <a href="${esc(target)}">${esc(target)}</a>.</p></body></html>\n`;
  }
  if (redirects.length) files['_redirects'] = `${redirects.map((r) => `${r.from} ${r.to} 301`).join('\n')}\n`;
  return files;
}
