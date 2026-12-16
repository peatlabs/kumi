// Write a file so a crash, a full disk or a power cut can never leave half of it: the new text goes to a side file first,
// then replaces the real one in a single step. The old file stays whole until that moment.
import fs from 'node:fs';
import path from 'node:path';

export function writeFileAtomic(file, data, options = {}) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now().toString(36)}.tmp`);
  try {
    fs.writeFileSync(tmp, data, options);
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

// A file that exists but can't be read as JSON is kept aside (never silently treated as empty and overwritten).
export function setAsideBad(file) {
  try {
    const to = `${file}.damaged-${Date.now()}`;
    fs.renameSync(file, to);
    return to;
  } catch {
    return null;
  }
}
