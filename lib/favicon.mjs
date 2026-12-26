// One square PNG in, a full favicon set out. Only used when Site settings → Favicon points to a .png file;
// any other file type (svg, ico) is linked as-is, as before.
import { insideFile } from './paths.mjs';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export const isPngFavicon = (s) => /\.png$/i.test(String(s?.favicon || '').trim());

// Tags for the generated set (paths relative to the page via `root`).
export const faviconTags = (root) =>
  [
    `<link rel="icon" href="${root}favicon.ico" sizes="48x48">`,
    `<link rel="icon" type="image/png" href="${root}favicon-32.png" sizes="32x32">`,
    `<link rel="icon" type="image/png" href="${root}favicon-192.png" sizes="192x192">`,
    `<link rel="apple-touch-icon" href="${root}apple-touch-icon.png">`,
  ].join('\n');

const hex = (v) => (/^#?[0-9a-f]{6}$/i.test(String(v || '').trim()) ? '#' + String(v).trim().replace('#', '') : '');

// PNG-in-ICO container (supported by every current browser).
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let off = head.length;
  images.forEach(({ size, buf }, i) => {
    const o = 6 + 16 * i;
    head[o] = size >= 256 ? 0 : size;
    head[o + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(buf.length, o + 8);
    head.writeUInt32LE(off, o + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.buf)]);
}

export async function generateFavicons(siteDir, settings, outDir, warnings) {
  if (!isPngFavicon(settings)) return false;
  const src = insideFile(
    siteDir,
    String(settings.favicon)
      .trim()
      .replace(/^\.?\/+/, ''),
  );
  if (!src) {
    warnings.push(`Favicon ${settings.favicon} not found`);
    return false;
  }
  const input = fs.readFileSync(src);
  const meta = await sharp(input).metadata();
  if (meta.width !== meta.height) warnings.push(`Favicon ${settings.favicon} is ${meta.width}×${meta.height}; use a square image`);
  else if (meta.width < 512) warnings.push(`Favicon ${settings.favicon} is ${meta.width}px; 512px or larger gives sharper icons`);

  const bg = hex(settings.faviconBg);
  const pad = Math.min(30, Math.max(0, parseInt(settings.faviconPad, 10) || 0)) / 100;

  const make = async (size, { round = !!bg, solid = false } = {}) => {
    const inner = Math.max(1, Math.round(size * (1 - 2 * pad)));
    const art = await sharp(input)
      .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const fill = bg || (solid ? '#ffffff' : null);
    let img = sharp({ create: { width: size, height: size, channels: 4, background: fill || { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([
      { input: art, gravity: 'centre' },
    ]);
    if (round && fill) {
      const r = Math.round(size * 0.22);
      const mask = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" fill="#fff"/></svg>`,
      );
      img = sharp(await img.png().toBuffer()).composite([{ input: mask, blend: 'dest-in' }]);
    }
    return solid ? img.flatten({ background: fill }).png().toBuffer() : img.png().toBuffer();
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'favicon-32.png'), await make(32));
  fs.writeFileSync(path.join(outDir, 'favicon-192.png'), await make(192));
  fs.writeFileSync(path.join(outDir, 'favicon-512.png'), await make(512));
  fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), await make(180, { round: false, solid: true })); // iOS wants a full-bleed opaque square
  fs.writeFileSync(
    path.join(outDir, 'favicon.ico'),
    ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, buf: await make(size) })))),
  );
  return true;
}
