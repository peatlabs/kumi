// Package the desktop app for one platform: node scripts/package.mjs win32 | linux | darwin [arch]
// Build on the system you are packaging for, so the native parts (images, esbuild) match. Output goes to release/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import { zipFolder } from '../lib/zip.mjs';
import { execFileSync } from 'node:child_process';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const platform = process.argv[2] || process.platform;
const arch = process.argv[3] || (platform === process.platform ? process.arch : 'x64');
if (!['win32', 'linux', 'darwin'].includes(platform)) throw new Error('Use win32, linux or darwin.');
process.chdir(root);
const icon = { win32: 'electron/icon.ico', darwin: 'electron/icon.icns', linux: 'electron/icon.png' }[platform];
const [dir] = await packager({
  dir: '.',
  name: 'Kumi',
  platform,
  arch,
  out: 'release',
  overwrite: true,
  asar: false,
  prune: true,
  icon,
  ignore: [/^\/(release|dist|site|sites|\.claude|\.git|scripts)(\/|$)/, /\.zip$/],
});
execFileSync(process.execPath, [path.join(root, 'scripts/trim.mjs'), dir], { stdio: 'inherit' });
const base = path.basename(dir);
const zip = path.join('release', `${base}.zip`);
fs.rmSync(zip, { force: true });
await zipFolder(zip, dir, { prefix: base });
console.log(`${dir}\n${zip} (${(fs.statSync(zip).size / 1e6).toFixed(0)} MB)`);
