// Publish to Netlify: the built site goes up as one zip in a single deploy, and Netlify switches the live site over
// when the deploy is ready. Needs a personal access token (Netlify → User settings → Applications).
// Without a site name Kumi makes a new Netlify site and reports its id, so later publishes go to the same one.
const API = 'https://api.netlify.com/api/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(token, p, { method = 'GET', body, base = API } = {}) {
  const r = await fetch(base + p, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/zip' } : {}) },
    body,
    signal: AbortSignal.timeout(body ? 600000 : 60000), // a hung connection must not block every later publish
  });
  const text = await r.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  if (!r.ok) {
    if (r.status === 401) throw new Error('Netlify did not accept the access token. Make a new one under User settings → Applications.');
    if (r.status === 404) throw new Error('Netlify could not find that site. Check the site name or ID.');
    throw new Error(`Netlify said ${r.status}: ${data.message || data.error || text.slice(0, 160)}`);
  }
  return data;
}

// A site's identifier as Netlify wants it: an ID, or "name" / "name.netlify.app"
export const cleanSite = (s) => {
  const v = String(s || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '');
  // Netlify looks a site up by its ID or its full address, so a bare name like "my-site" means my-site.netlify.app
  return v && !v.includes('.') && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v) ? `${v}.netlify.app` : v;
};

export async function check(token, site, base) {
  if (!token) throw new Error('Paste your Netlify access token first.');
  if (site) {
    const s = await call(token, `/sites/${encodeURIComponent(cleanSite(site))}`, { base });
    return { ok: true, note: `Connected. Netlify site “${s.name || site}” is at ${s.ssl_url || s.url || 'its Netlify address'}.` };
  }
  await call(token, '/sites?per_page=1', { base });
  return { ok: true, note: 'Connected. No site name is set, so the first publish creates a new Netlify site.' };
}

// zip is the built site as a Buffer. Returns { message, siteId?, url }.
export async function deploy({ token, site, zip, log = () => {}, base, wait = 120000, every = 2000 }) {
  if (!token) throw new Error('Paste your Netlify access token in the site’s Publishing settings.');
  const name = cleanSite(site);
  log(name ? `Uploading to Netlify (${name})…` : 'Creating a new Netlify site and uploading…');
  const first = await call(token, name ? `/sites/${encodeURIComponent(name)}/deploys` : '/sites', { method: 'POST', body: zip, base });
  const siteId = name ? first.site_id : first.id;
  let id = name ? first.id : first.deploy_id || first.published_deploy?.id;
  if (!id) id = (await call(token, `/sites/${siteId}/deploys?per_page=1`, { base }))[0]?.id;
  const url = first.ssl_url || first.url || '';
  if (!id) return { message: `Sent to Netlify${url ? `: ${url}` : '.'}`, siteId: name ? undefined : siteId, url };
  const until = Date.now() + wait;
  let d = first.state ? first : {};
  while (Date.now() < until) {
    d = await call(token, `/deploys/${id}`, { base });
    if (d.state === 'ready') break;
    if (d.state === 'error') throw new Error(`Netlify could not publish the site: ${d.error_message || 'unknown error'}.`);
    log(`Netlify: ${d.state || 'working'}…`);
    await sleep(every);
  }
  if (d.state !== 'ready') throw new Error('Netlify is still working on it after two minutes. Check the deploys list on netlify.com.');
  const live = d.ssl_url || d.url || url;
  return { message: `Published on Netlify${live ? `: ${live}` : '.'}`, siteId: name ? undefined : siteId, url: live };
}
