// Page history and crash recovery. Everything lives in <site>/.kumi/ (never built, exported or published):
//   history/<key>/<time>__<by>.json   the document as it was just BEFORE a save replaced it (by = you | claude)
//   drafts/<key>.json                 unsaved edits, written now and then by the editor so a crash doesn't lose them
// A key names one document: page-<slug>, block-<id>, header or footer.
import fs from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from './atomic.mjs';

export const KEEP = 40; // versions kept per document
const KEY = /^(page-[\w-]+|block-[a-z0-9-]+(\.[a-z0-9-]+)?|(header|footer)(\.[a-z0-9-]+)?)$/;
const FILE = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z__(you|claude)\.json$/;
const dirOf = (site) => path.join(site, '.kumi');

export const keyFor = (kind, id, lang = '') => {
  let k = kind === 'header' || kind === 'footer' ? kind : `${kind}-${String(id).replace(/\//g, '__')}`; // a page in a folder has a "/" in its address
  if (lang && kind !== 'page') k += `.${String(lang).toLowerCase()}`; // the language versions of the header, footer and blocks keep their own history
  if (!KEY.test(k)) throw new Error('Unknown document.');
  return k;
};

// Keep git (if the site folder is a repository) from picking up history and drafts.
function ignoreInGit(site) {
  const f = path.join(dirOf(site), '.gitignore');
  if (!fs.existsSync(f)) fs.writeFileSync(f, 'history/\ndrafts/\ntrash/\nimg-cache/\n');
}

const stamp = (ms) => new Date(ms).toISOString().replace(/[:.]/g, '-');
const ts = (name) => name.slice(0, 24).replace(/^(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d)-(\d{3})Z$/, '$1:$2:$3.$4Z');

// Called right before a save overwrites `file`: keeps what is there now, unless it is identical to the newest kept version.
export function snapshot(site, key, file, by = 'you', next = null, current = null) {
  try {
    if (current === '' || (current == null && !fs.existsSync(file))) return; // nothing there to keep yet
    const cur = current != null ? Buffer.from(current) : fs.readFileSync(file); // `current`: what to keep when it isn't the whole file (one language of it)
    if (next != null && cur.equals(Buffer.from(next))) return; // saving what is already there
    const dir = path.join(dirOf(site), 'history', key);
    fs.mkdirSync(dir, { recursive: true });
    ignoreInGit(site);
    const names = fs
      .readdirSync(dir)
      .filter((f) => FILE.test(f))
      .sort();
    const last = names.at(-1);
    if (last && fs.readFileSync(path.join(dir, last)).equals(cur)) return;
    // two saves in the same millisecond still get their own names, in the order they happened
    const at = Math.max(Date.now(), last ? Date.parse(ts(last)) + 1 : 0);
    fs.writeFileSync(path.join(dir, `${stamp(at)}__${by === 'claude' ? 'claude' : 'you'}.json`), cur);
    for (const old of names.slice(0, Math.max(0, names.length + 1 - KEEP))) fs.rmSync(path.join(dir, old), { force: true });
  } catch {
    /* history is a convenience: never stop a save because of it */
  }
}

const count = (list) => (list || []).reduce((n, x) => n + 1 + count(x.children), 0);

export function list(site, key) {
  const dir = path.join(dirOf(site), 'history', key);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => FILE.test(f))
    .sort()
    .reverse()
    .map((f) => {
      let doc = {};
      try {
        doc = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      } catch {
        /* unreadable: still listed, restoring it will say so */
      }
      return {
        v: f,
        t: ts(f),
        by: f.endsWith('__claude.json') ? 'claude' : 'you',
        title: doc.title || doc.name || '',
        elements: count(doc.layout),
      };
    });
}

export function read(site, key, v) {
  if (!FILE.test(v || '')) throw new Error('Unknown version.');
  return JSON.parse(fs.readFileSync(path.join(dirOf(site), 'history', key, v), 'utf8'));
}

// When a page's address changes its history moves with it.
export function rename(site, from, to) {
  try {
    const a = path.join(dirOf(site), 'history', keyFor('page', from)),
      b = path.join(dirOf(site), 'history', keyFor('page', to));
    if (fs.existsSync(a) && !fs.existsSync(b)) fs.renameSync(a, b);
  } catch {
    /* nothing to move */
  }
}

const draftFile = (site, key) => path.join(dirOf(site), 'drafts', `${key}.json`);
export function saveDraft(site, key, doc) {
  fs.mkdirSync(path.join(dirOf(site), 'drafts'), { recursive: true });
  ignoreInGit(site);
  writeFileAtomic(draftFile(site, key), JSON.stringify({ t: new Date().toISOString(), doc }));
}
export function readDraft(site, key) {
  try {
    return JSON.parse(fs.readFileSync(draftFile(site, key), 'utf8'));
  } catch {
    return null;
  }
}
export const clearDraft = (site, key) => fs.rmSync(draftFile(site, key), { force: true });
