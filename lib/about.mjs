// About Kumi: version, licence and the open-source packages that ship with the app, read from what is installed.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './render.mjs';

const readJson = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};
const licenceOf = (j) =>
  typeof j.license === 'string' ? j.license : j.license?.type || j.licenses?.map((l) => l.type).join(' OR ') || 'Unknown';
const LICENSE_FILE = /^(licen[sc]e|copying)(\.(md|txt))?$/i;

// Every package Kumi needs at run time: its dependencies, their dependencies, and so on.
export function packages() {
  const root = readJson(path.join(ROOT, 'package.json')) || {};
  const found = new Map();
  const visit = (name, from) => {
    for (let dir = from; ; dir = path.dirname(dir)) {
      const pj = path.join(dir, 'node_modules', name, 'package.json');
      const j = readJson(pj);
      if (j) {
        if (found.has(name)) return;
        found.set(name, { name, version: j.version, license: licenceOf(j), homepage: j.homepage || '', dir: path.dirname(pj) });
        for (const dep of Object.keys({ ...j.dependencies, ...j.optionalDependencies })) visit(dep, path.dirname(pj));
        return;
      }
      if (dir === path.dirname(dir) || dir.length <= ROOT.length - 1) return;
    }
  };
  for (const name of Object.keys(root.dependencies || {})) visit(name, ROOT);
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function about() {
  const root = readJson(path.join(ROOT, 'package.json')) || {};
  return {
    name: 'Kumi',
    version: root.version || '',
    license: root.license || '',
    packages: packages().map(({ name, version, license, homepage }) => ({ name, version, license, homepage })),
  };
}

// The licence text shipped inside a package (only for packages in the list above).
export function licenseText(name) {
  const p = packages().find((x) => x.name === name);
  if (!p) return null;
  const file = fs.readdirSync(p.dir).find((f) => LICENSE_FILE.test(f));
  return file ? fs.readFileSync(path.join(p.dir, file), 'utf8').slice(0, 20000) : null;
}
