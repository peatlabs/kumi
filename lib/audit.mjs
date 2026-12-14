// Audit: speed measured on the finished site, the way a phone on a slow connection would meet it.
// The desktop app loads each built page in a hidden window with a throttled network and processor (electron/main.cjs, __kumiMeasure)
// and reports what the browser saw. This file turns those numbers into scores and plain-language suggestions.
// The scores are Kumi's own estimate on this computer, close to but not the same as PageSpeed Insights or Lighthouse.

// Scoring curves: the log-normal shape Lighthouse uses for its mobile metrics (a value at "good" scores 90, at "median" scores 50).
const erf = (x) => {
  const s = Math.sign(x);
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
};
export function curveScore({ good, median }, value) {
  if (!(value > 0)) return 1;
  const INVERSE_ERFC_ONE_FIFTH = 0.9061938024368232;
  const xLog = Math.log(Math.max(Number.MIN_VALUE, value / median));
  const p10Log = -Math.log(Math.max(Number.MIN_VALUE, good / median));
  const standardized = (xLog * INVERSE_ERFC_ONE_FIFTH) / p10Log;
  const score = (1 - erf(standardized)) / 2;
  return Math.min(1, Math.max(0, score));
}
const CURVES = {
  fcp: { good: 1800, median: 3000 },
  lcp: { good: 2500, median: 4000 },
  tbt: { good: 200, median: 600 },
  cls: { good: 0.1, median: 0.25 },
};
const WEIGHTS = { fcp: 0.15, lcp: 0.35, tbt: 0.25, cls: 0.25 };

export function scoreMetrics(m) {
  const parts = {};
  let total = 0;
  for (const k of Object.keys(WEIGHTS)) {
    parts[k] = Math.round(curveScore(CURVES[k], m[k] ?? 0) * 100);
    total += (parts[k] / 100) * WEIGHTS[k];
  }
  return { score: Math.round(total * 100), parts };
}
export const grade = (n) => (n >= 90 ? 'good' : n >= 50 ? 'ok' : 'poor');

const kb = (n) => `${Math.round(n / 1024)} KB`;
const short = (u) => u.replace(/^https?:\/\/[^/]+\/audit-site\/[^/]+\//, '');

// Suggestions from what was measured. `fix` is something the editor can open for the user.
export function suggestions(r) {
  const out = [];
  const reqs = r.requests || [];
  const by = (t) => reqs.filter((x) => x.type === t);
  const images = by('Image').sort((a, b) => b.bytes - a.bytes);
  const bigImg = images.filter((x) => x.bytes > 150 * 1024);
  if (bigImg.length)
    out.push({
      level: 'warn',
      title: `${bigImg.length} picture${bigImg.length > 1 ? 's are' : ' is'} over 150 KB`,
      detail: `${bigImg
        .slice(0, 3)
        .map((x) => `${short(x.url)} (${kb(x.bytes)})`)
        .join(', ')}. Smaller pictures load faster on a phone.`,
      fix: { type: 'settings', tab: 'site', hint: 'Images → Quality or Maximum width' },
    });
  const total = r.bytes || 0;
  if (total > 1.6 * 1024 * 1024)
    out.push({
      level: 'warn',
      title: `The page is ${(total / 1048576).toFixed(1)} MB`,
      detail: 'Most of that is usually pictures or video. Under about 1.5 MB is comfortable on a mobile connection.',
    });
  const scripts = by('Script').reduce((n, x) => n + x.bytes, 0);
  if (scripts > 350 * 1024)
    out.push({
      level: 'warn',
      title: `${kb(scripts)} of scripts`,
      detail:
        'Scripts cost more than pictures of the same size, because the phone has to run them. Remove ones you don’t need (Site settings → Scripts & tracking).',
      fix: { type: 'settings', tab: 'scripts' },
    });
  const blockingCss = by('Stylesheet').length;
  if (blockingCss > 2)
    out.push({
      level: 'warn',
      title: `${blockingCss} separate stylesheets`,
      detail: 'Each one holds up the first paint. “Optimise the built site” combines them into one.',
      fix: { type: 'settings', tab: 'site', hint: 'Speed → Optimise the built site' },
    });
  if (reqs.length > 45)
    out.push({
      level: 'warn',
      title: `${reqs.length} requests`,
      detail: 'Lots of small files add up on a slow connection. Combine or remove what you can.',
    });
  const outside = reqs.filter((x) => !/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(x.url));
  if (outside.length)
    out.push({
      level: 'warn',
      title: `${outside.length} file${outside.length > 1 ? 's' : ''} from other websites`,
      detail: `${[...new Set(outside.map((x) => new URL(x.url).host))].slice(0, 4).join(', ')}. Each outside address adds a connection and can slow the page.`,
    });
  if (r.metrics.cls > 0.1)
    out.push({
      level: 'warn',
      title: `The page shifts while loading (${r.metrics.cls.toFixed(2)})`,
      detail: 'Content jumps when pictures, fonts or embeds arrive. Give pictures a width and height, and reserve room for embeds.',
    });
  if (r.metrics.lcp > 2500 && r.lcpElement)
    out.push({
      level: 'warn',
      title: `The largest item takes ${(r.metrics.lcp / 1000).toFixed(1)} s to show`,
      detail: `${r.lcpElement}. Make it smaller, or make sure nothing blocks it.`,
    });
  if (r.metrics.tbt > 300)
    out.push({
      level: 'warn',
      title: `The page is busy for ${Math.round(r.metrics.tbt)} ms while loading`,
      detail: 'Scripts keep the phone busy, so taps feel slow. Remove scripts you don’t use.',
      fix: { type: 'settings', tab: 'scripts' },
    });
  if (!out.length) out.push({ level: 'ok', title: 'Nothing to fix here', detail: 'This page loads quickly under the test conditions.' });
  return out;
}

export function summarise(raw) {
  const m = {
    fcp: raw.fcp || 0,
    lcp: raw.lcp || raw.fcp || 0,
    cls: raw.cls || 0,
    tbt: raw.tbt || 0,
  };
  const s = scoreMetrics(m);
  const result = { ...raw, metrics: m, score: s.score, parts: s.parts, grade: grade(s.score) };
  result.suggestions = suggestions(result);
  return result;
}

// Measure a list of pages one after another. `measure(url)` comes from the desktop app.
export async function runSpeed({ base, pages, measure, onProgress }) {
  const results = [];
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    onProgress?.({ done: i, total: pages.length, current: p.title });
    try {
      results.push({ ...p, ...summarise(await measure(`${base}${p.path}`)) });
    } catch (e) {
      results.push({ ...p, error: e.message });
    }
  }
  onProgress?.({ done: pages.length, total: pages.length, current: '' });
  const ok = results.filter((r) => !r.error);
  const average = ok.length ? Math.round(ok.reduce((n, r) => n + r.score, 0) / ok.length) : 0;
  return { results, average, grade: grade(average) };
}
