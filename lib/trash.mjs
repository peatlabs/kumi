// Deleting a page, block, picture, font or data table moves it to <site>/.kumi/trash instead of erasing it, so a mistake
// (or a wrong call from Claude) can be undone by copying the file back. Items older than 60 days are removed on the next delete.
import fs from 'node:fs';
import path from 'node:path';

export function toTrash(siteDir, file) {
  if (!fs.existsSync(file)) return;
  const dir = path.join(siteDir, '.kumi', 'trash');
  try {
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(dir)) {
      const full = path.join(dir, f);
      if (Date.now() - fs.statSync(full).mtimeMs > 60 * 86400e3) fs.rmSync(full, { recursive: true, force: true });
    }
    const rel = path.relative(siteDir, file).replace(/[\\/]+/g, '__');
    fs.renameSync(file, path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}__${rel}`));
  } catch {
    fs.rmSync(file, { force: true }); // the trash folder isn't writable: delete as before
  }
}
