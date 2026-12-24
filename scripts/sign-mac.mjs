// Sign, notarize and zip the Mac app for release. Run after `npm run package`.
//   KUMI_SIGN_IDENTITY="Developer ID Application: Name (TEAMID)" node scripts/sign-mac.mjs
// Needs notarytool credentials saved once: xcrun notarytool store-credentials kumi-notary
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { sign } from '@electron/osx-sign';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const identity = process.env.KUMI_SIGN_IDENTITY;
if (!identity) throw new Error('Set KUMI_SIGN_IDENTITY to your "Developer ID Application: …" certificate name.');
const profile = process.env.KUMI_NOTARY_PROFILE || 'kumi-notary';
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const app = 'release/Kumi-darwin-arm64/Kumi.app';
const zip = `release/Kumi-${version}-mac-arm64.zip`;
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
const makeZip = () => {
  fs.rmSync(zip, { force: true });
  run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, zip]);
};

// The main app only needs JIT. The library's default also asks for camera, microphone and so on.
const entitlements = path.resolve('electron/entitlements.mac.plist');
await sign({
  app: path.resolve(app),
  identity,
  platform: 'darwin',
  optionsForFile: (file) => (file.endsWith('Kumi.app') ? { hardenedRuntime: true, entitlements } : { hardenedRuntime: true }),
});
run('codesign', ['--verify', '--deep', '--strict', app]);

makeZip();
run('xcrun', ['notarytool', 'submit', zip, '--keychain-profile', profile, '--wait']);
run('xcrun', ['stapler', 'staple', app]); // fails if Apple did not accept it
run('spctl', ['-a', '-vv', app]);
makeZip(); // again, so the zip holds the stapled app
console.log(zip);
