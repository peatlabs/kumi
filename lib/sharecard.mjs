// Generated share cards: a 1200 × 630 picture for each page that has no share image of its own, made at build time
// from the site's logo, title, tagline, colors and heading font. The build writes them to share/<page>.png and
// lib/seo.mjs points og:image at them. A page's own image, or the site-wide one, is always used first (see generatedCard in seo.mjs).
import { insideFile } from './paths.mjs';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { readableFont } from './cardfonts.mjs';
import { isDark } from './fields.mjs';
import { generatedCard, siteBase } from './seo.mjs';
import { CARD_LAYOUTS } from '../editor/sharecard-info.js';

export { CARD_LAYOUTS };
export const CARD_W = 1200;
export const CARD_H = 630;

const hex6 = (v) => {
  v = String(v || '').trim();
  if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map((c) => c + c).join('');
  return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '';
};
const themeVar = (s, name, seen = 0) => {
  const v = String(s.theme?.[name] ?? '').trim();
  return v.startsWith('@') && seen < 4 ? themeVar(s, v, seen + 1) : v;
};

// The card's colors. Background: the setting, else the theme's primary color. Text: the setting, else black or white, whichever reads best.
export function cardColors(s) {
  const bg = hex6(s.shareCardBg) || hex6(themeVar(s, '@global-primary-background')) || '#1e87f0';
  const fg = hex6(s.shareCardFg) || (isDark(bg) ? '#ffffff' : '#111111');
  return { bg, fg };
}

// What the card says for a page. The home page says the site name and tagline; other pages say their own title and the site name.
export function cardWords(site, page) {
  const s = site.settings;
  const name = String(s.title || '').trim();
  const tagline = String(s.shareCardTagline ?? s.variables?.tagline ?? '').trim();
  if (page.slug === 'index') return { title: name || 'Home', sub: tagline, brand: name };
  return { title: String(page.shareTitle || page.title || name).trim(), sub: name, brand: name };
}

// The font for card text: the site's heading font when its file is in the site's fonts folder, else a system font.
function headingFont(siteDir, s) {
  const stack = (themeVar(s, '@base-heading-font-family') || themeVar(s, '@global-font-family'))
    .split(',')
    .map((x) => x.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);
  const family = (stack[0] || '').toLowerCase();
  const w = String(themeVar(s, '@base-heading-font-weight') || '400').toLowerCase();
  const want = w === 'bold' ? 700 : w === 'normal' ? 400 : parseInt(w, 10) || 400;
  const mine = (s.fonts || []).filter((f) => f.file && String(f.family || '').toLowerCase() === family && f.style !== 'italic');
  mine.sort((a, b) => Math.abs((+a.weight || 400) - want) - Math.abs((+b.weight || 400) - want));
  const file = mine[0] && path.join(siteDir, 'fonts', path.basename(mine[0].file));
  if (file && fs.existsSync(file)) return { name: mine[0].family, file, bold: false, weight: want, label: mine[0].family };
  // no file: the first of the theme's fonts this computer has (Georgia, Helvetica ...), then a plain sans-serif
  const generic = new Set(['serif', 'sans-serif', 'monospace', 'system-ui', 'ui-sans-serif', 'ui-serif']);
  const names = [
    ...stack.filter((x) => !generic.has(x.toLowerCase()) && !x.startsWith('-')),
    'Helvetica Neue',
    'Arial',
    'Liberation Sans',
    'DejaVu Sans',
    'sans',
  ];
  return { name: names.join(', '), file: '', bold: want >= 600, label: '' };
}

const xml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function drawText(str, font, { size, color, width, align = 'left', alpha = 100 }) {
  const wt = font.weight ? ` weight="${font.weight}"` : font.bold ? ' weight="bold"' : '';
  const markup = `<span foreground="${color}" alpha="${alpha}%" size="${Math.round(size * 1024)}"${wt}>${xml(str)}</span>`;
  const buf = await sharp({
    text: {
      text: markup,
      font: font.name,
      fontfile: font.file || undefined,
      width,
      rgba: true,
      wrap: 'word',
      align,
      dpi: 72,
      spacing: Math.round(size * 0.08),
    },
  })
    .png()
    .toBuffer();
  const m = await sharp(buf).metadata();
  return { input: buf, w: m.width, h: m.height };
}

// the biggest title size that fits the box: shrink until it fits
async function fitTitle(str, font, color, width, maxH, sizes, align = 'left') {
  let last;
  for (const size of sizes) {
    last = await drawText(str, font, { size, color, width, align });
    if (last.h <= maxH) return last;
  }
  return last;
}

async function logoImage(siteDir, s, h) {
  if (!s.logo || s.shareCardLogo === 'none') return null;
  const f = insideFile(siteDir, String(s.logo).replace(/^\.?\/+/, ''));
  if (!f) return null;
  try {
    const raw = await sharp(f, { density: 300, failOn: 'none' }).resize({ height: h, width: 420, fit: 'inside' }).png().toBuffer();
    const m = await sharp(raw).metadata();
    if (s.shareCardLogo !== 'badge') return { input: raw, w: m.width, h: m.height };
    const pad = Math.round(h * 0.25);
    const w = m.width + pad * 2,
      hh = m.height + pad * 2;
    const base = await sharp({ create: { width: w, height: hh, channels: 4, background: '#ffffff' } })
      .composite([{ input: raw, left: pad, top: pad }])
      .png()
      .toBuffer();
    const mask = Buffer.from(`<svg width="${w}" height="${hh}"><rect width="${w}" height="${hh}" rx="${Math.round(pad * 0.9)}"/></svg>`);
    const out = await sharp(base)
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
    return { input: out, w, h: hh };
  } catch {
    return null;
  }
}

const SIZES = [84, 74, 64, 56, 48, 42];

// One card as a PNG buffer. `layout` overrides the site's choice (used by the previews).
export async function renderCard(siteDir, site, page, { layout } = {}) {
  const s = site.settings;
  const { bg, fg } = cardColors(s);
  const font = headingFont(siteDir, s);
  if (font.file) font.file = await readableFont(font.file);
  const words = cardWords(site, page);
  const logoOn = !!s.logo && s.shareCardLogo !== 'none';
  if (logoOn && page.slug !== 'index') words.sub = ''; // the logo already says the site's name
  const lay = CARD_LAYOUTS.some(([id]) => id === (layout || s.shareCardLayout)) ? layout || s.shareCardLayout : 'left';
  const M = 90; // side margin, so the text stays inside what every platform shows
  const parts = [];
  const put = (x, y, p) => parts.push({ input: p.input, left: Math.max(0, Math.round(x)), top: Math.max(0, Math.round(y)) });
  const title = words.title.length > 90 ? words.title.slice(0, 87).trimEnd() + '…' : words.title;

  if (lay === 'band') {
    const bandH = 140;
    const band = Buffer.from(
      `<svg width="${CARD_W}" height="${bandH}"><rect width="${CARD_W}" height="${bandH}" fill="${isDark(bg) ? '#ffffff' : '#000000'}" fill-opacity="${isDark(bg) ? 0.14 : 0.12}"/></svg>`,
    );
    parts.push({ input: band, left: 0, top: CARD_H - bandH });
    const t = await fitTitle(title, font, fg, CARD_W - 2 * M, CARD_H - bandH - 130, SIZES);
    put(M, (CARD_H - bandH - t.h) / 2, t);
    const logo = await logoImage(siteDir, s, 64);
    let x = M;
    if (logo) {
      put(x, CARD_H - bandH + (bandH - logo.h) / 2, logo);
      x += logo.w + 24;
    }
    if (!logo) {
      const brand = await drawText(words.brand || words.sub, font, { size: 36, color: fg, width: CARD_W - x - M });
      put(x, CARD_H - bandH + (bandH - brand.h) / 2, brand);
    }
  } else if (lay === 'center') {
    const logo = await logoImage(siteDir, s, 96);
    const sizes = SIZES.map((n) => n - 8);
    const t = await fitTitle(title, font, fg, CARD_W - 2 * M - 60, 250, sizes, 'center');
    const sub = words.sub
      ? await drawText(words.sub, font, { size: 34, color: fg, width: CARD_W - 2 * M - 120, align: 'center', alpha: 85 })
      : null;
    const gap = 36;
    let y = (CARD_H - ((logo ? logo.h + gap : 0) + t.h + (sub ? sub.h + 24 : 0))) / 2;
    if (logo) {
      put((CARD_W - logo.w) / 2, y, logo);
      y += logo.h + gap;
    }
    put((CARD_W - t.w) / 2, y, t);
    y += t.h + 24;
    if (sub) put((CARD_W - sub.w) / 2, y, sub);
  } else {
    // left: logo at the top, then the title, accent line and tagline stacked at the bottom
    const logo = await logoImage(siteDir, s, 80);
    if (logo) put(M, 80, logo);
    const sub = words.sub ? await drawText(words.sub, font, { size: 34, color: fg, width: CARD_W - 2 * M, alpha: 85 }) : null;
    const bottom = CARD_H - 80;
    const t = await fitTitle(title, font, fg, CARD_W - 2 * M, 300, SIZES);
    let y = bottom - (sub ? sub.h + 22 : 0) - t.h;
    put(M, y, t);
    if (sub) put(M, y + t.h + 22, sub);
    parts.push({
      input: Buffer.from(`<svg width="110" height="10"><rect width="110" height="10" rx="5" fill="${fg}"/></svg>`),
      left: M,
      top: Math.round(y - 44),
    });
  }
  return sharp({ create: { width: CARD_W, height: CARD_H, channels: 4, background: bg } })
    .composite(parts)
    .png({ compressionLevel: 9, palette: true })
    .toBuffer();
}

// The build: one card for each page that needs one.
export async function generateShareCards(siteDir, site, dist, warnings) {
  const s = site.settings;
  if (!s.shareCardOn || s.localRun) return 0;
  if (!siteBase(s)) {
    warnings.push('share cards need the site address (Site settings → Pages and addresses), so no cards were made.');
    return 0;
  }
  let n = 0;
  fs.mkdirSync(path.join(dist, 'share'), { recursive: true });
  for (const page of site.pages) {
    const file = generatedCard(site, page);
    if (!file) continue;
    try {
      fs.writeFileSync(path.join(dist, file), await renderCard(siteDir, site, page));
      n++;
    } catch (e) {
      warnings.push(`${page.slug}: the share card could not be made (${e.message}).`);
    }
  }
  return n;
}
