#!/usr/bin/env node
// Kumi connector for Claude (Model Context Protocol, over stdio).
// It lets Claude read and edit the site that is open in Kumi, through Kumi's own local server, so changes
// appear in the open editor. It never publishes, and it only talks to this computer.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkTree } from '../editor/a11y-checks.js';
import {
  CODE,
  COMMON,
  languagesOf,
  isMulti,
  pageLang,
  defaultCode,
  translationSlug,
  translationsOf,
} from '../bundled-plugins/multilingual/editor/shared.js';

const HOME =
  process.env.KUMI_HOME ||
  (process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Application Support/Kumi') : path.join(os.homedir(), '.kumi'));
const running = () => {
  try {
    return JSON.parse(fs.readFileSync(path.join(HOME, 'running.json'), 'utf8'));
  } catch {
    return {};
  }
};
const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;
const base = () => {
  const env = (process.env.KUMI_URL || '').replace(/\/$/, '');
  if (env && LOOPBACK.test(env)) return env;
  return `http://127.0.0.1:${running().port || 4000}`;
};
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

// The site Claude looked at. Writes name it, so they are refused if another site has been opened since.
let siteId = null;
async function api(p, opts = {}) {
  let r;
  try {
    r = await fetch(base() + p, {
      ...opts,
      headers: {
        'X-Kumi-Source': 'mcp',
        'X-Kumi-Token': running().token || '',
        ...(siteId ? { 'X-Kumi-Site': siteId } : {}),
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new Error('Kumi is not running. Open the Kumi app (with a site open), then try again.');
  }
  const data = await r.json().catch(() => ({}));
  if (r.status === 409 && /switched/.test(data.error || ''))
    throw new Error('Another site was opened in Kumi, so nothing was changed. Call kumi_status to see which site is open now.');
  if (!r.ok) throw new Error(data.error || `${r.status} ${r.statusText}`);
  return data;
}
const put = (p, body) => api(p, { method: 'PUT', body: JSON.stringify(body) });
const post = (p, body = {}) => api(p, { method: 'POST', body: JSON.stringify(body) });

let schemaCache = null;
async function state() {
  const st = await api('/api/state');
  if (st.noSite) throw new Error('No site is open in Kumi. Open or create a site first.');
  schemaCache = st.schema;
  siteId ||= st.sites?.active || null;
  return st;
}
const schema = async () => schemaCache || (await state()).schema;

// documents
// A target may end in @<language code> (header@fr, block:sidebar@fr): the version of the header, footer or block for that language.
const LANGCODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const splitTarget = (t) => {
  const s = String(t);
  const i = s.lastIndexOf('@');
  return i > 0 && LANGCODE.test(s.slice(i + 1)) ? [s.slice(0, i), s.slice(i + 1)] : [s, ''];
};
const baseTarget = (t) => splitTarget(t)[0];
const isShared = (t) => baseTarget(t) === 'header' || baseTarget(t) === 'footer';
const blockId = (target) => (baseTarget(target).startsWith('block:') ? baseTarget(target).slice(6) : '');
const docUrl = (target) => {
  const [base, lang] = splitTarget(target);
  const q = lang ? `?lang=${encodeURIComponent(lang)}` : '';
  if (base === 'header' || base === 'footer') return `/api/doc/${base}${q}`;
  if (blockId(target)) return `/api/doc/block/${encodeURIComponent(blockId(target))}${q}`;
  if (lang)
    throw new Error(
      'Language versions with @ are for the header, footer and blocks. A page in another language is a page of its own: use its address (see kumi_get_languages).',
    );
  return `/api/doc/page/${encodeURIComponent(target)}`;
};
const getDoc = async (target) => {
  if (blockId(target)) {
    const st = await state();
    if (!(st.blocks || []).some((b) => b.id === blockId(target)))
      throw new Error(
        `There is no block "${blockId(target)}". Blocks: ${(st.blocks || []).map((b) => b.id).join(', ') || 'none yet'}. Use kumi_create_block to make one.`,
      );
  } else if (!isShared(target)) {
    const st = await state();
    if (!st.pages.some((p) => p.slug === target))
      throw new Error(`There is no page "${target}". Pages: ${st.pages.map((p) => p.slug).join(', ')}. Use kumi_create_page to make one.`);
  }
  const d = await api(docUrl(target));
  d.layout ||= [];
  return d;
};
// A Switcher item can hold one Row, and nothing inside that Row can hold another (the editor has the same rule).
function checkRows(nodes, inRow = false, parent = null) {
  let rows = 0;
  const spots = new Set(); // one "Above buttons" and one "Below buttons" spot in a Switcher
  for (const n of nodes || []) {
    if (n.type === 'switcher_above' || n.type === 'switcher_below') {
      if (spots.has(n.type)) throw new Error(`A Switcher can have only one "${n.type}".`);
      spots.add(n.type);
    }
    if (n.type === 'row') {
      if (inRow) throw new Error('A Row inside a Switcher item cannot hold another Row.');
      if (parent === 'switcher_item' && ++rows > 1) throw new Error('A Switcher item can hold only one Row.');
    }
    checkRows(n.children, inRow || (n.type === 'row' && parent === 'switcher_item'), n.type);
  }
}
const saveDoc = (target, doc) => {
  checkRows(doc.layout);
  return put(docUrl(target), doc);
};

function find(list, id, parent = null) {
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    if (n.id === id) return { node: n, list, index: i, parent };
    const hit = find(n.children || [], id, n);
    if (hit) return hit;
  }
  return null;
}
const compact = (n, sc) => ({
  id: n.id,
  type: n.type,
  ...(Object.keys(n.props || {}).length ? { props: n.props } : {}),
  ...(n.children?.length ? { children: n.children.map((c) => compact(c, sc)) } : {}),
});

// Form fields are allowed anywhere inside a Form (in its columns too), and a Form never inside another Form.
function canHold(sc, parentType, childType, inForm) {
  if (inForm && childType === 'form') return false;
  return sc[parentType].accepts.includes(childType) || (inForm && !!sc[childType].inForm && sc[parentType].accepts.length > 0);
}

// Is the element with this id a Form, or somewhere inside one?
function insideForm(layout, id, within = false) {
  for (const n of layout || []) {
    const here = within || n.type === 'form';
    if (n.id === id) return here;
    const r = insideForm(n.children, id, here);
    if (r) return true;
  }
  return false;
}

async function make(spec, inForm = false) {
  const sc = await schema();
  const d = sc[spec.type];
  if (!d) throw new Error(`Unknown element type "${spec.type}". Use kumi_list_elements to see the valid types.`);
  const inside = inForm || spec.type === 'form';
  const kids = spec.children
    ? await Promise.all(spec.children.map((c) => make(c, inside)))
    : await Promise.all(
        (d.placeholder || []).map((t) => (Array.isArray(t) ? make({ type: t[0], props: t[1] }, inside) : make({ type: t }, inside))),
      );
  for (const k of kids)
    if (!canHold(sc, spec.type, k.type, inside))
      throw new Error(`"${spec.type}" cannot contain "${k.type}". It accepts: ${d.accepts.join(', ') || 'nothing'}.`);
  return { id: uid(), type: spec.type, props: { ...(spec.props || {}) }, children: kids };
}
async function checkProps(type, props) {
  const sc = await schema();
  const fields = sc[type]?.fields || {};
  const unknown = Object.keys(props || {}).filter((k) => !(k in fields));
  if (unknown.length)
    throw new Error(
      `"${type}" has no setting called ${unknown.map((k) => `"${k}"`).join(', ')}. Valid settings: ${Object.keys(fields).join(', ')}.`,
    );
  for (const [k, v] of Object.entries(props || {})) {
    const f = fields[k];
    if (f?.type === 'select' && v !== '' && !f.options.some(([, val]) => String(val) === String(v)))
      throw new Error(
        `"${v}" is not a valid value for ${type}.${k}. Options: ${f.options.map(([l, val]) => `${val === '' ? '(empty)' : val} = ${l}`).join('; ')}.`,
      );
  }
}

// tools
const J = (x) => ({ content: [{ type: 'text', text: typeof x === 'string' ? x : JSON.stringify(x, null, 1) }] });
const TARGET = {
  type: 'string',
  description:
    'Which document: a page slug (e.g. "index", "about"), "header", "footer", or "block:<id>" for a global block (see kumi_list_blocks). On a site with several languages, add @<code> to the header, footer or a block for that language\'s version (header@fr, block:sidebar@fr); a page in another language is a page of its own, with its own slug.',
};

const TOOLS = [
  {
    name: 'kumi_status',
    description: 'Show which site is open in Kumi, its pages, menus and media files. Start here.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      siteId = null; // from here on, changes go to the site that is open now
      const st = await state();
      return J({
        site: st.sites?.sites?.find((s) => s.id === st.sites.active)?.name || st.sitePath,
        path: st.sitePath,
        title: st.settings?.title,
        pages: st.pages,
        blocks: st.blocks,
        menus: st.menus,
        media: st.media,
        theme: st.settings?.theme || {},
        mode: st.settings?.mode || 'light',
      });
    },
  },

  {
    name: 'kumi_list_elements',
    description:
      'List every element type Kumi can add: its settings (name, kind, options), which children it accepts, and what is created inside it by default. Call this before adding or changing elements. Pass "type" for one element in full.',
    inputSchema: { type: 'object', properties: { type: { type: 'string', description: 'Optional element type for full detail.' } } },
    async run({ type }) {
      const sc = await schema();
      if (type) {
        const d = sc[type];
        if (!d) throw new Error(`Unknown type "${type}".`);
        return J({
          type,
          title: d.title,
          group: d.group,
          accepts: d.accepts,
          creates_by_default: (d.placeholder || []).map((t) => (Array.isArray(t) ? t[0] : t)),
          defaults: d.defaults,
          settings: Object.fromEntries(
            Object.entries(d.fields).map(([k, f]) => [
              k,
              {
                kind: f.type,
                label: f.label,
                tab: f.tab,
                ...(f.options ? { options: f.options.map(([l, v]) => (v === '' ? `(empty)=${l}` : `${v}=${l}`)) } : {}),
                ...(f.showIf || f.dimIf ? { only_when: f.showIf || f.dimIf } : {}),
                ...(f.hint ? { hint: f.hint } : {}),
              },
            ]),
          ),
        });
      }
      return J(
        Object.entries(sc).map(([k, d]) => ({
          type: k,
          title: d.title,
          group: d.group,
          ...(d.item
            ? {
                item_of: Object.entries(sc)
                  .filter(([, x]) => x.accepts.includes(k))
                  .map(([n]) => n),
              }
            : {}),
          accepts: d.accepts,
        })),
      );
    },
  },

  {
    name: 'kumi_get_page',
    description:
      'Read a page (or the header/footer) as a tree: each node has an id, type and the settings that differ from defaults, plus its children. Structure is always section > row > column > elements.',
    inputSchema: { type: 'object', properties: { target: TARGET }, required: ['target'] },
    async run({ target }) {
      const d = await getDoc(target);
      if (blockId(target)) return J({ block: blockId(target), name: d.name, layout: d.layout.map((n) => compact(n)) });
      return J({
        title: d.title,
        slug: d.slug,
        description: d.description,
        showHeader: d.showHeader,
        showFooter: d.showFooter,
        ...(d.lang ? { lang: d.lang } : {}),
        ...(d.group ? { translationGroup: d.group } : {}),
        ...(d.machineTranslated ? { machineTranslated: true } : {}),
        ...(isShared(target) && splitTarget(target)[1]
          ? { language: splitTarget(target)[1], hasOwnVersion: !!d.translated, machineTranslated: !!d.machineTranslated }
          : {}),
        layout: d.layout.map((n) => compact(n)),
      });
    },
  },

  {
    name: 'kumi_add_section',
    description:
      'Add a section containing one row with the given column widths, ready to fill. columns is a list of widths like ["1-1"] (whole), ["1-2","1-2"] (halves), ["1-3","1-3","1-3"], ["2-3","1-3"]. Returns the new ids (section, row, and each column) so you can add elements into the columns.',
    inputSchema: {
      type: 'object',
      properties: {
        target: TARGET,
        index: { type: 'integer', description: 'Position among the sections (0 = first). Omit to add at the end.' },
        columns: { type: 'array', items: { type: 'string' } },
        section_props: { type: 'object', description: 'Settings for the section, e.g. {"style":"muted","padding":"large"}.' },
      },
      required: ['target'],
    },
    async run({ target, index, columns = ['1-1'], section_props = {} }) {
      await checkProps('section', section_props);
      const doc = await getDoc(target);
      const cols = columns.map((w) => ({
        id: uid(),
        type: 'column',
        props: { width_default: '1-1', width_medium: columns.length === 1 ? '' : w },
        children: [],
      }));
      const row = { id: uid(), type: 'row', props: {}, children: cols };
      const sec = { id: uid(), type: 'section', props: section_props, children: [row] };
      const at = index == null ? doc.layout.length : Math.max(0, Math.min(index, doc.layout.length));
      doc.layout.splice(at, 0, sec);
      await saveDoc(target, doc);
      return J({ section: sec.id, row: row.id, columns: cols.map((c) => c.id) });
    },
  },

  {
    name: 'kumi_add_element',
    description:
      'Add an element inside a parent (a column, or a container like panel/accordion/grid). parent_id is the id of the column or container. For compound elements pass nested children, e.g. an accordion with accordion_item children. Settings must exist for that type (see kumi_list_elements). Returns the new element id.',
    inputSchema: {
      type: 'object',
      properties: {
        target: TARGET,
        parent_id: { type: 'string' },
        type: { type: 'string' },
        props: { type: 'object' },
        children: { type: 'array', items: { type: 'object' }, description: 'Nested {type, props, children} for the new element.' },
        index: { type: 'integer', description: 'Position inside the parent. Omit to add at the end.' },
      },
      required: ['target', 'parent_id', 'type'],
    },
    async run({ target, parent_id, type, props = {}, children, index }) {
      const sc = await schema();
      const doc = await getDoc(target);
      const par = find(doc.layout, parent_id);
      if (!par) throw new Error(`No element with id "${parent_id}" on "${target}".`);
      const inForm = insideForm(doc.layout, parent_id);
      if (!canHold(sc, par.node.type, type, inForm))
        throw new Error(`"${par.node.type}" cannot contain "${type}". It accepts: ${sc[par.node.type].accepts.join(', ') || 'nothing'}.`);
      const walkCheck = async (spec) => {
        await checkProps(spec.type, spec.props);
        for (const c of spec.children || []) await walkCheck(c);
      };
      await walkCheck({ type, props, children });
      const node = await make({ type, props, children }, inForm);
      const list = (par.node.children ||= []);
      list.splice(index == null ? list.length : Math.max(0, Math.min(index, list.length)), 0, node);
      await saveDoc(target, doc);
      return J({ id: node.id, children: (node.children || []).map((c) => ({ id: c.id, type: c.type })) });
    },
  },

  {
    name: 'kumi_update_element',
    description:
      'Change settings of an element. props are merged into the existing settings; set a value to null to remove it (back to default).',
    inputSchema: {
      type: 'object',
      properties: { target: TARGET, id: { type: 'string' }, props: { type: 'object' } },
      required: ['target', 'id', 'props'],
    },
    async run({ target, id, props }) {
      const doc = await getDoc(target);
      const hit = find(doc.layout, id);
      if (!hit) throw new Error(`No element with id "${id}" on "${target}".`);
      await checkProps(hit.node.type, Object.fromEntries(Object.entries(props).filter(([, v]) => v !== null)));
      hit.node.props ||= {};
      for (const [k, v] of Object.entries(props)) {
        if (v === null) delete hit.node.props[k];
        else hit.node.props[k] = v;
      }
      await saveDoc(target, doc);
      return J({ id, props: hit.node.props });
    },
  },

  {
    name: 'kumi_move_element',
    description: 'Move an element to a different parent and/or position.',
    inputSchema: {
      type: 'object',
      properties: {
        target: TARGET,
        id: { type: 'string' },
        parent_id: {
          type: 'string',
          description: 'New parent id. Omit to keep the same parent (just reorder), or use "root" for the top level (sections only).',
        },
        index: { type: 'integer' },
      },
      required: ['target', 'id'],
    },
    async run({ target, id, parent_id, index }) {
      const sc = await schema();
      const doc = await getDoc(target);
      const hit = find(doc.layout, id);
      if (!hit) throw new Error(`No element with id "${id}".`);
      let dest, destType;
      if (!parent_id) {
        dest = hit.list;
        destType = hit.parent ? hit.parent.type : 'root';
      } else if (parent_id === 'root') {
        dest = doc.layout;
        destType = 'root';
      } else {
        const p = find(doc.layout, parent_id);
        if (!p) throw new Error(`No element with id "${parent_id}".`);
        if (find(hit.node.children || [], parent_id)) throw new Error('Cannot move an element into itself.');
        dest = p.node.children ||= [];
        destType = p.node.type;
      }
      const ok = destType === 'root' ? hit.node.type === 'section' : sc[destType].accepts.includes(hit.node.type);
      if (!ok) throw new Error(`"${destType}" cannot contain "${hit.node.type}".`);
      hit.list.splice(hit.index, 1);
      dest.splice(index == null ? dest.length : Math.max(0, Math.min(index, dest.length)), 0, hit.node);
      await saveDoc(target, doc);
      return J({ moved: id });
    },
  },

  {
    name: 'kumi_duplicate_element',
    description: 'Duplicate an element (with everything inside it) right after the original.',
    inputSchema: { type: 'object', properties: { target: TARGET, id: { type: 'string' } }, required: ['target', 'id'] },
    async run({ target, id }) {
      const doc = await getDoc(target);
      const hit = find(doc.layout, id);
      if (!hit) throw new Error(`No element with id "${id}".`);
      const clone = (n) => ({ ...JSON.parse(JSON.stringify(n)), id: uid(), children: (n.children || []).map(clone) });
      const copy = clone(hit.node);
      hit.list.splice(hit.index + 1, 0, copy);
      await saveDoc(target, doc);
      return J({ id: copy.id });
    },
  },

  {
    name: 'kumi_delete_element',
    description: "Delete an element and everything inside it. (Kumi's editor can undo this with Cmd+Z.)",
    inputSchema: { type: 'object', properties: { target: TARGET, id: { type: 'string' } }, required: ['target', 'id'] },
    async run({ target, id }) {
      const doc = await getDoc(target);
      const hit = find(doc.layout, id);
      if (!hit) throw new Error(`No element with id "${id}".`);
      hit.list.splice(hit.index, 1);
      await saveDoc(target, doc);
      return J({ deleted: id });
    },
  },

  {
    name: 'kumi_set_page',
    description:
      'Change page settings: title, description (meta), slug cannot change here. showHeader / showFooter turn the shared header and footer on or off for this page. noindex hides the page from search engines; canonical, shareTitle, shareDescription and shareImage control search and sharing tags (all optional).',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        breadcrumbTitle: { type: 'string', description: 'Name used for this page in automatic breadcrumbs (empty = the page title).' },
        showHeader: { type: 'boolean' },
        showFooter: { type: 'boolean' },
      },
      required: ['target'],
    },
    async run({ target, ...rest }) {
      if (isShared(target) || blockId(target)) throw new Error('Pick a page.');
      const doc = await getDoc(target);
      for (const k of [
        'title',
        'description',
        'breadcrumbTitle',
        'showHeader',
        'showFooter',
        'noindex',
        'canonical',
        'shareTitle',
        'shareDescription',
        'shareImage',
      ])
        if (k in rest) doc[k] = rest[k];
      await saveDoc(target, doc);
      return J({ ok: true });
    },
  },

  {
    name: 'kumi_create_page',
    description:
      'Create a new page. Optionally start from a page template id (see kumi_list_templates). Pages made from legal templates (privacy, accessibility) are flagged for the user to review before saving in the editor.',
    inputSchema: {
      type: 'object',
      properties: { title: { type: 'string' }, slug: { type: 'string' }, template: { type: 'string' } },
      required: ['title'],
    },
    async run({ title, slug, template }) {
      const r = await post('/api/pages', { title, slug, template });
      return J(r);
    },
  },

  {
    name: 'kumi_list_templates',
    description: 'List the page templates and sections Kumi offers.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      const t = await api('/api/templates');
      return J({
        pages: t.pages.map((p) => ({ id: p.id, name: p.name, description: p.description })),
        sites: t.sites.map((s) => ({ id: s.id, name: s.name })),
      });
    },
  },

  {
    name: 'kumi_delete_page',
    description: 'Delete a page. The home page ("index") cannot be deleted. Ask the user first.',
    inputSchema: { type: 'object', properties: { slug: { type: 'string' } }, required: ['slug'] },
    async run({ slug }) {
      await api(`/api/doc/page/${encodeURIComponent(slug)}`, { method: 'DELETE' });
      return J({ deleted: slug });
    },
  },

  {
    name: 'kumi_get_style',
    description:
      'Read the site style: theme variables the user has set (Less variables like @global-primary-background), mode (light/dark) and the full list of available variables with their groups.',
    inputSchema: { type: 'object', properties: { include_all_variables: { type: 'boolean' } } },
    async run({ include_all_variables }) {
      const st = await state();
      return J({
        set: st.settings.theme || {},
        mode: st.settings.mode || 'light',
        ...(include_all_variables
          ? {
              available: st.themeGroups.map((g) => ({
                group: g.group,
                vars: g.vars.map(([name, label, kind, dflt]) => ({ name, label, kind, default: dflt })),
              })),
            }
          : {}),
      });
    },
  },

  {
    name: 'kumi_set_style',
    description:
      'Set or clear theme variables (e.g. {"@global-primary-background":"#c23d17"}). Pass null to clear one. Use kumi_get_style with include_all_variables to see names. Check text contrast: body text should reach 4.5:1 on its background.',
    inputSchema: {
      type: 'object',
      properties: { vars: { type: 'object' }, mode: { type: 'string', enum: ['light', 'dark'] } },
      required: [],
    },
    async run({ vars = {}, mode }) {
      const st = await state();
      const s = st.settings;
      s.theme ||= {};
      for (const [k, v] of Object.entries(vars)) {
        if (!/^@[\w-]+$/.test(k)) throw new Error(`"${k}" is not a variable name.`);
        if (v === null || v === '') delete s.theme[k];
        else s.theme[k] = String(v);
      }
      if (mode) s.mode = mode;
      const r = await put('/api/settings', s);
      return J({ ok: true, ...(r.lessError ? { lessError: r.lessError } : {}) });
    },
  },

  {
    name: 'kumi_set_menu',
    description:
      'Replace a navigation menu. items: [{label, href, children?: [{label, href}]}]. Menu names are in kumi_status (e.g. "main", "footer").',
    inputSchema: {
      type: 'object',
      properties: { menu: { type: 'string' }, items: { type: 'array', items: { type: 'object' } } },
      required: ['menu', 'items'],
    },
    async run({ menu, items }) {
      const st = await state();
      const menus = { ...st.menus, [menu]: items };
      await put('/api/menus', menus);
      return J({ ok: true });
    },
  },

  {
    name: 'kumi_list_blocks',
    description:
      'List the global blocks: named pieces of layout (a sidebar, a newsletter signup) that are stored once and shown on every page that has a Global block element pointing at them. Shows where each is used. Read or edit one with target "block:<id>" in the page tools.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      const st = await state();
      return J(st.blocks || []);
    },
  },

  {
    name: 'kumi_create_block',
    description:
      'Create an empty global block with a name (for example "Sidebar"). Fill it with kumi_add_section / kumi_add_element using target "block:<id>", then put it on pages by adding a "global" element with its block setting set to the id. Changing the block changes every page that uses it.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
    async run({ name }) {
      const r = await post('/api/blocks', { name });
      return J({ id: r.id, target: `block:${r.id}` });
    },
  },

  {
    name: 'kumi_delete_block',
    description:
      'Delete a global block. Refused while any page, the header, the footer or another block still uses it (the message says where). Ask the user first.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    async run({ id }) {
      await api(`/api/doc/block/${encodeURIComponent(id)}`, { method: 'DELETE' });
      return J({ deleted: id });
    },
  },

  // ---- Several languages ----
  {
    name: 'kumi_get_languages',
    description:
      'Show how the site handles languages: the default language, the other languages, the words that must not be translated, and what is missing. Pages in the default language list the languages they have no translation in. The header, footer and each global block show, per language, whether they have their own version, whether it was written by AI and not reviewed yet, and whether it is older than the default version. Call this before translating.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      const st = await state();
      const s = st.settings || {};
      const langs = languagesOf(s);
      if (langs.length < 2)
        return J({ default: langs[0], languages: [], note: 'This site has one language. Use kumi_set_languages to add more.' });
      const docs = await Promise.all(st.pages.map(async (p) => ({ ...p, ...(await api(`/api/doc/page/${encodeURIComponent(p.slug)}`)) })));
      const d = defaultCode(s);
      const pages = docs
        .filter((p) => !p.draft && pageLang(p, s) === d && p.slug !== '404')
        .map((p) => {
          const tr = translationsOf(docs, p, s);
          return {
            slug: p.slug,
            title: p.title,
            translations: Object.fromEntries(
              Object.entries(tr)
                .filter(([c]) => c !== d)
                .map(([c, x]) => [
                  c,
                  {
                    slug: x.slug,
                    machineTranslated: !!x.machineTranslated,
                    olderThanDefault: !!st.pages.find((q) => q.slug === x.slug)?.stale,
                  },
                ]),
            ),
            missing: langs.filter((l) => !l.isDefault && !tr[l.code]).map((l) => l.code),
          };
        });
      const shared = {};
      const targets = ['header', 'footer', ...(st.blocks || []).map((b) => `block:${b.id}`)];
      for (const t of targets)
        shared[t] = Object.fromEntries(
          await Promise.all(
            langs
              .filter((l) => !l.isDefault)
              .map(async (l) => {
                const v = await api(docUrl(`${t}@${l.code}`));
                return [l.code, { ownVersion: !!v.translated, machineTranslated: !!v.machineTranslated, olderThanDefault: !!v.stale }];
              }),
          ),
        );
      return J({
        default: langs[0],
        languages: langs.slice(1),
        doNotTranslate: String(s.doNotTranslate || '')
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
        pages,
        headerFooterBlocks: shared,
        menus: 'A menu named main.fr is used instead of main on French pages (kumi_set_menu).',
      });
    },
  },

  {
    name: 'kumi_set_languages',
    description:
      'Set the other languages of the site (the default language is changed by the user in Site settings). languages: [{code, name}] with a short code such as "fr" or "pt-BR" and the name as visitors should see it ("Français"). doNotTranslate: brand and product names to leave as they are. This replaces the list, so include the languages already set. Ask the user before adding a language.',
    inputSchema: {
      type: 'object',
      properties: {
        languages: {
          type: 'array',
          items: { type: 'object', properties: { code: { type: 'string' }, name: { type: 'string' } }, required: ['code'] },
        },
        doNotTranslate: { type: 'array', items: { type: 'string' } },
      },
      required: ['languages'],
    },
    async run({ languages, doNotTranslate }) {
      const st = await state();
      const s = { ...st.settings };
      const d = defaultCode(s);
      const old = new Map((s.languages || []).map((l) => [l.code, l]));
      const seen = new Set([d]);
      const next = [];
      for (const l of languages) {
        const code = String(l.code || '').trim();
        if (!CODE.test(code)) throw new Error(`"${code}" is not a language code. Use something like fr, de or pt-BR.`);
        if (code === d) throw new Error(`"${code}" is the default language already.`);
        if (seen.has(code)) continue;
        seen.add(code);
        next.push({ ...(old.get(code) || {}), code, name: String(l.name || old.get(code)?.name || COMMON[code] || code) });
      }
      s.languages = next;
      if (Array.isArray(doNotTranslate))
        s.doNotTranslate = doNotTranslate
          .map((x) => String(x).trim())
          .filter(Boolean)
          .join('\n');
      await put('/api/settings', s);
      return J({ ok: true, default: d, languages: next });
    },
  },

  {
    name: 'kumi_start_translation',
    description:
      'Begin the translation of a page: creates the page for the other language as a copy of the source (its address is in the language folder, such as fr/about; the home page becomes fr), ties the two together and returns the new page. Then translate it with the usual tools on the new slug: kumi_get_page, kumi_update_element for every visible text (headlines, text, buttons, link labels, image alt text, form labels), kumi_set_page for the title, description and share texts. Keep the structure and element ids. Point internal links at the translated pages (/fr/about instead of /about) where they exist. Leave the words from doNotTranslate (kumi_get_languages) as they are. Translate menu labels with kumi_set_menu on a menu named like main.fr. When the page is finished, call kumi_translation_done. Everything you write in another language is marked "written by AI" until the user reviews it; you cannot clear that mark.',
    inputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string', description: 'Slug of the page in the default language.' },
        lang: { type: 'string', description: 'Language code, set up with kumi_set_languages.' },
      },
      required: ['source', 'lang'],
    },
    async run({ source, lang }) {
      const st = await state();
      const s = st.settings || {};
      if (!isMulti(s) || !languagesOf(s).some((l) => l.code === lang && !l.isDefault))
        throw new Error(`"${lang}" is not one of the site's other languages. Use kumi_set_languages first (ask the user).`);
      const src = await getDoc(source);
      if (isShared(source) || blockId(source))
        throw new Error('Pick a page. The header, footer and blocks are translated with header@fr, footer@fr and block:<id>@fr.');
      const from = pageLang(src, s);
      const slug = translationSlug(source, from, lang, s);
      const group = src.group || `g${uid()}`;
      const twin = st.pages.find((p) => p.slug !== source && p.lang === lang && (p.group || '') === group);
      if (twin)
        throw new Error(`"${source}" already has a ${lang} version: "${twin.slug}". Edit that page, then call kumi_translation_done.`);
      if (st.pages.some((p) => p.slug === slug)) throw new Error(`There is already a page at "${slug}" that is not tied to "${source}".`);
      if (!src.group) await saveDoc(source, { ...src, group });
      const copy = { ...JSON.parse(JSON.stringify(src)), slug, lang, group };
      delete copy.review;
      delete copy.machineTranslated;
      await put(`/api/doc/page/${encodeURIComponent(slug)}`, copy);
      return J({
        created: slug,
        target: slug,
        lang,
        sourcePage: source,
        next: `Translate ${slug} (it is a copy of ${source} for now), then call kumi_translation_done.`,
      });
    },
  },

  {
    name: 'kumi_translation_done',
    description:
      'Say that a translation is finished and matches the default version as it is now. Use it on a translated page (its slug), or header@fr, footer@fr or block:<id>@fr. It stays marked "written by AI" until the user reviews it. If the default version changes later, the translation is shown as older than its source.',
    inputSchema: { type: 'object', properties: { target: TARGET }, required: ['target'] },
    async run({ target }) {
      const doc = await getDoc(target);
      const isPage = !isShared(target) && !blockId(target);
      if (isPage && !doc.lang) throw new Error('That page is in the default language. Pass the translated page.');
      if (!isPage && !splitTarget(target)[1]) throw new Error('Add the language to the target, such as header@fr.');
      await saveDoc(target, { ...doc, sourceHash: '@now' });
      return J({ ok: true, note: 'Marked as matching the current default version. The user still has to review it.' });
    },
  },

  {
    name: 'kumi_check_page',
    description:
      'Quick accessibility checks on a page tree: missing alt text, skipped or empty headings, vague or empty buttons, unlabelled icon links. (The full contrast scan is the Accessibility button in Kumi.)',
    inputSchema: { type: 'object', properties: { target: TARGET }, required: ['target'] },
    async run({ target }) {
      const d = await getDoc(target);
      const r = checkTree(d.layout, isShared(target) ? baseTarget(target) : 'page');
      return J(
        r.size
          ? [...r].map(([id, msgs]) => ({ id, type: find(d.layout, id)?.node.type, problems: msgs }))
          : 'No problems found by the quick checks.',
      );
    },
  },

  {
    name: 'kumi_build',
    description:
      'Build the site into its output folder (a local preview of the finished files). This does NOT publish anything online; the user does that with the Publish button.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      const r = await post('/api/build');
      return J({ pages: r.pages, warnings: r.warnings });
    },
  },
];

// minimal MCP (JSON-RPC 2.0 over stdio, one message per line)
const send = (o) => process.stdout.write(JSON.stringify(o) + '\n');
let toolQueue = Promise.resolve();
async function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize')
    return send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'kumi', version: '0.1.0' },
        instructions:
          'You are editing a website open in the Kumi page builder. Call kumi_status first, kumi_list_elements to learn element types, and kumi_get_page to read a page. Page structure is section > row > column > elements. Content shared by many pages (a sidebar) lives in a global block: target "block:<id>". Make changes with the other kumi_ tools: they appear in the user\'s open editor right away. You cannot publish; the user does that. Prefer accessible choices (alt text on images, one H1 per page, no skipped heading levels, good contrast). To translate, call kumi_get_languages first, never translate without the user asking, and remember that everything you write in another language is marked as written by AI until the user reviews it.',
      },
    });
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list')
    return send({
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) },
    });
  if (method === 'tools/call') {
    const t = TOOLS.find((x) => x.name === params?.name);
    if (!t) return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool ${params?.name}` } });
    try {
      // One tool at a time: two edits to the same page that run together would each read the old page and the second would erase the first.
      const turn = toolQueue.then(() => t.run(params.arguments || {}));
      toolQueue = turn.catch(() => {});
      return send({ jsonrpc: '2.0', id, result: await turn });
    } catch (e) {
      return send({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: e.message }] } });
    }
  }
  if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
}
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    try {
      handle(JSON.parse(line)).catch((e) => console.error(e));
    } catch (e) {
      console.error('bad message', e.message);
    }
  }
});
process.stdin.on('end', () => process.exit(0));
