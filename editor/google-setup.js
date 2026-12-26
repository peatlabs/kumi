// Small rules shared by the Google Search screen, the build and the live check.

// The content of Google's verification tag, whether the whole tag or only the code was pasted. '' if neither.
export function verifyTag(v) {
  const s = String(v || '').trim();
  const t = /content\s*=\s*["']([^"']+)["']/i.exec(s)?.[1] ?? s;
  return /^[\w-]{20,100}$/.test(t) ? t : '';
}

// The DNS TXT record, "google-site-verification=…". '' if it isn't one.
export function verifyDns(v) {
  const s = String(v || '')
    .trim()
    .replace(/^["']|["']$/g, '');
  return /^google-site-verification=[\w-]{20,100}$/.test(s) ? s : '';
}

const hostOf = (address) => {
  try {
    return new URL(address).hostname;
  } catch {
    return '';
  }
};

// The name to give a Domain property: no http, no www.
export const domainOf = (address) => hostOf(address).replace(/^www\./, '');

// The ways someone might type the site's address: http and https, and with and without www for a main domain.
export function addressVariants(address) {
  const host = hostOf(address);
  if (!host) return [];
  const bare = host.replace(/^www\./, '');
  // blog.example.com has no www form; example.com, example.co.uk and www.example.com do
  const main = host !== bare || bare.split('.').length === 2 || /\.(co|com|org|net|ac|gov)\.[a-z]{2}$/.test(bare);
  const hosts = main ? [bare, `www.${bare}`] : [host];
  const path = new URL(address).pathname.replace(/\/*$/, '/');
  return ['https', 'http'].flatMap((p) => hosts.map((h) => `${p}://${h}${path}`));
}

// The property the buttons should open: a Domain property only when its DNS record was pasted and no tag was.
export function propertyOf(s) {
  const base = String(s.siteUrl || '')
    .trim()
    .replace(/\/+$/, '');
  if (!domainOf(base)) return '';
  return verifyDns(s.googleDns) && !verifyTag(s.googleVerify) ? `sc-domain:${domainOf(base)}` : `${base}/`;
}

// A Search Console address. resource_id picks the property, authuser picks which signed-in Google account.
export function consoleUrl(page, property, account) {
  const u = new URL(`https://search.google.com/search-console${page}`);
  if (property) u.searchParams.set('resource_id', property);
  if (account) u.searchParams.set('authuser', account);
  return u.href;
}
