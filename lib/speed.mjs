// Speed fixes on the finished HTML of a build (runs after the images are processed, before the HTML is minified):
//   • size attributes on pictures that lack them, so the page doesn't jump while they load
//   • the picture at the top of the page loads straight away and first (no lazy loading, high priority), and the logo too
//   • every other picture and iframe waits until it is near the screen, and pictures decode off the main thread
//   • a hero picture set as a section background is preloaded, so the browser finds it early
//   • a stand-in the same size as each web font, so text doesn't re-wrap when the font arrives (fontfallback.mjs)
// Switch: settings.speedFixes (on unless false). Nothing here touches your source files.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fontFallbacks } from './fontfallback.mjs';

const walk = (d, base = '') =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]));
const attrOf = (tag, name) => {
  const m = new RegExp(`\\s${name}=("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? (m[2] ?? m[3]) : null;
};
const setAttr = (tag, name, value) => {
  const re = new RegExp(`\\s${name}=("[^"]*"|'[^']*')`, 'i');
  if (re.test(tag)) return tag.replace(re, value == null ? '' : ` ${name}="${value}"`);
  return value == null ? tag : tag.replace(/\s*\/?>$/, (m) => ` ${name}="${value}"${m.trim().startsWith('/') ? ' /' : ''}>`);
};
const isRemote = (u) => /^(https?:|data:|\/\/|#|mailto:|tel:)/i.test(u);
const RASTER = /\.(jpe?g|png|webp|gif|avif)$/i;

// The size an SVG file says it is. Only plain numbers or px on the <svg> tag: a drawing with just a viewBox, or a
// size in % or em, stretches to fit its place, and writing a size on it would change how the page looks.
export function svgSize(text) {
  const tag = /<svg\b[^>]*>/i.exec(String(text).replace(/<!--[\s\S]*?-->/g, ''))?.[0];
  const num = (name) => /^\s*(\d*\.?\d+)\s*(px)?\s*$/i.exec((tag && attrOf(tag, name)) || '')?.[1];
  const w = Math.round(Number(num('width'))),
    h = Math.round(Number(num('height')));
  return w > 0 && h > 0 ? { w, h } : null;
}

export async function speedFixes(dist, settings = {}) {
  const report = { enabled: settings.speedFixes !== false, sized: 0, heroes: 0, lazy: 0, iframes: 0, preloads: 0 };
  if (!report.enabled) return report;
  const pages = walk(dist).filter((f) => f.endsWith('.html'));
  const dims = new Map();
  const dimsOf = async (page, src) => {
    if (!src || isRemote(src)) return null;
    let rel;
    try {
      rel = path.posix.normalize(path.posix.join(path.posix.dirname(page), decodeURIComponent(src.split(/[?#]/)[0])));
    } catch {
      return null;
    }
    const svg = /\.svg$/i.test(rel);
    if (!svg && !RASTER.test(rel)) return null;
    if (dims.has(rel)) return dims.get(rel);
    let d = null;
    try {
      if (svg) {
        d = svgSize(fs.readFileSync(path.join(dist, rel), 'utf8'));
        dims.set(rel, d);
        return d;
      }
      const m = await sharp(path.join(dist, rel), { failOn: 'none' }).metadata();
      const turned = m.orientation && m.orientation >= 5;
      if (m.width && m.height) d = turned ? { w: m.height, h: m.width } : { w: m.width, h: m.height };
    } catch {
      d = null;
    }
    dims.set(rel, d);
    return d;
  };

  for (const page of pages) {
    let h = fs.readFileSync(path.join(dist, page), 'utf8');
    const main = h.search(/<main\b/i);
    // "Near the top": up to the start of the second section of the main content (the whole of it when there is only one)
    const sections =
      main < 0 ? [] : [...h.matchAll(/<(?:div|section)\b[^>]*\bclass="[^"]*\buk-section\b[^"]*"[^>]*>/gi)].filter((x) => x.index > main);
    let fold = h.length;
    if (main >= 0) {
      const endMain = h.indexOf('</main>', main);
      fold = sections[1] ? sections[1].index : sections.length ? (endMain >= 0 ? endMain : h.length) : main + 4000;
    }
    let heroDone = false;
    let out = '';
    let last = 0;
    const re = /<(img|iframe)\b[^>]*>/gi;
    let m;
    while ((m = re.exec(h))) {
      let tag = m[0];
      const at = m.index;
      const inHeader = main < 0 || at < main;
      if (m[1].toLowerCase() === 'iframe') {
        if (!attrOf(tag, 'loading') && at > fold) {
          tag = setAttr(tag, 'loading', 'lazy');
          report.iframes++;
        }
      } else {
        const src = attrOf(tag, 'src');
        // 1. size attributes
        const w = attrOf(tag, 'width'),
          ht = attrOf(tag, 'height');
        if (src && (!w || !ht) && !(ht && !w)) {
          const d = await dimsOf(page, src);
          if (d) {
            if (!w && !ht) {
              tag = setAttr(setAttr(tag, 'width', d.w), 'height', d.h);
              report.sized++;
            } else if (w && !ht && /^\d+$/.test(w)) {
              tag = setAttr(tag, 'height', Math.max(1, Math.round((+w * d.h) / d.w)));
              report.sized++;
            }
          }
        }
        // 2. loading and priority
        if (src && !isRemote(src)) {
          if (inHeader) {
            if (attrOf(tag, 'loading') === 'lazy') tag = setAttr(tag, 'loading', null);
          } else if (!heroDone && at < fold && !/\buk-icon\b/.test(tag)) {
            heroDone = true;
            if (attrOf(tag, 'loading') === 'lazy') tag = setAttr(tag, 'loading', null);
            if (!attrOf(tag, 'fetchpriority')) tag = setAttr(tag, 'fetchpriority', 'high');
            report.heroes++;
          } else if (at > fold || heroDone) {
            if (!attrOf(tag, 'loading')) {
              tag = setAttr(tag, 'loading', 'lazy');
              report.lazy++;
            }
            if (!attrOf(tag, 'decoding')) tag = setAttr(tag, 'decoding', 'async');
          }
        }
      }
      out += h.slice(last, at) + tag;
      last = at + m[0].length;
    }
    h = out + h.slice(last);

    // A hero picture set as the background of the first section: preload it
    if (main >= 0) {
      const first = [...h.matchAll(/<(?:div|section)\b[^>]*\bclass="[^"]*\buk-section\b[^"]*"[^>]*>/gi)].find((x) => x.index > main);
      const bg = first && /background-image:\s*url\(\s*["']?([^"')]+)["']?\s*\)/i.exec(first[0]);
      if (bg && !isRemote(bg[1]) && !h.includes(`rel="preload" as="image" href="${bg[1]}"`)) {
        h = h.replace(/<\/head>/i, `<link rel="preload" as="image" href="${bg[1]}" fetchpriority="high">\n</head>`);
        report.preloads++;
      }
    }
    fs.writeFileSync(path.join(dist, page), h);
  }
  report.fallbacks = await fontFallbacks(dist, settings.fonts);
  return report;
}
