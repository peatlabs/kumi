// Free image search through Openverse (api.openverse.org): search, safe download into the site's media folder,
// and the credit (creator, license, source) kept in credits.json so the page can show it.
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns';
import net from 'node:net';
import https from 'node:https';

const API = 'https://api.openverse.org/v1';
const UA = 'Kumi page builder (open-source)';
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };
export const MAX_BYTES = 25 * 1024 * 1024;

// Licenses that need no credit. Everything else Kumi offers (CC BY, CC BY-SA) needs one.
export const creditRequired = (license) => !['cc0', 'pdm'].includes(String(license || '').toLowerCase());

export const licenseLabel = (license, version) => {
  const l = String(license || '').toLowerCase();
  if (l === 'cc0') return 'CC0';
  if (l === 'pdm') return 'Public domain';
  return `CC ${l.toUpperCase()}${version ? ` ${version}` : ''}`;
};

const num = (v) => (Number.isFinite(+v) ? +v : 0);
const str = (v, n = 300) => (typeof v === 'string' ? v.slice(0, n) : '');
const httpUrl = (v) => (/^https?:\/\//i.test(String(v || '')) ? String(v).slice(0, 600) : '');

// One Openverse result, reduced to what Kumi uses.
function mapResult(r) {
  return {
    id: str(r.id, 40),
    title: str(r.title, 200) || 'Untitled',
    creator: str(r.creator, 200),
    creator_url: httpUrl(r.creator_url),
    license: str(r.license, 20).toLowerCase(),
    license_version: str(r.license_version, 10),
    license_url: httpUrl(r.license_url),
    source: str(r.source || r.provider, 60),
    landing: httpUrl(r.foreign_landing_url),
    width: num(r.width),
    height: num(r.height),
    url: httpUrl(r.url),
  };
}

async function call(pathAndQuery) {
  const res = await fetch(`${API}${pathAndQuery}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 429) throw new Error('Openverse says too many searches for now. Wait a minute and try again.');
  if (!res.ok) throw new Error(`Openverse could not answer (${res.status}).`);
  return res.json();
}

// What the search may return: no credit needed, credit allowed (CC BY), or also CC BY-SA.
const LICENSE_SETS = { free: 'cc0,pdm', credit: 'cc0,pdm,by', sharealike: 'cc0,pdm,by,by-sa' };

export async function search({ q, page = 1, licenses = 'credit', shape = '', size = '', svg = false } = {}) {
  const query = String(q || '')
    .trim()
    .slice(0, 200);
  if (!query) return { results: [], pages: 0, total: 0 };
  const p = new URLSearchParams({
    q: query,
    page: String(Math.min(Math.max(1, +page || 1), 50)),
    page_size: '20',
    license: LICENSE_SETS[licenses] || LICENSE_SETS.credit,
    mature: 'false',
    filter_dead: 'true',
  });
  if (['tall', 'wide', 'square'].includes(shape)) p.set('aspect_ratio', shape);
  if (size === 'large') p.set('size', 'large');
  if (svg) p.set('extension', 'svg');
  const d = await call(`/images/?${p}`);
  return { results: (d.results || []).map(mapResult), pages: num(d.page_count), total: num(d.result_count) };
}

export async function thumbnail(id) {
  if (!ID.test(id)) throw new Error('Bad image id.');
  const res = await fetch(`${API}/images/${id}/thumb/`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  const type = (res.headers.get('content-type') || '').split(';')[0];
  if (!res.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) throw new Error('No thumbnail.');
  return { type, body: Buffer.from(await res.arrayBuffer()) };
}

// ---- download from a host Openverse named, without letting it reach the user's own network ----
export function isPrivateAddress(ip) {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v); // an IPv4 address written the IPv6 way
    if (hex) {
      const [a, b] = [parseInt(hex[1], 16), parseInt(hex[2], 16)];
      return isPrivateAddress([a >> 8, a & 255, b >> 8, b & 255].join('.'));
    }
    if (v.startsWith('::ffff:')) return isPrivateAddress(v.slice(7));
    return v === '::1' || v === '::' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
  }
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    a >= 224
  );
}

// dns lookup that refuses private addresses at connect time (so a host can't switch to one after being checked)
const safeLookup = (host, opts, cb) => {
  dns.lookup(host, { all: true }, (err, list) => {
    if (err) return cb(err);
    const ok = list.filter((a) => !isPrivateAddress(a.address));
    if (!ok.length || ok.length !== list.length) return cb(new Error('That address is not allowed.'));
    return opts && opts.all ? cb(null, ok) : cb(null, ok[0].address, ok[0].family);
  });
};

export function download(url, { redirects = 3, maxBytes = MAX_BYTES, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(url);
    } catch {
      return reject(new Error('Bad image address.'));
    }
    if (u.protocol !== 'https:' || u.username || u.password) return reject(new Error('Only plain https image addresses are allowed.'));
    const host = u.hostname.replace(/^\[|\]$/g, ''); // an IPv6 address comes in brackets
    if (net.isIP(host) && isPrivateAddress(host)) return reject(new Error('That address is not allowed.'));
    const req = https.get(u, { lookup: safeLookup, headers: { 'User-Agent': UA, Accept: 'image/*' }, timeout }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (!redirects) return reject(new Error('Too many redirects.'));
        return download(new URL(res.headers.location, u).href, { redirects: redirects - 1, maxBytes, timeout }).then(resolve, reject);
      }
      const type = String(res.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`The image host answered ${res.statusCode}.`));
      }
      if (!TYPES[type]) {
        res.resume();
        return reject(new Error('That is not a picture type Kumi accepts.'));
      }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > maxBytes) {
          req.destroy(new Error('That image is too large.'));
          return;
        }
        chunks.push(c);
      });
      res.on('end', () => resolve({ body: Buffer.concat(chunks), type }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('The image host took too long.')));
    req.on('error', reject);
  });
}

const slug = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'image';

export const readCredits = (siteDir) => {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(siteDir, 'credits.json'), 'utf8'));
    return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  } catch {
    return {};
  }
};

// Fetch the image's details from Openverse itself (never trust the browser for the address or the license), download it into media/, record the credit.
export async function importImage(siteDir, id) {
  if (!ID.test(id)) throw new Error('Bad image id.');
  const info = mapResult(await call(`/images/${id}/`));
  if (!['cc0', 'pdm', 'by', 'by-sa'].includes(info.license))
    throw new Error('Kumi only imports images that are free to use, with or without credit.');
  if (!info.url) throw new Error('This image has no download address.');
  const { body, type } = await download(info.url);
  const name = `${slug(info.title)}-${id.slice(0, 8)}.${TYPES[type]}`;
  fs.mkdirSync(path.join(siteDir, 'media'), { recursive: true });
  fs.writeFileSync(path.join(siteDir, 'media', name), body);
  const credits = readCredits(siteDir);
  credits[name] = {
    title: info.title,
    creator: info.creator,
    creator_url: info.creator_url,
    license: info.license,
    license_version: info.license_version,
    license_url: info.license_url,
    landing: info.landing,
    source: info.source,
  };
  fs.writeFileSync(path.join(siteDir, 'credits.json'), JSON.stringify(credits, null, 2) + '\n');
  return { name, path: `media/${name}`, credit: credits[name] };
}
