// The list of sites Kumi manages, kept outside any site (in the user's app-data folder).
// Each site = a source folder (what you edit) and an output folder (the built, uploadable files).
import fs from 'node:fs';
import { writeFileAtomic, setAsideBad } from './atomic.mjs';
import path from 'node:path';
import { ROOT, setSite, clearSite } from './render.mjs';
import { HOME } from './home.mjs';
import { siteTemplateDir } from './packs.mjs';

export { HOME };
const FILE = path.join(HOME, 'sites.json');

const read = () => {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    // Missing is normal on a first run. A damaged file is set aside so the next save can't wipe the only copy of the site list.
    if (fs.existsSync(FILE)) setAsideBad(FILE);
    return { active: null, sites: [] };
  }
};
const write = (reg) => {
  fs.mkdirSync(HOME, { recursive: true });
  writeFileAtomic(FILE, JSON.stringify(reg, null, 2) + '\n');
};

const defaultOutput = (source) => path.join(source, 'dist');
const looksLikeSite = (dir) => fs.existsSync(path.join(dir, 'pages')) || fs.existsSync(path.join(dir, 'settings.json'));
const slugify = (s) =>
  String(s || 'site')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'site';

// The site this process has open (undefined until it has opened one). The list on disk only remembers the last one
// chosen, and another process may change that, so a running Kumi never takes its open site from the file.
let current;
const openId = (reg) => (current === undefined ? reg.active : current);

export function listSites() {
  const reg = read();
  return {
    active: openId(reg),
    sites: reg.sites.map((s) => ({ ...s, exists: fs.existsSync(s.source), outputExists: fs.existsSync(s.output) })),
  };
}
export const getSite = (id) => read().sites.find((s) => s.id === id) || null;

// Create the starter files for a new site (never overwrites anything).
function scaffold(dir, name, template) {
  fs.mkdirSync(dir, { recursive: true });
  const found = siteTemplateDir(template);
  const tid = found ? template : null;
  const tpl = found || path.join(ROOT, 'templates/blank');
  fs.cpSync(tpl, dir, { recursive: true, force: false, errorOnExist: false, filter: (src) => path.basename(src) !== 'template.json' });
  const sf = path.join(dir, 'settings.json');
  if (tid) {
    // a starter site: use the new name for the title, {{company}} and the fake logo
    const cur = JSON.parse(fs.readFileSync(sf, 'utf8'));
    const old = cur.title;
    cur.title = name;
    cur.variables = { ...cur.variables, company: name };
    writeFileAtomic(sf, JSON.stringify(cur, null, 2) + '\n');
    const logo = path.join(dir, 'media/logo.svg');
    if (fs.existsSync(logo)) fs.writeFileSync(logo, fs.readFileSync(logo, 'utf8').replaceAll(old, String(name).replace(/[<>&"]/g, '')));
  } else if (!fs.existsSync(sf))
    fs.writeFileSync(
      sf,
      JSON.stringify(
        {
          title: name,
          lang: 'en',
          urlStyle: 'flat',
          variables: { company: name, tagline: 'Built with Kumi', email: '' },
          theme: {},
          customLess: '',
          headCode: '',
          footCode: '',
        },
        null,
        2,
      ) + '\n',
    );
}

export function addSite({ name, source, output, create, template }) {
  if (!source) throw new Error("Choose the site's source folder.");
  source = path.resolve(source);
  const reg = read();
  if (reg.sites.some((s) => s.source === source)) throw new Error('That folder is already in your list.');
  const exists = fs.existsSync(source);
  if (exists && !fs.statSync(source).isDirectory()) throw new Error('That path is a file, not a folder.');
  if (create) {
    if (exists && fs.readdirSync(source).some((f) => !f.startsWith('.')) && !looksLikeSite(source))
      throw new Error("That folder isn't empty and doesn't look like a Kumi site. Pick an empty folder for a new site.");
    scaffold(source, name || path.basename(source), template);
  } else if (!looksLikeSite(source)) {
    throw new Error('That folder doesn\'t look like a Kumi site (no pages or settings.json). Choose "New site" to start one there.');
  }
  let id = slugify(name || path.basename(source));
  while (reg.sites.some((s) => s.id === id)) id += '-2';
  const site = {
    id,
    name: name || path.basename(source),
    source,
    output: path.resolve(output || defaultOutput(source)),
    publish: { method: 'none' },
  };
  reg.sites.push(site);
  if (!reg.active) reg.active = id;
  write(reg);
  return site;
}

export function updateSite(id, patch) {
  const reg = read();
  const s = reg.sites.find((x) => x.id === id);
  if (!s) throw new Error('No such site.');
  if (patch.name != null) s.name = String(patch.name).trim() || s.name;
  if (patch.source) {
    const p = path.resolve(patch.source);
    if (!looksLikeSite(p)) throw new Error("That folder doesn't look like a Kumi site.");
    s.source = p;
  }
  if (patch.output) s.output = path.resolve(patch.output);
  // Left out of the site menu at the top. It stays in the list and can still be opened from there.
  if (patch.hidden != null) {
    if (patch.hidden) s.hidden = true;
    else delete s.hidden;
  }
  if (patch.publish) s.publish = patch.publish;
  if (patch.connection) s.connection = patch.connection; // the last connection check, shown next time
  write(reg);
  if (openId(reg) === id) setSite(s.source, s.output);
  return s;
}

export function removeSite(id) {
  // only removes it from the list — never touches files
  const reg = read();
  reg.sites = reg.sites.filter((s) => s.id !== id);
  // Removing the open site leaves nothing open: you choose which site to open next (never silently another one).
  if (openId(reg) === id) {
    current = null;
    clearSite();
  }
  if (reg.active === id) reg.active = null;
  write(reg);
  return openId(reg);
}

export function activate(id) {
  const reg = read();
  const s = reg.sites.find((x) => x.id === id);
  if (!s) throw new Error('No such site.');
  if (!fs.existsSync(s.source)) throw new Error(`The folder ${s.source} can't be found. Fix its location in the Sites list.`);
  reg.active = id;
  write(reg);
  current = id;
  setSite(s.source, s.output);
  return s;
}

// For a command-line build: use a folder (or the last-used site) without touching the site list,
// so building never switches the site in a Kumi that is running.
export function useForBuild(argvPath) {
  const reg = read();
  const source = argvPath && path.resolve(argvPath);
  const s = reg.sites.find((x) => (source ? x.source === source : x.id === reg.active));
  if (source && !looksLikeSite(source)) throw new Error(`${source} doesn't look like a Kumi site.`);
  const dir = source || s?.source;
  if (dir && fs.existsSync(dir)) setSite(dir, s?.output);
}

// At startup: a folder given on the command line is used first (and remembered). Otherwise the last-used site.
export function initActive(argvPath) {
  if (argvPath) {
    const source = path.resolve(argvPath);
    const reg = read();
    let s = reg.sites.find((x) => x.source === source);
    if (!s) s = addSite({ name: path.basename(source), source, create: !looksLikeSite(source) });
    return activate(s.id);
  }
  const { active, sites } = listSites();
  const s = sites.find((x) => x.id === active && x.exists);
  if (s) return activate(s.id);
  return null;
}
