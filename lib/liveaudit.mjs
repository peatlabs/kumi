// Live Site Audit: checks the site Kumi built and published, as the server really delivers it.
// It only ever talks to the site's own address (and its www twin), asks politely (one request at a time, a pause between,
// an honest User-Agent), and stops with a clear message if a firewall turns it away instead of reporting false problems.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import tls from 'node:tls';
import dns from 'node:dns/promises';
import { securityHeaders } from './seo.mjs';

const USER_AGENT = 'Kumi site audit (checking my own site)';
const TEXT = /\.(html|css|js|mjs|json|xml|txt|svg|webmanifest|map)$/i;
const SKIP = new Set(['_headers', '_redirects', 'CNAME']);
const MAX_COMPARE = 300; // most files fetched for the live-versus-build comparison

// Header names (and what they give away) that point to a CDN or caching layer
const CDN_HEADERS = [
  ['cf-ray', 'Cloudflare'],
  ['cf-cache-status', 'Cloudflare'],
  ['x-amz-cf-id', 'Amazon CloudFront'],
  ['x-amz-cf-pop', 'Amazon CloudFront'],
  ['x-fastly-request-id', 'Fastly'],
  ['x-vercel-cache', 'Vercel'],
  ['x-nf-request-id', 'Netlify'],
  ['x-github-request-id', 'GitHub Pages'],
  ['x-litespeed-cache', 'LiteSpeed cache'],
  ['x-sucuri-cache', 'Sucuri'],
  ['x-served-by', 'Fastly or Varnish'],
  ['x-cdn', 'a CDN'],
  ['x-cache', 'a caching layer'],
  ['via', 'a proxy or cache'],
];
const SERVER_NAMES = [
  [/cloudflare/i, 'Cloudflare'],
  [/cloudfront/i, 'Amazon CloudFront'],
  [/netlify/i, 'Netlify'],
  [/github/i, 'GitHub Pages'],
  [/vercel/i, 'Vercel'],
  [/bunnycdn/i, 'BunnyCDN'],
  [/keycdn/i, 'KeyCDN'],
  [/sucuri/i, 'Sucuri'],
];
const CNAMES = [
  [/cloudfront\.net$/i, 'Amazon CloudFront'],
  [/netlify(\.app|\.com)$/i, 'Netlify'],
  [/github\.io$/i, 'GitHub Pages'],
  [/(vercel-dns\.com|vercel\.app)$/i, 'Vercel'],
  [/pages\.dev$/i, 'Cloudflare Pages'],
  [/fastly\.net$/i, 'Fastly'],
  [/(edgekey|edgesuite|akamai)/i, 'Akamai'],
  [/(b-cdn\.net|kxcdn\.com|cdn77)/i, 'a CDN'],
];
const CHALLENGE =
  /(just a moment|attention required|checking your browser|cf-chl|captcha|access denied|request blocked|you have been blocked|incapsula|sucuri website firewall)/i;

// Did a firewall block the request? (A bare 403 on a page we asked for counts. A 403 on a probe for a secret file does not.)
export function looksBlocked(status, headers = {}, body = '') {
  if (status === 429) return 'rate limit';
  const by =
    headers['cf-mitigated'] || /cloudflare/i.test(headers.server || '')
      ? 'Cloudflare'
      : /sucuri/i.test(`${headers.server || ''} ${headers['x-sucuri-id'] || ''}`)
        ? 'Sucuri'
        : '';
  if ([403, 503].includes(status) && (CHALLENGE.test(String(body).slice(0, 4000)) || headers['cf-mitigated'])) return by || 'a firewall';
  return '';
}

export function cdnFrom(headers = {}, cnames = []) {
  const names = new Set(),
    seen = [];
  for (const [h, n] of CDN_HEADERS) if (headers[h] != null) (names.add(n), seen.push(h));
  for (const [re, n] of SERVER_NAMES) if (re.test(headers.server || '')) names.add(n);
  for (const c of cnames) for (const [re, n] of CNAMES) if (re.test(c)) names.add(n);
  const age = Number(headers.age || 0);
  const hit = age > 0 || /hit/i.test(`${headers['x-cache'] || ''} ${headers['cf-cache-status'] || ''} ${headers['x-vercel-cache'] || ''}`);
  const named = [...names].filter((n) => !/^(a caching layer|a proxy or cache|a CDN)$/.test(n));
  return { names: named.length ? named : [...names], confirmed: named.length > 0, servedFromCache: hit, age, seen };
}

// dist/about/index.html → /about/ ; dist/css/site.css → /css/site.css
export const fileUrl = (rel) => {
  const p = rel.split(path.sep).join('/');
  const clean = p === 'index.html' ? '' : p.endsWith('/index.html') ? p.slice(0, -10) : p;
  return clean.split('/').map(encodeURIComponent).join('/');
};

function* walk(dir, base = dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(f, base);
    else yield path.relative(base, f);
  }
}
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const squash = (b) => sha(Buffer.from(b.toString('utf8').replace(/\s+/g, ' ').trim()));

const defaultIo = {
  fetch: (...a) => fetch(...a),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  tlsInfo: (host, port = 443) =>
    new Promise((resolve) => {
      const sock = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: 10000 }, () => {
        const c = sock.getPeerCertificate();
        resolve({
          authorized: sock.authorized,
          error: sock.authorizationError ? String(sock.authorizationError) : '',
          validTo: c?.valid_to ? new Date(c.valid_to) : null,
        });
        sock.end();
      });
      sock.on('error', (e) => resolve({ error: e.message, authorized: false, validTo: null }));
      sock.on('timeout', () => {
        sock.destroy();
        resolve({ error: 'timed out', authorized: false, validTo: null });
      });
    }),
  cnames: async (host) => dns.resolveCname(host).catch(() => []),
};

// Endings that browsers only ever open over https (they are on the built-in HSTS list), so a site there needs no header.
const HTTPS_ONLY = /\.(app|boo|dad|day|dev|esq|foo|mov|new|nexus|page|phd|prof|zip)$/i;

export async function runLiveAudit({ base, dist, settings = {}, io = defaultIo, onProgress = () => {}, pause = 150, signal }) {
  const root = new URL(`${base.replace(/\/+$/, '')}/`);
  const host = root.hostname;
  const bare = host.replace(/^www\./, '');
  const labels = bare.split('.').length;
  const twin =
    /^\d+\.\d+\.\d+\.\d+$/.test(host) || host === 'localhost' || labels !== 2 ? '' : host.startsWith('www.') ? bare : `www.${bare}`;
  const allowed = new Set([host, ...(twin ? [twin] : [])]);
  const https = root.protocol === 'https:';
  const hasHt = !!settings.htaccess; // Kumi writes the .htaccess only when that setting is on
  const htFix = hasHt ? undefined : { type: 'settings', tab: 'server' };
  const htHow = hasHt
    ? 'Kumi writes the rules into .htaccess, so this server may not be Apache or may ignore .htaccess.'
    : 'Turn on “Write an .htaccess…” in Site settings → Server if your host runs Apache, or set it up at your host.';
  let requests = 0;
  const groups = [];
  const G = (id, title) => {
    const g = { id, title, items: [] };
    groups.push(g);
    return (level, itemId, t, detail = '', fix) => g.items.push({ id: itemId, level, title: t, detail, ...(fix ? { fix } : {}) });
  };
  const say = (step, done = 0, total = 0) => onProgress({ step, done, total });
  const abs = (p) => new URL(p, root).href;

  async function get(url, { method = 'GET', probe = false, noFollow = false, headers = {} } = {}) {
    let u = new URL(url);
    const chain = [];
    for (let i = 0; i < 6; i++) {
      if (signal?.aborted) throw Object.assign(new Error('Stopped.'), { stopped: true });
      if (!allowed.has(u.hostname))
        return { status: 0, error: 'sent to a different site', headers: {}, url: u.href, chain, buf: Buffer.alloc(0) };
      await io.sleep(pause);
      requests++;
      let r;
      try {
        r = await io.fetch(u.href, {
          method,
          redirect: 'manual',
          headers: { 'user-agent': USER_AGENT, accept: '*/*', ...headers },
          signal: AbortSignal.timeout(15000),
        });
      } catch (e) {
        return { status: 0, error: e.cause?.code || e.message, headers: {}, url: u.href, chain, buf: Buffer.alloc(0) };
      }
      const hd = Object.fromEntries(r.headers.entries());
      if ([301, 302, 303, 307, 308].includes(r.status) && hd.location) {
        const to = new URL(hd.location, u).href;
        chain.push({ status: r.status, to });
        if (noFollow) return { status: r.status, headers: hd, url: u.href, chain, buf: Buffer.alloc(0), to };
        u = new URL(to);
        continue;
      }
      const buf = method === 'HEAD' ? Buffer.alloc(0) : Buffer.from(await r.arrayBuffer());
      const out = { status: r.status, headers: hd, buf, url: u.href, chain };
      const by = looksBlocked(r.status, hd, probe ? '' : buf.toString('utf8', 0, 4000));
      if (by && (!probe || r.status === 429)) throw Object.assign(new Error('blocked'), { blocked: { status: r.status, by } });
      return out;
    }
    return { status: 0, error: 'too many redirects', headers: {}, url: u.href, chain, buf: Buffer.alloc(0) };
  }
  const textOf = (r) => r.buf.toString('utf8');

  const conn = G('conn', 'Connection');
  const server = G('server', 'Server settings');
  const files = G('files', 'Files');
  const cdnG = G('cdn', 'CDN and caching');
  const exposed = G('exposed', 'Exposed files');
  let cdn = null;
  let blocked = null;

  try {
    // ── connection ──
    say('Connecting');
    const home = await get(root.href);
    if (home.status === 0) {
      conn(
        'bad',
        'reach',
        "Your site couldn't be reached",
        `${root.href} didn't answer (${home.error}). Check the address in Site settings → Pages and addresses, and that the site is published.`,
        { type: 'settings', tab: 'pages' },
      );
      return finish();
    }
    if (home.status === 403 || home.status === 503)
      throw Object.assign(new Error('blocked'), {
        blocked: { status: home.status, by: looksBlocked(home.status, home.headers, '') || 'a firewall or your host' },
      });
    if (home.status >= 400) {
      conn(
        'bad',
        'reach',
        `Your home page answered with an error (${home.status})`,
        'Visitors would see an error. Publish again, or check your host.',
        { type: 'publish' },
      );
      return finish();
    }
    conn('ok', 'reach', 'Your site answers', `${root.href} loaded (${home.status}).`);
    const homeHtml = textOf(home);

    if (https) {
      const plain = await get(`http://${host}/`, { noFollow: true });
      if (plain.status === 0) conn('ok', 'http', 'Plain http isn’t served', 'Only https answers, so there is nothing to redirect.');
      else if (plain.to && plain.to.startsWith('https://'))
        conn('ok', 'http', 'http redirects to https', `Visitors typing http:// end up on the secure site (${plain.status}).`);
      else
        conn(
          'warn',
          'http',
          "http doesn't redirect to https",
          'Someone who types http:// stays on the unsecured version. Turn on a redirect to https at your host.',
        );
    } else
      conn(
        'warn',
        'https',
        'The site address uses http',
        'Browsers mark such sites “not secure”. Move to https and update the address in Site settings.',
        { type: 'settings', tab: 'pages' },
      );

    if (twin) {
      const other = await get(`${root.protocol}//${twin}/`, { noFollow: true });
      if (other.status === 0)
        conn(
          'ok',
          'www',
          `${twin} isn't set up`,
          'Only the address you chose answers. That is fine, though some visitors type the other version.',
        );
      else if (other.to && new URL(other.to).hostname === host)
        conn('ok', 'www', `${twin} redirects to ${host}`, 'Both versions lead to one address.');
      else if (other.status < 400)
        conn(
          'warn',
          'www',
          `${twin} shows a second copy of the site`,
          'Search engines may treat the two addresses as duplicates. Redirect one to the other at your host.',
        );
      else conn('ok', 'www', `${twin} isn't served`, '');
    }

    if (https) {
      say('Checking the certificate');
      const c = await io.tlsInfo(host);
      if (c.error && !c.validTo) conn('warn', 'cert', "The certificate couldn't be read", c.error);
      else if (!c.authorized)
        conn('bad', 'cert', "The site's certificate isn't trusted", `${c.error || 'Browsers will show a warning.'} Fix it at your host.`);
      else {
        const days = Math.floor((c.validTo - Date.now()) / 86400000);
        if (days < 0) conn('bad', 'cert', 'The certificate has expired', 'Browsers show a full-page warning. Renew it at your host.');
        else if (days < 21)
          conn(
            'warn',
            'cert',
            `The certificate expires in ${days} day${days === 1 ? '' : 's'}`,
            'Most hosts renew it automatically. If yours doesn’t, renew it soon.',
          );
        else conn('ok', 'cert', `Certificate is valid for ${days} more days`, '');
      }
    }

    // ── server settings ──
    say('Checking headers');
    const h = home.headers;
    const enc = /(gzip|br|deflate|zstd)/i.test(h['content-encoding'] || '');
    const cssHref = /<link[^>]+href=["']([^"']+\.css[^"']*)["']/i.exec(homeHtml)?.[1];
    const css = cssHref ? await get(new URL(cssHref, home.url).href) : null;
    const cssEnc = css ? /(gzip|br|deflate|zstd)/i.test(css.headers['content-encoding'] || '') : enc;
    if (enc && cssEnc) server('ok', 'gzip', 'Pages and styles are compressed', h['content-encoding']);
    else server('warn', 'gzip', "Files aren't being compressed", `Compression makes pages download much faster. ${htHow}`, htFix);

    const cc = h['cache-control'] || '';
    const maxAge = Number(/max-age=(\d+)/i.exec(cc)?.[1] ?? NaN);
    if (maxAge > 86400)
      server(
        'warn',
        'cache-html',
        `Pages are cached for ${Math.round(maxAge / 86400)} days`,
        'Visitors may keep seeing the old version after you publish. Pages are best cached for minutes, not days.',
      );
    else server('ok', 'cache-html', 'Pages are not cached for long', cc || 'No long cache time set.');
    if (css) {
      const ccc = css.headers['cache-control'] || css.headers.expires || '';
      if (!ccc)
        server(
          'warn',
          'cache-assets',
          "Styles and scripts aren't given a cache time",
          `Browsers re-download them more often than needed. ${htHow}`,
          htFix,
        );
      else server('ok', 'cache-assets', 'Styles and scripts can be cached', ccc);
    }

    const want = securityHeaders(settings);
    if (want.length) {
      const missing = want.filter(([k]) => h[k.toLowerCase()] == null).map(([k]) => k);
      if (!missing.length) server('ok', 'sec', 'Security headers arrive', want.map(([k]) => k).join(', '));
      else
        server(
          'warn',
          'sec',
          `${missing.length} security header${missing.length > 1 ? 's' : ''} missing`,
          `${missing.join(', ')}. ${htHow} Netlify and Cloudflare Pages read the _headers file Kumi also writes.`,
          htFix,
        );
    }
    if (https) {
      if (h['strict-transport-security']) server('ok', 'hsts', 'HSTS is on', 'Browsers remember to use https for this site.');
      else if (HTTPS_ONLY.test(host))
        server('ok', 'hsts', 'HSTS is built in', `Browsers already use https for every .${host.split('.').pop()} address.`);
      else
        server(
          'warn',
          'hsts',
          'HSTS isn’t set',
          'It tells browsers to always use https. Worth adding once https works everywhere on the site.',
        );
    }
    const banner = [
      h.server && /\d/.test(h.server) ? `Server: ${h.server}` : '',
      h['x-powered-by'] ? `X-Powered-By: ${h['x-powered-by']}` : '',
    ].filter(Boolean);
    if (banner.length)
      server(
        'warn',
        'banner',
        'The server announces its software version',
        `${banner.join(', ')}. Hiding it is a small hardening step you can ask your host about.`,
      );
    if (hasHt && !enc && want.length && want.every(([k]) => h[k.toLowerCase()] == null) && !h.expires)
      server(
        'bad',
        'htaccess',
        "The .htaccess rules don't seem to be applied",
        'Compression, caching and security headers are all missing, though Kumi wrote them. This server may not use Apache, or ignores .htaccess.',
      );

    // ── files ──
    say('Checking files');
    const fourOhFour = await get(abs(`kumi-audit-${crypto.randomBytes(4).toString('hex')}-missing`), { probe: true });
    if (fourOhFour.status === 404)
      files('ok', 'f404', 'Missing pages return a real 404', 'Search engines are told the page doesn’t exist.');
    else if (fourOhFour.status < 400)
      files(
        'warn',
        'f404',
        'Missing pages return “200 OK”',
        'A page that doesn’t exist should answer 404, or search engines index error pages. Check how your host serves the 404 page.',
      );
    for (const [name, label] of [
      ['robots.txt', 'robots.txt'],
      ['sitemap.xml', 'sitemap.xml'],
    ]) {
      const had = !!dist && fs.existsSync(path.join(dist, name));
      const r = await get(abs(name));
      if (r.status === 200) {
        let note = '';
        if (name === 'sitemap.xml') {
          const loc = /<loc>\s*([^<\s]+)/i.exec(textOf(r))?.[1];
          if (loc) {
            try {
              if (!allowed.has(new URL(loc).hostname)) note = `Its first address is on ${new URL(loc).hostname}, not ${host}.`;
            } catch {
              /* ignore a bad address */
            }
          }
        }
        files(note ? 'warn' : 'ok', name, note ? `${label} points to another address` : `${label} is online`, note);
      } else if (had)
        files('bad', name, `${label} isn't online`, `Kumi built it, but the server answered ${r.status || r.error}. Publish again.`, {
          type: 'publish',
        });
    }

    // live versus build
    if (dist && fs.existsSync(dist)) {
      const all = [...walk(dist)].filter((f) => !SKIP.has(path.basename(f)));
      const rank = (f) => (/\.html$/.test(f) ? 0 : /\.(css|js)$/.test(f) ? 1 : TEXT.test(f) ? 2 : 3);
      all.sort((a, b) => rank(a) - rank(b));
      const list = all.slice(0, MAX_COMPARE);
      const missing = [],
        different = [],
        stale = [],
        reformatted = [],
        pagesText = new Map();
      const ts = Date.now();
      for (let i = 0; i < list.length; i++) {
        const rel = list[i];
        if (i % 5 === 0) say('Comparing your files with the server', i, list.length);
        const local = fs.readFileSync(path.join(dist, rel));
        const url = abs(fileUrl(rel));
        if (TEXT.test(rel)) {
          const r = await get(url, { probe: true });
          if (r.status === 404 || r.status === 0) {
            missing.push(rel);
            continue;
          }
          if (/\.(html|css)$/.test(rel)) pagesText.set(rel, textOf(r));
          if (sha(r.buf) === sha(local)) continue;
          if (squash(r.buf) === squash(local)) {
            reformatted.push(rel);
            continue;
          }
          const fresh = await get(`${url}${url.includes('?') ? '&' : '?'}kumi=${ts}`, { probe: true });
          if (fresh.status === 200 && sha(fresh.buf) === sha(local)) stale.push(rel);
          else different.push(rel);
        } else {
          const r = await get(url, { method: 'HEAD', probe: true });
          if (r.status === 404) missing.push(rel);
          else if (
            r.status === 200 &&
            r.headers['content-length'] &&
            Number(r.headers['content-length']) !== local.length &&
            !r.headers['content-encoding']
          )
            different.push(rel);
        }
      }
      const some = (l) => `${l.slice(0, 6).join(', ')}${l.length > 6 ? ` and ${l.length - 6} more` : ''}`;
      if (missing.length)
        files(
          'bad',
          'missing',
          `${missing.length} file${missing.length > 1 ? 's' : ''} from your build ${missing.length > 1 ? 'aren’t' : 'isn’t'} on the server`,
          `${some(missing)}. The upload may have been cut short.`,
          { type: 'publish' },
        );
      if (stale.length)
        files(
          'warn',
          'stale',
          `A cache is serving an old copy of ${stale.length} file${stale.length > 1 ? 's' : ''}`,
          `${some(stale)}. The newest version is there, but a cache in front of the server hasn’t caught up. Clear your CDN or host cache.`,
        );
      if (different.length)
        files(
          'warn',
          'different',
          `${different.length} file${different.length > 1 ? 's' : ''} differ from your latest build`,
          `${some(different)}. Publish again, or this build hasn’t been published yet.`,
          { type: 'publish' },
        );
      if (reformatted.length)
        files(
          'ok',
          'reformatted',
          `${reformatted.length} file${reformatted.length > 1 ? 's are' : ' is'} reformatted by the server`,
          'Same content with different spacing. Some hosts and CDNs minify pages for you.',
        );
      if (!missing.length && !stale.length && !different.length)
        files(
          'ok',
          'match',
          `All ${list.length} checked files match your build`,
          all.length > list.length ? `Checked the first ${list.length} of ${all.length}, pages and code first.` : '',
        );

      // mixed content: insecure resources inside secure pages
      if (https) {
        const bad = [];
        for (const [rel, body] of pagesText) {
          const re = /<(?:script|img|iframe|source|video|audio|embed|link)\b[^>]*?\s(?:src|href|poster)=["'](http:\/\/[^"']+)/gi;
          for (const m of body.matchAll(re)) bad.push(`${m[1]} (in ${rel})`);
          for (const m of body.matchAll(/url\(\s*["']?(http:\/\/[^"')\s]+)/gi)) bad.push(`${m[1]} (in ${rel})`);
        }
        if (bad.length)
          files(
            'bad',
            'mixed',
            `${bad.length} insecure (http) resource${bad.length > 1 ? 's' : ''} on secure pages`,
            `${some(bad)}. Browsers block or warn about these. Use https addresses.`,
          );
        else files('ok', 'mixed', 'No insecure (http) resources on the pages', '');
      }
    }

    // ── CDN and caching ──
    say('Looking for a CDN or cache');
    const names = await io.cnames(host);
    cdn = cdnFrom(h, names);
    if (!cdn.names.length)
      cdnG(
        'ok',
        'cdn',
        'No CDN or caching layer detected',
        'Nothing in the response headers or DNS names one. That is a best guess: some hosts hide it.',
      );
    else
      cdnG(
        'ok',
        'cdn',
        `${cdn.confirmed ? 'Served through' : 'Probably served through'} ${cdn.names.join(', ')}`,
        `${cdn.seen.length ? `Seen in headers: ${cdn.seen.join(', ')}. ` : ''}${cdn.servedFromCache ? `This response came from a cache${cdn.age ? ` (${cdn.age} s old)` : ''}.` : 'This response wasn’t marked as cached.'}`,
      );

    // ── exposed files (last, because these look like probes to a firewall) ──
    say('Checking for exposed files');
    const looksHtml = (r) => /text\/html/i.test(r.headers['content-type'] || '') || /^\s*<(!doctype|html)/i.test(textOf(r).slice(0, 80));
    const probes = [
      ['/.git/config', 'Git repository', (r) => /\[core\]/.test(textOf(r))],
      ['/.env', 'environment file (.env)', (r) => r.status === 200 && !looksHtml(r) && /=/.test(textOf(r).slice(0, 2000))],
      [
        '/.htaccess',
        '.htaccess file',
        (r) => r.status === 200 && !looksHtml(r) && /(RewriteEngine|<IfModule|Header |Expires)/.test(textOf(r)),
      ],
      ['/.DS_Store', '.DS_Store file', (r) => r.status === 200 && textOf(r).startsWith('\u0000\u0000\u0000\u0001Bud1')],
      ['/settings.json', 'site settings (settings.json)', (r) => r.status === 200 && !looksHtml(r) && /"title"/.test(textOf(r))],
      ['/pages/index.json', 'page source (pages/index.json)', (r) => r.status === 200 && !looksHtml(r) && /"layout"/.test(textOf(r))],
    ];
    const hits = [];
    for (const [p, label, test] of probes) {
      const r = await get(abs(p.slice(1)), { probe: true });
      if (r.status === 200 && test(r)) hits.push(label);
    }
    const dirs =
      dist && fs.existsSync(dist)
        ? fs
            .readdirSync(dist, { withFileTypes: true })
            .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !fs.existsSync(path.join(dist, e.name, 'index.html')))
        : [];
    if (dirs.length) {
      const r = await get(abs(`${dirs[0].name}/`), { probe: true });
      if (r.status === 200 && /<title>\s*Index of|<h1>\s*Index of/i.test(textOf(r))) hits.push(`a public file list (/${dirs[0].name}/)`);
    }
    if (hits.length)
      exposed(
        'bad',
        'exposed',
        `Publicly reachable: ${hits.join('; ')}`,
        'These should never be on a public site. Remove them from the server, and check that the published folder is the built site (not the source). For a file list, add “Options -Indexes”.',
      );
    else
      exposed(
        'ok',
        'exposed',
        'No sensitive files are reachable',
        'Checked for a Git repository, .env, .htaccess, .DS_Store, the site’s source files and open folder listings.',
      );
  } catch (e) {
    if (e.blocked) blocked = e.blocked;
    else if (e.stopped) return { stopped: true };
    else throw e;
  }
  return finish();

  function finish() {
    const items = groups.flatMap((g) => g.items);
    const counts = {
      bad: items.filter((i) => i.level === 'bad').length,
      warn: items.filter((i) => i.level === 'warn').length,
      ok: items.filter((i) => i.level === 'ok').length,
    };
    return {
      host,
      base: root.href,
      checkedAt: new Date().toISOString(),
      requests,
      groups: groups.filter((g) => g.items.length),
      counts,
      blocked,
      cdn,
    };
  }
}
