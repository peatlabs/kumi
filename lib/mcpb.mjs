// Builds the Kumi connector as a Claude Desktop extension (.mcpb): a zip with a manifest and one bundled script.
// Drag the file into Claude Desktop → Settings → Desktop app → Extensions.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { build as esbuild } from 'esbuild';
import { ROOT } from './render.mjs';

const run = promisify(execFile);

export async function buildExtension() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kumi-mcpb-'));
  fs.mkdirSync(path.join(dir, 'pkg/server'), { recursive: true });
  await esbuild({
    entryPoints: [path.join(ROOT, 'mcp/kumi-mcp.mjs')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    outfile: path.join(dir, 'pkg/server/index.js'),
    logLevel: 'silent',
  });
  const manifest = {
    manifest_version: '0.3',
    name: 'kumi',
    display_name: 'Kumi',
    version: '0.1.0',
    description: 'Build and edit the website open in Kumi, from Claude.',
    long_description:
      'Lets Claude read and edit the site that is open in the Kumi page builder: add sections and elements, change settings and style, create pages, and run quick accessibility checks. Changes show up in Kumi right away and can be undone. It cannot publish. Kumi must be open.',
    author: { name: 'Kumi' },
    server: { type: 'node', entry_point: 'server/index.js', mcp_config: { command: 'node', args: ['${__dirname}/server/index.js'] } },
    icon: 'icon.png',
    tools_generated: true,
    compatibility: { platforms: ['darwin'] },
  };
  fs.writeFileSync(path.join(dir, 'pkg/manifest.json'), JSON.stringify(manifest, null, 2));
  fs.copyFileSync(path.join(ROOT, 'electron/icon.png'), path.join(dir, 'pkg/icon.png'));
  const out = path.join(dir, 'kumi.mcpb');
  await run('zip', ['-qr', out, 'manifest.json', 'icon.png', 'server'], { cwd: path.join(dir, 'pkg') });
  return out;
}
