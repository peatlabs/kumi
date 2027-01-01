// Data tables: every <site>/data/<name>.csv becomes js/data-<name>.js at build time
// (window.DATA["<name>"] = [ {column: value, ...}, ... ]) so page scripts can use it.
import fs from 'node:fs';
import { toTrash } from './trash.mjs';
import { writeFileAtomic } from './atomic.mjs';
import path from 'node:path';
import { insideFile } from './paths.mjs';

export function parseCsv(text) {
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  const s = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const toCsvLine = (cells) =>
  cells
    .map((v) => {
      v = String(v ?? '');
      return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    })
    .join(',');
const stringifyCsv = (rows) => rows.map(toCsvLine).join('\n') + '\n';

// First row = column names. Returns objects (blank cells stay '').
export function csvToObjects(text) {
  const [head, ...rows] = parseCsv(text);
  if (!head) return { columns: [], rows: [] };
  const columns = head.map((h) => h.trim());
  return { columns, rows: rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, (r[i] ?? '').trim()]))) };
}

// Extra checks for known tables so a typo shows up at build time with its row number.
const CELL = /^(yes|no|\?|[~+] \S.*)( \[[\w,.-]+\])?$/;
const COLS = ['save', 'mylib', 'knobs', 'audition', 'find', 'load', 'preview', 'sound', 'tags', 'library', 'design'];
const FLAGS = ['au3', 'intel', 'star', 'every'];
export function validate(name, { columns, rows }) {
  const w = [];
  if (name === 'plugin-support') {
    for (const c of ['maker', 'plugin', ...COLS]) if (!columns.includes(c)) w.push(`data/${name}.csv: missing column “${c}”`);
    rows.forEach((r, i) => {
      const at = `data/${name}.csv row ${i + 2} (${r.plugin || '?'})`;
      if (!r.maker) w.push(`${at}: maker is empty`);
      if (!r.plugin) w.push(`${at}: plugin is empty`);
      for (const c of COLS)
        if (!CELL.test(r[c] || ''))
          w.push(`${at}, column “${c}”: “${r[c] || ''}” should be yes, no, ?, “~ words” or “+ words” (optionally followed by [1])`);
      for (const f of (r.flags || '').split(/[\s,]+/).filter(Boolean))
        if (!FLAGS.includes(f)) w.push(`${at}: unknown flag “${f}” (use ${FLAGS.join(', ')})`);
    });
  }
  return w;
}

// → { 'plugin-support': { js, warnings }, ... }
export function buildDataScripts(siteDir) {
  const dir = path.join(siteDir, 'data');
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.csv'))) {
    if (!insideFile(siteDir, `data/${f}`)) continue; // a link that leads out of the site folder is never published
    const name = f.replace(/\.csv$/, '');
    const parsed = csvToObjects(fs.readFileSync(path.join(dir, f), 'utf8'));
    out[name] = {
      js: `window.DATA=window.DATA||{};window.DATA[${JSON.stringify(name)}]=${JSON.stringify(parsed.rows)};\n`,
      warnings: validate(name, parsed),
    };
  }
  return out;
}

// used by the editor's Data tab
const okName = (n) => /^[a-z0-9][a-z0-9-]*$/.test(n);
export function listTables(siteDir) {
  const dir = path.join(siteDir, 'data');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((x) => x.endsWith('.csv'))
    .map((f) => f.replace(/\.csv$/, ''))
    .sort()
    .map((n) => `${n}.csv`)
    .map((f) => {
      const [head = [], ...rows] = parseCsv(fs.readFileSync(path.join(dir, f), 'utf8'));
      return { name: f.replace(/\.csv$/, ''), columns: head, rows: rows.length };
    });
}
export function readTable(siteDir, name) {
  if (!okName(name)) throw new Error('Table names use lowercase letters, numbers and dashes.');
  const file = path.join(siteDir, 'data', `${name}.csv`);
  const [columns = [], ...rows] = fs.existsSync(file) ? parseCsv(fs.readFileSync(file, 'utf8')) : [];
  const grid = rows.map((r) => columns.map((_, i) => r[i] ?? ''));
  return { columns, rows: grid, warnings: validate(name, csvToObjects(stringifyCsv([columns, ...grid]))) };
}
export function writeTable(siteDir, name, { columns, rows }) {
  if (!okName(name)) throw new Error('Table names use lowercase letters, numbers and dashes.');
  fs.mkdirSync(path.join(siteDir, 'data'), { recursive: true });
  const text = stringifyCsv([columns, ...rows.filter((r) => r.some((c) => String(c).trim() !== ''))]);
  writeFileAtomic(path.join(siteDir, 'data', `${name}.csv`), text);
  return validate(name, csvToObjects(text));
}
export function deleteTable(siteDir, name) {
  if (!okName(name)) throw new Error('Bad table name.');
  toTrash(siteDir, path.join(siteDir, 'data', `${name}.csv`));
}
