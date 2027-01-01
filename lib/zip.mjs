// Zip files in plain Node, so export, import and the Claude connector work the same on macOS, Windows and Linux (no zip/unzip commands).
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';
import yazl from 'yazl';

const open = (file) =>
  new Promise((ok, bad) => yauzl.open(file, { lazyEntries: true, autoClose: false, decodeStrings: true }, (e, z) => (e ? bad(e) : ok(z))));
const kindOf = (entry) => {
  const mode = (entry.externalFileAttributes >>> 16) & 0o170000; // the unix file type, when the zip was made on a unix system
  return mode === 0o120000
    ? 'link'
    : mode && mode !== 0o100000 && mode !== 0o040000
      ? 'other'
      : /\/$/.test(entry.fileName)
        ? 'dir'
        : 'file';
};

// Visit every entry in turn: each(entry, openStream) where openStream() gives a readable stream of the entry's bytes.
async function walk(file, each) {
  const zip = await open(file);
  try {
    await new Promise((ok, bad) => {
      zip.on('error', bad);
      zip.on('end', ok);
      zip.on('entry', async (entry) => {
        try {
          await each(entry, () => new Promise((res, rej) => zip.openReadStream(entry, (e, s) => (e ? rej(e) : res(s)))));
          zip.readEntry();
        } catch (e) {
          bad(e);
        }
      });
      zip.readEntry();
    });
  } finally {
    zip.close();
  }
}

// What is inside, without unpacking: [{ name, size, kind: 'file' | 'dir' | 'link' | 'other' }]
export async function listZip(file) {
  const out = [];
  await walk(file, (e) => out.push({ name: e.fileName, size: e.uncompressedSize, kind: kindOf(e) }));
  return out;
}

export async function readZipText(file, name, max = 65536) {
  let text = null;
  await walk(file, async (e, stream) => {
    if (e.fileName !== name || e.uncompressedSize > max) return;
    const chunks = [];
    for await (const c of await stream()) chunks.push(c);
    text = Buffer.concat(chunks).toString('utf8');
  });
  return text;
}

// Unpack into dest. skip(name) leaves an entry out. Existing files are never overwritten. Names that climb out of dest are refused.
export async function extractZip(file, dest, { skip = () => false } = {}) {
  const root = path.resolve(dest);
  await walk(file, async (e, stream) => {
    // git settings can run programs when Kumi publishes, so a zip never brings any with it
    if (skip(e.fileName) || e.fileName.split(/[/\\]/).some((x) => /^(\.git|git~1)[. ]*(:|$)/i.test(x))) return;
    const target = path.resolve(root, e.fileName);
    if (target !== root && !target.startsWith(root + path.sep)) throw new Error(`"${e.fileName}" would leave the folder`);
    const kind = kindOf(e);
    if (kind === 'dir') return fs.mkdirSync(target, { recursive: true });
    if (kind !== 'file') throw new Error(`"${e.fileName}" is not a plain file`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (fs.existsSync(target)) return;
    await pipeline(await stream(), fs.createWriteStream(target, { flags: 'wx' }));
  });
}

// Write a zip of a folder. skip(relativePath, isDirectory) leaves things out. extra is [{ name, data }] added at the top;
// prefix puts everything inside one named folder (so unzipping gives a single tidy folder).
export async function zipFolder(file, folder, { skip = () => false, extra = [], prefix = '' } = {}) {
  const zip = new yazl.ZipFile();
  const add = (dir, base) => {
    for (const f of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      const rel = base ? `${base}/${f}` : f;
      const st = fs.lstatSync(p);
      if (st.isDirectory()) {
        if (!skip(rel, true)) add(p, rel);
      } else if (st.isFile() && !skip(rel, false)) zip.addFile(p, prefix ? `${prefix}/${rel}` : rel, { mode: st.mode });
      else if (st.isSymbolicLink() && !skip(rel, false))
        zip.addBuffer(Buffer.from(fs.readlinkSync(p)), prefix ? `${prefix}/${rel}` : rel, { mode: 0o120755 });
    }
  };
  add(folder, '');
  for (const x of extra) zip.addBuffer(Buffer.from(x.data), x.name);
  zip.end();
  await pipeline(zip.outputStream, fs.createWriteStream(file));
}
