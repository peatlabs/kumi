// Share a whole site as one file: a .kumisite is a zip of the site's source folder (pages, media, settings...) plus a small
// kumisite.json. It never carries the built output, git history, passwords or Kumi's add-ons (those are not stored in a site).
// Opening one is treated as untrusted input: paths are checked before anything is unpacked, and nothing outside the new folder is touched.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { ROOT } from './render.mjs';

const MAX_BYTES = 3 * 1024 ** 3; // unpacked size
const MAX_FILES = 50000;

const run = (cmd, args, opts = {}) =>
  new Promise((ok, bad) =>
    execFile(cmd, args, { maxBuffer: 64 * 1024 * 1024, ...opts }, (e, out, err) => {
      // unzip exits 1 for harmless warnings
      if (e && !(cmd === 'unzip' && e.code === 1)) return bad(new Error(String(err || e.message).trim() || e.message));
      ok(String(out));
    }),
  );

export const fileSlug = (s) =>
  String(s || 'site')
    .normalize('NFKD')
    .replace(/[^\w .-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(0, 60) || 'site';

const version = () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  } catch {
    return '';
  }
};

// Write <folder>/<name>-<date>.kumisite from a site's source folder. Returns { file, bytes }.
export async function exportSite({ name, source, output }, folder) {
  if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error("The site's source folder is missing.");
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new Error('Choose a folder to save it in.');
  // links could pull in files from elsewhere on this Mac, so a site with links is refused
  const skipDir = new Set(['.git', 'node_modules']);
  const outAbs = output ? path.resolve(output) : '';
  const scan = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      const st = fs.lstatSync(p);
      if (st.isSymbolicLink()) throw new Error(`“${path.relative(source, p)}” is a link (alias). Replace it with the real file first.`);
      if (st.isDirectory() && !skipDir.has(f) && path.resolve(p) !== outAbs) scan(p);
    }
  };
  scan(source);
  const file = path.join(folder, `${fileSlug(name)}-${new Date().toISOString().slice(0, 10)}.kumisite`);
  fs.rmSync(file, { force: true });
  const skip = ['*.DS_Store', '__MACOSX/*', '.git/*', '*/.git/*', 'node_modules/*', '*/node_modules/*', '*.kumisite', '.kumi/*'];
  const rel = output ? path.relative(source, output) : '';
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) skip.push(`${rel}/*`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kumisite-'));
  try {
    await run('zip', ['-r', '-q', '-X', file, '.', '-x', ...skip], { cwd: source });
    fs.writeFileSync(
      path.join(tmp, 'kumisite.json'),
      JSON.stringify({ kumisite: 1, name, kumi: version(), exported: new Date().toISOString() }, null, 2),
    );
    await run('zip', ['-q', '-j', file, path.join(tmp, 'kumisite.json')]);
  } catch (e) {
    fs.rmSync(file, { force: true });
    throw new Error(`Couldn't make the file: ${e.message}`, { cause: e });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { file, bytes: fs.statSync(file).size };
}

const badName = (n) =>
  !n || n.startsWith('/') || n.includes('\\') || n.includes('\0') || /^[a-zA-Z]:/.test(n) || n.split('/').some((seg) => seg === '..');

// Look inside a .kumisite without unpacking it. Throws for anything unsafe.
export async function inspect(file) {
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error("That file couldn't be found.");
  if (!/\.(kumisite|zip)$/i.test(file)) throw new Error('Choose a .kumisite file.');
  let names;
  try {
    names = (await run('unzip', ['-Z1', file])).split('\n').filter(Boolean);
  } catch {
    throw new Error("That isn't a valid .kumisite file (it can't be opened as a zip).");
  }
  if (!names.length) throw new Error('That file is empty.');
  if (names.length > MAX_FILES) throw new Error(`That file holds too many files (${names.length}).`);
  const bad = names.find(badName);
  if (bad) throw new Error(`That file isn't safe to open: it has the path "${bad.slice(0, 80)}".`);
  // only plain files and folders: no links, devices or other tricks
  const listing = (await run('unzip', ['-Z', file])).split('\n');
  if (listing.some((l) => /^[lbcps][-rwxsStT]{9}\s/.test(l))) throw new Error("That file isn't safe to open: it contains links.");
  const total = Number(/(\d+) bytes uncompressed/.exec(await run('unzip', ['-Z', '-t', file]))?.[1] || 0);
  if (total > MAX_BYTES) throw new Error(`That file unpacks to more than ${MAX_BYTES / 1024 ** 3} GB, which is more than Kumi will open.`);
  const looksRight = names.some((n) => n === 'settings.json' || n.startsWith('pages/'));
  if (!looksRight) throw new Error("That file doesn't look like a Kumi site (no pages or settings).");
  let manifest = {};
  if (names.includes('kumisite.json')) {
    try {
      const raw = await run('unzip', ['-p', file, 'kumisite.json']);
      if (raw.length < 65536) manifest = JSON.parse(raw);
    } catch {
      manifest = {};
    }
  }
  const pages = names.filter((n) => /^pages\/[^/]+\.json$/.test(n)).length;
  return {
    name: String(manifest.name || '').slice(0, 80) || path.basename(file).replace(/\.[^.]+$/, ''),
    kumi: String(manifest.kumi || '').slice(0, 20),
    exported: String(manifest.exported || '').slice(0, 40),
    files: names.filter((n) => !n.endsWith('/')).length,
    pages,
    bytes: total,
  };
}

// Unpack into <parent>/<name>/ (a folder that must not exist yet). Returns the folder.
export async function unpack(file, parent, name) {
  const info = await inspect(file);
  if (!parent || !fs.existsSync(parent) || !fs.statSync(parent).isDirectory()) throw new Error('Choose the folder to put the site in.');
  const dest = path.join(parent, fileSlug(name || info.name));
  if (fs.existsSync(dest))
    throw new Error(`There is already a folder called “${path.basename(dest)}” there. Choose another name or place.`);
  fs.mkdirSync(dest);
  try {
    await run('unzip', ['-q', '-n', file, '-d', dest, '-x', '__MACOSX/*', '*.DS_Store']);
    // belt and braces: nothing unpacked may be a link or leave the folder
    const real = fs.realpathSync(dest);
    const walk = (d) => {
      for (const f of fs.readdirSync(d)) {
        const p = path.join(d, f);
        const st = fs.lstatSync(p);
        if (st.isSymbolicLink() || (!st.isDirectory() && !st.isFile())) throw new Error('The file contained a link, so it was not opened.');
        if (!fs.realpathSync(p).startsWith(real + path.sep))
          throw new Error('The file tried to write outside its folder, so it was not opened.');
        if (st.isDirectory()) walk(p);
      }
    };
    walk(dest);
    fs.rmSync(path.join(dest, 'kumisite.json'), { force: true });
  } catch (e) {
    fs.rmSync(dest, { recursive: true, force: true });
    throw e;
  }
  return { folder: dest, info };
}
