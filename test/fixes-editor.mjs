// Saving must never silently replace a change made somewhere else.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-editor-'));
const source = path.join(home, 'site');
fs.cpSync(new URL('../templates/blank', import.meta.url), source, { recursive: true });
fs.writeFileSync(
  path.join(home, 'sites.json'),
  JSON.stringify({ active: 'a', sites: [{ id: 'a', name: 'A', source, output: path.join(source, 'dist'), publish: { method: 'none' } }] }),
);
process.env.KUMI_HOME = home;
const { startServer } = await import('../server.mjs');
const { initActive } = await import('../lib/sites.mjs');
initActive(null);
const base = `http://127.0.0.1:${await startServer(0)}`;
const token = /kumi-token" content="([^"]+)"/.exec(await (await fetch(base)).text())[1];
const call = async (p, method = 'GET', body, headers = {}) => {
  const r = await fetch(base + p, {
    method,
    body: body && JSON.stringify(body),
    headers: { 'X-Kumi-Token': token, ...headers },
  });
  return { status: r.status, rev: r.headers.get('x-kumi-rev'), data: await r.json() };
};
const check = async (name, fn) => {
  await fn();
  console.log('pass ', name);
};

for (const what of ['page/index', 'header'])
  await check(`editor: a stale save of the ${what} is refused`, async () => {
    const mine = await call(`/api/doc/${what}`);
    const other = { ...mine.data, note: 'someone else' };
    assert.equal((await call(`/api/doc/${what}`, 'PUT', other)).status, 200);
    const refused = await call(`/api/doc/${what}`, 'PUT', mine.data, { 'X-Kumi-Base': mine.rev });
    assert.equal(refused.status, 409);
    assert.equal(refused.data.conflict, true);
    const now = await call(`/api/doc/${what}`);
    const saved = await call(`/api/doc/${what}`, 'PUT', { ...now.data, note: 'mine' }, { 'X-Kumi-Base': now.rev });
    assert.equal(saved.status, 200);
    const next = await call(`/api/doc/${what}`, 'PUT', { ...now.data, note: 'again' }, { 'X-Kumi-Base': saved.rev });
    assert.equal(next.status, 200);
  });

await check('editor: saving settings and menus keeps changes made elsewhere', async () => {
  const opened = (await call('/api/state')).data;
  await call('/api/settings', 'PUT', { ...opened.settings, title: 'Theirs', theme: { '@a': '1' } });
  const r = await call('/api/settings', 'PUT', {
    $base: opened.settings,
    $next: { ...opened.settings, lang: 'fr', theme: { ...opened.settings.theme, '@b': '2' } },
  });
  assert.equal(r.data.settings.title, 'Theirs');
  assert.equal(r.data.settings.lang, 'fr');
  assert.deepEqual(r.data.settings.theme, { '@a': '1', '@b': '2' });
  await call('/api/menus', 'PUT', { main: [], extra: [{ label: 'x', href: 'index' }] });
  const m = await call('/api/menus', 'PUT', { $base: { main: [] }, $next: { main: [{ label: 'y', href: 'index' }] } });
  assert.deepEqual(Object.keys(m.data.menus).sort(), ['extra', 'main']);
});

await check('editor: a table is not replaced by accident', async () => {
  const t = { columns: ['a'], rows: [['1']] };
  assert.equal((await call('/api/data/things?new=1', 'PUT', t)).status, 200);
  assert.equal((await call('/api/data/things?new=1', 'PUT', t)).status, 409);
  assert.equal((await call('/api/data/things?replace=1', 'PUT', { columns: ['b'], rows: [] })).status, 200);
});

await check('editor: saving a block or deleting a page clears its recovery copy', async () => {
  const { data } = await call('/api/blocks', 'POST', { name: 'Side' });
  await call(`/api/draft?kind=block&id=${data.id}`, 'PUT', { layout: [] });
  await call(`/api/doc/block/${data.id}`, 'PUT', { name: 'Side', layout: [] });
  assert.equal((await call(`/api/draft?kind=block&id=${data.id}`)).data.doc, undefined);
  await call('/api/pages', 'POST', { title: 'Gone' });
  await call('/api/draft?kind=page&id=gone', 'PUT', { layout: [] });
  await call('/api/doc/page/gone', 'DELETE');
  assert.equal((await call('/api/draft?kind=page&id=gone')).data.doc, undefined);
});

await check('editor: saved elements for all sites live in the data folder', async () => {
  await call('/api/presets', 'PUT', { site: [], global: [{ id: 'g', name: 'G', node: { type: 'headline' } }] });
  assert.ok(fs.existsSync(path.join(home, 'presets.json')));
});

fs.rmSync(home, { recursive: true, force: true });
process.exit(0);
