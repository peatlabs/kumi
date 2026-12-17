// Images in a finished build (runs on the staged files, never on your source):
//   • every picture in media/ is re-encoded at the site's quality (WebP if switched on, else the same format)
//   • sized to the size it is shown at (the Image element's Width, or "Resize to"), never enlarged
//   • "Retina" adds a 2× copy (srcset) when the original is big enough
//   • an Image element's crop is applied here, so the original file is never touched
//   • pictures nothing refers to are left out
// Results are cached by file contents + settings in <site>/.kumi/img-cache, so only new or changed pictures take time.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const RASTER = /\.(jpe?g|png|webp)$/i;
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex');

function imgSettings(s = {}) {
  return {
    compress: s.imgCompress !== false,
    quality: clamp(Math.round(+s.imgQuality || 80), 30, 100),
    webp: s.imgWebp !== false,
    retina: s.imgRetina !== false,
    maxWidth: clamp(Math.round(+s.imgMaxWidth || 2000), 400, 8000),
    prune: s.pruneMedia !== false,
  };
}

// "x,y,w,h,nw,nh" (pixels of the original, and its size when the crop was made) ↔ object
export const parseCrop = (s) => {
  const a = String(s || '')
    .split(',')
    .map(Number);
  return a.length === 6 && a.every(Number.isFinite) && a[2] > 0 && a[3] > 0 && a[4] > 0 && a[5] > 0
    ? { x: a[0], y: a[1], w: a[2], h: a[3], nw: a[4], nh: a[5] }
    : null;
};
const cropAttr = (c) =>
  c && c.w > 0 && c.h > 0 && c.nw > 0 && c.nh > 0 ? [c.x, c.y, c.w, c.h, c.nw, c.nh].map((n) => Math.round(n)).join(',') : '';

const outExt = (srcExt, o) => (o.webp ? '.webp' : /^\.jpe?g$/i.test(srcExt) ? '.jpg' : srcExt.toLowerCase());

// Encode one picture. Returns { buf, ext, w, h }. `width` is the wanted pixel width (never enlarged); `crop` is applied first.
async function encode(file, { width = 0, crop = null }, o) {
  const src = fs.readFileSync(file);
  const ext = path.extname(file);
  const meta = await sharp(src, { failOn: 'none' }).metadata();
  const turned = (meta.orientation || 1) > 4;
  const ow = turned ? meta.height : meta.width,
    oh = turned ? meta.width : meta.height; // the size as people see it (EXIF orientation applied)
  let img = sharp(src, { failOn: 'none' }).rotate();
  let cw = ow,
    ch;
  if (crop) {
    const sx = ow / crop.nw,
      sy = oh / crop.nh;
    const left = clamp(Math.round(crop.x * sx), 0, ow - 1),
      top = clamp(Math.round(crop.y * sy), 0, oh - 1);
    cw = clamp(Math.round(crop.w * sx), 1, ow - left);
    ch = clamp(Math.round(crop.h * sy), 1, oh - top);
    img = img.extract({ left, top, width: cw, height: ch });
  }
  let tw = cw;
  if (width && width < cw) {
    tw = Math.round(width);
    img = img.resize({ width: tw, withoutEnlargement: true });
  }
  const oext = outExt(ext, o);
  if (oext === '.webp') img = img.webp({ quality: o.quality, effort: 5, smartSubsample: true, alphaQuality: 100 });
  else if (oext === '.jpg') img = img.jpeg({ quality: o.quality, mozjpeg: true });
  else img = img.png({ compressionLevel: 9, effort: 7 });
  const { data, info } = await img.toBuffer({ resolveWithObject: true });
  // nothing gained: keep the original bytes when we did not resize, crop or change format
  if (!crop && tw === ow && oext === ext.toLowerCase() && data.length >= src.length)
    return { buf: src, ext: ext.toLowerCase(), w: ow, h: oh, kept: true, orig: { w: ow, h: oh, bytes: src.length } };
  return { buf: data, ext: oext, w: info.width, h: info.height, orig: { w: ow, h: oh, bytes: src.length } };
}

// A cached encode: same file contents + settings = the same result without doing the work again.
async function cached(siteDir, file, job, o) {
  const key = sha(`${sha(fs.readFileSync(file))}|${job.width || 0}|${job.crop ? cropAttr(job.crop) : ''}|${o.quality}|${o.webp}|v2`);
  const dir = siteDir ? path.join(siteDir, '.kumi', 'img-cache') : null;
  const ext = outExt(path.extname(file), o);
  const hit = dir && path.join(dir, `${key}${ext}`);
  const meta = dir && path.join(dir, `${key}.json`);
  if (hit && fs.existsSync(hit) && fs.existsSync(meta)) {
    try {
      const m = JSON.parse(fs.readFileSync(meta, 'utf8'));
      const now = new Date();
      fs.utimesSync(hit, now, now);
      fs.utimesSync(meta, now, now); // used again: keep it out of the clean-up below
      return { buf: fs.readFileSync(hit), ...m };
    } catch {
      /* fall through and redo it */
    }
  }
  const r = await encode(file, job, o);
  if (dir) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const e = r.ext;
      fs.writeFileSync(path.join(dir, `${key}${e}`), r.buf);
      fs.writeFileSync(meta, JSON.stringify({ ext: e, w: r.w, h: r.h, kept: !!r.kept, orig: r.orig }));
    } catch {
      /* the cache is a bonus */
    }
  }
  return r;
}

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
const stripKm = (html) => html.replace(/\sdata-km-[a-z]+=("[^"]*"|'[^']*')/gi, '');
const isRemote = (u) => /^(https?:|data:|\/\/)/i.test(u);

// Cached pictures nothing has used for 30 days are removed, so the cache can't grow forever.
function pruneCache(siteDir) {
  const dir = siteDir && path.join(siteDir, '.kumi', 'img-cache');
  try {
    for (const f of fs.readdirSync(dir)) {
      const full = path.join(dir, f);
      if (Date.now() - fs.statSync(full).mtimeMs > 30 * 86400e3) fs.rmSync(full, { force: true });
    }
  } catch {
    /* no cache yet */
  }
}

export async function processImages(dist, siteDir, settings, warnings = []) {
  pruneCache(siteDir);
  const o = imgSettings(settings);
  const report = { enabled: o.compress, images: [], before: 0, after: 0, pruned: [] };
  const files = walk(dist);
  const pages = files.filter((f) => f.endsWith('.html'));
  const html = Object.fromEntries(pages.map((f) => [f, fs.readFileSync(path.join(dist, f), 'utf8')]));
  const resolveUrl = (from, u) => path.posix.normalize(path.posix.join(path.posix.dirname(from), u.split('?')[0].split('#')[0]));
  const relTo = (from, to) => path.posix.relative(path.posix.dirname(from), to);
  const done = new Map(); // key → { dest, r }

  async function make(srcRel, job) {
    const abs = path.join(dist, srcRel);
    const ext = path.extname(srcRel);
    const key = `${srcRel}|${job.width || 0}|${job.crop ? cropAttr(job.crop) : ''}`;
    if (done.has(key)) return done.get(key);
    let r;
    try {
      r = await cached(siteDir, abs, job, o);
    } catch (e) {
      warnings.push(`Couldn't optimise ${srcRel}: ${e.message.split('\n')[0]}`);
      r = null;
    }
    if (!r) {
      done.set(key, null);
      return null;
    }
    const dir = path.posix.dirname(srcRel),
      base = path.posix.basename(srcRel, ext);
    const suffix = `${job.crop ? `-c${sha(cropAttr(job.crop)).slice(0, 6)}` : ''}${(job.width && r.w < (r.orig?.w || Infinity)) || (job.crop && job.width) ? `-${r.w}w` : ''}`;
    const dest = `${dir}/${base}${suffix}${r.ext}`;
    fs.writeFileSync(path.join(dist, dest), r.buf);
    const out = { dest, r };
    done.set(key, out);
    return out;
  }
  const tally = (srcRel, bytes) => {
    const f = report.images.find((x) => x.src === srcRel);
    if (!f) {
      const before = fs.statSync(path.join(dist, srcRel)).size;
      report.images.push({ src: srcRel, before, after: bytes });
    } else f.after = Math.min(f.after, bytes);
  };

  if (o.compress) {
    for (const page of pages) {
      html[page] = await replaceAsync(html[page], /<img\b[^>]*>/gi, async (tag) => {
        const src = attrOf(tag, 'src');
        if (!src || isRemote(src) || attrOf(tag, 'srcset')) return tag;
        const rel = resolveUrl(page, src);
        if (!/^media\//.test(rel) || !RASTER.test(rel) || !fs.existsSync(path.join(dist, rel))) return tag;
        if (attrOf(tag, 'data-km-opt') === '0') return tag;
        const crop = parseCrop(attrOf(tag, 'data-km-crop'));
        const want = Math.round(+attrOf(tag, 'data-km-w') || +attrOf(tag, 'width') || 0);
        const one = await make(rel, { width: Math.min(want || o.maxWidth, o.maxWidth), crop });
        if (!one) return tag;
        tally(rel, one.r.buf.length);
        let t = setAttr(tag, 'src', relTo(page, one.dest));
        // No Width or Height set: tell the browser the shape of the file we ship, so the page doesn't jump while it loads
        // and nothing is trimmed. (Setting only one of them is left alone.)
        if (!attrOf(tag, 'width') && !attrOf(tag, 'height') && one.r.w && one.r.h) {
          t = setAttr(t, 'width', one.r.w);
          t = setAttr(t, 'height', one.r.h);
        }
        // Retina: a second file at twice the width, only when the original has that many pixels
        const full = crop ? crop.w * (one.r.orig.w / crop.nw) : one.r.orig.w;
        if (o.retina && want && want * 2 <= full && want * 2 <= o.maxWidth * 2) {
          const two = await make(rel, { width: want * 2, crop });
          if (two && two.dest !== one.dest) {
            tally(rel, one.r.buf.length + two.r.buf.length);
            t = setAttr(t, 'srcset', `${relTo(page, one.dest)} 1x, ${relTo(page, two.dest)} 2x`);
          }
        }
        return t;
      });
    }
    // pictures set as a background (inline styles, <style> blocks) and in the CSS files
    const urlRe = /url\(\s*(["']?)([^"')]+)\1\s*\)/gi;
    const bgFix = async (text, from) =>
      replaceAsync(text, urlRe, async (m, q, u) => {
        if (isRemote(u)) return m;
        const rel = resolveUrl(from, u);
        if (!/^media\//.test(rel) || !RASTER.test(rel) || !fs.existsSync(path.join(dist, rel))) return m;
        const one = await make(rel, { width: o.maxWidth, crop: null });
        if (!one) return m;
        tally(rel, one.r.buf.length);
        return `url(${q}${relTo(from, one.dest)}${q})`;
      });
    for (const page of pages) html[page] = await bgFix(html[page], page);
    for (const f of files.filter((x) => x.endsWith('.css'))) {
      const t = fs.readFileSync(path.join(dist, f), 'utf8');
      const n = await bgFix(t, f);
      if (n !== t) fs.writeFileSync(path.join(dist, f), n);
    }
  }
  for (const page of pages) fs.writeFileSync(path.join(dist, page), stripKm(html[page]));
  report.before = report.images.reduce((s, x) => s + x.before, 0);
  report.after = report.images.reduce((s, x) => s + x.after, 0);
  if (o.prune) report.pruned = pruneMedia(dist);
  if (o.compress && report.images.length) {
    const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
    report.note = `Images: ${report.images.length} optimised, ${mb(report.before)} → ${mb(report.after)}.`;
  }
  return report;
}

// Leave out anything in media/ that no page, style or script refers to (checked by file name, so it errs on the side of keeping).
export function pruneMedia(dist) {
  const root = path.join(dist, 'media');
  if (!fs.existsSync(root)) return [];
  const text = walk(dist)
    .filter((f) => (/\.(html|css|js|xml|txt|json|webmanifest|svg)$/i.test(f) && !f.startsWith('media/')) || /^media\/.*\.svg$/i.test(f))
    .map((f) => fs.readFileSync(path.join(dist, f), 'utf8'))
    .join('\n');
  const gone = [];
  for (const f of walk(root)) {
    const rel = `media/${f}`;
    if (text.includes(rel)) continue;
    fs.rmSync(path.join(dist, rel), { force: true });
    gone.push(rel);
  }
  return gone;
}

async function replaceAsync(str, re, fn) {
  const jobs = [];
  str.replace(re, (...a) => {
    jobs.push(fn(...a));
    return '';
  });
  const out = await Promise.all(jobs);
  let i = 0;
  return str.replace(re, () => out[i++]);
}

// What one picture would become with the given settings (for the estimate in the editor).
export async function estimateOne(siteDir, rel, { width = 0, crop = null, settings = {} } = {}) {
  const o = imgSettings(settings);
  const abs = path.join(siteDir, rel);
  if (!/^media\//.test(rel) || !RASTER.test(rel) || !fs.existsSync(abs))
    return { ok: false, note: 'Not a picture the build can optimise.' };
  const orig = fs.statSync(abs).size;
  const meta = await sharp(abs, { failOn: 'none' }).metadata();
  if (!o.compress) return { ok: true, off: true, orig, origW: meta.width, origH: meta.height };
  const one = await encode(abs, { width: Math.min(width || o.maxWidth, o.maxWidth), crop }, o);
  const full = crop ? crop.w * (one.orig.w / crop.nw) : one.orig.w;
  let two = null;
  if (o.retina && width && width * 2 <= full && width * 2 <= o.maxWidth * 2) two = await encode(abs, { width: width * 2, crop }, o);
  return {
    ok: true,
    orig,
    origW: one.orig.w,
    origH: one.orig.h,
    w: one.w,
    h: one.h,
    bytes: one.buf.length,
    ext: one.ext,
    retinaBytes: two ? two.buf.length : null,
    retinaW: two ? two.w : null,
    kept: !!one.kept,
  };
}
