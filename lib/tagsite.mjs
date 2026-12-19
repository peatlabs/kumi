// The site's tag list (tags.json) and the tags written on items: counting how many items use a tag, and renaming or
// deleting one everywhere. Works on the saved files, so the editor saves first.
import fs from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from './atomic.mjs';
import { normalizeTags, parseTags, joinTags, tagSlug } from '../editor/tags.js';
import { layoutsOf } from './blocks.mjs';

const readJson = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};

export const readTags = (siteDir) => normalizeTags(readJson(path.join(siteDir, 'tags.json')));
export const writeTags = (siteDir, raw) => {
  const t = normalizeTags(raw);
  writeFileAtomic(path.join(siteDir, 'tags.json'), JSON.stringify(t, null, 2) + '\n');
  return t;
};

// every saved document that can hold items: [{ file, doc }]
function docs(siteDir) {
  const out = [];
  const dir = (d) => {
    const full = path.join(siteDir, d);
    if (!fs.existsSync(full)) return;
    for (const f of fs.readdirSync(full).filter((x) => x.endsWith('.json'))) out.push(path.join(full, f));
  };
  dir('pages');
  dir('blocks');
  for (const f of ['header', 'footer']) out.push(path.join(siteDir, 'partials', `${f}.json`));
  return out.map((file) => ({ file, doc: readJson(file) })).filter((x) => x.doc && Array.isArray(x.doc.layout));
}

function eachNode(list, fn) {
  for (const n of list || []) {
    fn(n);
    eachNode(n.children, fn);
  }
}

function scan(siteDir) {
  const counts = {};
  const names = {};
  for (const { doc } of docs(siteDir))
    eachNode(layoutsOf(doc).flat(), (n) => {
      if (typeof n.props?.tags === 'string')
        for (const t of parseTags(n.props.tags)) {
          counts[t.slug] = (counts[t.slug] || 0) + 1;
          names[t.slug] ||= t.label;
        }
    });
  return { counts, names };
}

// { slug: number of items that carry it }
export const tagUsage = (siteDir) => scan(siteDir).counts;

// The list plus every tag that is only written on items (older sites, hand-edited files): gray until given a color.
export function tagsWithUsed(siteDir) {
  const reg = readTags(siteDir);
  for (const [slug, name] of Object.entries(scan(siteDir).names)) reg.tags[slug] ||= { name, color: 'gray' };
  return reg;
}

// Rename (`to` is the new name) or remove (`to` is null) a tag on every item, and in the list. Returns how many items changed.
export function rewriteTag(siteDir, from, to) {
  let items = 0;
  const next = to == null ? null : String(to).trim().replace(/\s+/g, ' ');
  for (const { file, doc } of docs(siteDir)) {
    let changed = false;
    eachNode(layoutsOf(doc).flat(), (n) => {
      if (typeof n.props?.tags !== 'string') return;
      const list = parseTags(n.props.tags);
      if (!list.some((t) => t.slug === from)) return;
      const seen = new Set();
      const out = [];
      for (const t of list) {
        const label = t.slug === from ? next : t.label;
        const s = label ? tagSlug(label) : '';
        if (!s || seen.has(s)) continue;
        seen.add(s);
        out.push({ slug: s, label });
      }
      if (out.length) n.props.tags = joinTags(out);
      else delete n.props.tags;
      items++;
      changed = true;
    });
    if (changed) writeFileAtomic(file, JSON.stringify(doc, null, 2) + '\n');
  }
  const reg = readTags(siteDir);
  const mine = reg.tags[from];
  delete reg.tags[from];
  if (next && tagSlug(next)) reg.tags[tagSlug(next)] = { name: next, color: reg.tags[tagSlug(next)]?.color || mine?.color || 'gray' };
  writeTags(siteDir, reg);
  return { items, tags: tagsWithUsed(siteDir) };
}
