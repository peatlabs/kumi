// Search and sharing: the tags in each page's head, plus sitemap.xml, robots.txt, redirects and security headers.
import { createHash } from 'node:crypto';
import { esc } from './h.mjs';
import { plainTitle } from '../editor/title-format.js';
import { pageHref } from './render.mjs';
import { verifyTag } from '../editor/google-setup.js';

// The public address, without a trailing slash; '' when it isn't set or doesn't look like a web address.
export const siteBase = (s) => {
  const u = String(s.siteUrl || '')
    .trim()
    .replace(/\/+$/, '');
  return /^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(u) ? u : '';
};
export const isNotFound = (page) => page.slug === '404';
const isThanks = (page) => page.pageType === 'thanks';
export const isHidden = (site, page) => !!(page.noindex || site.settings.noindexSite || isNotFound(page) || isThanks(page));

// Pages whose old flat address (kumi.html) should send visitors to the folder one (kumi/). Only for a site that asks
// for it, which Site settings does on switching from Flat files to Folders.
export function oldHtmlSlugs(site) {
  const s = site.settings;
  if (!s.redirectHtml || s.localRun || s.urlStyle === 'flat' || s.urlStyle === 'local') return [];
  return site.pages.map((p) => p.slug.replace(/^\/+|\/+$/g, '')).filter((x) => x && x !== 'index' && x !== '404' && !x.endsWith('/index'));
}

// The same as real redirects for Apache. Other hosts use the small "moved" pages written at the old addresses.
export function oldHtmlRules(s, slugs) {
  if (!slugs.length) return '';
  const top = sitePath(s);
  const literal = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lines = slugs.map((slug) => {
    const to = pageHref(slug, { root: top, flat: false, prettyUrls: !!s.prettyUrls });
    return `  RedirectMatch 301 "^${literal(`${top}${slug}.html`)}$" "${to}"`;
  });
  return `# The old .html addresses now point at the folder ones.\n<IfModule mod_alias.c>\n${lines.join('\n')}\n</IfModule>\n`;
}

// The page left at an old address. No noindex here: search engines should follow it to the new one.
const movedPage = (lang, target, canon, hide = true) =>
  `<!DOCTYPE html>\n<html lang="${esc(lang || 'en')}"><head><meta charset="utf-8"><title>Moved</title>${hide ? '<meta name="robots" content="noindex">' : ''}${canon ? `<link rel="canonical" href="${esc(canon)}">` : ''}<meta http-equiv="refresh" content="0; url=${esc(target)}"></head><body><p>This page has moved to <a href="${esc(target)}">${esc(target)}</a>.</p></body></html>\n`;

// Where a page lives once published, as a full address ('' without a site address).
export function pageUrl(site, page) {
  const base = siteBase(site.settings);
  if (!base) return '';
  if (isNotFound(page)) return `${base}/404.html`;
  const s = site.settings;
  if (page.slug === 'index') return `${base}/`; // the home page's address is the site address itself
  return pageHref(page.slug, { root: `${base}/`, flat: s.urlStyle === 'flat', prettyUrls: !!s.prettyUrls });
}

const absolute = (site, u) => {
  u = String(u || '').trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  const base = siteBase(site.settings);
  return base ? `${base}/${u.replace(/^\/+/, '')}` : '';
};

// The folder the site lives in on its host ("/" or "/shop/"), from the site address. The 404 page and the .htaccess
// need it, because the server shows that one page at any address, so relative links in it would break.
export const sitePath = (s) => {
  const base = siteBase(s);
  return base ? new URL(base).pathname.replace(/\/*$/, '/') : '/';
};

// Apache rules that send http to https, and www to the plain address (or the other way round when the site address
// starts with www). Only this site's two host names are touched, so other addresses on the server are left alone.
export function redirectRules(s) {
  const base = siteBase(s);
  if (!s.httpsRedirect || !/^https:/i.test(base)) return '';
  const host = new URL(base).hostname;
  const bare = host.replace(/^www\./, '');
  const names = `^(www\\.)?${bare.replace(/\./g, '\\.')}$`;
  return `# One secure address for everyone: ${host}
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{HTTP_HOST} ${names} [NC]
  RewriteCond %{REQUEST_URI} !^/\\.well-known/
  RewriteCond %{HTTPS} !=on
  RewriteCond %{HTTP:X-Forwarded-Proto} !https
  RewriteRule ^ https://${host}%{REQUEST_URI} [R=301,L]
  RewriteCond %{HTTP_HOST} ${names} [NC]
  RewriteCond %{HTTP_HOST} !^${host.replace(/\./g, '\\.')}$ [NC]
  RewriteCond %{REQUEST_URI} !^/\\.well-known/
  RewriteRule ^ https://${host}%{REQUEST_URI} [R=301,L]
</IfModule>
`;
}

// Puts the site's folder in front of every relative link and file in a page.
export function fromSiteTop(html, base) {
  const top = (u) => (/^\s*($|[a-z][a-z0-9+.-]*:|[/#?])/i.test(u) ? u : base + u.replace(/^(\.\/)+/, ''));
  return html
    .replace(/(\s(?:href|src|poster|data-src|action)=")([^"]*)"/g, (_, a, u) => `${a}${top(u)}"`)
    .replace(
      /(\s(?:srcset|data-srcset)=")([^"]*)"/g,
      (_, a, list) =>
        `${a}${list
          .split(/\s*,\s*/)
          .map(top)
          .join(', ')}"`,
    )
    .replace(/url\(\s*(["']?|&quot;|&#39;)(media\/)/g, (_, q, m) => `url(${q}${base}${m}`)
    .replace(/<style>[\s\S]*?<\/style>/g, (style) => style.replace(/url\(\s*(["']?)([^"')]*)/g, (_, q, u) => `url(${q}${top(u)}`));
}

// The share card Kumi makes for a page (a file name inside the built site), or '' when the page already has a share image,
// the site has one, the cards are off, or the page is hidden from search. See lib/sharecard.mjs.
export function generatedCard(site, page) {
  const s = site.settings;
  if (!s.shareCardOn || s.localRun || page.shareImage || s.shareImage || isHidden(site, page)) return '';
  return `share/${cardName(site, page)}.png`;
}

// "docs/setup" → "docs-setup". When two pages would get the same name (or a name has no Latin letters), a short
// code made from the address is added, to every page but the one spelled exactly like the name.
function cardName(site, page) {
  const plain = (slug) =>
    slug === 'index'
      ? 'home'
      : slug
          .replace(/[^a-z0-9]+/gi, '-')
          .replace(/^-+|-+$/g, '')
          .toLowerCase();
  const name = plain(page.slug);
  const shared = site.pages.filter((p) => plain(p.slug) === name);
  const owner = name === 'home' && shared.some((p) => p.slug === 'index') ? 'index' : name;
  if (name && (shared.length < 2 || page.slug === owner)) return name;
  const code = createHash('sha1').update(page.slug).digest('hex').slice(0, 6);
  return name ? `${name}-${code}` : code;
}

// The extra <head> tags for one page. Nothing is added in the editor preview.
export function headTags(site, page, title, warnings) {
  const s = site.settings,
    out = [];
  const url = pageUrl(site, page);
  if (isHidden(site, page)) out.push('<meta name="robots" content="noindex">');
  const canonical = absolute(site, page.canonical) || (isNotFound(page) ? '' : url);
  if (canonical) out.push(`<link rel="canonical" href="${esc(canonical)}">`);
  const google = page.slug === 'index' && verifyTag(s.googleVerify);
  if (google) out.push(`<meta name="google-site-verification" content="${google}">`);
  if (s.themeColor) out.push(`<meta name="theme-color" content="${esc(s.themeColor)}">`);
  const desc = page.shareDescription || page.description || '';
  const image = absolute(site, page.shareImage || s.shareImage || generatedCard(site, page));
  // Warn once for the site-wide image (on the home page), and for a page's own image on that page. The build adds the page name.
  const own = page.shareImage ? image : '',
    siteWide = !page.shareImage && page.slug === 'index' ? image : '';
  if (warnings && (page.shareImage || (s.shareImage && page.slug === 'index')) && !image)
    warnings.push('a share image is set, but share images need the site address (Site settings → Pages and addresses).');
  if (warnings && /\.svg(\?|$)/i.test(own || siteWide))
    warnings.push("the share image is an SVG, which Facebook, LinkedIn and others won't show. Use a JPG or PNG.");
  out.push(
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${esc(s.title || '')}">`,
    `<meta property="og:title" content="${esc(page.shareTitle || plainTitle(page, s) || title)}">`,
    desc && `<meta property="og:description" content="${esc(desc)}">`,
    url && `<meta property="og:url" content="${esc(canonical || url)}">`,
    image && `<meta property="og:image" content="${esc(image)}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    structuredData(site, page, warnings),
  );
  return out.filter(Boolean).join('\n');
}

// Structured data (JSON-LD) naming the organization or person behind the site.
// Other pages: a breadcrumb (Home → this page). Only written when the site address is set.
const LD_TYPES = ['Organization', 'Person', 'LocalBusiness'];
const ldScript = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
function structuredData(site, page, warnings) {
  const s = site.settings,
    base = siteBase(s);
  if (!LD_TYPES.includes(s.ldType)) {
    // only the site's name, for a site that asked for that without saying who it belongs to
    return s.siteNameLd && base && page.slug === 'index' && !isHidden(site, page)
      ? ldScript({ '@context': 'https://schema.org', '@type': 'WebSite', name: s.title, url: `${base}/` })
      : '';
  }
  if (isHidden(site, page)) return '';
  if (!base) {
    if (page.slug === 'index' && warnings) warnings.push('structured data needs the site address (Site settings → Pages and addresses).');
    return '';
  }
  if (page.slug !== 'index') {
    return ldScript({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name: page.title || page.slug, item: pageUrl(site, page) },
      ],
    });
  }
  const logo = absolute(site, s.logo);
  const who = { '@type': s.ldType, name: s.ldName || s.title, url: `${base}/` };
  if (logo && !/\.svg(\?|$)/i.test(logo)) who.logo = logo;
  if (s.ldPhone) who.telephone = s.ldPhone;
  if (s.ldEmail) who.email = s.ldEmail;
  if (s.ldAddress) who.address = { '@type': 'PostalAddress', streetAddress: s.ldAddress };
  const same = String(s.ldSameAs || '')
    .split(/\s+/)
    .filter((u) => /^https?:\/\//i.test(u));
  if (same.length) who.sameAs = same;
  return [
    ldScript({ '@context': 'https://schema.org', ...who }),
    ldScript({ '@context': 'https://schema.org', '@type': 'WebSite', name: s.title, url: `${base}/` }),
  ].join('\n');
}

const SECURITY = [
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['X-Frame-Options', 'SAMEORIGIN'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=()'],
];
export const securityHeaders = (s) => (s.securityHeaders === false ? [] : SECURITY);

// "/old-page  /new-page" (or with "->") per line → [{ from, to }]
function parseRedirects(text) {
  return String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [from, to] = l.split(/\s*(?:->|→|\s)\s*/).filter(Boolean);
      return { from, to };
    })
    .filter((r) => r.from && r.to && /^\//.test(r.from));
}

// Files written next to the pages: { 'path in the site': text }.
export function extraFiles(site, warnings) {
  const s = site.settings,
    files = {},
    base = siteBase(s);
  const flat = s.urlStyle === 'flat',
    pretty = !!s.prettyUrls;

  if (s.seoFiles !== false) {
    const listed = site.pages.filter((p) => !isHidden(site, p));
    if (base) {
      files['sitemap.xml'] =
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((p) => `  <url><loc>${esc(pageUrl(site, p))}</loc></url>`).join('\n')}\n</urlset>\n`;
    } else if (!s.noindexSite) warnings.push('No sitemap.xml: set the site address in Site settings → Pages and addresses.');
    files['robots.txt'] =
      `User-agent: *\n${s.noindexSite ? 'Disallow: /' : 'Allow: /'}\n${base && !s.noindexSite ? `\nSitemap: ${base}/sitemap.xml\n` : ''}`;
  }

  const hdr = securityHeaders(s);
  if (hdr.length) files['_headers'] = `/*\n${hdr.map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`; // Netlify and Cloudflare Pages read this file

  // the 404 page is 404.html in every address style
  const href = (to, root) => {
    const [, at, tail] = /^([^?#]*)([\s\S]*)$/.exec(to); // "/page#part" keeps its "#part" after the page's address
    const slug = at.replace(/^\/+|\/+$/g, '') || 'index';
    return (slug === '404' ? `${root}404.html` : pageHref(slug, { root, flat, prettyUrls: pretty })) + tail;
  };
  const redirects = [];
  const slugs = new Set(site.pages.map((p) => p.slug));
  for (const { from, to } of parseRedirects(s.redirects)) {
    const slug = from.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
    if (!slug || slugs.has(slug)) {
      warnings.push(`Redirect from ${from} ignored: ${slug ? 'a page already has that address' : 'it is the home page'}.`);
      continue;
    }
    if (/(^|[/\\])\.\.?([/\\]|$)/.test(slug)) {
      warnings.push(`Redirect from ${from} ignored: the address can't contain “.” or “..” parts.`);
      continue;
    }
    const file = flat || from.endsWith('.html') ? `${slug}.html` : `${slug}/index.html`;
    const depth = file.split('/').length - 1;
    const target = /^https?:\/\//i.test(to) ? to : /^\//.test(to) ? href(to, '../'.repeat(depth)) : '';
    if (!target) {
      warnings.push(`Redirect from ${from}: “${to}” is not an address (use /page or https://…).`);
      continue;
    }
    const real = /^https?:\/\//i.test(to) ? to : href(to, '/'); // the target's real address
    redirects.push({ from, to: real });
    const canon = /^https?:\/\//i.test(to) ? to : base ? `${base}${real}` : '';
    files[file] = movedPage(s.lang, target, canon);
  }
  for (const slug of oldHtmlSlugs(site)) {
    const to = { flat: false, prettyUrls: pretty };
    const target = pageHref(slug, { ...to, root: '../'.repeat(slug.split('/').length - 1) });
    files[`${slug}.html`] ??= movedPage(s.lang, target, base ? `${base}/${pageHref(slug, { ...to, root: '' })}` : '', false);
  }
  if (redirects.length) files['_redirects'] = `${redirects.map((r) => `${r.from} ${r.to} 301`).join('\n')}\n`;
  return files;
}
