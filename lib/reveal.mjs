// Show a file in the system's file manager (Finder, Explorer): through Electron when running in the app, else the system's own.
import { execFile } from 'node:child_process';
import path from 'node:path';

export function reveal(file) {
  if (globalThis.__kumiReveal) return globalThis.__kumiReveal(file);
  if (process.platform === 'darwin') execFile('open', ['-R', file], () => {});
  else if (process.platform === 'win32') execFile('explorer', [`/select,${path.normalize(file)}`], () => {});
  else execFile('xdg-open', [path.dirname(file)], () => {});
}
