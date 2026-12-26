// Trim a packaged app of files it never uses: node scripts/trim.mjs release/Kumi-darwin-arm64
//   • inside node_modules: type definitions, source maps, readmes, changelogs, tests, docs and examples (license files stay)
//   • UIkit's own tests, build scripts and sass sources (the app uses its less files, script sources and icons)
//   • the app's own tests, docs and lint settings
//   • Electron's translations except English
//   • leftovers from the machine that built it: compiled SSH extras (their build files hold that machine's folder paths) and logs
// Run before signing: signing seals the files, so nothing can be removed afterward.
import fs from 'node:fs';
import path from 'node:path';

const target = process.argv[2];
if (!target || !fs.existsSync(target)) throw new Error('Give the packaged folder, e.g. release/Kumi-darwin-arm64');

const KEEP = /licen[sc]e|notice|copying|patents/i;
const DROP_DIRS = new Set([
  'test',
  'tests',
  '__tests__',
  'docs',
  'doc',
  'example',
  'examples',
  '.github',
  'benchmark',
  'benchmarks',
  'coverage',
]);
const DROP_FILES = /(\.d\.[cm]?ts|\.map|\.md|\.markdown|\.flow|\.npmignore|\.eslintrc(\.\w+)?|\.editorconfig|tsconfig\.json)$/i;

let freed = 0;
const size = (p) => {
  const st = fs.lstatSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce((n, f) => n + size(path.join(p, f)), 0);
};
const drop = (p) => {
  if (!fs.existsSync(p)) return;
  freed += size(p);
  fs.rmSync(p, { recursive: true, force: true });
};
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) {
      if (DROP_DIRS.has(e.name)) drop(p);
      else walk(p);
    } else if (DROP_FILES.test(e.name) && !KEEP.test(e.name)) drop(p);
  }
};

// find the app folder (macOS: Kumi.app/Contents/Resources/app; elsewhere: resources/app) and Electron's folders
const find = (dir, name, depth = 4) => {
  if (depth < 0 || !fs.existsSync(dir)) return null;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.isSymbolicLink()) continue;
    const p = path.join(dir, e.name);
    if (e.name === name && path.basename(path.dirname(p)) === 'Resources') return p;
    if (e.name === name && path.basename(path.dirname(p)) === 'resources') return p;
    const hit = find(p, name, depth - 1);
    if (hit) return hit;
  }
  return null;
};
const app = find(target, 'app');
if (!app) throw new Error('No app folder found inside ' + target);

const nm = path.join(app, 'node_modules');
if (fs.existsSync(nm)) {
  drop(path.join(nm, '@types'));
  const uk = path.join(nm, 'uikit');
  for (const x of ['tests', 'build', 'src/scss', 'dist/css', 'jsconfig.json', 'eslint.config.mjs', 'pnpm-workspace.yaml', 'composer.json'])
    drop(path.join(uk, x));
  walk(nm);
  // ssh2 loads these inside try/catch and works without them
  drop(path.join(nm, 'ssh2/lib/protocol/crypto/build'));
  drop(path.join(nm, 'cpu-features/build'));
}
for (const f of fs.readdirSync(app)) if (f.endsWith('.log')) drop(path.join(app, f));
for (const x of ['test', 'docs', 'examples', 'eslint.config.js']) drop(path.join(app, x));

// Electron's translations: keep English
const keepLoc = /^(en|en[-_](US|GB)|Base)(\.lproj|\.pak)?$/i;
const locs = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }))
    if (/\.lproj$/.test(e.name) || (/\.pak$/.test(e.name) && path.basename(dir) === 'locales'))
      if (!keepLoc.test(e.name)) drop(path.join(dir, e.name));
};
const stack = [target];
while (stack.length) {
  const d = stack.pop();
  if (!fs.existsSync(d)) continue;
  locs(d);
  for (const e of fs.readdirSync(d, { withFileTypes: true }))
    if (e.isDirectory() && !e.isSymbolicLink() && e.name !== 'app') stack.push(path.join(d, e.name));
}

console.log(`Trimmed ${(freed / 1048576).toFixed(1)} MB from ${target}`);
