// Takes the pictures shown in the template pickers.   Run:  npm run thumbs   (needs the generated templates: node templates/_src/build.mjs)
//   templates/thumbs/sites/<id>.jpg   the home page of each site template
//   templates/thumbs/pages/<id>.jpg   each page template, drawn with the look of the site style it belongs to
//   templates/thumbs/sections/<id>.jpg   each ready-made section, on its own, drawn in the first site style
// Every site is built in a temporary folder, opened in a hidden Electron window, and the top of the page is saved as a small JPEG.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { app, BrowserWindow } = require('electron');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const T = path.join(ROOT, 'templates');
const OUT = path.join(T, 'thumbs');
const W = 1200,
  H = 1500,
  SH = 750; // a section picture is 16:10 (1200 × 750), cropped from the top of the section
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

const sites = fs
  .readdirSync(path.join(T, 'sites'))
  .filter((d) => fs.existsSync(path.join(T, 'sites', d, 'template.json')))
  .map((d) => ({ id: d, ...readJson(path.join(T, 'sites', d, 'template.json')) }));
const pages = fs
  .readdirSync(path.join(T, 'pages'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => readJson(path.join(T, 'pages', f)));

// A page template is drawn in the first site style that shares one of its tags (any style when it has none).
const styleFor = (pg) =>
  sites.find((s) => (pg.tags || []).some((t) => s.tags?.includes(t))) || sites.find((s) => s.id === 'beacon') || sites[0];

const sections = readJson(path.join(T, 'sections.json'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-thumbs-'));
const shots = []; // { file, out }
for (const s of sites) {
  const dir = path.join(tmp, s.id);
  fs.cpSync(path.join(T, 'sites', s.id), dir, { recursive: true });
  fs.rmSync(path.join(dir, 'template.json'), { force: true });
  fs.mkdirSync(path.join(dir, 'pages'), { recursive: true });
  shots.push({ file: path.join(dir, 'dist/index.html'), out: path.join(OUT, 'sites', `${s.id}.jpg`) });
  for (const pg of pages.filter((p) => styleFor(p).id === s.id)) {
    const slug = `tpl-${pg.id}`;
    const { id, name, type, tags, description, ...rest } = pg; // eslint-disable-line no-unused-vars
    fs.writeFileSync(path.join(dir, 'pages', `${slug}.json`), JSON.stringify({ ...rest, title: name, slug }));
    shots.push({ file: path.join(dir, `dist/${slug}.html`), out: path.join(OUT, 'pages', `${id}.jpg`) });
  }
  if (s.id === (sites.find((x) => x.id === 'beacon') || sites[0]).id)
    for (const sec of sections) {
      const slug = `sec-${sec.id}`;
      fs.writeFileSync(
        path.join(dir, 'pages', `${slug}.json`),
        JSON.stringify({ title: sec.name, slug, layout: [sec.node], showHeader: false, showFooter: false }),
      );
      shots.push({ file: path.join(dir, `dist/${slug}.html`), out: path.join(OUT, 'sections', `${sec.id}.jpg`), h: SH });
    }
  console.log(`building ${s.id}`);
  execFileSync(process.execPath, [path.join(ROOT, 'build.mjs'), dir], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', KUMI_HOME: path.join(tmp, 'home') },
    stdio: 'ignore',
    timeout: 300000,
  });
}

// (No top-level await: Electron waits for this file to load before it is ready, so waiting for ready here would never finish.)
app.whenReady().then(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const d of ['sites', 'pages', 'sections']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
  const win = new BrowserWindow({
    show: false,
    width: W,
    height: H,
    useContentSize: true,
    webPreferences: { sandbox: true, backgroundThrottling: false },
  });
  let done = 0;
  for (const s of shots) {
    if (!fs.existsSync(s.file)) {
      console.warn('missing', s.file);
      continue;
    }
    // A captcha refuses to run from a file and would draw its error into the picture, so a stand-in takes its place
    const page = fs.readFileSync(s.file, 'utf8');
    if (page.includes('data-captcha="true"'))
      fs.writeFileSync(
        s.file,
        page.replace(/<div class="h-captcha"[^>]*><\/div>/g, '<div class="uk-placeholder uk-text-meta uk-margin-remove">Captcha</div>'),
      );
    await win.loadFile(s.file);
    await sleep(1100); // fonts, images and the page's own entrance animations
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: W, height: s.h || H });
    fs.writeFileSync(s.out, img.resize({ width: 440 }).toJPEG(72));
    done++;
  }
  win.destroy();
  fs.rmSync(tmp, { recursive: true, force: true });
  const kb = Math.round(shots.reduce((n, s) => n + (fs.existsSync(s.out) ? fs.statSync(s.out).size : 0), 0) / 1024);
  console.log(`${done} pictures, ${kb} KB in templates/thumbs`);
  app.quit();
});
