// Makes the site's own font files usable when text is drawn into a picture (share cards).
// Two things get in the way: on a Mac the drawing library uses the system's font list and ignores a font file it is
// handed, and it cannot read .woff2 files. So we switch it to fontconfig, and unpack .woff2 to a plain .ttf first.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WORK = path.join(os.tmpdir(), 'kumi-fonts');

// Must run before the first text is drawn, so it happens on import.
if (process.platform === 'darwin' && !process.env.FONTCONFIG_FILE) {
  const conf = path.join(WORK, 'fonts.conf');
  const xml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const dirs = ['/System/Library/Fonts', '/Library/Fonts', path.join(os.homedir(), 'Library/Fonts')];
  const alias = (from, to) => `<alias><family>${from}</family><prefer><family>${to}</family></prefer></alias>`;
  try {
    fs.mkdirSync(WORK, { recursive: true });
    fs.writeFileSync(
      conf,
      `<?xml version="1.0"?><fontconfig>${dirs.map((d) => `<dir>${xml(d)}</dir>`).join('')}<cachedir>${xml(path.join(WORK, 'cache'))}</cachedir>` +
        `${alias('sans', 'Helvetica')}${alias('sans-serif', 'Helvetica')}${alias('serif', 'Times')}</fontconfig>`,
    );
    process.env.FONTCONFIG_FILE = conf;
    process.env.PANGOCAIRO_BACKEND = 'fontconfig';
  } catch {
    /* no temporary folder: cards are drawn with a system font, as before */
  }
}

// A font file the drawing library can read: the file itself, or an unpacked copy of a .woff2.
export async function readableFont(file) {
  if (!/\.woff2$/i.test(file)) return file;
  const packed = fs.readFileSync(file);
  const out = path.join(WORK, `${crypto.createHash('sha1').update(packed).digest('hex')}.ttf`);
  if (!fs.existsSync(out)) {
    const { default: woff2 } = await import('wawoff2');
    const ttf = await woff2.decompress(packed);
    fs.mkdirSync(WORK, { recursive: true });
    fs.writeFileSync(out, Buffer.from(ttf));
  }
  return out;
}
