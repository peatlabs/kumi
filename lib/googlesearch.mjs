// Google Search setup: reading what the owner pastes from Search Console, and checking the published site for it.
// Nothing signs in to Google. The only addresses visited are the site's own.
import dns from 'node:dns/promises';
import { verifyTag, verifyDns, domainOf, addressVariants } from '../editor/google-setup.js';
import { siteBase } from './seo.mjs';

const attr = (tag, name) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag)?.[1] || '';

async function visit(get, url) {
  const r = await get(url, { redirect: 'follow', signal: AbortSignal.timeout(10000) });
  return { status: r.status, url: r.url || url, text: r.ok ? await r.text() : '' };
}

// → { checks: [{ id, ok, title, detail }] }
export async function checkGoogle(settings, { get = fetch, txt = dns.resolveTxt } = {}) {
  const base = siteBase(settings);
  if (!base) return { checks: [{ id: 'address', ok: false, title: 'No site address', detail: 'Add it under Pages and addresses.' }] };
  const checks = [],
    add = (id, ok, title, detail = '') => checks.push({ id, ok, title, detail });

  // every way of typing the address should end up at the one real address
  const want = new URL(`${base}/`);
  let home = '';
  for (const u of addressVariants(base)) {
    try {
      const r = await visit(get, u);
      const end = new URL(r.url);
      const ok = r.status === 200 && end.origin === want.origin;
      if (ok) home ||= r.text;
      add(
        'variant',
        ok,
        u,
        ok
          ? u === want.href
            ? 'Your address. It loads.'
            : `Goes to ${end.origin}`
          : r.status === 200
            ? `Stays at ${end.origin}`
            : `Answers ${r.status}`,
      );
    } catch {
      add('variant', false, u, 'Could not connect');
    }
  }

  const tag = verifyTag(settings.googleVerify);
  if (tag) {
    const found = [...home.matchAll(/<meta\b[^>]*>/gi)].some(
      (m) => attr(m[0], 'name') === 'google-site-verification' && attr(m[0], 'content') === tag,
    );
    add(
      'tag',
      found,
      'Verification tag on the home page',
      found ? 'Found. You can click Verify in Search Console.' : 'Not there yet. Publish the site, then check again.',
    );
  }

  const record = verifyDns(settings.googleDns);
  if (record) {
    let records = [];
    try {
      records = (await txt(domainOf(base))).map((parts) => parts.join(''));
    } catch {
      /* no records */
    }
    const found = records.includes(record);
    add(
      'dns',
      found,
      'DNS record',
      found ? 'Found. You can click Verify in Search Console.' : 'Not visible yet. It can take a few hours after you add it.',
    );
  }

  for (const [id, file, title, good] of [
    ['sitemap', 'sitemap.xml', 'Sitemap', (t) => t.includes('<urlset') || t.includes('<sitemapindex')],
    ['robots', 'robots.txt', 'robots.txt', (t) => !/^disallow:\s*\/\s*$/im.test(t)],
  ]) {
    try {
      const r = await visit(get, `${base}/${file}`);
      const ok = r.status === 200 && good(r.text);
      add(
        id,
        ok,
        title,
        ok
          ? 'Published'
          : r.status !== 200
            ? `Answers ${r.status}. Publish the site, then check again.`
            : id === 'robots'
              ? 'It asks search engines to stay away.'
              : 'It does not look like a sitemap.',
      );
    } catch {
      add(id, false, title, 'Could not connect');
    }
  }
  return { checks };
}
