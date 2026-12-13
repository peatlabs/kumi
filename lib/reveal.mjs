// Show a file in the system's file manager (Finder, Explorer): through Electron when running in the app, else Finder on macOS.
import { execFile } from 'node:child_process';

export function reveal(file) {
  if (globalThis.__kumiReveal) return globalThis.__kumiReveal(file);
  if (process.platform === 'darwin') execFile('open', ['-R', file], () => {});
}
