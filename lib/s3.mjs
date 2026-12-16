// A small S3 client for publishing: Amazon S3 and every service that speaks the same protocol (Cloudflare R2, Backblaze B2, ...).
// Requests are signed with AWS Signature Version 4 using only Node's crypto and fetch, so no extra package is needed.
import crypto from 'node:crypto';
import path from 'node:path';

const sha = (d) => crypto.createHash('sha256').update(d).digest('hex');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const encPath = (p) => p.split('/').map(enc).join('/');

export const TYPES = {
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json',
  map: 'application/json',
  webmanifest: 'application/manifest+json',
  xml: 'application/xml',
  txt: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  pdf: 'application/pdf',
  zip: 'application/zip',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};
export const contentType = (file) => TYPES[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream';

// The endpoint as a bare host name ("https://s3.example.com/" → "s3.example.com")
export const cleanEndpoint = (e) =>
  String(e || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');

// Build a signed request. cfg = { endpoint, region, bucket, accessKey, secretKey, pathStyle = true, http (tests only) }
export function sign(cfg, { method = 'GET', key = '', query = {}, body = Buffer.alloc(0), headers = {}, now = new Date() }) {
  const pathStyle = cfg.pathStyle !== false;
  const endpoint = cleanEndpoint(cfg.endpoint);
  const host = pathStyle ? endpoint : `${cfg.bucket}.${endpoint}`;
  const uri = '/' + encPath(pathStyle ? [cfg.bucket, key].filter((x) => x !== '').join('/') : key);
  const amzDate = now
    .toISOString()
    .replace(/[:-]|\.\d{3}/g, '')
    .replace(/Z?$/, 'Z');
  const day = amzDate.slice(0, 8);
  const payload = sha(body);
  const all = { host, 'x-amz-content-sha256': payload, 'x-amz-date': amzDate };
  for (const [k, v] of Object.entries(headers)) all[k.toLowerCase()] = String(v).trim();
  const names = Object.keys(all).sort();
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${enc(k)}=${enc(query[k])}`)
    .join('&');
  const canonical = [method, uri, canonicalQuery, names.map((n) => `${n}:${all[n]}\n`).join(''), names.join(';'), payload].join('\n');
  const scope = `${day}/${cfg.region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha(canonical)].join('\n');
  const kSigning = hmac(hmac(hmac(hmac('AWS4' + cfg.secretKey, day), cfg.region), 's3'), 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(toSign).digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKey}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`;
  const out = { ...all, authorization };
  delete out.host; // fetch sets Host itself
  return {
    url: `${cfg.http ? 'http' : 'https'}://${host}${uri}${canonicalQuery ? '?' + canonicalQuery : ''}`,
    headers: out,
    signature,
    canonical,
  };
}

// What the service said went wrong, in words: S3 answers errors with a small XML document.
const explain = (status, text) => {
  const code = (text.match(/<Code>([^<]+)<\/Code>/) || [])[1] || '';
  const msg = (text.match(/<Message>([^<]+)<\/Message>/) || [])[1] || '';
  if (code === 'SignatureDoesNotMatch') return 'The secret access key or the region is wrong (the signature was refused).';
  if (code === 'InvalidAccessKeyId') return 'The access key ID is not recognised by this service.';
  if (code === 'NoSuchBucket') return 'That bucket does not exist (check the name and the endpoint).';
  if (code === 'AccessDenied' || status === 403)
    return `Access denied. This key may not be allowed to write to the bucket.${msg ? ` (${msg})` : ''}`;
  if (code === 'AuthorizationHeaderMalformed' || code === 'PermanentRedirect' || /region/i.test(msg))
    return `The region does not match this bucket. ${msg}`.trim();
  return `${status} ${code}${msg ? `: ${msg}` : ''}`.trim();
};

export async function request(cfg, opts) {
  const { url, headers } = sign(cfg, opts);
  const r = await fetch(url, {
    method: opts.method || 'GET',
    headers,
    body: opts.body && opts.body.length ? opts.body : undefined,
    signal: AbortSignal.timeout(180000),
  });
  const text = opts.method === 'HEAD' ? '' : await r.text();
  if (!r.ok && !opts.allow?.includes(r.status)) throw new Error(explain(r.status, text));
  return { status: r.status, text };
}

export const put = (cfg, key, body, type) =>
  request(cfg, { method: 'PUT', key, body, headers: { 'content-type': type || contentType(key) } });
export const remove = (cfg, key) => request(cfg, { method: 'DELETE', key, allow: [404] });
// Ask for one object name: proves the key works and the bucket can be read
export async function probe(cfg, prefix = '') {
  const r = await request(cfg, { query: { 'list-type': '2', 'max-keys': '1', ...(prefix ? { prefix } : {}) } });
  return { any: /<KeyCount>[1-9]/.test(r.text) };
}
