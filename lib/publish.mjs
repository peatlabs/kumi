// Publishing: send a site's built output folder to where it lives online.
//   git   – commit and push the output folder (it must be a git repository)
//   sftp  – upload over SSH (changed files only)       ftp – upload over FTP/FTPS (changed files only)
//   netlify – upload the whole site as one deploy to Netlify (needs an access token)
//   s3    – upload to Amazon S3 or any S3-compatible bucket (Cloudflare R2, Backblaze B2, ...), changed files only
// Passwords are kept in the macOS Keychain, or on other systems encrypted by the operating system through Electron's safeStorage
// (Windows: tied to your Windows account). They are never saved as plain text.
import fs from 'node:fs';
import { writeFileAtomic } from './atomic.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { HOME } from './home.mjs';
import { reveal } from './reveal.mjs';
import { zipFolder } from './zip.mjs';
import * as netlify from './netlify.mjs';
import * as s3 from './s3.mjs';

// Never run programs named by files inside the output folder. safe.bareRepository stops git from taking loose HEAD / config
// files (which a shared site could carry) for a repository: only a real .git folder counts.
const NO_HOOKS = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'safe.bareRepository=explicit'];
const run = (cmd, args, opts = {}) =>
  new Promise((ok, fail) =>
    execFile(cmd, args, { maxBuffer: 20e6, ...opts }, (err, stdout, stderr) =>
      err ? fail(new Error((stderr || err.message).trim())) : ok(stdout),
    ),
  );

// Where passwords live
// One saved secret per kind of host, so switching a site between SFTP, S3 and Netlify never sends one service's secret to another.
// (The server login keeps the original name, so passwords saved by earlier versions still work.)
const kindOf = (method) => (['netlify', 's3', 'stats'].includes(method) ? `-${method}` : '');
const service = (id, method) => `kumi-${id}${kindOf(method)}`;
const MAC = process.platform === 'darwin';
// Electron's safeStorage, when this runs inside the desktop app (plain node gets only a path string from require('electron')).
const vault = () => {
  try {
    const e = createRequire(import.meta.url)('electron');
    return e?.safeStorage?.isEncryptionAvailable?.() ? e.safeStorage : null;
  } catch {
    return null;
  }
};
const VAULT_FILE = () => path.join(HOME, 'secrets.json');
const readVault = () => {
  try {
    return JSON.parse(fs.readFileSync(VAULT_FILE(), 'utf8')) || {};
  } catch {
    return {};
  }
};
const writeVault = (o) => {
  fs.mkdirSync(HOME, { recursive: true });
  writeFileAtomic(VAULT_FILE(), JSON.stringify(o, null, 2), { mode: 0o600 });
};

export async function setSecret(id, account, password, method) {
  bindSecret(id, method, null); // a newly typed password belongs to whichever server it is used with first
  if (!MAC) {
    const v = vault();
    if (!v)
      throw new Error('Saving passwords needs the Kumi desktop app. Run Kumi from the app, or set the KUMI_PASSWORD environment variable.');
    const all = readVault();
    all[service(id, method)] = { account: account || 'kumi', data: v.encryptString(String(password)).toString('base64') };
    return writeVault(all);
  }
  // The password goes in through stdin: on the command line any local process could read it with `ps`.
  if (/[\r\n]/.test(String(password))) throw new Error("A password can't contain a line break.");
  const q = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  await new Promise((ok, fail) => {
    const child = execFile('security', ['-i'], (err, _out, stderr) => (err ? fail(new Error((stderr || err.message).trim())) : ok()));
    child.stdin.end(`add-generic-password -U -a ${q(account || 'kumi')} -s ${q(service(id, method))} -w ${q(password)}\n`);
  });
}
async function getSecret(id, method) {
  if (process.env.KUMI_PASSWORD && method !== 'stats') return process.env.KUMI_PASSWORD;
  if (!MAC) {
    const v = vault();
    const entry = readVault()[service(id, method)];
    if (!v || !entry) return null;
    try {
      return v.decryptString(Buffer.from(entry.data, 'base64'));
    } catch {
      return null; // saved under another Windows account, or the key changed
    }
  }
  try {
    return (await run('security', ['find-generic-password', '-s', service(id, method), '-w'])).replace(/\n$/, '');
  } catch {
    return null;
  }
}
export const hasSecret = async (id, method) => (await getSecret(id, method)) != null;
// The statistics key is saved together with the GoatCounter code it was checked with, and is only used with that one
export const setStatsKey = (id, code, key) => setSecret(id, 'kumi', `${code}:${key}`, 'stats');
export async function getStatsKey(id, code) {
  const saved = await getSecret(id, 'stats');
  return code && saved?.startsWith(`${code}:`) ? saved.slice(code.length + 1) : null;
}
// method omitted: every secret saved for this site (when the site is removed)
export async function deleteSecret(id, method) {
  for (const m of method === undefined ? ['', 'netlify', 's3', 'stats'] : [method]) bindSecret(id, m, null);
  const names = method === undefined ? ['', 'netlify', 's3', 'stats'].map((m) => service(id, m)) : [service(id, method)];
  if (!MAC) {
    const all = readVault();
    let changed = false;
    for (const n of names)
      if (all[n]) {
        delete all[n];
        changed = true;
      }
    if (changed) writeVault(all);
    return;
  }
  for (const n of names) {
    try {
      await run('security', ['delete-generic-password', '-s', n]);
    } catch {
      /* nothing saved */
    }
  }
}

// A saved password is only ever sent to the server it was saved for. Changing the address, port or user name in a site's
// settings (or in a request to this app) must not send the old password somewhere new.
const TARGETS_FILE = () => path.join(HOME, 'secret-targets.json');
const readJsonFile = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    return {};
  }
};
const writeJsonFile = (file, data) => {
  fs.mkdirSync(HOME, { recursive: true });
  writeFileAtomic(file, JSON.stringify(data, null, 2), { mode: 0o600 });
};
function bindSecret(id, method, target) {
  const all = readJsonFile(TARGETS_FILE());
  const key = service(id, method);
  if (target == null) {
    if (!(key in all)) return;
    delete all[key];
  } else all[key] = target;
  writeJsonFile(TARGETS_FILE(), all);
}
const serverName = (p) =>
  String(p.host || '')
    .trim()
    .toLowerCase();
const portOf = (p) => +p.port || (p.method === 'sftp' ? 22 : 21);
const targetOf = (p) =>
  p.method === 's3'
    ? [serverName(p), String(p.username || '').trim()].join(' ')
    : [serverName(p), portOf(p), String(p.username || '').trim()].join(' ');
async function secretFor(id, p) {
  const secret = await getSecret(id, p.method);
  if (secret != null && !process.env.KUMI_PASSWORD) checkTarget(id, p);
  return secret;
}
export function checkTarget(id, p) {
  const saved = readJsonFile(TARGETS_FILE())[service(id, p.method)];
  if (saved === undefined)
    bindSecret(id, p.method, targetOf(p)); // saved by an earlier version: it belongs to this server from now on
  else if (saved !== targetOf(p))
    throw new Error(
      'The saved password belongs to a different server address, port or user name. Type the password again to use it with these settings.',
    );
}

// SFTP servers prove who they are with a key. Kumi remembers it the first time and stops if it ever changes,
// because another computer may be answering in the server's place.
const HOSTS_FILE = () => path.join(HOME, 'known-hosts.json');
export async function connectSftp(client, p, conf) {
  const where = `${serverName(p)}:${portOf(p)}`;
  let changed = false;
  conf.hostHash = 'sha256';
  conf.hostVerifier = (fingerprint) => {
    const all = readJsonFile(HOSTS_FILE());
    if (all[where]) changed = all[where] !== fingerprint;
    else writeJsonFile(HOSTS_FILE(), { ...all, [where]: fingerprint });
    return !changed;
  };
  try {
    await client.connect(conf);
  } catch (e) {
    if (changed)
      throw new Error(
        `The server ${where} has a different identity key than last time, so nothing was sent. If you moved servers or your host replaced the key, delete the “${where}” line in ${HOSTS_FILE()} and try again. If not, ask your host before you connect.`,
        { cause: e },
      );
    throw e;
  }
}

// helpers
const SKIP = new Set(['.git', '.DS_Store']);
function listOutput(out) {
  const res = {};
  const walk = (d, base = '') => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const rel = base ? `${base}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), rel);
      else if (e.isFile())
        // links are not followed: they could point anywhere on this computer
        res[rel] = crypto
          .createHash('sha1')
          .update(fs.readFileSync(path.join(d, e.name)))
          .digest('hex');
    }
  };
  if (fs.existsSync(out)) walk(out);
  return res;
}
const recordFile = (site) => path.join(site.source, '.kumi', 'published.json');
// (the bucket is part of the key only for S3, so older records for SFTP and FTP keep matching)
const recordKey = (p) => `${p.method}:${p.host}:${p.bucket ? p.bucket + ':' : ''}${p.remotePath || ''}`;
const readRecord = (site) => {
  try {
    return JSON.parse(fs.readFileSync(recordFile(site), 'utf8'));
  } catch {
    return {};
  }
};
function writeRecord(site, key, files) {
  const rec = readRecord(site);
  rec[key] = { at: new Date().toISOString(), files };
  fs.mkdirSync(path.dirname(recordFile(site)), { recursive: true });
  writeFileAtomic(recordFile(site), JSON.stringify(rec, null, 2));
}

// The Live button opens the real website only when the site's files are the same as at the last publish from Kumi.
// The record keeps one fingerprint of the source folder and where it was sent. It can't see changes made on the server.
const NOT_CONTENT = new Set(['.git', '.gitignore', '.kumi', '.DS_Store', 'node_modules']);
const hashed = new Map(); // file -> { stamp, hash }, so unchanged files are read once
export function sourceHash(site) {
  const all = crypto.createHash('sha1');
  const output = site.output && path.resolve(site.output);
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const file = path.join(d, e.name);
      if (NOT_CONTENT.has(e.name) || path.resolve(file) === output) continue;
      if (e.isDirectory()) walk(file);
      else if (e.isFile()) {
        const st = fs.statSync(file);
        const stamp = `${st.size}:${st.mtimeMs}`;
        let c = hashed.get(file);
        if (c?.stamp !== stamp)
          hashed.set(file, (c = { stamp, hash: crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex') }));
        all.update(`${path.relative(site.source, file).split(path.sep).join('/')}\0${c.hash}\n`);
      }
    }
  };
  walk(site.source);
  return all.digest('hex');
}
const destination = (p = {}) => JSON.stringify([p.method, p.host, p.bucket, p.remotePath, p.netlifySite].map((x) => x || ''));
export function recordSource(site, hash) {
  writeRecord(site, 'source', { hash, to: destination(site.publish) });
}
// 'live': published and unchanged since. 'changes': edited (or sent somewhere else) since. 'never': no record.
export function sourceState(site) {
  const rec = readRecord(site).source?.files;
  if (!rec) return 'never';
  return rec.to === destination(site.publish) && rec.hash === sourceHash(site) ? 'live' : 'changes';
}

const zipTarget = (site, p) => {
  const dir = (p.zipFolder || '~/Downloads').replace(/^~/, os.homedir());
  const slug =
    String(site.name || 'site')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'site';
  return path.join(dir, `${slug}-${new Date().toISOString().slice(0, 10)}.zip`);
};

// plan: what would change, without changing anything
export async function plan(site, { force = false } = {}) {
  const p = site.publish || { method: 'none' };
  if (!p.method || p.method === 'none') return { method: 'none', ok: false, note: 'No publish method is set for this site yet.' };
  if (!fs.existsSync(site.output)) return { method: p.method, ok: false, note: 'Nothing has been built yet.' };

  if (p.method === 'zip')
    return {
      method: 'zip',
      ok: true,
      added: [],
      changed: [],
      removed: [],
      target: zipTarget(site, p),
      note: 'Kumi will build the site and save it as a zip file with only the files a web server needs (no hidden files), ready to upload by hand.',
    };

  if (p.method === 'netlify') {
    const cur = listOutput(site.output);
    const size = Object.keys(cur).reduce((n, f) => n + fs.statSync(path.join(site.output, f)).size, 0);
    return {
      method: 'netlify',
      ok: true,
      added: [],
      changed: [],
      removed: [],
      target: netlify.cleanSite(p.netlifySite) || 'a new Netlify site',
      note: `Kumi will send the whole site (${Object.keys(cur).length} files, ${(size / 1048576).toFixed(1)} MB) to Netlify as one deploy. Netlify switches the live site over when it is ready, so visitors never see a half-updated site.${p.netlifySite ? '' : ' No site name is set, so Kumi will create a new Netlify site and remember it.'}`,
    };
  }

  if (p.method === 'git') {
    try {
      // an older git ignores safe.bareRepository, so the .git entry is also looked for here
      if (!fs.existsSync(path.join(site.output, '.git'))) {
        const above = (await run('git', [...NO_HOOKS, '-C', path.dirname(site.output), 'rev-parse', '--show-toplevel'])).trim();
        return {
          method: 'git',
          ok: false,
          note: `The output folder is inside another git repository (${above}). Use that repository's own folder as the output folder.`,
        };
      }
      await run('git', [...NO_HOOKS, '-C', site.output, 'rev-parse', '--show-toplevel']);
    } catch {
      return {
        method: 'git',
        ok: false,
        note: "The output folder isn't a git repository. Run “git init” and add a remote there (or clone your repository into it), then try again.",
      };
    }
    const top = (await run('git', [...NO_HOOKS, '-C', site.output, 'rev-parse', '--show-toplevel'])).trim();
    if (fs.realpathSync(top) !== fs.realpathSync(site.output))
      return {
        method: 'git',
        ok: false,
        note: `The output folder is inside another git repository (${top}). Use that repository's own folder as the output folder.`,
      };
    const remotes = (await run('git', [...NO_HOOKS, '-C', site.output, 'remote'])).trim();
    if (!remotes)
      return { method: 'git', ok: false, note: 'This repository has no remote yet. Add one with “git remote add origin <url>”.' };
    const st = (await run('git', [...NO_HOOKS, '-C', site.output, 'status', '--porcelain'])).split('\n').filter(Boolean);
    const added = [],
      changed = [],
      removed = [];
    for (const l of st) {
      const code = l.slice(0, 2),
        f = l.slice(3);
      (code.includes('?') || code.includes('A') ? added : code.includes('D') ? removed : changed).push(f);
    }
    const branch = (await run('git', [...NO_HOOKS, '-C', site.output, 'symbolic-ref', '--short', 'HEAD']).catch(() => 'HEAD')).trim();
    return {
      method: 'git',
      ok: true,
      added,
      changed,
      removed,
      target: `${remotes.split('\n')[0]} / ${branch}`,
      nothing: !st.length,
      note: st.length ? '' : "No changes since the last commit. Kumi will still push in case earlier commits haven't been sent.",
    };
  }

  if (p.method === 'sftp' || p.method === 'ftp' || p.method === 's3') {
    if (p.method === 's3' && (!p.host || !p.bucket || !p.username))
      return { method: 's3', ok: false, note: "Fill in the endpoint, bucket and access key ID in the site's Publish settings." };
    if (!p.host || !p.username)
      return { method: p.method, ok: false, note: "Fill in the server address and user name in the site's Publish settings." };
    const cur = listOutput(site.output);
    const last = force ? {} : readRecord(site)[recordKey(p)]?.files || {};
    const added = [],
      changed = [],
      removed = [];
    for (const [f, h] of Object.entries(cur)) (f in last ? (last[f] !== h ? changed : []) : added).push(f);
    for (const f of Object.keys(last)) if (!(f in cur)) removed.push(f);
    return {
      method: p.method,
      ok: true,
      added,
      changed,
      removed,
      target:
        p.method === 's3'
          ? `${p.bucket}/${(p.remotePath || '').replace(/^\/+/, '')} (${s3.cleanEndpoint(p.host)})`
          : `${p.username}@${p.host}:${p.remotePath || '/'}`,
      nothing: !added.length && !changed.length && !removed.length,
      first: !Object.keys(last).length,
    };
  }
  return { method: p.method, ok: false, note: 'Unknown publish method.' };
}

// run
export async function publish(site, opts, log) {
  const p = site.publish || {};
  const pl = await plan(site, opts);
  if (!pl.ok) throw new Error(pl.note);

  if (p.method === 'zip') {
    const to = zipTarget(site, p);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.rmSync(to, { force: true });
    log('Making the zip…');
    // plain-Node zipping, so this works on Windows too (which has no `zip` command)
    const skip = (rel) => /(^|\/)(\.DS_Store|\.git|__MACOSX)(\/|$)/.test(rel) || (p.zipNoHeaders && rel === '_headers');
    try {
      await zipFolder(to, site.output, { skip });
    } catch (e) {
      throw new Error(`Couldn't make the zip: ${e.message}`, { cause: e });
    }
    const mb = (fs.statSync(to).size / 1048576).toFixed(1);
    log(`Saved ${to} (${mb} MB).`);
    reveal(to);
    return { message: `Saved ${path.basename(to)} (${mb} MB) in ${path.dirname(to)}.` };
  }

  if (p.method === 'netlify') {
    const token = await getSecret(site.id, 'netlify');
    const tmpZip = path.join(os.tmpdir(), `kumi-netlify-${crypto.randomBytes(6).toString('hex')}.zip`);
    try {
      log('Zipping the site…');
      await zipFolder(tmpZip, site.output, { skip: (rel) => SKIP.has(path.posix.basename(rel)) || rel.startsWith('__MACOSX') });
      const r = await netlify.deploy({ token, site: p.netlifySite, zip: fs.readFileSync(tmpZip), log });
      log(r.message);
      return { message: r.message, update: r.siteId ? { netlifySite: r.siteId } : undefined };
    } finally {
      fs.rmSync(tmpZip, { force: true });
    }
  }

  if (p.method === 'git') {
    const git = (...a) => run('git', [...NO_HOOKS, '-C', site.output, ...a]);
    const msg = (opts.message || '').trim() || `Publish ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
    if (!pl.nothing) {
      log('Adding files…');
      await git('add', '-A');
      log('Committing…');
      await git('commit', '-m', msg);
    }
    let hasUp = true;
    try {
      await git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}');
    } catch {
      hasUp = false;
    }
    if (hasUp) {
      // other tools (e.g. a release script) may push to the same repo: pick up their commits first
      log('Checking for newer commits on the server…');
      try {
        await git('pull', '--rebase', '--no-edit');
      } catch (e) {
        try {
          await git('rebase', '--abort');
        } catch {
          /* no rebase running */
        }
        throw new Error(
          `Couldn't merge with newer commits on the server, so nothing was pushed. Resolve it in the output folder. (${e.message.split('\n')[0]})`,
          { cause: e },
        );
      }
    }
    log('Pushing…');
    const out = hasUp ? await git('push') : await git('push', '-u', 'origin', 'HEAD');
    log(out.trim() || 'Pushed.');
    return { message: 'Pushed to your repository.' };
  }

  // sftp / ftp
  const password = await secretFor(site.id, p);
  const cur = listOutput(site.output);
  const up = [...pl.added, ...pl.changed];
  const remote = (rel) => path.posix.join(p.remotePath || '.', rel);
  const done = {};
  const last = opts.force ? {} : readRecord(site)[recordKey(p)]?.files || {};
  let errored = null;
  try {
    if (p.method === 'sftp') {
      const { default: Client } = await import('ssh2-sftp-client');
      const c = new Client();
      const conf = { host: p.host, port: +p.port || 22, username: p.username, readyTimeout: 20000 };
      if (p.keyFile) {
        conf.privateKey = fs.readFileSync(p.keyFile.replace(/^~/, os.homedir()));
        if (password) conf.passphrase = password;
      } else conf.password = password;
      log(`Connecting to ${p.host}…`);
      await connectSftp(c, p, conf);
      try {
        let n = 0;
        for (const f of up) {
          await c.mkdir(path.posix.dirname(remote(f)), true);
          await c.fastPut(path.join(site.output, f), remote(f));
          done[f] = cur[f];
          log(`(${++n}/${up.length}) ${f}`);
        }
        if (opts.deleteRemoved)
          for (const f of pl.removed) {
            try {
              await c.delete(remote(f));
              log(`Deleted ${f}`);
            } catch {
              /* already gone */
            }
          }
      } finally {
        await c.end();
      }
    } else if (p.method === 's3') {
      const cfg = s3Config(p, password);
      const key = (rel) => [(p.remotePath || '').replace(/^\/+|\/+$/g, ''), rel].filter(Boolean).join('/');
      log(`Uploading to the bucket “${p.bucket}”…`);
      let n = 0;
      let stop = false;
      const queue = [...up];
      const worker = async () => {
        while (queue.length && !stop) {
          const f = queue.shift();
          try {
            await s3.put(cfg, key(f), fs.readFileSync(path.join(site.output, f)));
          } catch (e) {
            stop = true;
            throw e;
          }
          done[f] = cur[f];
          log(`(${++n}/${up.length}) ${f}`);
        }
      };
      // wait for every worker to stop before the record is written, so it matches what really went up
      const results = await Promise.allSettled(Array.from({ length: 6 }, worker));
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
      if (opts.deleteRemoved)
        for (const f of pl.removed) {
          await s3.remove(cfg, key(f));
          log(`Deleted ${f}`);
        }
    } else {
      const ftp = await import('basic-ftp');
      const c = new ftp.Client(30000);
      log(`Connecting to ${p.host}…`);
      await c.access({
        host: p.host,
        port: +p.port || 21,
        user: p.username,
        password,
        secure: p.secure === 'explicit' ? true : p.secure === 'implicit' ? 'implicit' : false,
      });
      try {
        const start = await c.pwd();
        let n = 0;
        for (const f of up) {
          await c.cd(start);
          await c.ensureDir(path.posix.dirname(remote(f)));
          await c.uploadFrom(path.join(site.output, f), path.posix.basename(f));
          done[f] = cur[f];
          log(`(${++n}/${up.length}) ${f}`);
        }
        if (opts.deleteRemoved)
          for (const f of pl.removed) {
            try {
              await c.cd(start);
              await c.remove(remote(f));
              log(`Deleted ${f}`);
            } catch {
              /* already gone */
            }
          }
      } finally {
        c.close();
      }
    }
  } catch (e) {
    errored = e;
  }
  // Remember what arrived, even after a partial failure, so the next try continues where it stopped.
  const merged = { ...last, ...done };
  if (!errored && opts.deleteRemoved) for (const f of pl.removed) delete merged[f];
  for (const f of Object.keys(merged)) if (!(f in cur) && !(!opts.deleteRemoved && pl.removed.includes(f))) delete merged[f];
  writeRecord(site, recordKey(p), merged);
  if (errored)
    throw new Error(
      `${errored.message}${Object.keys(done).length ? ` (${Object.keys(done).length} file(s) were sent before it stopped.)` : ''}`,
    );
  return { message: `Uploaded ${up.length} file(s)${opts.deleteRemoved && pl.removed.length ? ` and removed ${pl.removed.length}` : ''}.` };
}

const s3Config = (p, secretKey) => ({
  endpoint: p.host,
  region: (p.region || 'us-east-1').trim(),
  bucket: String(p.bucket || '').trim(),
  accessKey: String(p.username || '').trim(),
  secretKey: secretKey || '',
  http: process.env.KUMI_S3_HTTP === '1', // lets the tests talk to a local stand-in server
});

// check a connection without sending anything
export async function testConnection(id, p, typed) {
  if (p.method === 'netlify') return netlify.check(typed || (await getSecret(id, 'netlify')), p.netlifySite);
  if (p.method === 's3') {
    if (!p.host || !p.bucket || !p.username) throw new Error('Fill in the endpoint, bucket and access key ID first.');
    const secret = typed || (await secretFor(id, p));
    if (!secret) throw new Error('Enter the secret access key first.');
    const r = await s3.probe(s3Config(p, secret), (p.remotePath || '').replace(/^\/+|\/+$/g, ''));
    return {
      ok: true,
      note: `Connected. The bucket “${p.bucket}” is reachable${r.any ? ' and already has files in that folder' : ' and that folder is empty'}.`,
    };
  }
  if (!p.host || !p.username) throw new Error('Fill in the server address and user name first.');
  const password = typed || (await secretFor(id, p));
  const remote = p.remotePath || '.';
  if (p.method === 'sftp') {
    const { default: Client } = await import('ssh2-sftp-client');
    const c = new Client();
    const conf = { host: p.host, port: +p.port || 22, username: p.username, readyTimeout: 15000 };
    if (p.keyFile) {
      conf.privateKey = fs.readFileSync(p.keyFile.replace(/^~/, os.homedir()));
      if (password) conf.passphrase = password;
    } else conf.password = password;
    await connectSftp(c, p, conf);
    try {
      const kind = await c.exists(remote);
      if (!kind)
        return {
          ok: true,
          note: `Connected and signed in. The folder “${remote}” doesn't exist yet. Kumi will create it on the first publish.`,
        };
      const n = (await c.list(remote)).length;
      return { ok: true, note: `Connected and signed in. “${remote}” has ${n} item${n === 1 ? '' : 's'}.` };
    } finally {
      await c.end();
    }
  }
  const ftp = await import('basic-ftp');
  const c = new ftp.Client(15000);
  try {
    await c.access({
      host: p.host,
      port: +p.port || 21,
      user: p.username,
      password,
      secure: p.secure === 'explicit' ? true : p.secure === 'implicit' ? 'implicit' : false,
    });
    const start = await c.pwd();
    let where = `the login folder (${start})`,
      n = null;
    if (p.remotePath) {
      try {
        await c.cd(p.remotePath);
        n = (await c.list()).length;
        where = `“${p.remotePath}”`;
      } catch {
        return {
          ok: true,
          note: `Connected and signed in. The folder “${p.remotePath}” doesn't exist yet. Kumi will create it on the first publish.`,
        };
      }
    } else n = (await c.list()).length;
    return {
      ok: true,
      note: `Connected and signed in${p.secure ? ' (encrypted)' : ' (not encrypted)'}. ${where[0].toUpperCase()}${where.slice(1)} has ${n} item${n === 1 ? '' : 's'}.`,
    };
  } finally {
    c.close();
  }
}
