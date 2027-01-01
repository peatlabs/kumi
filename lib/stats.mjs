// Visitor statistics from GoatCounter (goatcounter.com): the counting script added to built sites, and reading the numbers
// back with the owner's API key. The key only ever goes to https://<their code>.goatcounter.com.

export const validCode = (c) => /^[a-z0-9][a-z0-9-]{0,62}$/i.test(String(c || ''));
export const statsCode = (settings) => {
  const c = String(settings?.statsCode || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\.goatcounter\.com.*$/i, '')
    .toLowerCase();
  return validCode(c) ? c : '';
};

// Nothing is added when the site already has a GoatCounter snippet of its own (it would count every visit twice)
export function countScript(settings) {
  const code = statsCode(settings);
  if (!code) return '';
  const own = [settings.headCode, settings.footCode, ...(settings.snippets || []).filter((s) => s.enabled !== false).map((s) => s.code)];
  if (own.some((x) => /data-goatcounter=/.test(x || ''))) return '';
  return `<script data-goatcounter="https://${code}.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>`;
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const words = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m])
    .replace(/\s+/g, ' ')
    .trim();
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Marks every button link so a click on it is counted under its own words
export const countClicks = (html) =>
  html.replace(/<a (?=[^>]*\bclass="[^"]*\buk-button\b)([^>]*)>([\s\S]*?)<\/a>/g, (all, attrs, inner) => {
    const label = words(inner).replace(/^\/+/, '').slice(0, 80);
    return label && !attrs.includes('data-goatcounter') ? `<a data-goatcounter-click="${attr(label)}" ${attrs}>${inner}</a>` : all;
  });

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Tests point this at a stand-in on this computer. Nothing else is accepted, so the key can't be sent elsewhere.
const API = () => (/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.KUMI_STATS_API || '') ? process.env.KUMI_STATS_API : '');
async function get(code, key, path, query) {
  const base = API() || `https://${code}.goatcounter.com/api/v0`;
  const url = `${base}/${path}?${new URLSearchParams(query)}`;
  for (let tries = 0; ; tries++) {
    let res;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new Error('GoatCounter could not be reached. Check your internet connection.');
    }
    if (res.status === 429 && tries < 3) {
      await wait(1100);
      continue;
    }
    if (res.status === 401) throw new Error('GoatCounter did not accept that API key.');
    if (res.status === 403) {
      // GoatCounter's own words say which part it refused
      const said = await res.json().then(
        (b) => String(b?.error || '').slice(0, 200),
        () => '',
      );
      throw new Error(
        `${code}.goatcounter.com refused that key${said ? `: “${said}”` : ''}. Check that the site code is right, and that the key has “Read statistics” and access to this site.`,
      );
    }
    if (res.status === 404) throw new Error(`There is no GoatCounter site called “${code}”.`);
    if (!res.ok) throw new Error(`GoatCounter answered with an error (${res.status}).`);
    return res.json();
  }
}

const day = (d) => d.toISOString().slice(0, 10);
const startOf = (now, daysBack) => `${day(new Date(now - daysBack * 86400000))}T00:00:00Z`;
const hour = (now) => `${new Date(Math.ceil(now / 3600000) * 3600000).toISOString().slice(0, 13)}:00:00Z`;

export const checkKey = (code, key, now = Date.now()) => get(code, key, 'stats/total', { start: startOf(now, 1), end: hour(now) });

// Has anything been counted in the last year? (Says the site is live, even when it was uploaded by hand.)
export async function hasVisits(code, key, now = Date.now()) {
  const t = await get(code, key, 'stats/total', { start: startOf(now, 365), end: hour(now) });
  return (t.total || 0) > 0;
}

export async function report(code, key, days, now = Date.now()) {
  const range = { start: startOf(now, days - 1), end: hour(now) };
  const total = await get(code, key, 'stats/total', range);
  const before = await get(code, key, 'stats/total', { start: startOf(now, days * 2 - 1), end: range.start });
  const hits = (await get(code, key, 'stats/hits', { ...range, limit: 100, group: 'day' })).hits || [];
  const list = async (what) => (await get(code, key, `stats/${what}`, { ...range, limit: 6 })).stats || [];
  const sources = await list('toprefs');
  const places = await list('locations');
  const sizes = await list('sizes');

  const rows = (a, blank) => a.map((x) => [x.name || blank, x.count || 0]).filter((x) => x[1] > 0);
  const top = (a) => a.sort((x, y) => y[1] - x[1]).slice(0, 6);
  const events = hits.filter((h) => h.event);
  const clicked = {}; // clicks per day, to take them out of the daily visitor counts
  for (const e of events) for (const s of e.stats || []) clicked[s.day] = (clicked[s.day] || 0) + (s.daily || 0);
  const perDay = Object.fromEntries((total.stats || []).map((s) => [s.day, s.daily || 0]));
  const daily = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = day(new Date(now - i * 86400000));
    daily.push([d, Math.max(0, (perDay[d] || 0) - (clicked[d] || 0))]);
  }
  const visitors = (t) => Math.max(0, (t.total || 0) - (t.total_events || 0));
  return {
    days,
    visitors: visitors(total),
    before: visitors(before),
    clickTotal: total.total_events || 0,
    daily,
    pages: top(hits.filter((h) => !h.event).map((h) => [h.title || h.path, h.count || 0])),
    clicks: top(events.map((h) => [h.path, h.count || 0])),
    sources: rows(sources, 'Direct or unknown'),
    countries: rows(places, 'Unknown'),
    sizes: rows(sizes, 'Unknown'),
  };
}
