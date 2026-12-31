// Regression checks for bugs in built sites and in shared site files.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import yazl from 'yazl';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-fixes-'));
process.env.KUMI_HOME = path.join(tmp, 'home');
const check = async (name, fn) => {
  await fn();
  console.log('pass ', name);
};
const write = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
};
let n = 0;
const node = (type, props = {}, children) => ({ id: `n${++n}`, type, props, ...(children ? { children } : {}) });
const section = (...els) => node('section', {}, [node('row', {}, [node('column', {}, els)])]);

await check('build: awkward file names, links, redirects and a block used twice', async () => {
  const site = path.join(tmp, 'site');
  fs.cpSync(path.join(ROOT, 'templates/blank'), site, { recursive: true });
  const pic = (color) => sharp({ create: { width: 40, height: 20, channels: 3, background: color } });
  fs.mkdirSync(path.join(site, 'media'), { recursive: true });
  await pic('#f00').jpeg().toFile(path.join(site, 'media/photo.jpg'));
  await pic('#00f').png().toFile(path.join(site, 'media/photo.png'));
  await pic('#0f0').png().toFile(path.join(site, 'media/my photo.png'));
  write(path.join(site, 'media/Q&A.pdf'), 'x');
  write(path.join(site, 'static/x.txt'), 'x');
  write(path.join(site, 'settings.json'), {
    title: 'T',
    url: 'https://example.com',
    redirects: '/../../escaped /\n/old /media#part',
    homeFile: 'start',
  });
  write(path.join(site, 'blocks/b1.json'), { id: 'b1', name: 'B', layout: [section(node('modal', { modal_title: 'Hi' }))] });
  write(path.join(site, 'pages/media.json'), {
    slug: 'media',
    title: 'Media',
    layout: [section(node('headline', { text: 'M' }))],
  });
  write(path.join(site, 'pages/evil.json'), { slug: '../../ESCAPED', title: 'x', layout: [] });
  write(path.join(site, 'pages/index.json'), {
    slug: 'index',
    title: 'Home',
    layout: [
      section(
        node('image', { src: 'media/photo.jpg', alt: 'a' }),
        node('image', { src: 'media/photo.png', alt: 'b' }),
        node('image', { src: 'media/my photo.png', alt: 'c', width: 10 }),
        node('button', {}, [node('button_item', { content: 'Doc', link: '/media/Q&A.pdf' })]),
        node('text', { content: '<p><a href="/sale-50%">sale</a> <a href="/media?x=1#y">q</a></p>' }),
        node('global', { block: 'b1' }),
        node('global', { block: 'b1' }),
      ),
    ],
  });
  execFileSync(process.execPath, ['build.mjs', site], { cwd: ROOT, stdio: 'pipe' });
  const dist = path.join(site, 'dist');
  const html = fs.readFileSync(path.join(dist, 'start.html'), 'utf8');
  const media = fs.readdirSync(path.join(dist, 'media'));
  for (const f of ['photo.webp', 'photo-png.webp', 'Q&A.pdf', 'index.html']) assert.ok(media.includes(f), `${f} in ${media}`);
  const srcs = [...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(srcs).size, 3, String(srcs));
  for (const s of srcs) assert.ok(!s.includes(' ') && fs.existsSync(path.join(dist, decodeURIComponent(s))), s);
  assert.match(html, /href="media\/Q&amp;A\.pdf"/);
  assert.match(html, /href="media\/index\.html\?x=1#y"/);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, String(ids));
  for (const m of html.matchAll(/uk-toggle="target: #([\w-]+)"|href="#(modal-[\w-]+)"/g)) assert.ok(ids.includes(m[1] || m[2]));
  assert.match(fs.readFileSync(path.join(dist, 'old/index.html'), 'utf8'), /media\/index\.html#part/);
  for (const f of ['ESCAPED', 'escaped']) assert.ok(!fs.existsSync(path.join(site, '..', f)) && !fs.existsSync(path.join(dist, '..', f)));
});

await check('css: dropbar rules are kept when a page uses a dropbar', async () => {
  const { purgeUikitCss } = await import('../lib/csspurge.mjs');
  const dist = path.join(tmp, 'purge');
  write(path.join(dist, 'css/theme.css'), '.uk-navbar-dropdown-dropbar{a:b}.uk-dropdown-dropbar{a:b}.uk-nothing{a:b}');
  write(path.join(dist, 'index.html'), '<nav uk-navbar="dropbar: true"></nav>');
  purgeUikitCss(dist);
  assert.equal(fs.readFileSync(path.join(dist, 'css/theme.css'), 'utf8'), '.uk-navbar-dropdown-dropbar{a:b}.uk-dropdown-dropbar{a:b}');
});

await check('share cards: two pages never get the same file', async () => {
  const { generatedCard } = await import('../lib/seo.mjs');
  const pages = ['index', 'home', 'a/b', 'a-b', 'über', '日本'].map((slug) => ({ slug }));
  const names = pages.map((p) => generatedCard({ settings: { shareCardOn: true }, pages }, p));
  assert.equal(new Set(names).size, names.length, String(names));
  assert.ok(names.includes('share/home.png') && names.includes('share/a-b.png'));
});

await check('zip: git settings are never unpacked', async () => {
  const { extractZip } = await import('../lib/zip.mjs');
  const zip = new yazl.ZipFile();
  for (const f of ['dist/.git/config', '.GIT/config', 'git~1/config', 'a.txt']) zip.addBuffer(Buffer.from('x'), f);
  zip.end();
  const file = path.join(tmp, 'a.zip');
  await new Promise((ok) => zip.outputStream.pipe(fs.createWriteStream(file)).on('close', ok));
  const dest = path.join(tmp, 'unzipped');
  fs.mkdirSync(dest);
  await extractZip(file, dest);
  assert.deepEqual(fs.readdirSync(dest), ['a.txt']);
});

await check('pictures: private IPv6 addresses are refused', async () => {
  const { download, isPrivateAddress } = await import('../lib/openverse.mjs');
  assert.ok(isPrivateAddress('::ffff:7f00:1'));
  await assert.rejects(download('https://[::1]/a.png'), /not allowed/);
});

await check('svg: hidden scripts and outside files are refused', async () => {
  const { inlineSvg } = await import('../lib/svg.mjs');
  const svg = (x) => inlineSvg(`<svg viewBox="0 0 1 1">${x}</svg>`, { scope: 's' });
  for (const x of [
    '<a href=&#106;avascript&#58;alert(1)>a</a>',
    '<a href="jav&#x09;ascript:alert(1)">a</a>',
    '<image href=https://x.test/a.png />',
    '<rect/onload=alert(1)>',
    '<style>@import "https://x.test/a.css";</style>',
  ])
    assert.equal(svg(x), null, x);
  assert.ok(svg('<a href="#x"><rect id="x"/></a>'));
});

await check('publish: an SFTP server that changes its key is refused', async () => {
  const { connectSftp } = await import('../lib/publish.mjs');
  const p = { method: 'sftp', host: 'Example.com' };
  const server = (key) => ({
    async connect(conf) {
      if (!conf.hostVerifier(key)) throw new Error('Host denied');
    },
  });
  await connectSftp(server('aaa'), p, {});
  await connectSftp(server('aaa'), p, {});
  await assert.rejects(connectSftp(server('bbb'), p, {}), /different identity key/);
});

await check('publish: a saved password is tied to its server', async () => {
  const { checkTarget } = await import('../lib/publish.mjs');
  const p = { method: 'ftp', host: 'one.test', username: 'u' };
  checkTarget('a', p); // first use
  checkTarget('a', { ...p, host: 'ONE.test', port: 21 });
  for (const other of [{ host: 'two.test' }, { username: 'v' }, { port: 2121 }])
    assert.throws(() => checkTarget('a', { ...p, ...other }), /different server/);
});

await check("css: UIkit's own pictures are built into the stylesheet", async () => {
  const { compileTheme } = await import('../lib/styles.mjs');
  const css = await compileTheme({});
  assert.doesNotMatch(css, /url\(["']?\.\.\/\.\.\/images/);
  assert.match(css, /\.uk-select:not\(\[multiple\]\):not\(\[size\]\)\s*\{[^}]*url\(["']?data:image\/svg\+xml/);
});

fs.rmSync(tmp, { recursive: true, force: true });
