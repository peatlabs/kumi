// Settings for the whole app (not for one site), kept next to the site list outside the app itself.
import fs from 'node:fs';
import { writeFileAtomic } from './atomic.mjs';
import path from 'node:path';
import { HOME } from './home.mjs';

const FILE = path.join(HOME, 'prefs.json');
export const DEFAULTS = {
  spellCheck: true, // spelling in Preflight
  liveAudit: true, // the Audit panel checks again after every save
  defaultDevice: 'desktop', // the preview width a site opens with: desktop, tablet or mobile
  googleAccount: '', // the Google account the Search Console buttons should open with
};

export function readPrefs() {
  try {
    return clean({ ...DEFAULTS, ...(JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}) });
  } catch {
    return clean(DEFAULTS);
  }
}

// Only known keys, with the right kinds of value
export function clean(p) {
  return {
    spellCheck: p.spellCheck !== false,
    liveAudit: p.liveAudit !== false,
    defaultDevice: ['desktop', 'tablet', 'mobile'].includes(p.defaultDevice) ? p.defaultDevice : 'desktop',
    googleAccount: /^[^\s@&?#]+@[^\s@&?#]+$/.test(String(p.googleAccount || '').trim()) ? String(p.googleAccount).trim() : '',
  };
}

export function writePrefs(patch) {
  const next = clean({ ...readPrefs(), ...patch });
  fs.mkdirSync(HOME, { recursive: true });
  writeFileAtomic(FILE, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}
