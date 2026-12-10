// Where Kumi keeps its own data (site list, add-on library). Outside the app, so updates never touch it.
import os from 'node:os';
import path from 'node:path';

export const HOME =
  process.env.KUMI_HOME ||
  (process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Application Support/Kumi') : path.join(os.homedir(), '.kumi'));
export const LIBRARY = path.join(HOME, 'library');
