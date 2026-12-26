// The local server must keep a site's own pages away from the editor and its API.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-server-'));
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
const get = (p, headers) => fetch(base + p, { headers });
const check = async (name, fn) => {
  await fn();
  console.log('pass ', name);
};

await check('server: the API needs the token, also through /live', async () => {
  assert.equal((await get('/api/state')).status, 403);
  for (const p of ['/live/api/state', '/live/kumi.mcpb', '/live/%61pi/state']) assert.notEqual((await get(p)).status, 200, p);
});
await check('server: site content is sandboxed, the editor is not', async () => {
  for (const p of ['/live/', '/media/x.svg', '/dist/index.html'])
    assert.match((await get(p)).headers.get('content-security-policy') || '', /^sandbox /, p);
  assert.doesNotMatch((await get('/')).headers.get('content-security-policy'), /sandbox/);
});
await check('server: a sandboxed page may load fonts and nothing else', async () => {
  const font = await get('/fonts/x.woff2', { origin: 'null' });
  assert.equal(font.headers.get('access-control-allow-origin'), 'null');
  assert.equal((await get('/api/state', { origin: 'null' })).status, 403);
  assert.equal((await get('/', { origin: 'null' })).status, 403);
});
await check('server: in the desktop app only its own window gets the editor page', async () => {
  process.env.KUMI_APP_KEY = 'abc';
  assert.equal((await get('/')).status, 403);
  assert.equal((await get('/', { 'x-kumi-app': 'abc' })).status, 200);
  delete process.env.KUMI_APP_KEY;
});

fs.rmSync(home, { recursive: true, force: true });
process.exit(0);
