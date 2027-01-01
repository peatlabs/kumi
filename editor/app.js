// Page Builder editor (vanilla JS, no build step).
import { mountDataEditor } from '/editor/data-editor.js';
import { openTableEditor, blankData } from '/editor/table-editor.js';
import { openSites } from '/editor/sites-panel.js';
import { installedFamilies } from '/editor/fontstacks.js';
import { wireSiteFonts } from '/editor/site-fonts.js';
import {
  publishFieldsHtml,
  syncPublishFields,
  readPublish,
  checkConnection,
  showSavedConnection,
  showPasswordState,
  savePublish,
  pickMethod,
} from '/editor/publish-fields.js';
import {
  renderSection,
  navHtml,
  filterNav,
  buildListHtml,
  sectionId,
  card as scard,
  titleExampleHtml,
  tokenInfoHtml,
  unknownTokensHtml,
  useText,
  useTitle,
} from '/editor/settings-sections.js';
import { wireGoogle as wireSearchConsole } from '/editor/google-search.js';
import { pageTitleText, fillTokens, plainTitle } from '/editor/title-format.js';
import { EXT, loadPluginUi } from '/editor/plugin-ui.js';
import { openPublish } from '/editor/publish-panel.js';
import { mountAudit } from '/editor/audit-panel.js';
import { openMenus } from '/editor/menu-builder.js';
import { initTags, bindTagEvents, tagFieldHtml } from '/editor/tags-ui.js';
import { wireShareCard, pageCardSrc } from '/editor/sharecard-ui.js';
import { openAddresses } from '/editor/addresses-panel.js';
import { openConnect } from '/editor/connect-panel.js';
import { checkTree } from '/editor/a11y-checks.js';
import { convertNode, canReplace } from '/editor/replace.js';
import { richField, mountRich } from '/editor/rich-text.js';
import { askText } from '/editor/ask.js';
import { cropImage } from '/editor/crop.js';
import { openAbout } from '/editor/about-panel.js';
import { initStats, refreshStatsButton, showKeyState } from '/editor/stats-panel.js';
import '/editor/link-list.js';
import { bindFilters, cardsHtml, filterAttrs, filterBar, savedCardsHtml, wire } from '/editor/templates-ui.js';
import { lookById, lookClass, pickerFor, parseLook, lookValue, baseRole, ROLES } from '/editor/looks.js';
import { styleHtml, settingsFor, paintWells, parseColor, isChanged } from '/editor/style-panel.js';
import { openColorPicker, closeColorPicker } from '/editor/color-picker.js';
import { OV, OV_NEEDS_LOOK, OV_REPLACES, ovKeys, isVarRef } from '/editor/overrides.js';
const $ = (s, el = document) => el.querySelector(s);
const h = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

const S = {
  schema: {},
  settings: {},
  menus: {},
  blocks: [],
  pages: [],
  media: [],
  fontFiles: [],
  presets: { site: [], global: [] },
  layouts: [],
  clip: null,
  sitePath: '',
  themeGroups: [],
  styleLayout: [],
  kind: 'page',
  slug: 'index',
  doc: { layout: [] },
  left: 'layout',
  styleDraft: null,
  liveCss: null,
  openGroups: new Set(),
  sel: null,
  dirty: false,
  hist: [],
  fut: [],
  expanded: new Set(),
  tab: 'content',
  multi: new Set(),
  ptab: 'page',
  sec: new Map(),
  sharePv: 'facebook',
  drag: null,
};

const TOKEN = document.querySelector('meta[name=kumi-token]')?.content || '';
// Put the reload key in the address so pressing reload asks for the editor again with proof that it is the editor
const RELOAD = document.querySelector('meta[name=kumi-reload]')?.content;
if (RELOAD && !location.search) history.replaceState(null, '', `${location.pathname}?k=${RELOAD}`);
async function api(path, opts = {}) {
  const headers = {
    'X-Kumi-Token': TOKEN,
    ...(opts.body && typeof opts.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
    ...(S.siteId ? { 'X-Kumi-Site': S.siteId } : {}),
  };
  const r = await fetch(path, { ...opts, headers: { ...headers, ...opts.headers } });
  const data = await r.json().catch(() => ({}));
  if (data.moved) setTimeout(() => siteMoved(data.error)); // after whatever message the caller shows
  if (!r.ok) throw Object.assign(new Error(data.error || r.statusText), { conflict: !!data.conflict });
  // documents come with a fingerprint, sent back on save so a newer version is never replaced without asking
  const rev = r.headers.get('X-Kumi-Rev');
  if (rev) Object.defineProperty(data, '_rev', { value: rev, configurable: true });
  return data;
}
const put = (path, body, base) =>
  api(path, {
    method: 'PUT',
    body: JSON.stringify(body),
    ...(base ? { headers: { 'X-Kumi-Token': TOKEN, 'X-Kumi-Base': base, ...(S.siteId ? { 'X-Kumi-Site': S.siteId } : {}) } } : {}),
  });
// Settings and menus: send what we started from as well, so only what changed here is written.
const putChanges = (path, base, next) => put(path, { $base: base, $next: next });

document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-showbuild]')) return;
  e.preventDefault();
  try {
    await api('/api/reveal-output', { method: 'POST' });
  } catch (err) {
    toast(err.message, true);
  }
});
function toast(msg, bad = false, ms = 3500, html = false) {
  const t = $('#toast');
  if (html) t.innerHTML = msg;
  else t.textContent = msg; // plain text unless the caller built (and escaped) the markup
  t.className = bad ? 'bad' : '';
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), ms);
}

// Another tab or program opened a different site. Offer the ways out here: the app window has no reload button.
function siteMoved(msg) {
  const back = `<button type="button" class="toastundo" data-toastback>Stay on this site</button>`;
  toast(`${h(msg)} ${back}<button type="button" class="toastundo" data-toastreload>Reload</button>`, true, 600000, true);
}
$('#toast').addEventListener('click', async (e) => {
  if (e.target.closest('[data-toastreload]')) return location.reload();
  if (!e.target.closest('[data-toastback]')) return;
  try {
    await api(`/api/sites/${S.siteId}/activate`, { method: 'POST' });
    $('#preview').dataset.sig = ''; // it may be showing the other site
    refreshPreview();
    toast('This site is open again. Save to keep your changes.');
  } catch (err) {
    toast(err.message, true);
  }
});

// A message with an Undo button; `undo` runs if it is clicked before the message goes away
function undoToast(msg, undo) {
  toast(`${msg} <button type="button" class="toastundo" data-toastundo>Undo</button>`, false, 6000, true);
  toast.undo = undo;
}
$('#toast').addEventListener('click', (e) => {
  if (!e.target.closest('[data-toastundo]')) return;
  const f = toast.undo;
  toast.undo = null;
  $('#toast').hidden = true;
  f?.();
});

// document helpers
const root = () => S.doc.layout;
// The open document as the document picker names it: page:slug, block:id, header or footer
const docKey = () =>
  S.kind === 'page'
    ? `page:${S.slug}`
    : S.kind === 'block'
      ? `block:${S.slug}${S.docLang ? ':' + S.docLang : ''}`
      : S.docLang
        ? `${S.kind}:${S.docLang}`
        : S.kind;
const docWord = () => (S.kind === 'block' ? 'block' : S.kind);
function find(id, list = root(), parent = null) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return { node: list[i], parent, list, index: i };
    const r = find(id, list[i].children || [], list[i]);
    if (r) return r;
  }
  return null;
}
const def = (type) => S.schema[type] || { title: type, fields: {}, defaults: {}, accepts: [], placeholder: [] };
// Form fields can go anywhere inside a Form (its columns too), and a Form never inside another Form.
const inForm = (id) => {
  for (let r = id && find(id); r; r = r.parent && find(r.parent.id)) if (r.node.type === 'form') return true;
  return false;
};
// A Switcher item can hold one Row, to set things side by side. Nothing inside that Row can hold another.
const inItemRow = (id) => {
  for (let r = id && find(id); r; r = r.parent && find(r.parent.id))
    if (r.node.type === 'row' && r.parent?.type === 'switcher_item') return true;
  return false;
};
const hasRow = (node) => (node.children || []).some((c) => c.type === 'row' || hasRow(c));
// May this node (no node: a new Row) go into the parent with this id?
const rowRule = (parentType, id, node) => {
  const isRow = !node || node.type === 'row';
  const inner = !!node && hasRow(node);
  if ((isRow || inner) && inItemRow(id)) return false;
  if (parentType !== 'switcher_item') return true;
  if (inner) return false;
  return !isRow || !(find(id)?.node.children || []).some((c) => c.type === 'row' && c.id !== node?.id);
};
// A Switcher's "Above buttons" and "Below buttons" spots show only while the switch is on and the buttons are at a side
const slotsOn = (sw) => !!sw.props?.slots && ['left', 'right'].includes(effective(sw, 'nav_position'));
// Adds the two spots, keeps them first and last, and drops empty ones that are not in use
function syncSlots(list) {
  for (const n of list || []) {
    if (n.type === 'switcher') {
      const kids = (n.children ||= []);
      const on = slotsOn(n);
      const spot = (type) => kids.find((c) => c.type === type) || (on ? makeNode(type) : null);
      const keep = (s) => (s && (on || s.children?.length) ? [s] : []);
      const above = spot('switcher_above'),
        below = spot('switcher_below');
      n.children = [...keep(above), ...kids.filter((c) => !def(c.type).slot), ...keep(below)];
    }
    syncSlots(n.children);
  }
}
const baseAccepts = (type, id) => {
  if (type === 'root') return ['section'];
  const own = def(type).accepts.filter((t) => !def(t).slot);
  if (!own.length || !id || !inForm(id)) return own;
  const fields = Object.keys(S.schema).filter((t) => S.schema[t].inForm);
  return [...own.filter((t) => t !== 'form'), ...fields.filter((t) => !own.includes(t))];
};
const accepts = (type, id) => {
  const list = baseAccepts(type, id);
  return id && list.includes('row') && !rowRule(type, id) ? list.filter((t) => t !== 'row') : list;
};
// With the node itself, an existing Row can still be moved around inside its own item
const canContain = (parentType, childType, id, node) =>
  node
    ? baseAccepts(parentType, id).includes(childType) && (!id || rowRule(parentType, id, node))
    : accepts(parentType, id).includes(childType);
// A copy goes next to the original, which an item's single Row has no room for
const canCopy = (info) => {
  if (def(info.node.type).slot) return false;
  if (info.node.type !== 'row' || info.parent?.type !== 'switcher_item') return true;
  toast('A Switcher item can hold one Row.', true);
  return false;
};
const isContainer = (type) => accepts(type).length > 0;
// An item's place among the items, not counting a Switcher's button spots (the number shown for an untitled item)
const itemIndex = (info) => info.list.filter((c) => !def(c.type).slot).indexOf(info.node);
// What an Add button adds, in words: sections at the top, rows or elements inside a section, an element (or a nested row) inside a column, "Item" inside things made of items
function addLabel(parentType, id) {
  if (parentType === 'root') return 'Add Section';
  if (parentType === 'section') return 'Add Row or Element';
  const kinds = accepts(parentType, id);
  if (kinds.length && kinds.every((t) => def(t).item)) return 'Add Item';
  if (parentType === 'column' && kinds.includes('row')) return 'Add Element or Nested Row';
  if (parentType === 'switcher_item' && kinds.includes('row')) return 'Add Element or Row';
  return 'Add Element';
}
// The same, for a bubble too narrow for the long wording
const addLabelShort = (parentType, id) => (addLabel(parentType, id).includes(' or ') ? 'Add Element' : addLabel(parentType, id));

function makeNode(type, props = {}) {
  const d = def(type);
  if (type === 'table_builder' && !props.data) props = { ...props, data: blankData() };
  return {
    id: uid(),
    type,
    props: { ...props },
    children: (d.placeholder || []).map((t) => (Array.isArray(t) ? makeNode(t[0], t[1]) : makeNode(t))),
  };
}
function cloneNode(n) {
  return { ...JSON.parse(JSON.stringify(n)), id: uid(), children: (n.children || []).map(cloneNode) };
}
function contains(node, id) {
  return (node.children || []).some((c) => c.id === id || contains(c, id));
}
// Deleting a section, row or column that has things inside asks first (a single element is one click: Undo covers it).
const CONTAINERS = new Set(['section', 'row', 'column']);
const leafCount = (n) => (n.children || []).reduce((t, c) => t + (CONTAINERS.has(c.type) ? leafCount(c) : 1), 0);
function confirmDelete(node) {
  if (def(node.type).slot) {
    toast('Turn off “Add content above and below the buttons” to remove this spot.', true);
    return false;
  }
  if (!CONTAINERS.has(node.type) || !(node.children || []).length) return true;
  const n = leafCount(node);
  const what = node.type;
  return confirm(`Delete this ${what}${n ? ` and the ${n === 1 ? 'element' : n + ' elements'} inside it` : ''}?`);
}

// history / dirty
function change(fn, coalesce) {
  const now = Date.now();
  if (!(coalesce && S.lastCo === coalesce && now - S.lastCoAt < 900)) {
    S.hist.push(JSON.stringify(S.doc));
    if (S.hist.length > 120) S.hist.shift();
    S.fut = [];
  }
  S.lastCo = coalesce || null;
  S.lastCoAt = now;
  fn();
  syncSlots(S.doc?.layout);
  setDirty(true);
  renderTree();
  schedulePreview();
}
function undo() {
  if (!S.hist.length) return;
  S.fut.push(JSON.stringify(S.doc));
  S.doc = JSON.parse(S.hist.pop());
  afterHistory();
}
function redo() {
  if (!S.fut.length) return;
  S.hist.push(JSON.stringify(S.doc));
  S.doc = JSON.parse(S.fut.pop());
  afterHistory();
}
function afterHistory() {
  S.lastCo = null;
  if (S.sel && !find(S.sel)) S.sel = null;
  setDirty(true);
  renderAll();
  schedulePreview();
}
const livePageSlug = () => (S.kind === 'page' ? S.slug : 'index');
let LIVE = { slug: '', url: '', state: 'never', hasAddress: false };
let liveAsk = 0;
async function refreshLive() {
  const slug = livePageSlug(),
    ask = ++liveAsk;
  const r = await api(`/api/publish/live?page=${encodeURIComponent(slug || '')}`).catch(() => null);
  if (ask === liveAsk) LIVE = { url: '', state: 'never', hasAddress: false, ...r, slug }; // no answer: the local copy
  paintLive();
}
function paintLive() {
  const b = $('#openLive');
  const real = !!LIVE.url && LIVE.slug === livePageSlug() && !S.dirty && !S.styleDraft;
  b.classList.toggle('real', real);
  b.querySelector('.tl').textContent = real ? 'Live' : 'Preview';
  const why =
    LIVE.state === 'never'
      ? ' Publish once from Kumi and this button can open your website.'
      : LIVE.state === 'live' && !LIVE.hasAddress
        ? ' To open your website, add its address in Site settings.'
        : ' You have changes that aren’t published.';
  b.title = real
    ? 'Open this page on your website. Option-click (Alt-click on Windows) for the copy on this computer.'
    : `Open the saved page from this computer, as it will be built.${why}`;
}
function setDirty(v) {
  S.dirty = v;
  // after the caller has finished changing S. A Style change only repaints: asking the server reads the whole site.
  queueMicrotask(v || S.styleDraft ? paintLive : refreshLive);
  if (v) S.editN = (S.editN || 0) + 1; // counts edits, so a save can tell whether anything changed while it was running
  const el = $('#status'),
    sd = !!S.styleDraft; // Style changes are saved by the same Save button and also count
  el.textContent = v ? '● Unsaved' : sd ? '● Unsaved style' : 'Saved';
  el.title = v
    ? 'You have unsaved changes'
    : sd
      ? 'You have unsaved Style changes: press Save, or Revert at the bottom of the Style tab'
      : '';
  el.className = v || sd ? 'dirty' : '';
  const rv = $('#revert');
  if (rv) rv.hidden = !v;
}
// Throw away unsaved changes to the open page / header / footer and load it again from disk.
async function revertDoc() {
  if (!S.dirty) return;
  const m = modal('Discard changes?', `<p>Throw away the unsaved changes to this ${docWord()} and go back to the last saved version?</p>`, {
    buttons: [
      ['Keep editing', 'cancel'],
      ['Discard changes', 'discard', 'primary'],
    ],
  });
  const a = await new Promise((res) => {
    m.onclick = (e) => {
      const x = e.target.dataset.a;
      if (x) res(x);
      else if (e.target === m || e.target.closest('[data-close]')) res('cancel');
    };
  });
  closeModal();
  if (a === 'discard') {
    await api(`/api/draft?${docRef()}`, { method: 'DELETE' }).catch(() => {});
    await openDoc(docKey());
  }
}

// tree
const snippet = (n) => {
  const p = n.props || {};
  const raw = p.title || p.label || p.content || p.text || p.logo_text || p.menu || p.src || p.icon || '';
  return decodeEntities(String(raw).replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
};
const decodeEntities = (t) => {
  const e = document.createElement('textarea');
  e.innerHTML = t;
  return e.value;
};

const itemLabel = (n, i) => {
  const p = n.props || {};
  const raw = p.name || p.title || p.label || p.nav_label || p.content || p.src || '';
  return (
    String(raw)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40) || `${def(n.type).title} ${i + 1}`
  );
};
const ICON = {
  section: '▤',
  row: '☰',
  column: '▯',
  headline: '═',
  text: '≡',
  image: '▣',
  button: '▭',
  divider: '─',
  icon: '★',
  list: '☷',
  accordion: '☰',
  grid: '▦',
  navbar: '▬',
  menu_button: '☰',
  site_title: 'T',
  logo: '◐',
  menu: '≣',
  html: '‹›',
  switcher: '⊟',
  process: '»',
  slideshow: '▶',
  gallery: '▦',
  hotspots: '◎',
  video: '▷',
  table: '▦',
  code: '‹›',
  panel: '▢',
  overlay: '◪',
  placeholder: '▨',
  toggle: '⇅',
  modal: '❐',
  progress: '▬',
};
// Elements with no character of their own use the line icon from the Add window (elSvg, below).
const icon = (t) => ICON[t] || (EL_SVG[t] ? elSvg(t) : '▫');
// 16px line icons for the "Add to" picker
const EL_SVG = {
  headline: '<path d="M3 3v10M13 3v10M3 8h10"/>',
  text: '<path d="M3 4h10M3 7h10M3 10h10M3 13h6"/>',
  image: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="6" cy="7" r="1.2"/><path d="M2.5 12l3.5-3 3 2.5 2-1.5 2.5 2"/>',
  divider: '<path d="M2 8h12"/>',
  icon: '<path d="M8 2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.2 4.4 13.1l.7-4L2.2 6.3l4-.6z"/>',
  panel: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M5 6.5h6M5 9.5h4"/>',
  overlay: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><rect x="4.5" y="8" width="7" height="3" rx=".8"/>',
  video: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M6.8 6l3 2-3 2z"/>',
  placeholder: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" stroke-dasharray="2 2"/>',
  code: '<path d="M6 4L2 8l4 4M10 4l4 4-4 4"/>',
  html: '<path d="M5 4L1.5 8 5 12M11 4l3.5 4L11 12M9.2 3l-2.4 10"/>',
  totop: '<path d="M8 13V3M4 7l4-4 4 4"/>',
  toggle: '<rect x="2" y="5" width="12" height="6" rx="3"/><circle cx="10.5" cy="8" r="1.6"/>',
  modal: '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5" stroke-dasharray="2 2"/><rect x="4" y="5" width="8" height="6" rx="1"/>',
  progress: '<rect x="2" y="6.5" width="12" height="3" rx="1.5"/><path d="M2 8h6" stroke-width="3"/>',
  button: '<rect x="2" y="5" width="12" height="6" rx="3"/><path d="M6 8h4"/>',
  list: '<circle cx="3.5" cy="4" r=".8"/><circle cx="3.5" cy="8" r=".8"/><circle cx="3.5" cy="12" r=".8"/><path d="M6.5 4H14M6.5 8H14M6.5 12H14"/>',
  accordion:
    '<rect x="2" y="2.5" width="12" height="3.5" rx="1"/><rect x="2" y="7.5" width="12" height="3.5" rx="1"/><path d="M2.5 13h11"/>',
  grid: '<rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/>',
  switcher: '<path d="M2 6V3.5h4V6M6 6V3.5h4V6"/><rect x="2" y="6" width="12" height="7.5" rx="1.2"/>',
  process: '<path d="M2 4.5L5.5 8 2 11.5M6.5 4.5L10 8l-3.5 3.5M11 4.5L14.5 8 11 11.5"/>',
  description_list: '<path d="M2 4h4M8 4h6M2 8h4M8 8h6M2 12h4M8 12h6"/>',
  table: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 7h12M7 3v10"/>',
  table_builder: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 6.5h12M2 9.8h12M6.5 3v10M10 3v10"/>',
  slideshow: '<rect x="3" y="3.5" width="10" height="8" rx="1.2"/><path d="M1 6v3M15 6v3M6 14h4"/>',
  gallery: '<rect x="2" y="2" width="12" height="12" rx="1.5"/><path d="M2 9l3.5-3 3 3 2-1.5L14 10"/>',
  hotspots: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><circle cx="6" cy="7" r="1.8"/><circle cx="10.5" cy="10" r="1.8"/>',
  panel_slider: '<rect x="2" y="4" width="5" height="8" rx="1"/><rect x="9" y="4" width="5" height="8" rx="1"/><path d="M7.5 8h1"/>',
  overlay_slider: '<rect x="1.5" y="3.5" width="6" height="9" rx="1"/><rect x="9.5" y="3.5" width="5" height="9" rx="1"/>',
  nav: '<path d="M3 4h10M3 8h10M3 12h10"/><path d="M5 6l1.5 2L5 10" stroke-width="1.2"/>',
  subnav: '<path d="M2.5 5h2M6.5 5h2M10.5 5h3M2.5 11h11"/>',
  breadcrumb: '<path d="M2.5 8h3M7 8h3M12 8h1.5"/><path d="M5.8 6l1.2 2-1.2 2M10.3 6l1.2 2-1.2 2" stroke-width="1.1"/>',
  navbar: '<rect x="2" y="3.5" width="12" height="4" rx="1"/><path d="M4 5.5h2M9 5.5h3M2 11h12"/>',
  menu: '<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/>',
  menu_button: '<rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M5 6h6M5 8h6M5 10h6"/>',
  site_title: '<path d="M3 4h10M8 4v9"/>',
  logo: '<circle cx="8" cy="8" r="5.5"/><path d="M5.5 9.5L8 5l2.5 4.5z"/>',
};
const elSvg = (t) =>
  `<svg class="elico" viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EL_SVG[t] || '<rect x="3" y="3" width="10" height="10" rx="2"/>'}</svg>`;
// color of an element's icon chip in the tree: by kind of element
const leftTabs = () =>
  `<div class="lhead"><div class="ltabs"><button data-ltab="layout" class="${S.left === 'layout' ? 'on' : ''}">Layout</button><button data-ltab="style" class="${S.left === 'style' ? 'on' : ''}">Style${S.styleDraft ? ' •' : ''}</button></div><button type="button" class="btn small" id="libBtn" title="Library: saved pages, sections and presets">Library</button></div>`;
function renderStyle() {
  const el = $('#tree');
  const keep = el.scrollTop;
  closeColorPicker();
  el.innerHTML = leftTabs() + styleHtml(S, h, S.styleDraft, S.openGroups);
  el.scrollTop = keep;
  paintWells(el, S.themeVals);
  applyStyleSearch();
  if (!S.themeVals) loadThemeVals();
}
// Style search: hide the groups with nothing that matches. Inside a matching group, hide the rows that don't (unless the group's own name matched).
function applyStyleSearch() {
  const pane = $('#tree .stylepane');
  if (!pane) return;
  const words = String(S.styleQ || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const has = (txt) => words.every((w) => txt.includes(w));
  let shown = 0;
  pane.querySelectorAll('details.sg').forEach((d) => {
    const rows = [...d.querySelectorAll('.srow2')];
    rows.forEach((r) => (r.hidden = false));
    if (!words.length) return void (d.hidden = false);
    const title = (d.querySelector('summary')?.textContent || '').toLowerCase();
    const free = [...d.querySelectorAll('textarea')].map((t) => t.value.toLowerCase()).join(' ');
    let hit = has(title);
    if (!hit && rows.length) {
      let n = 0;
      rows.forEach((r) => {
        const ok = has(`${title} ${r.dataset.sub || ''} ${r.textContent} ${r.dataset.var || ''}`.toLowerCase());
        r.hidden = !ok;
        if (ok) n++;
      });
      hit = n > 0;
    } else if (!hit) hit = has(free);
    d.hidden = !hit;
    if (hit) shown++;
    // a sub-head (and its note) shows only while some row under it does
    let head = null,
      any = false;
    const flush = () => head && head.forEach((x) => (x.hidden = !any));
    [...d.children].forEach((c) => {
      if (c.classList.contains('sgsub')) {
        flush();
        head = [c];
        any = false;
      } else if (c.classList.contains('sgnote')) head?.push(c);
      else if (c.classList.contains('srow2') && !c.hidden) any = true;
    });
    flush();
  });
  pane.querySelector('#styleNone')?.remove();
  if (words.length && !shown)
    pane.querySelector('#styleSearch').insertAdjacentHTML('afterend', '<div class="stylehint" id="styleNone">Nothing matches that.</div>');
}
// Resolved value of every style variable, for the color wells and placeholders.
async function loadThemeVals() {
  try {
    const r = await api('/api/theme-preview', { method: 'POST', body: JSON.stringify(S.styleDraft || S.settings) });
    if (r.values) {
      S.themeVals = r.values;
      if (S.left === 'style') paintWells($('#tree'), S.themeVals);
    }
  } catch {
    /* the wells keep their previous colors */
  }
}
const following = () => localStorage.getItem('pb-follow') === '1';
const sendFollow = () => $('#preview').contentWindow?.postMessage({ pb: 'follow', on: following() }, '*');
// Layout and Style share one scrolling list, so each remembers its own place
const leftScroll = {};
let leftShown = '';
function renderTree() {
  const el = $('#tree'),
    from = leftShown;
  leftShown = S.left;
  if (!from || from === S.left) return drawTree();
  leftScroll[from] = el.scrollTop;
  drawTree();
  el.scrollTop = leftScroll[S.left] || 0;
}
function drawTree() {
  if (S.left === 'style') return renderStyle();
  const el = $('#tree');
  const title = S.kind === 'page' ? 'Layout' : S.kind === 'block' ? 'Block' : S.kind === 'header' ? 'Header' : 'Footer';
  const rows = [];
  const a11y = checkTree(root(), S.kind);
  const gap = (parentId, index, parentType, empty = false) =>
    !accepts(parentType).length
      ? ''
      : empty
        ? `<div class="gap empty" data-gap="${parentId || ''}" data-index="${index}"><button type="button"><i>+</i><span>Empty: click to ${(parentType === 'column' ? addLabelShort : addLabel)(parentType, parentId).toLowerCase()}</span></button></div>`
        : `<div class="gap${parentType === 'root' && index === 0 ? ' top' : ''}" data-gap="${parentId || ''}" data-index="${index}"><button tabindex="-1" aria-label="${addLabel(parentType, parentId)}"><i>+</i><span class="long">${addLabel(parentType, parentId)}</span><span class="short">${addLabelShort(parentType, parentId)}</span></button></div>`;
  // Small header above every row: a way to pick the row (settings), change its columns, or delete it.
  const rowBar = (n, kids) =>
    `<div class="rowbar ${S.sel === n.id ? 'sel' : ''}" data-rowbar="${n.id}"><button type="button" class="rb-main" data-rowsel="${n.id}"><b>Row</b><span>${h(layoutName(kids))}</span></button><button type="button" class="rb-btn" data-relayout="${n.id}" title="Change the columns of this row">Layout</button><button type="button" class="rb-btn rb-del" data-rowdel="${n.id}" title="Delete this row" aria-label="Delete this row">✕</button></div>`;
  const around = new Set(S.sel && find(S.sel) ? ancestors(S.sel).map((a) => a.id) : []);
  const many = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`;
  const walk = (list, parentType, parentId) => {
    if (parentType === 'root') rows.push(gap(null, 0, 'root', !list.length));
    const owner = parentType === 'switcher' && find(parentId)?.node;
    list.forEach((n, i) => {
      const d = def(n.type);
      if (d.slot && !(owner && slotsOn(owner))) return;
      const kids = n.children || [];
      const itemKids = kids.filter((k) => !def(k.type).slot);
      if (n.type === 'row') {
        rows.push(`<div class="rowbox ${S.sel === n.id ? 'sel' : ''}">`, rowBar(n, kids));
        rows.push(`<div class="rowgrid" data-rowid="${n.id}">`);
        kids.forEach((col, c) => {
          const wm = String(col.props?.width_medium || '').replace('-', '/');
          rows.push(`<div class="colcell ${S.sel === col.id ? 'sel' : ''}" data-colid="${col.id}">`);
          rows.push(
            `<div class="colh"><span class="cn">${h(col.props?.name || `Column ${c + 1}`)}</span>${wm && wm !== '1/1' ? `<span class="cw">${h(wm)}</span>` : ''}</div>`,
          );
          rows.push(gap(col.id, 0, 'column', !(col.children || []).length));
          walk(col.children || [], 'column', col.id);
          rows.push('</div>');
        });
        rows.push('</div>', '</div>');
        rows.push(gap(parentId, i + 1, parentType));
        return;
      }
      const isSec = n.type === 'section';
      const isItem = !!d.item;
      const holds = !isSec && isContainer(n.type); // it has something to open
      const open = holds && S.expanded.has(n.id); // closed until asked for, so it looks like any other element
      const kind = isSec ? 'sec' : isItem ? 'item' : 'el';
      let label = n.props?.name || d.title,
        meta = n.props?.name ? d.title : snippet(n),
        count = '';
      if (n.type === 'column') {
        const sib = find(n.id)?.list || [];
        label = n.props?.name || `Column ${sib.indexOf(n) + 1}`;
        meta = n.props?.width_medium ? n.props.width_medium.replace('-', '/') : '';
      }
      if (isSec) meta = n.props?.style ? String(n.props.style) : 'No style';
      else if (isItem) {
        label = itemLabel(n, (find(n.id)?.list || []).filter((x) => !def(x.type).slot).indexOf(n));
        const own = String(n.props?.content || '')
          .replace(/<[^>]+>/g, ' ')
          .trim()
          .slice(0, 60); // a process step can hold just its own text
        meta = holds ? '' : snippet(n);
        if (holds) count = kids.length ? many(kids.length, 'element') : own ? '' : 'empty';
        if (holds && !kids.length) meta = own;
      } else if (holds) {
        meta = n.props?.name ? d.title : '';
        count = itemKids.length ? many(itemKids.length, itemKids.every((k) => def(k.type).item) ? 'item' : 'element') : 'empty';
      }
      if (isItem && meta.trim() === label.trim()) meta = '';
      const hid = !!n.props?.hidden;
      const marks = `${S.sel === n.id ? 'sel' : ''} ${S.multi.has(n.id) ? 'multi' : ''}`;
      if (isSec) rows.push(`<div class="secbox st-${h(n.props?.style || 'none')}">`);
      // every item gets the same frame, so all item lists look alike
      const framed = holds || isItem;
      if (framed)
        rows.push(`<div class="cbox ${isItem ? 'item' : ''} ${open ? 'open' : ''} ${around.has(n.id) && !isItem ? 'par' : ''} ${marks}">`);
      rows.push(`<div class="trow ${kind} ${marks} ${hid ? 'hid' : ''}" data-id="${n.id}" draggable="${!d.slot}"${holds ? ` aria-expanded="${open}"` : ''}>
        ${isItem ? '' : `<span class="ti ${isSec ? 'grip' : ''}" ${isSec ? 'title="Drag to move this section"' : ''}>${isSec ? GRIP_SVG : icon(n.type)}</span>`}
        <span class="tb"><b class="tt">${h(label)}</b>${meta ? `<span class="tm">${h(meta)}</span>` : ''}</span>
        ${count ? `<span class="tn">${h(count)}</span>` : ''}
        <span class="acts">
          <button data-act="edit" title="Edit">✎</button>
          ${isContainer(n.type) ? `<button data-act="add" title="${addLabel(n.type, n.id)}" aria-label="${addLabel(n.type, n.id)}">+</button>` : ''}
          ${d.slot ? '' : '<button data-act="dup" title="Duplicate">⧉</button>'}
          ${canReplace(n.type, S.schema) ? '<button data-act="replace" title="Replace with another element">' + REFRESH_SVG + '</button>' : ''}
          ${d.slot ? '' : '<button data-act="preset" title="Save to library">☆</button><button data-act="del" title="Delete" aria-label="Delete">✕</button>'}
        </span>${a11y.has(n.id) ? `<span class="a11y-chip" title="${h(a11y.get(n.id).join('\n'))}">!</span>` : ''}<button class="eye ${hid ? 'on' : ''}" data-act="hide" title="${hid ? 'Hidden: click to show' : 'Hide'}">◉</button></div>`);
      if (holds || kids.length) {
        // a closed container still has its contents in the page, so dragging over it can open it
        rows.push(`<div class="kids ${itemKids.length && itemKids.every((k) => def(k.type).item) ? 'list' : ''}">`);
        if (holds && !kids.length) rows.push(gap(n.id, 0, n.type));
        if (isSec && kids.length) rows.push(gap(n.id, 0, 'section')); // a row can also go before the first one
        walk(kids, n.type, n.id);
        rows.push('</div>');
      }
      if (framed) rows.push('</div>');
      if (isSec) rows.push('</div>');
      rows.push(gap(parentId, i + 1, parentType));
    });
  };
  walk(root(), 'root', null);
  el.classList.toggle('noprev', localStorage.getItem('pb-treeprev') === '0');
  const live = following();
  const showText = localStorage.getItem('pb-treeprev') !== '0';
  el.innerHTML = `${leftTabs()}${title && title !== 'Layout' ? `<div class="treebar"><span class="grow tbtitle">${title}</span></div>` : ''}
    ${rows.join('') || '<div class="empty">Nothing here yet. Add a section to start.</div>'}
    <div class="treefoot"><button type="button" class="btn small ${live ? 'on' : ''}" id="linkBtn" aria-pressed="${live}" title="${live ? 'Links are active: clicking a link takes you to it.' : 'Links are off: clicking a link only selects it.'}">${live ? 'Disable Live Links' : 'Make Links Live'}</button><button type="button" class="btn small" id="prevBtn" title="Show or hide the text preview on each card">${showText ? 'Hide Text on Elements' : 'Show Text on Elements'}</button></div>`;
}

function nodeActions(e) {
  const rowEl = e.target.closest('.trow');
  if (!rowEl) return;
  const id = rowEl.dataset.id;
  const act = e.target.closest('[data-act]')?.dataset.act;
  const info = find(id);
  if (act === 'hide') return toggleHide(id);
  if (act === 'del') {
    if (!confirmDelete(info.node)) return;
    change(() => info.list.splice(info.index, 1));
    if (S.sel === id || (info.node && contains(info.node, S.sel))) S.sel = null;
    return renderAll();
  }
  if (act === 'dup') {
    if (!canCopy(info)) return;
    const copy = cloneNode(info.node);
    change(() => info.list.splice(info.index + 1, 0, copy));
    return select(copy.id);
  }
  if (act === 'edit') return select(id);
  if (act === 'replace') return replaceNode(id);
  if (act === 'add') return addInto(id);
  if (act === 'preset') return savePreset(info.node);
  if (e.metaKey || e.ctrlKey || e.shiftKey) return pickMany(id, e.shiftKey);
  // A container opens when clicked, and closes when clicked again.
  if (info.node.type !== 'section' && isContainer(info.node.type)) {
    if (S.sel === id && !S.multi.size && S.expanded.has(id)) {
      S.expanded.delete(id);
      return renderTree();
    }
    S.expanded.add(id);
  }
  select(id, { scroll: true });
}

// Several elements at once: Cmd/Ctrl-click adds or removes one, Shift-click takes the run of siblings from the last click.
function docOrder(ids) {
  const out = [];
  const go = (list) => {
    for (const n of list || []) {
      if (ids.has(n.id)) out.push(n.id);
      go(n.children);
    }
  };
  go(root());
  return out;
}
function pickMany(id, range) {
  const cur = S.sel && find(S.sel);
  if (!S.multi.size && S.sel) S.multi.add(S.sel);
  if (range && cur && cur.list.some((n) => n.id === id)) {
    const a = cur.index,
      b = cur.list.findIndex((n) => n.id === id);
    for (const n of cur.list.slice(Math.min(a, b), Math.max(a, b) + 1)) S.multi.add(n.id);
  } else S.multi.has(id) ? S.multi.delete(id) : S.multi.add(id);
  S.sel = id;
  if (S.multi.size < 2) {
    const only = [...S.multi][0] || id;
    S.multi.clear();
    return select(only, { scroll: true });
  }
  renderTree();
  renderPanel();
}
// The selected elements without any that sit inside another selected one, in page order.
const pickedTop = () => docOrder(S.multi).filter((id) => !ancestors(id).some((a) => S.multi.has(a.id)));
function multiPanelHtml() {
  const ids = pickedTop();
  return `<div class="pane-top"><span class="ptitle">${ids.length} elements selected</span></div><div class="fields">${secHtml(
    'Selection',
    `<div class="hint" style="background:none;padding:0">Drag any selected element in the layout to move them all together. Cmd or Ctrl and click adds or removes one. Click anything else to go back to one.</div>
    <div class="seg"><button type="button" data-multi="hide">Hide / show</button><button type="button" data-multi="dup">Duplicate</button><button type="button" data-multi="del">Delete</button></div>
    <button class="btn" type="button" data-multi="clear">Select just one</button>`,
  )}</div>`;
}
function multiAction(a) {
  const ids = pickedTop();
  if (a === 'clear') return select(S.sel);
  if (a === 'hide') {
    const nodes = ids.map((id) => find(id).node),
      allHidden = nodes.every((n) => n.props?.hidden);
    change(() =>
      nodes.forEach((n) => {
        n.props ||= {};
        if (allHidden) delete n.props.hidden;
        else n.props.hidden = true;
      }),
    );
    return renderAll();
  }
  if (a === 'dup') {
    change(() => {
      for (const id of [...ids].reverse()) {
        const i = find(id);
        if (canCopy(i)) i.list.splice(i.index + 1, 0, cloneNode(i.node));
      }
    });
    S.multi.clear();
    return renderAll();
  }
  if (a === 'del') {
    // a Switcher's button spots are not deleted, only what is inside them
    const doomed = ids.filter((id) => !def(find(id).node.type).slot);
    if (!doomed.length) return toast('The button spots are switched off in the Switcher’s settings.', true);
    if (!confirm(`Delete ${doomed.length} element${doomed.length === 1 ? '' : 's'}?`)) return;
    change(() => {
      for (const id of [...doomed].reverse()) {
        const i = find(id);
        i.list.splice(i.index, 1);
      }
    });
    S.multi.clear();
    S.sel = null;
    return renderAll();
  }
}

function toggleHide(id) {
  const n = find(id).node;
  change(() => {
    n.props ||= {};
    if (n.props.hidden) delete n.props.hidden;
    else n.props.hidden = true;
  });
  renderPanel();
}

async function addInto(parentId, index) {
  const parent = parentId ? find(parentId).node : null;
  const ptype = parent ? parent.type : 'root';
  const types = accepts(ptype, parentId);
  if (!types.length) return;
  let node;
  if (ptype === 'root') {
    const saved = [
      ...S.layouts.filter((l) => l.type === 'section').map((l) => ({ name: l.name, node: l.node })),
      ...presetsFor(['section']).map((x) => ({ name: x.name, node: x.node })),
    ];
    if (!saved.length) node = makeNode('section');
    else {
      const i = await pickSaved(saved);
      if (i == null) return;
      node = i === 'empty' ? makeNode('section') : cloneNode(saved[i].node);
    }
  } else {
    let type, ws;
    for (;;) {
      type = types.length === 1 && def(types[0]).item ? types[0] : await pickType(ptype, types);
      if (!type) return;
      if (type === 'row' || type === 'row:more') {
        ws = await pickLayout('Choose row layout', { back: types.length > 1 }); // Back returns to the add window
        if (ws === BACK) continue;
        if (!ws) return;
      }
      break;
    }
    if (type.startsWith('preset:')) {
      const [, scope, pid] = type.split(':');
      node = cloneNode(S.presets[scope].find((x) => x.id === pid).node);
    } else if (type.startsWith('row:')) node = await makeRow(ws || LAYOUTS[+type.split(':')[1]][1]);
    else node = type === 'row' ? await makeRow(ws) : makeNode(type);
  }
  if (!node) return;
  if (parentId && hasRow(node) && !rowRule(ptype, parentId, node)) return toast('That has a Row in it, which cannot go here.', true);
  change(() => {
    const list = parent ? (parent.children ||= []) : root();
    list.splice(index ?? list.length, 0, node);
  });
  if (parentId) S.expanded.add(parentId);
  select(node.id, { scroll: true });
}

const GRIP_SVG =
  '<svg viewBox="0 0 12 16" width="12" height="16" style="display:block;margin:auto" fill="currentColor"><circle cx="3.5" cy="3" r="1.3"/><circle cx="8.5" cy="3" r="1.3"/><circle cx="3.5" cy="8" r="1.3"/><circle cx="8.5" cy="8" r="1.3"/><circle cx="3.5" cy="13" r="1.3"/><circle cx="8.5" cy="13" r="1.3"/></svg>';

const REFRESH_SVG =
  '<svg viewBox="0 0 20 20" width="13" height="13" style="display:block;margin:auto" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M17.08,11.15C17.09,11.31 17.1,11.47 17.1,11.64C17.1,15.53 13.94,18.69 10.05,18.69C6.16,18.68 3,15.53 3,11.63C3,7.74 6.16,4.58 10.05,4.58C10.9,4.58 11.71,4.73 12.46,5"/><polyline points="9.9 2 12.79 4.89 9.79 7.9"/></svg>';

// Swap an element for another kind, carrying over the title, text, icon, image, meta and link where both have them.
async function replaceNode(id) {
  const info = find(id);
  if (!info || !canReplace(info.node.type, S.schema)) return;
  const ptype = info.parent ? info.parent.type : 'root';
  const types = accepts(ptype, info.parent?.id).filter((t) => t !== 'row' && t !== info.node.type && canReplace(t, S.schema));
  const type = await pickType(ptype, types, { plain: true, title: `Replace this ${def(info.node.type).title.toLowerCase()} with…` });
  if (!type || type.startsWith('preset:') || type.startsWith('row')) return;
  const r = convertNode(info.node, type, { schema: S.schema, makeNode });
  if (
    r.dropped &&
    !confirm(
      `${r.dropped} item${r.dropped === 1 ? '' : 's'} or element${r.dropped === 1 ? '' : 's'} inside cannot come along to ${def(type).title}. Replace anyway? (Undo brings it back.)`,
    )
  )
    return;
  change(() => info.list.splice(info.index, 1, r.node));
  S.sel = null;
  renderAll();
  select(r.node.id, { scroll: true });
  toast(r.lost.length ? `Now a ${def(type).title}. Not carried over: ${r.lost.join(', ')}.` : `Now a ${def(type).title}.`);
}

// Small window: empty section or one of the saved sections.
async function pickSaved(saved) {
  const m = modal(
    'Add section',
    `<div class="picker"><button data-i="empty"><b>Empty section</b><small>Start from scratch</small></button>${saved.map((x, i) => `<button data-i="${i}">${h(x.name)}<small>Saved section</small></button>`).join('')}</div>`,
    { buttons: [] },
  );
  const r = await new Promise((res) => {
    m.onclick = (e) => {
      const b = e.target.closest('[data-i]');
      if (b) res(b.dataset.i === 'empty' ? 'empty' : +b.dataset.i);
      else if (e.target.id === 'modal' || e.target.closest('[data-close]')) res(null);
    };
  });
  closeModal();
  return r;
}

const LAYOUTS = [
  ['Full', ['1-1']],
  ['Halves', ['1-2', '1-2']],
  ['Thirds', ['1-3', '1-3', '1-3']],
  ['Quarters', ['1-4', '1-4', '1-4', '1-4']],
  ['Fifths', ['1-5', '1-5', '1-5', '1-5', '1-5']],
  ['Sixths', ['1-6', '1-6', '1-6', '1-6', '1-6', '1-6']],
  ['Thirds 2-1', ['2-3', '1-3']],
  ['Thirds 1-2', ['1-3', '2-3']],
  ['Quarters 3-1', ['3-4', '1-4']],
  ['Quarters 1-3', ['1-4', '3-4']],
  ['Quarters 2-1-1', ['1-2', '1-4', '1-4']],
  ['Quarters 1-1-2', ['1-4', '1-4', '1-2']],
  ['Quarters 1-2-1', ['1-4', '1-2', '1-4']],
  ['Fifths 2-3', ['2-5', '3-5']],
  ['Fifths 3-2', ['3-5', '2-5']],
  ['Fifths 1-4', ['1-5', '4-5']],
  ['Fifths 4-1', ['4-5', '1-5']],
  ['Fifths 3-1-1', ['3-5', '1-5', '1-5']],
  ['Fifths 1-1-3', ['1-5', '1-5', '3-5']],
  ['Fifths 1-3-1', ['1-5', '3-5', '1-5']],
  ['Fifths 2-1-1-1', ['2-5', '1-5', '1-5', '1-5']],
  ['Fifths 1-1-1-2', ['1-5', '1-5', '1-5', '2-5']],
  ['Sixths 1-5', ['1-6', '5-6']],
  ['Sixths 5-1', ['5-6', '1-6']],
];
const COMMON_LAYOUTS = [0, 1, 2, 3, 6, 7, 10, 12]; // Full, Halves, Thirds, Quarters, 2/3+1/3, 1/3+2/3, 1/2+1/4+1/4, 1/4+1/2+1/4
const layoutBars = (ws) =>
  `<div class="bars">${ws
    .map((w) => {
      const [a, b] = w.split('-');
      return `<i style="flex:${a / b}"></i>`;
    })
    .join('')}</div>`;
const layoutName = (cols) => {
  const ws = cols.map((c) => c.props?.width_medium || '1-1').join(',');
  return (LAYOUTS.find(([, w]) => w.join(',') === ws) || [cols.length === 1 ? 'Full' : 'Custom'])[0];
};
const BACK = Symbol('back');
// With back: true the window offers "Back" to the add window, and answers BACK for it
async function pickLayout(title = 'Choose row layout', { back = false } = {}) {
  const body = `${back ? '<div style="margin-bottom:10px"><button class="btn small" data-back type="button">‹ Back to add</button></div>' : ''}<div class="layouts">${LAYOUTS.map(([n, l], i) => `<button data-i="${i}">${layoutBars(l)}<small>${n}</small></button>`).join('')}</div>`;
  const root_ = modal(title, body, { buttons: [] });
  const i = await new Promise((res) => {
    root_.onclick = (e) => {
      const b = e.target.closest('[data-i]');
      if (b) res(+b.dataset.i);
      else if (e.target.closest('[data-back]')) res(BACK);
      else if (e.target.id === 'modal' || e.target.closest('[data-close]')) res(null);
    };
  });
  closeModal();
  return i === BACK ? BACK : i == null ? null : LAYOUTS[i][1];
}
const colProps = (ws, w) => ({ width_default: '1-1', width_medium: ws.length === 1 ? '' : w });
// Re-flow an existing row to a new layout. Columns that no longer exist hand their elements to the last remaining column.
async function changeLayout(rowId) {
  const ws = await pickLayout('Change row layout');
  if (!ws) return;
  change(() => {
    const row = find(rowId).node,
      old = row.children || [];
    const cols = ws.map((w, i) => {
      const c = old[i] || makeNode('column');
      c.props = { ...c.props, ...colProps(ws, w) };
      return c;
    });
    old.slice(ws.length).forEach((c) => (cols[cols.length - 1].children ||= []).push(...(c.children || [])));
    row.children = cols;
  });
  renderAll();
}

const GROUP_LABEL = { layout: 'Layout', basic: 'Basic', multiple: 'Multiple items', navigation: 'Navigation', form: 'Form fields' };
const presetsFor = (types) =>
  ['site', 'global'].flatMap((scope) => S.presets[scope].filter((x) => types.includes(x.node.type)).map((x) => ({ ...x, scope })));

async function pickType(ptype, types, opts = {}) {
  const isAddon = (t) => !!def(t).addon;
  const builtIn = types.filter((t) => !isAddon(t));
  const addons = types.filter(isAddon);
  const groups = {};
  for (const t of builtIn) (groups[def(t).group || 'other'] ||= []).push(t);
  let etab = 'included';
  const draw = () => {
    const pre = presetsFor(types);
    const rowPick =
      types.includes('row') && !opts.plain
        ? `<div class="group-title">Row · choose the columns</div><div class="layouts compact">${COMMON_LAYOUTS.map((i) => `<button data-t="row:${i}">${layoutBars(LAYOUTS[i][1])}<small>${LAYOUTS[i][0]}</small></button>`).join('')}<button data-t="row:more" class="more"><small>More layouts…</small></button></div>`
        : '';
    const tabList = opts.plain
      ? [['included', 'Included'], ...(addons.length ? [['addons', 'Add-ons']] : [])]
      : [['included', 'Included'], ['saved', 'Saved'], ...(addons.length ? [['addons', 'Add-ons']] : [])];
    if (!tabList.some(([k]) => k === etab)) etab = 'included';
    const btn = (t) => `<button data-t="${t}" class="withico">${elSvg(t)}<span>${h(def(t).title)}</span></button>`;
    let body;
    if (etab === 'included')
      body = Object.entries(groups)
        .map(([g, ts]) => [g, ts.filter((t) => t !== 'row')])
        .filter(([, ts]) => ts.length)
        .map(([g, ts]) => `<div class="group-title sub">${GROUP_LABEL[g] || g}</div><div class="picker">${ts.map(btn).join('')}</div>`)
        .join('');
    else if (etab === 'addons') body = `<div class="picker">${addons.map(btn).join('')}</div>`;
    else
      body =
        `<div class="libbar"><span class="hint" style="margin:0">Elements you saved with ☆. Click one to add it.</span><span class="grow"></span><button class="btn small" data-a="upload">Upload</button><button class="btn small" data-a="dlall">Download all</button></div>` +
        (pre.length
          ? `<div class="picker">${pre.map((x) => `<button data-t="preset:${x.scope}:${x.id}">${h(x.name)}<small>${h(def(x.node.type).title)} · ${x.scope === 'global' ? 'all sites' : 'this site'} <span data-pdel="${x.scope}:${x.id}" title="Delete" style="float:right;color:var(--danger)">✕</span></small></button>`).join('')}</div>`
          : '<div class="empty">Nothing saved yet. Select an element and use ☆ to save it here.</div>');
    return `${rowPick}<div class="group-title">Elements</div><div class="stabs inline">${tabList.map(([k, l]) => `<button data-etab="${k}" class="${etab === k ? 'on' : ''}">${l}</button>`).join('')}</div>${body}`;
  };
  const root_ = modal(opts.title || (ptype === 'root' ? 'Add section' : `Add to ${def(ptype).title}`), `<div id="pk">${draw()}</div>`, {
    buttons: [],
  });
  const fileIn = document.createElement('input');
  fileIn.type = 'file';
  fileIn.accept = '.json,application/json';
  fileIn.onchange = async () => {
    try {
      const data = JSON.parse(await fileIn.files[0].text());
      const arr = (Array.isArray(data) ? data : data.items || [data]).filter((x) => x.node).map((x) => ({ ...x, id: uid() }));
      S.presets.site.push(...arr);
      await put('/api/presets', S.presets);
      $('#pk').innerHTML = draw();
      toast(`Imported ${arr.length}`);
    } catch (err) {
      toast(`Import failed: ${err.message}`, true);
    }
    fileIn.value = '';
  };
  const t = await new Promise((res) => {
    root_.onclick = async (e) => {
      const del = e.target.closest('[data-pdel]');
      if (del) {
        e.stopPropagation();
        const [scope, pid] = del.dataset.pdel.split(':');
        if (!confirm('Delete this saved element?')) return;
        S.presets[scope] = S.presets[scope].filter((x) => x.id !== pid);
        await put('/api/presets', S.presets);
        $('#pk').innerHTML = draw();
        return;
      }
      const et = e.target.closest('[data-etab]');
      if (et) {
        etab = et.dataset.etab;
        $('#pk').innerHTML = draw();
        return;
      }
      const act = e.target.dataset.a;
      if (act === 'upload') return fileIn.click();
      if (act === 'dlall') return download('my-elements.json', S.presets.site);
      const b = e.target.closest('[data-t]');
      if (b) res(b.dataset.t);
      else if (e.target.id === 'modal' || e.target.closest('[data-close]')) res(null);
    };
  });
  closeModal();
  return t;
}

// Sections go to the layout library. Any other element is a preset. Both are site-wide.
async function savePreset(node) {
  const isSec = node.type === 'section';
  const m = modal(
    isSec ? 'Save section to library' : 'Save as preset',
    `<div class="fields" style="padding:0"><div class="field"><label class="lbl">Name</label><input id="pname" value="${h(node.props?.name || def(node.type).title)}"></div></div>`,
    {
      buttons: [
        ['Cancel', 'cancel'],
        ['Save', 'save', 'primary'],
      ],
    },
  );
  const go = await new Promise((res) => {
    m.onclick = (e) => {
      if (e.target.dataset.a === 'save') res(true);
      else if (e.target === m || e.target.closest('[data-close]') || e.target.dataset.a === 'cancel') res(false);
    };
  });
  if (!go) return closeModal();
  const name = $('#pname').value.trim() || def(node.type).title;
  closeModal();
  const copy = JSON.parse(JSON.stringify(node));
  if (isSec) {
    S.layouts.push({ id: uid(), name, type: 'section', node: copy, modified: new Date().toISOString() });
    await put('/api/layouts', S.layouts);
  } else {
    S.presets.site.push({ id: uid(), name, node: copy });
    await put('/api/presets', S.presets);
  }
  toast(`Saved “${h(name)}” to the library`);
}

// library: My Layouts (sections + pages) and My Presets (elements)
const download = (name, data) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const slugName = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'item';

async function openLibrary(tab = 'pages') {
  let mode = tab === 'sections' ? 'after' : 'replace';
  if (!S.tplLib) {
    try {
      S.tplLib = await api('/api/templates');
    } catch {
      S.tplLib = { pages: [], sections: [] };
    }
  }
  const when = (x) => (x ? new Date(x).toLocaleString() : '–');
  const draw = () => {
    const TABS = [
      ['pages', 'Pages'],
      ['sections', 'Sections'],
      ['layouts', 'My Layouts'],
    ];
    const tabs = `<div class="stabs">${TABS.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (tab === 'pages' || tab === 'sections') {
      const opts =
        tab === 'pages'
          ? [
              ['replace', 'Replace layout'],
              ['top', 'Insert at the top'],
              ['bottom', 'Insert at the bottom'],
            ]
          : [
              ['after', S.sel && root().some((n) => n.id === S.sel) ? 'Insert after the selected section' : 'Insert at the bottom'],
              ['top', 'Insert at the top'],
              ['bottom', 'Insert at the bottom'],
            ];
      const modeSel = `<select id="libMode" style="width:auto">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
      const card = (x) =>
        `<button class="tcard libcard" data-lib="${h(x.id)}" ${tab === 'pages' ? filterAttrs(x, h) : ''}>${x.thumb ? `<img class="thumb-shot ${tab === 'pages' ? 'tall' : 'wide'}" src="${x.thumb}" alt="" loading="lazy">` : wire(tab === 'pages' ? x.layout : [x.node])}<b>${h(x.name)}</b><small>${h(x.description || '')}</small></button>`;
      let body;
      if (tab === 'pages') body = `${filterBar(S.tplLib.pages)}<div class="tgrid">${S.tplLib.pages.map(card).join('')}</div>`;
      else {
        const groups = [...new Set(S.tplLib.sections.map((x) => x.group))];
        body = groups
          .map(
            (g) =>
              `<div class="group-title">${h(g)}</div><div class="tgrid">${S.tplLib.sections
                .filter((x) => x.group === g)
                .map(card)
                .join('')}</div>`,
          )
          .join('');
      }
      return `${tabs}<div class="libbar"><span class="hint" style="margin:0">${tab === 'pages' ? 'Complete pages made with placeholder pictures and sample text. Click one to use it.' : 'Ready-made sections to drop into your page. Click one to add it.'}</span><span class="grow"></span>${modeSel}</div>${body}`;
    }
    const items = S.layouts;
    const list = items.length
      ? `<table class="lib"><tr><th>Name</th><th>Type</th><th>Modified</th><th></th></tr>${items.map((x) => `<tr><td>${h(x.name)}</td><td>${tab === 'layouts' ? (x.type === 'page' ? 'Layout (page)' : 'Section') : h(def(x.node.type).title)}</td><td>${when(x.modified)}</td><td class="r">${tab === 'layouts' ? `<button class="btn small" data-ins="${x.id}">Insert</button> ` : ''}<button class="btn small" data-dl="${x.id}">Download</button> <button class="btn small danger" data-rm="${x.id}">Delete</button></td></tr>`).join('')}</table>`
      : `<div class="empty">Nothing saved yet.</div>`;
    const modeSel =
      tab === 'layouts'
        ? `<select id="libMode" style="width:auto"><option value="replace">Replace layout</option><option value="top">Insert at the top</option><option value="bottom">Insert at the bottom</option></select>`
        : '';
    return `${tabs}<div class="libbar"><button class="btn" data-a="upload">Upload</button><button class="btn" data-a="dlall">Download all</button><span class="grow"></span>${tab === 'layouts' ? '<button class="btn primary" data-a="savepage">Save this page</button><button class="btn primary" data-a="savesel" title="Select a section first">Save selected section</button>' : ''}</div>${list}<div class="libfoot">${modeSel}</div>`;
  };
  const m = modal('Library', '<div id="lib"></div>', { wide: true, buttons: [] });
  const paint = () => {
    $('#lib').innerHTML = draw();
    bindFilters($('#lib'));
    if ($('#libMode')) $('#libMode').value = mode;
  };
  paint();
  const persist = () => put('/api/layouts', S.layouts);
  const fileIn = document.createElement('input');
  fileIn.type = 'file';
  fileIn.accept = '.json,application/json';
  fileIn.onchange = async () => {
    try {
      const data = JSON.parse(await fileIn.files[0].text());
      const arr = (Array.isArray(data) ? data : data.items || [data]).map((x) => ({ ...x, id: uid() }));
      S.layouts.push(...arr.filter((x) => x.type));
      await persist();
      paint();
      toast(`Imported ${arr.length}`);
    } catch (err) {
      toast(`Import failed: ${err.message}`, true);
    }
    fileIn.value = '';
  };
  m.onclick = async (e) => {
    if (e.target.id === 'modal' || e.target.closest('[data-close]')) return closeModal();
    if ($('#libMode')) mode = $('#libMode').value;
    const t = e.target.closest('[data-tab]');
    if (t) {
      tab = t.dataset.tab;
      mode = tab === 'sections' ? 'after' : 'replace';
      return paint();
    }
    const lib = e.target.closest('[data-lib]');
    if (lib) {
      const x = (tab === 'pages' ? S.tplLib.pages : S.tplLib.sections).find((y) => y.id === lib.dataset.lib);
      const nodes = (tab === 'pages' ? x.layout : [x.node]).map(cloneNode);
      change(() => {
        const list = root();
        if (mode === 'replace') S.doc.layout = nodes;
        else if (mode === 'top') list.unshift(...nodes);
        else if (mode === 'after') {
          const i = list.findIndex((n) => n.id === S.sel);
          list.splice(i < 0 ? list.length : i + 1, 0, ...nodes);
        } else list.push(...nodes);
      });
      S.sel = null;
      renderAll();
      closeModal();
      toast(`Added “${x.name}”`);
      return;
    }
    const items = S.layouts;
    const get = (k) => items.find((x) => x.id === e.target.closest(`[${k}]`)?.getAttribute(k));
    const a = e.target.dataset.a;
    if (a === 'upload') return fileIn.click();
    if (a === 'dlall') return download(`my-${tab}.json`, items);
    if (a === 'savepage' || a === 'savesel') {
      const node = a === 'savesel' ? (S.sel && find(S.sel)?.node.type === 'section' ? find(S.sel).node : null) : null;
      if (a === 'savesel' && !node) return toast('Select a section in the tree first.', true);
      const name = await askText(
        a === 'savepage' ? 'Save page layout' : 'Save section',
        a === 'savepage' ? 'Name for this page layout' : 'Name for this section',
        a === 'savepage' ? S.doc.title || S.slug : node.props?.name || 'Section',
        { ok: 'Save' },
      );
      if (!name) return;
      let thumb = '';
      if (a === 'savepage') {
        try {
          thumb = (await api('/api/layout-thumb', { method: 'POST', body: JSON.stringify({ layout: root() }) })).thumb || '';
        } catch {
          /* no picture: the wireframe is shown instead */
        }
      }
      S.layouts.push(
        a === 'savepage'
          ? {
              id: uid(),
              name,
              type: 'page',
              layout: JSON.parse(JSON.stringify(root())),
              thumb: thumb || undefined,
              modified: new Date().toISOString(),
            }
          : { id: uid(), name, type: 'section', node: JSON.parse(JSON.stringify(node)), modified: new Date().toISOString() },
      );
      await persist();
      return paint();
    }
    const dl = get('data-dl');
    if (dl) return download(`${slugName(dl.name)}.json`, dl);
    const rm = get('data-rm');
    if (rm) {
      if (!confirm(`Delete “${rm.name}”?`)) return;
      const i = items.indexOf(rm);
      items.splice(i, 1);
      await persist();
      return paint();
    }
    const ins = get('data-ins');
    if (ins) {
      const nodes = (ins.type === 'page' ? ins.layout : [ins.node]).map(cloneNode);
      change(() => {
        if (mode === 'replace') S.doc.layout = nodes;
        else if (mode === 'top') root().unshift(...nodes);
        else root().push(...nodes);
      });
      S.sel = null;
      renderAll();
      closeModal();
      toast(`Inserted “${h(ins.name)}”`);
    }
  };
}

async function makeRow(given) {
  const ws = given || (await pickLayout());
  if (!ws) return null;
  const row = makeNode('row');
  row.children = ws.map((w) => makeNode('column', colProps(ws, w)));
  return row;
}

/* drag & drop in the tree */
function setupDnd() {
  const tree = $('#tree');
  tree.addEventListener('dragstart', (e) => {
    const r = e.target.closest('.trow');
    if (!r) return;
    const many = S.multi.size > 1 && S.multi.has(r.dataset.id);
    S.drag = { id: r.dataset.id, ids: many ? pickedTop() : [r.dataset.id] };
    if (many) tree.querySelectorAll('.trow.multi').forEach((x) => x.classList.add('dragging'));
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', r.dataset.id);
    setTimeout(() => tree.classList.add('dnd'), 0);
  });
  // One orange bar says where the drop will go, in words, and the container it goes into is outlined.
  let opening = null;
  const clear = () => {
    tree.querySelectorAll('.dest').forEach((x) => x.classList.remove('dest'));
    tree.querySelector('.dropmark')?.remove();
  };
  const stopOpening = () => {
    clearTimeout(opening?.timer);
    opening = null;
  };
  const listOf = (parentId) => (parentId ? find(parentId)?.node.children : root());
  const typeOf = (parentId) => (parentId ? find(parentId)?.node.type : 'root');
  // Dropping on a row of the tree: top and bottom edges place beside it, the middle places inside (containers only).
  const rowTarget = (e, r, dragged, beside = false) => {
    const t = find(r.dataset.id);
    if (!t) return null;
    if (dragged.some((x) => r.dataset.id === x.node.id || contains(x.node, r.dataset.id))) return null;
    const b = r.getBoundingClientRect();
    const y = (e.clientY - b.top) / b.height;
    const box = r.closest('.cbox, .secbox');
    const own = box?.querySelector(':scope > .trow') === r ? box : r;
    const isSec = t.node.type === 'section';
    const twoRows = t.node.type === 'switcher_item' && dragged.filter((x) => x.node.type === 'row').length > 1;
    const canIn = !beside && !twoRows && dragged.every((x) => canContain(t.node.type, x.node.type, t.node.id, x.node));
    let z;
    if (isSec && dragged.some((x) => x.node.type !== 'section')) z = canIn ? 'inside' : null;
    else if (isSec) z = y < 0.5 ? 'before' : 'after';
    else if (canIn) z = y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'inside';
    else z = y < 0.5 ? 'before' : 'after';
    if (!z) return null;
    const open = own !== r && own.classList.contains('open');
    let first = false;
    if (z === 'after' && open && canIn) {
      z = 'inside';
      first = true;
    } // under an open container's header means "at its start"
    const parentType = z === 'inside' ? t.node.type : t.parent ? t.parent.type : 'root';
    if (!dragged.every((x) => canContain(parentType, x.node.type, z === 'inside' ? t.node.id : t.parent?.id, x.node))) return null;
    return { mark: own, z, kind: 'row', t, first };
  };
  // Dropping on one of the thin "+" strips between rows, or on an empty column.
  const gapTarget = (g, dragged) => {
    const parentId = g.dataset.gap || null;
    const pt = typeOf(parentId);
    if (!pt || !dragged.every((x) => canContain(pt, x.node.type, parentId, x.node))) return null;
    if (parentId && dragged.some((x) => parentId === x.node.id || contains(x.node, parentId))) return null;
    return { mark: g, z: 'on', kind: 'gap', parentId, index: +g.dataset.index };
  };
  const target = (e) => {
    if (!S.drag) return null;
    const dragged = S.drag.ids.map((id) => find(id)).filter(Boolean);
    if (!dragged.length) return null;
    // The strip along the bottom of an open container puts things after it.
    const open = e.target.closest?.('.cbox.open');
    if (open && e.clientY > open.getBoundingClientRect().bottom - 10) {
      const head = open.querySelector(':scope > .trow');
      const d = rowTarget({ clientY: head.getBoundingClientRect().bottom + 1000 }, head, dragged, true);
      if (d) return { ...d, dragged };
    }
    const r = e.target.closest?.('.trow');
    if (r && r.dataset.id) {
      const d = rowTarget(e, r, dragged);
      if (d) return { ...d, dragged };
    }
    const g = e.target.closest?.('.gap');
    if (g) {
      const d = gapTarget(g, dragged);
      if (d) return { ...d, dragged };
    }
    // Not exactly on something: take the nearest row or gap (inside the same column if the pointer is in one).
    const scope = e.target.closest?.('.colcell') || tree;
    let best = null,
      bd = 28;
    for (const c of scope.querySelectorAll('.trow, .gap')) {
      if (scope === tree && c.closest('.colcell')) continue;
      const b = c.getBoundingClientRect();
      if (!b.height) continue;
      const dist = e.clientY < b.top ? b.top - e.clientY : e.clientY > b.bottom ? e.clientY - b.bottom : 0;
      const d2 = dist - (c.classList.contains('gap') ? 3 : 0);
      if (d2 < bd) {
        const d = c.classList.contains('gap')
          ? gapTarget(c, dragged)
          : c.dataset.id
            ? rowTarget({ clientY: e.clientY < b.top ? b.top + 1 : b.bottom - 1 }, c, dragged)
            : null;
        if (d) {
          best = { ...d, dragged };
          bd = d2;
        }
      }
    }
    return best;
  };
  const autoscroll = (e) => {
    const b = tree.getBoundingClientRect();
    const edge = 46;
    if (e.clientY < b.top + edge) tree.scrollTop -= Math.ceil((b.top + edge - e.clientY) / 3);
    else if (e.clientY > b.bottom - edge) tree.scrollTop += Math.ceil((e.clientY - (b.bottom - edge)) / 3);
  };
  const nameOf = (n) => {
    const f = find(n.id);
    if (n.type === 'column') return `Column ${f.index + 1}`;
    if (def(n.type).item) return itemLabel(n, itemIndex(f));
    const name = n.props?.name || def(n.type).title;
    return name.length > 24 ? `${name.slice(0, 23)}…` : name;
  };
  const show = (d) => {
    let words, y;
    const box = d.mark.getBoundingClientRect();
    let into; // the container that receives the drop
    if (d.kind === 'gap') {
      const list = listOf(d.parentId) || [];
      const parent = d.parentId && find(d.parentId)?.node;
      words = d.index > 0 ? `below ${nameOf(list[d.index - 1])}` : list.length ? `above ${nameOf(list[0])}` : `in ${nameOf(parent)}`;
      if (parent && list.length) words += `, in ${nameOf(parent)}`;
      y = box.top + box.height / 2;
      into = d.mark.closest('.colcell, .cbox, .secbox');
    } else if (d.z === 'inside') {
      words = `inside ${nameOf(d.t.node)}`;
      const head = d.mark.querySelector(':scope > .trow') || d.mark;
      y = head.getBoundingClientRect().bottom;
      into = d.mark;
    } else {
      words = `${d.z === 'before' ? 'above' : 'below'} ${nameOf(d.t.node)}`;
      if (d.t.parent) words += `, in ${nameOf(d.t.parent)}`;
      y = d.z === 'before' ? box.top - 3 : box.bottom + 3;
      into = d.mark.parentElement.closest('.colcell, .cbox, .secbox');
    }
    into?.classList.add('dest');
    const t = tree.getBoundingClientRect();
    const mark = document.createElement('div');
    mark.className = 'dropmark';
    mark.textContent = `Drop here: ${words}`;
    mark.style.top = `${y - t.top + tree.scrollTop}px`;
    tree.append(mark);
  };
  tree.addEventListener('dragover', (e) => {
    autoscroll(e);
    const d = target(e);
    clear();
    // resting over a closed container opens it
    const shut = d && d.kind === 'row' && d.z === 'inside' && d.mark.matches('.cbox:not(.open)') ? d.mark : null;
    if (shut !== (opening?.box || null)) {
      stopOpening();
      if (shut)
        opening = {
          box: shut,
          timer: setTimeout(() => {
            shut.classList.add('open');
            S.expanded.add(shut.querySelector(':scope > .trow').dataset.id);
          }, 700),
        };
    }
    if (!d) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    show(d);
  });
  tree.addEventListener('dragleave', (e) => {
    if (!tree.contains(e.relatedTarget)) {
      clear();
      stopOpening();
    }
  });
  tree.addEventListener('dragend', () => {
    S.drag = null;
    tree.classList.remove('dnd');
    clear();
    stopOpening();
    tree.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging'));
  });
  tree.addEventListener('drop', (e) => {
    const d = target(e);
    clear();
    stopOpening();
    tree.classList.remove('dnd');
    if (!d) return;
    e.preventDefault();
    const nodes = d.dragged.map((x) => x.node);
    change(() => {
      // Work out the destination before removing anything, then correct for items that leave the same list ahead of it.
      let dest, at;
      if (d.kind === 'gap') {
        dest = listOf(d.parentId);
        at = d.index;
      } else if (d.z === 'inside') {
        dest = find(d.t.node.id).node.children ||= [];
        at = d.first ? 0 : dest.length;
      } else {
        dest = d.t.list;
        at = d.t.index + (d.z === 'after' ? 1 : 0);
      }
      const before = nodes.filter((n) => {
        const f = find(n.id);
        return f && f.list === dest && f.index < at;
      }).length;
      for (const n of nodes) {
        const from = find(n.id);
        from.list.splice(from.index, 1);
      }
      dest.splice(at - before, 0, ...nodes);
    });
    S.drag = null;
  });
}

// The row, column or element in the tree that stands for this id.
const treeRow = (id) => id && document.querySelector(`#tree [data-id="${id}"], #tree [data-colid="${id}"], #tree [data-rowbar="${id}"]`);
// Where a row is now, if it can be seen. The Layout / Style bar sticks to the top of the list, so the view starts below it.
function treeRowTop(id) {
  const tree = $('#tree'),
    r = treeRow(id)?.getBoundingClientRect();
  if (!tree || !r || !r.height) return null;
  const t = tree.getBoundingClientRect();
  const stuck = Math.max(t.top, ...[...tree.querySelectorAll('.lhead, .treebar')].map((e) => e.getBoundingClientRect().bottom));
  // any part of it showing counts: clicking a row at the edge of the list must not move the list
  return r.bottom > stuck + 8 && r.top < t.bottom - 8 ? r.top : null;
}
// Keep the list still: a row that could already be seen stays where it was, and one that was out of view moves to the middle.
function keepRowInView(id, before) {
  const tree = $('#tree'),
    row = treeRow(id);
  if (!tree || !row) return;
  const r = row.getBoundingClientRect(),
    t = tree.getBoundingClientRect();
  if (before != null) tree.scrollTop += r.top - before;
  else tree.scrollTop += r.top - t.top - Math.max(0, (t.height - r.height) / 2);
}

// settings panel
function select(id, { scroll = false } = {}) {
  S.multi.clear();
  if (id !== S.sel) S.tab = 'content'; // a newly selected element opens on its first tab
  if (S.hsEdit && id !== S.hsEdit) setHotspotEdit(null); // moving a marker is only on while its own hotspot stays selected
  S.sel = id;
  // Reveal the selection in the tree: open every collapsed parent.
  for (let p = id && find(id)?.parent; p; p = find(p.id)?.parent) {
    S.expanded.add(p.id);
  }
  if (id && find(id) && def(find(id).node.type).item) S.expanded.add(id); // selecting an item opens it
  // Accordion behavior for items (switcher / accordion items): opening the one that holds the selection closes its siblings.
  for (let n = id && find(id); n; n = n.parent && find(n.parent.id)) {
    if (def(n.node.type).item) for (const sib of n.list) if (sib.id !== n.node.id) S.expanded.delete(sib.id);
  }
  const before = treeRowTop(id);
  renderTree();
  renderPanel();
  postSelect(scroll);
  keepRowInView(id, before);
}
// Hotspots: while "Edit positions" is on, the markers in the preview can be dragged
function setHotspotEdit(id) {
  S.hsEdit = id || null; // the id of the hotspot whose marker can be dragged
  $('#preview').contentWindow?.postMessage({ pb: 'hsedit', id: S.hsEdit }, '*');
}
function postSelect(scroll) {
  $('#preview').contentWindow?.postMessage({ pb: 'select', id: S.sel, scroll }, '*');
}

const effective = (node, k) => (k in (node.props || {}) ? node.props[k] : (def(node.type).defaults?.[k] ?? ''));
function visible(node, f) {
  if (f.hidden) return false; // stored but not shown (such as a Look, which has its own picker)
  if (f.hasCredit && !S.media.find((m) => m.path === effective(node, 'src'))?.credit) return false;
  if (f.srcExt && !new RegExp(`\\.${f.srcExt}$`, 'i').test(String(effective(node, 'src') || ''))) return false;
  if (!f.showIf) return true;
  return Object.entries(f.showIf).every(([k, v]) => {
    const cur = effective(node, k);
    return Array.isArray(v) ? v.includes(cur) : v === '*' ? !!cur : v === '' ? !cur : cur === v;
  });
}

// ---- Right panel: icon tabs, grouped collapsible sections, compact rows ----
const TAB_LABEL = {
  content: 'Content',
  settings: 'Settings',
  overrides: 'Overrides',
  advanced: 'Advanced',
  page: 'Page',
  seo: 'Search and share',
};
const tabsHtml = (tabs, cur, attr) =>
  `<div class="tabs words" role="tablist">${tabs.map((t) => `<button ${attr}="${t}" role="tab" class="${t === cur ? 'on' : ''}">${TAB_LABEL[t] || t}</button>`).join('')}</div>`;
const infoBtn = (f) => (f.hint ? `<button type="button" class="info" data-info title="More about this">i</button>` : '');
const hintDiv = (f) => (f.hint ? `<div class="hint" hidden>${h(f.hint)}</div>` : '');

const mbs = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
function imageToolsHtml(node) {
  const p = node.props || {};
  if (!p.src || !/^media\//.test(p.src) || !/\.(jpe?g|png|webp)$/i.test(p.src)) return '';
  return `<div class="field imgtools"><div class="row2"><button type="button" class="btn small" data-imgcrop>${p.crop ? 'Change crop…' : 'Crop…'}</button>${p.crop ? '<button type="button" class="btn small" data-imgcrop-clear>Remove crop</button>' : ''}<span class="hint" style="margin:0">${p.crop ? 'Cropped when you build.' : 'Trims the picture itself.'}</span></div><div class="imgest" data-imgest>Estimating…</div></div>`;
}
// The pixel size of a picture in media/ (null for SVG and anything the build can't read)
async function pictureSize(src) {
  if (!/^media\/.+\.(jpe?g|png|webp)$/i.test(src || '')) return null;
  try {
    const r = await api('/api/image-estimate', { method: 'POST', body: JSON.stringify({ src, settings: S.settings }) });
    return r.ok && r.origW && r.origH ? { w: r.origW, h: r.origH } : null;
  } catch {
    return null;
  }
}
// The navigation style picker: every plain style and Look for this element, drawn with the site's own colors and corners.
async function openLookPicker(node, key) {
  const pk = pickerFor(node.type, key);
  if (!pk) return;
  let url;
  try {
    ({ url } = await api('/api/looks/preview', {
      method: 'POST',
      body: JSON.stringify({ group: pk.group, style: pk.toBase(effective(node, key)), look: effective(node, pk.look) }),
    }));
  } catch (e) {
    return toast(e.message, true);
  }
  const m = modal(
    'Navigation style',
    `<iframe class="lookframe" title="Navigation styles" sandbox="allow-scripts allow-same-origin" src="${h(url)}"></iframe>`,
    {
      wide: true,
      buttons: [['Cancel', 'close']],
    },
  );
  const frame = m.querySelector('iframe');
  const on = (e) => {
    if (m.hidden || e.source !== frame.contentWindow || !e.data?.kumiLook) {
      if (m.hidden) removeEventListener('message', on);
      return;
    }
    removeEventListener('message', on);
    const { style, look } = e.data.kumiLook;
    closeModal();
    change(() => {
      node.props ||= {};
      node.props[key] = pk.fromBase(style);
      const role = parseLook(node.props[pk.look]).role; // a new Look keeps the color role already chosen
      if (look) node.props[pk.look] = lookValue(look, role);
      else delete node.props[pk.look];
    });
    renderPanel();
  };
  addEventListener('message', on);
}

// A new picture makes the old Width/Height (the shape of the old picture) and the old crop wrong: they would trim the new one.
// Keep the width, give it the new picture's own height, and drop the crop.
async function fitSizeToPicture(node) {
  const p = node.props || {};
  if (node.type !== 'image' || !p.src || !(p.width || p.height || p.crop)) return;
  const sz = await pictureSize(p.src);
  const then = find(node.id)?.node; // the picture may have changed again while we waited
  if (!then || then.props?.src !== p.src) return;
  let said = '';
  change(() => {
    if (then.props.crop) {
      delete then.props.crop;
      said = 'The old crop was removed.';
    }
    if (then.props.width && then.props.height) {
      if (sz) {
        const want = Math.round((Number(then.props.width) * sz.h) / sz.w);
        if (Math.abs(want - Number(then.props.height)) > 1) {
          then.props.height = want;
          said = `Height is now ${want} to match the new picture.` + (said ? ' ' + said : '');
        }
      } else {
        delete then.props.height;
        said = 'Height was cleared so the new picture keeps its own proportions.' + (said ? ' ' + said : '');
      }
    }
  }, `${node.id}.fit`);
  if (said && S.sel === node.id) {
    renderPanel();
    toast(said);
  }
}
async function loadImageEstimate() {
  const box = document.querySelector('[data-imgest]');
  const info = S.sel && find(S.sel);
  if (!box || !info) return;
  const p = info.node.props || {},
    id = info.node.id;
  try {
    const r = await api('/api/image-estimate', {
      method: 'POST',
      body: JSON.stringify({ src: p.src, width: p.width, crop: p.crop, settings: S.settings }),
    });
    const b = document.querySelector('[data-imgest]');
    if (!b || S.sel !== id) return;
    if (!r.ok) b.textContent = r.note || '';
    else if (p.nocompress) b.textContent = `Original kept: ${mbs(r.orig)}, ${r.origW} × ${r.origH}.`;
    else if (r.off) b.textContent = `Compression is off for this site. Original ${mbs(r.orig)}, ${r.origW} × ${r.origH}.`;
    else {
      const save = r.orig ? Math.round((1 - r.bytes / r.orig) * 100) : 0;
      b.innerHTML = `Original ${mbs(r.orig)} (${r.origW} × ${r.origH}) → ships as ${r.w} × ${r.h} ${String(r.ext).slice(1).toUpperCase()}, about <b>${mbs(r.bytes)}</b>${save > 0 ? ` (${Math.min(save, 99)}% smaller)` : ''}.${r.retinaBytes ? ` Retina copy ${r.retinaW}px, about ${mbs(r.retinaBytes)}.` : ''}`;
    }
  } catch {
    const b = document.querySelector('[data-imgest]');
    if (b) b.textContent = '';
  }
}
// Little pictures for the alignment choices: where the box sits in its container, and how the text lines up inside it
const ALIGN_ICON = {
  box: {
    '': '<rect x="2" y="3" width="10" height="10" rx="1"/><rect x="3.5" y="5" width="4" height="6" rx=".6" fill="currentColor" stroke="none"/>',
    center:
      '<rect x="2" y="3" width="10" height="10" rx="1"/><rect x="5" y="5" width="4" height="6" rx=".6" fill="currentColor" stroke="none"/>',
    right:
      '<rect x="2" y="3" width="10" height="10" rx="1"/><rect x="6.5" y="5" width="4" height="6" rx=".6" fill="currentColor" stroke="none"/>',
  },
  text: {
    left: '<path d="M2 4h10M2 7h6M2 10h9M2 13h5"/>',
    center: '<path d="M2 4h10M4 7h6M2.5 10h9M4.5 13h5"/>',
    right: '<path d="M2 4h10M8 7h4M3 10h9M7 13h5"/>',
    justify: '<path d="M2 4h10M2 7h10M2 10h10M2 13h6"/>',
  },
};
const alignSeg = (k, f, v, h) => {
  const set = k === 'box_align' ? ALIGN_ICON.box : ALIGN_ICON.text;
  const buttons = f.options.map(([l, val]) => {
    const svg = set[val];
    return `<button type="button" data-seg="${h(val)}" class="${String(v) === String(val) ? 'on' : ''}" title="${h(l)}" aria-label="${h(l)}">${svg ? `<svg viewBox="0 0 14 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true">${svg}</svg>` : h(l)}</button>`;
  });
  return `<div class="seg alignseg" data-segk="${k}">${buttons.join('')}</div>`;
};
// A field that does nothing until another is set (Position in container needs a Max width) stays visible but greyed, with the reason.
function fieldHtml(node, k, f) {
  const html = fieldHtmlInner(node, k, f);
  if (!f.dimIf) return html;
  // a value that starts with ! means "any value but this one"
  const met = Object.entries(f.dimIf).every(([dk, dv]) => {
    const cur = effective(node, dk);
    return dv === '*' ? !!cur : String(dv).startsWith('!') ? cur !== dv.slice(1) : cur === dv;
  });
  // dimmed switches are turned off for the keyboard too
  return met
    ? html
    : `<div class="dimmed" title="${h(f.dimNote || '')}">${html.replace('class="switch"', 'class="switch" disabled')}<div class="dimnote">${h(f.dimNote || '')}</div></div>`;
}
function fieldHtmlInner(node, k, f) {
  if (node.type === 'image' && k === 'src' && !f._plain) {
    setTimeout(loadImageEstimate, 0);
    return fieldHtml(node, k, { ...f, _plain: true }) + imageToolsHtml(node);
  }
  if (node.type === 'image' && k === 'height' && !f._plain) {
    const p = node.props || {};
    const tools = /^media\/.+\.(jpe?g|png|webp)$/i.test(p.src || '')
      ? `<div class="field"><div class="row2"><button type="button" class="btn small" data-matchpic title="Set the Height that matches the picture's own proportions, keeping the Width">Match picture</button>${p.width || p.height ? '<button type="button" class="btn small" data-clearsize title="Empty both boxes so the picture keeps its own size and proportions">Clear size</button>' : ''}</div></div>`
      : '';
    return fieldHtml(node, k, { ...f, _plain: true }) + tools;
  }
  if (f.tagfield) return tagFieldHtml(node, k, f, effective(node, k));
  const pk = pickerFor(node.type, k);
  if (pk) {
    // the navigation style is chosen in a picture picker (plain styles and Looks), not a drop-down
    const cur = pk.toBase(effective(node, k)),
      lk = effective(node, pk.look);
    const l = lk && lookClass(lk, cur) ? lookById(lk) : null;
    const name = l ? l.name : f.options.find(([, v]) => pk.toBase(v) === cur)?.[0] || cur;
    const role = l ? parseLook(lk).role || baseRole(l.id) : '';
    const roleRow = l
      ? `<div class="field row"><label class="lbl"><span>Look colors</span></label><div class="ctl"><select data-lookrole="${pk.look}">${ROLES.map(([r, n]) => `<option value="${r}"${r === role ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>`
      : '';
    return `<div class="field"><label class="lbl"><span>${h(f.label)}</span></label><div class="lookbtn"><span class="grow"><span class="lookpill">${h(name)}</span></span><button type="button" class="btn small" data-chooselook="${k}">Change…</button></div></div>${roleRow}`;
  }
  if (node.type === 'text' && k === 'format') return ''; // chosen with the Visual / HTML / Markdown tabs of the editor
  const v = effective(node, k);
  const id = `f_${k}`;
  const varBtn =
    ['text', 'textarea', 'link'].includes(f.type) && !['name', 'anchor', 'class', 'attributes', 'custom_css'].includes(k)
      ? `<button type="button" class="varbtn" data-var="${k}" title="Insert a {{token}}"><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 2.5C4 2.5 4 3.5 4 5s0 2-1.5 3C4 9 4 9.500 4 11s0 2.500 1.500 2.500M10.500 2.500C12 2.500 12 3.500 12 5s0 2 1.500 3c-1.500 1-1.500 1.500-1.500 3s0 2.500-1.500 2.500"/></svg></button>`
      : '';
  const lbl = `<label class="lbl" for="${id}"><span>${h(f.label)}</span>${infoBtn(f)}</label>`;
  const row = (input) => `<div class="field row">${lbl}<div class="ctl">${input}</div>${hintDiv(f)}</div>`;
  switch (f.type) {
    case 'action':
      return `<div class="field"><button class="btn primary" type="button" data-action="${h(f.action)}" style="width:100%">${h(f.action === 'hsedit' && S.hsEdit && S.hsEdit === node.id ? 'Done editing' : f.label)}</button>${hintDiv(f)}</div>`;
    case 'select': {
      const opts = f.options;
      if (k === 'box_align' || k === 'text_align') return `<div class="field">${lbl}${alignSeg(k, f, v, h)}${hintDiv(f)}</div>`;
      // buttons only where the choices are directions; everything with words is a drop-down
      if (
        opts.length >= 2 &&
        opts.length <= 4 &&
        opts.some(([l]) => /^(left|right|center)$/i.test(l)) &&
        opts.every(([l]) => String(l).length <= 11)
      ) {
        return `<div class="field">${lbl}<div class="seg" data-segk="${k}">${opts.map(([l, val]) => `<button type="button" data-seg="${h(val)}" class="${String(v) === String(val) ? 'on' : ''}">${h(l)}</button>`).join('')}</div>${hintDiv(f)}</div>`;
      }
      return row(
        `<select id="${id}" data-k="${k}">${opts.map(([l, val]) => `<option value="${h(val)}" ${String(v) === String(val) ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>`,
      );
    }
    case 'checkbox':
      return `<div class="field row check"><label class="lbl" for="${id}"><span>${h(f.label)}</span>${infoBtn(f)}</label><div class="ctl"><input type="checkbox" class="switch" id="${id}" data-k="${k}" ${v ? 'checked' : ''}></div>${hintDiv(f)}</div>`;
    case 'checks': {
      const on = Array.isArray(v) ? v : [];
      return `<div class="field"><div class="lbl"><span>${h(f.label)}</span>${infoBtn(f)}</div><div class="checks" role="group" aria-label="${h(f.label)}">${f.options.map(([l, val, note]) => `<label class="cb"><input type="checkbox" data-multik="${k}" data-opt="${h(val)}" ${on.includes(val) ? 'checked' : ''}><span>${h(l)}</span>${note ? `<small>${h(note)}</small>` : ''}</label>`).join('')}</div>${hintDiv(f)}</div>`;
    }
    case 'number':
      return row(`<input type="number" id="${id}" data-k="${k}" value="${h(v)}">`);
    case 'color':
      return row(
        `<div class="row2 cfrow"><button type="button" class="ovsw${v ? '' : ' auto'}" data-cfpick="${k}" aria-label="${h(f.label)}: choose a color"><i style="background:${h(v)}"></i></button><input id="${id}" data-k="${k}" value="${h(v)}" placeholder="none"></div>`,
      );
    case 'icon':
      return `<div class="field">${lbl}<div class="row2 iconrow"><button type="button" class="iconprev" data-iconpick="${k}" title="${v ? 'Change the icon' : 'Choose an icon'}" aria-label="${v ? `Icon: ${h(v)}. Change it` : 'Choose an icon'}">${iconSvg(v) || '<span class="ic-none">+</span>'}</button><span class="iconname">${v ? h(v) : 'No icon'}</span><button class="btn small" type="button" data-iconpick="${k}">${v ? 'Change' : 'Choose'}</button>${v ? `<button class="btn small" type="button" data-iconclear="${k}" aria-label="Remove the icon" title="Remove the icon">✕</button>` : ''}</div>${hintDiv(f)}</div>`;
    case 'menu':
      return row(
        `<select id="${id}" data-k="${k}">${Object.keys(S.menus)
          .map((m) => `<option ${v === m ? 'selected' : ''}>${h(m)}</option>`)
          .join('')}</select>`,
      );
    case 'block': {
      const list = S.blocks.filter((b) => !(S.kind === 'block' && b.id === S.slug));
      return row(
        `<div class="row2"><select id="${id}" data-k="${k}"><option value="">Choose a block…</option>${list.map((b) => `<option value="${h(b.id)}" ${v === b.id ? 'selected' : ''}>${h(b.name)}</option>`).join('')}${v && !list.some((b) => b.id === v) ? `<option value="${h(v)}" selected>${h(v)} (missing)</option>` : ''}</select><button class="btn small" type="button" data-newblock="${k}">New…</button></div>`,
      );
    }
    case 'textarea':
      if (f.rich) {
        const isMd = node.type === 'text' && k === 'content';
        return `<div class="field">${lbl}${richField({ id, k, value: v, rows: f.rows || 8, h, inline: f.rich === 'inline', more: !!f.more, md: isMd, mdOn: isMd && effective(node, 'format') === 'markdown' })}${hintDiv(f)}</div>`;
      }
      return `<div class="field">${lbl}<div class="infield"><textarea id="${id}" data-k="${k}" rows="${f.rows || 4}" class="${f.mono ? 'mono' : ''}">${h(v)}</textarea>${varBtn}</div>${hintDiv(f)}</div>`;
    case 'offset': {
      const n = parseFloat(v);
      return `<div class="field">${lbl}<div class="row2 offset"><input type="range" min="-300" max="300" step="1" data-rng="${k}" value="${/px$|^-?[\d.]+$/.test(String(v).trim()) && !Number.isNaN(n) ? n : 0}" title="Drag, or type a value like 20px, 5% or -2rem on the right"><input id="${id}" data-k="${k}" value="${h(v)}" placeholder="auto" style="max-width:90px"></div>${hintDiv(f)}</div>`;
    }
    case 'image':
      return `<div class="field">${lbl}<div class="row2">${v ? `<img class="thumb" src="/${h(v)}" alt="">` : ''}<input id="${id}" data-k="${k}" value="${h(v)}" placeholder="media/…"><button class="btn small" type="button" data-pick="${k}">Choose</button></div>${hintDiv(f)}</div>`;
    case 'link':
      return `<div class="field">${lbl}<div class="infield"><input id="${id}" data-k="${k}" value="${h(v)}" data-pages autocomplete="off" spellcheck="false" placeholder="/page, https://…, #anchor">${varBtn}</div>${hintDiv(f)}</div>`;
    default:
      return `<div class="field">${lbl}<div class="infield"><input id="${id}" data-k="${k}" value="${h(v)}"${f.placeholder ? ` placeholder="${h(f.placeholder === '@title' ? S.settings.title || '' : f.placeholder)}"` : ''}>${varBtn}</div>${hintDiv(f)}</div>`;
  }
}

// Fields with a `group` use it. Otherwise a shared key prefix (image_*, title_*) forms a group, and the rest are "General".
const RARE = /^link_(nofollow|noreferrer)$/;
function groupFields(entries) {
  const prefix = (k) => (k.includes('_') ? k.split('_')[0] : k === 'link' ? 'link' : '');
  const count = {};
  for (const [k, f] of entries) if (!f.group) count[prefix(k)] = (count[prefix(k)] || 0) + 1;
  const groups = new Map();
  for (const [k, f] of entries) {
    const rare = RARE.test(k);
    const name = rare
      ? 'More link options'
      : f.group || (prefix(k) && count[prefix(k)] >= 2 ? prefix(k)[0].toUpperCase() + prefix(k).slice(1) : 'General');
    if (!groups.has(name)) groups.set(name, { name, rare, items: [] });
    groups.get(name).items.push([k, f]);
  }
  const RANK = {
    Type: -6,
    'Text alignment': -5,
    Spacing: -4,
    Placement: -3,
    Color: -2,
    More: 6,
    Identity: 1,
    Attributes: 2,
    'Custom CSS': 3,
    Behavior: 7,
    Layout: 8,
    Position: 9,
    Visibility: 10,
    'More link options': 11,
  };
  return [...groups.values()].sort((a, b) => (RANK[a.name] || 0) - (RANK[b.name] || 0));
}
// A setting counts as edited when its saved value differs from what the element starts with. The small × beside its label puts it back.
function isEdited(node, k, f) {
  const v = node.props?.[k];
  if (v === undefined || (Array.isArray(v) && !v.length)) return false;
  const dflt = def(node.type).defaults?.[k] ?? f.default ?? (f.type === 'checkbox' ? false : '');
  return JSON.stringify(v) !== JSON.stringify(dflt);
}
function fieldWithReset(node, k, f) {
  const html = fieldHtml(node, k, f);
  if (f.type === 'action' || f.type === 'checks' || !isEdited(node, k, f)) return html;
  const name = f.label || k;
  return html.replace(
    '</label>',
    `<button type="button" class="fx" data-reset="${k}" title="Back to the default" aria-label="Reset ${h(name)} to the default">×</button></label>`,
  );
}
// A titled section: the same markup on every right-hand screen
const secHtml = (title, inner) => `<div class="sec"><div class="sectitle">${h(title)}</div><div class="secbody">${inner}</div></div>`;
// a section that a plugin may leave empty gets no title
const optionalSec = (title, inner) => (inner.trim() ? secHtml(title, inner) : '');
// Sections of the element panel open and close. Kumi remembers which ones you leave open.
const FOLD_KEY = 'kumi.panelSections';
const STARTS_CLOSED = new Set(['Text alignment', 'Placement', 'Color', 'More']);
const folds = () => {
  try {
    return JSON.parse(localStorage.getItem(FOLD_KEY)) || {};
  } catch {
    return {};
  }
};
const isOpen = (name) => folds()[name] ?? !STARTS_CLOSED.has(name);
document.addEventListener('click', (e) => {
  const head = e.target.closest('[data-fold]');
  if (!head) return;
  const sec = head.closest('.sec');
  const open = sec.classList.toggle('closed') === false;
  head.setAttribute('aria-expanded', open);
  localStorage.setItem(FOLD_KEY, JSON.stringify({ ...folds(), [head.dataset.fold]: open }));
});
// What a section is set to, shown on its header
function sectionSummary(node, name, items) {
  const chosen = (k, f) => (f.options || []).find(([, v]) => String(v) === String(effective(node, k)))?.[0];
  const parts = [];
  for (const [k, f] of items) {
    if (!visible(node, f) || pickerFor(node.type, k)) continue;
    const v = effective(node, k);
    if (name === 'Spacing' && v === 'default') continue;
    if (name === 'More' ? !isEdited(node, k, f) : (v === '' && k !== 'text_align' && k !== 'color') || f.type === 'checkbox') continue;
    if (name === 'More') parts.push(f.label);
    else if (k === 'margin_top') parts.push(`${chosen(k, f)} above`);
    else if (k === 'margin_bottom') parts.push(`${chosen(k, f)} below`);
    else if (name === 'Spacing' && k === 'line_above') parts.push('line above');
    else if (k === 'box_align' && !effective(node, 'box_width')) continue;
    else if (k === 'box_width_from') continue;
    else if (f.type === 'select') parts.push(chosen(k, f));
    else if (f.type === 'color') parts.push(v);
  }
  const text = parts.filter(Boolean).slice(0, 2).join(', ').replace(', None below', ', none below');
  if (text) return text;
  if (name === 'Placement') return 'Full width';
  if (name === 'More') return 'Nothing set';
  return name === 'Color' || name === 'Spacing' ? 'Default' : '';
}
function sectionsHtml(node, entries) {
  // Every group is a card with its title on top. A lone field in the catch-all group is titled by its own label.
  return groupFields(entries)
    .map((g) => {
      const solo = g.items.length === 1 && (g.name === 'General' || g.items[0][1].label === g.name);
      const title = solo && g.items[0][1].label ? g.items[0][1].label : g.name;
      const open = isOpen(title);
      const body = g.items.map(([k, f]) => fieldWithReset(node, k, solo ? { ...f, label: '' } : f)).join('');
      return `<div class="sec fold${open ? '' : ' closed'}"><button type="button" class="sectitle" data-fold="${h(title)}" aria-expanded="${open}"><span class="secname">${h(title)}</span><span class="secsum">${h(sectionSummary(node, g.name, g.items))}</span></button><div class="secbody">${body}</div></div>`;
    })
    .join('');
}

// Parent page: a page's parent is the folder part of its address, so choosing one moves the page (and any pages under it) into that folder.
const folderOf = (slug) => (slug.includes('/') ? slug.slice(0, slug.lastIndexOf('/')) : '');
function parentFieldHtml(ty) {
  if (ty === 'home' || ty === 'notfound') return '';
  const me = S.slug,
    cur = folderOf(me);
  const taken = (s) => s === me || s.startsWith(me + '/'); // a page cannot go under itself or under its own children
  const opts = S.pages.filter((x) => x.slug !== 'index' && x.slug !== '404' && !taken(x.slug)).sort((a, b) => a.slug.localeCompare(b.slug));
  const label = (x) => `${'— '.repeat(x.slug.split('/').length - 1)}${x.title || x.slug}`;
  const orphan =
    cur && !opts.some((x) => x.slug === cur) ? `<option value="${h(cur)}" selected>Folder “${h(cur)}” (no page of its own)</option>` : '';
  return `<div class="field row"><label class="lbl"><span>Parent page</span><button type="button" class="info" data-info title="More about this">i</button></label><div class="ctl"><select data-parentpage><option value="" ${cur ? '' : 'selected'}>None (top level)</option>${opts.map((x) => `<option value="${h(x.slug)}" ${x.slug === cur ? 'selected' : ''}>${h(label(x))}</option>`).join('')}${orphan}</select></div><div class="hint" hidden>Puts this page under another one, like “Resources”. In the address it becomes a folder (resources/${h(me.split('/').pop())}), and in breadcrumbs the parent appears before this page. Pages under this one move with it. Links and menus follow, and the old address forwards.</div></div>`;
}
async function moveUnder(parent) {
  if (S.kind !== 'page') return;
  if (S.dirty && !(await save())) return;
  const old = S.slug,
    last = old.split('/').pop(),
    to = parent ? `${parent}/${last}` : last;
  if (to === old) return;
  const kids = S.pages.filter((x) => x.slug.startsWith(old + '/')).map((x) => x.slug);
  const changes = [old, ...kids].map((from) => ({ from, to: to + from.slice(old.length) }));
  try {
    const r = await api('/api/addresses', { method: 'POST', body: JSON.stringify({ changes, redirect: true }) });
    const st = await api('/api/state');
    Object.assign(S, { pages: st.pages, menus: st.menus, settings: st.settings });
    await openDoc(`page:${(r.map || {})[old] || to}`);
    toast(kids.length ? `Moved this page and ${kids.length} under it` : 'Moved');
  } catch (e) {
    toast(e.message, true);
    renderPanel();
  }
}

// ---- Page settings with a Search and share tab (Google result and share-card previews) ----
const pageField = (key, label, o = {}) => {
  const v = S.doc[key] || '';
  const ctl = o.area
    ? `<textarea data-page="${key}" rows="${o.rows || 3}" class="${o.mono ? 'mono' : ''}">${h(v)}</textarea>`
    : `<input data-page="${key}" value="${h(v)}" ${o.ph ? `placeholder="${h(o.ph)}"` : ''} ${o.disabled ? 'disabled' : ''}>`;
  const pick = o.pick ? `<button class="btn small" type="button" data-ppick="${key}">Choose</button>` : '';
  const tok = o.tokens
    ? '<button type="button" class="varbtn" data-pvar="' +
      key +
      '" title="Insert a {{token}}"><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 2.5C4 2.5 4 3.5 4 5s0 2-1.5 3C4 9 4 9.5 4 11s0 2.5 1.5 2.5M10.5 2.5C12 2.5 12 3.5 12 5s0 2 1.5 3c-1.5 1-1.5 1.5-1.5 3s0 2.5-1.5 2.5"/></svg></button>'
    : '';
  return `<div class="field"><label class="lbl"><span>${h(label)}</span><span class="lblr">${tok}${o.hint ? '<button type="button" class="info" data-info title="More about this">i</button>' : ''}</span></label>${pick ? `<div class="row2">${ctl}${pick}</div>` : ctl}${o.hint ? `<div class="hint" hidden>${h(o.hint)}</div>` : ''}</div>`;
};
const pageSwitch = (key, label, hint) =>
  `<div class="field row check"><label class="lbl"><span>${h(label)}</span>${hint ? '<button type="button" class="info" data-info title="More about this">i</button>' : ''}</label><div class="ctl"><input type="checkbox" class="switch" data-page-chk="${key}" ${(key.startsWith('show') ? S.doc[key] !== false : S.doc[key]) ? 'checked' : ''}></div>${hint ? `<div class="hint" hidden>${h(hint)}</div>` : ''}</div>`;
const count = (n, max) => `<span class="cnt ${n > max ? 'over' : n && n >= max * 0.5 ? 'ok' : ''}">${n} / ${max}</span>`;
// The tokens the editor knows about (the build also knows tokens that come from sources)
const tokenVars = () => ({
  year: new Date().getFullYear(),
  'site.title': S.settings.title || '',
  'page.title': S.doc?.title || '',
  ...(S.settings.variables || {}),
});
function seoPreviewHtml() {
  const p = S.doc;
  const site = S.settings.title || '';
  const vars = tokenVars();
  const fill = (v) => fillTokens(v || '', vars, { keep: true });
  const title = pageTitleText(p, S.settings, vars, { keep: true }) || 'Untitled';
  const base = String(S.settings.siteUrl || '').replace(/\/+$/, '');
  const host = base.replace(/^https?:\/\//, '') || 'yourdomain.com';
  const path = p.slug === 'index' ? '' : ` › ${p.slug}`;
  const desc = fill(p.description);
  const sTitle = fill(p.shareTitle) || plainTitle(p, S.settings) || title;
  const sDesc = fill(p.shareDescription) || desc;
  const img = p.shareImage || S.settings.shareImage || ''; // the same rule the build uses for og:image
  const pv = S.sharePv || 'facebook';
  const hidden = p.noindex || S.settings.noindexSite || p.slug === '404' || p.pageType === 'thanks';
  const made = !img && S.settings.shareCardOn && !hidden && !S.settings.localRun;
  const madeSrc = made ? pageCardSrc(S, p, api, () => $('#seoPrev') && ($('#seoPrev').innerHTML = seoPreviewHtml())) : '';
  const image = img
    ? `<img src="/${h(img)}" alt="">`
    : made
      ? madeSrc
        ? `<img src="${madeSrc}" alt="">`
        : '<div class="noimg">Drawing the card…</div>'
      : '<div class="noimg">No image</div>';
  const card =
    pv === 'x'
      ? `<div class="card x">${image}<div class="cap">${h(sTitle)}</div></div><div class="cardnote">X shows the image with the title over it.</div>`
      : pv === 'messages'
        ? `<div class="card msg">${image}<div class="meta"><b>${h(sTitle)}</b><span>${h(host)}</span></div></div>`
        : `<div class="card fb">${image}<div class="meta"><small>${h(host.toUpperCase())}</small><b>${h(sTitle)}</b><span>${h(sDesc)}</span></div></div>`;
  return `<div class="pvlabel">Search result</div>
    <div class="gres"><div class="gsite"><i></i><div><b>${h(site || host)}</b><small>${h(host)}${h(path)}</small></div></div><div class="gtitle">${h(title)}</div><div class="gdesc">${h(desc) || '<em>No description yet. Search engines will pick text from the page.</em>'}</div></div>
    <div class="cnts">Title ${count(title.length, 60)} Description ${count(desc.length, 160)}</div>
    <div class="pvlabel">Share card</div>
    <div class="seg" data-sharepv>${[
      ['facebook', 'Facebook'],
      ['x', 'X'],
      ['messages', 'Messages'],
    ]
      .map(
        ([id, l]) =>
          `<button type="button" data-spv="${id}" title="${id === 'facebook' ? 'Facebook and LinkedIn' : id === 'x' ? 'X' : 'Messages'}" class="${pv === id ? 'on' : ''}">${l}</button>`,
      )
      .join('')}</div>
    ${card}${made ? '<div class="cardnote">No share image is set, so Kumi draws this card when you build the site (Site settings → Search & sharing → Share card). Choose an image below to use your own. <a href="#" class="golink" data-gosettings="search">Go there now →</a></div>' : ''}${img && !p.shareImage ? '<div class="cardnote">Using the site-wide share image (Site settings → Search & sharing). Choose one below to override it for this page. <a href="#" class="golink" data-gosettings="search">Go there now →</a></div>' : ''}`;
}
// The address suggestions shown in link boxes. Thank-you pages come first, labelled, so a form can find them.
const pageListHtml = () => {
  const opt = (p) =>
    `<option value="${p.slug === 'index' ? '/' : '/' + p.slug}">${h(p.title)}${p.pageType === 'thanks' ? ' (thank-you page)' : ''}</option>`;
  return `<datalist id="pagelist">${[...S.pages.filter((p) => p.pageType === 'thanks'), ...S.pages.filter((p) => p.pageType !== 'thanks')].map(opt).join('')}</datalist>`;
};
// Every menu item that points at an address, with the menu it's in.
const menuLinksTo = (href) => {
  const out = [];
  for (const [menu, items] of Object.entries(S.menus || {}))
    for (const it of items || []) {
      if (it.href === href) out.push({ menu, label: it.label || href, href });
      for (const c of it.dropdown?.cells || [])
        for (const x of c) if (x.href === href) out.push({ menu, label: x.label || href, href, under: it.label });
    }
  return out;
};
function warnMenuLinks404(links) {
  const m = modal(
    'A menu links to the 404 page',
    `<p>The 404 page is only for addresses that don’t exist, so visitors shouldn’t be sent there on purpose. These menu items still point at it:</p><ul>${links.map((l) => `<li><b>${h(l.label)}</b> in the “${h(l.menu)}” menu${l.under ? ` (inside the “${h(l.under)}” dropdown)` : ''}</li>`).join('')}</ul><p class="hint">Open Manage menus and the first one is already selected. Remove it from the menu, or point it at another page.</p>`,
    {
      buttons: [
        ['Close', 'close'],
        ['Open Manage menus', 'menus', 'primary'],
      ],
    },
  );
  const base = m.onclick;
  m.onclick = (e) => {
    base(e);
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'close') closeModal();
    if (a === 'menus') {
      closeModal();
      showMenus({ menu: links[0].menu, href: links[0].href });
    }
  };
}
const PAGE_TYPES = [
  ['home', 'Home'],
  ['standard', 'Standard'],
  ['notfound', '404 (page not found)'],
  ['thanks', 'Thank-you'],
];
const PAGE_TYPE_HINT = {
  thanks:
    'Where a form sends people after they submit. Hidden from search engines and left out of the sitemap, and the orphan and thin-page checks skip it. Point the form’s thank-you link at it.',
  home: 'The page visitors see first. Built as index.html (or the home file name from Site settings). There is always exactly one.',
  standard: 'An ordinary page. Built from its slug, such as about.html.',
  notfound:
    'Shown when an address doesn’t exist. Built as 404.html, which most hosts use automatically. Kept out of search results and the menu checks. One per site.',
};
const pageTypeOf = (slug, pageType) =>
  slug === 'index' ? 'home' : slug === '404' ? 'notfound' : pageType === 'thanks' ? 'thanks' : 'standard';
// Changes what a page is. The home page is index and the 404 page is 404, so this moves addresses. Links and menus are updated to match.
async function setPageType(slug, type) {
  const cur = pageTypeOf(slug, (S.pages.find((x) => x.slug === slug) || {}).pageType);
  if (cur === type) return false;
  // Thank-you is a flag on an ordinary page. The address stays as it is.
  if ((type === 'thanks' || (type === 'standard' && cur === 'thanks')) && slug !== 'index' && slug !== '404') {
    try {
      const open = S.kind === 'page' && S.slug === slug;
      if (open && S.dirty && !(await save())) return;
      const d = open ? S.doc : await api(`/api/doc/page/${encodeURIComponent(slug)}`);
      if (type === 'thanks') d.pageType = 'thanks';
      else delete d.pageType;
      await put(`/api/doc/page/${encodeURIComponent(slug)}`, d);
      S.pages = (await api('/api/state')).pages;
      toast(type === 'thanks' ? 'Now a thank-you page' : 'Now a standard page');
      return true;
    } catch (e) {
      return (toast(e.message, true), false);
    }
  }
  if (type === 'thanks') return (toast('The home and 404 pages can’t be thank-you pages. Make this one standard first.', true), false);
  const pg = (sl) => S.pages.find((x) => x.slug === sl);
  const title = (sl) => (pg(sl) && pg(sl).title) || sl;
  const taken = new Set(S.pages.map((x) => x.slug));
  const fresh = (base) => {
    let b =
      String(base || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'page';
    if (['index', '404', 'media', 'css', 'js', 'fonts', 'static', 'dist', 'node_modules'].includes(b)) b += '-page';
    let n = b,
      i = 2;
    while (taken.has(n)) n = `${b}-${i++}`;
    taken.add(n);
    return n;
  };
  let changes;
  if (type === 'home') {
    const old = fresh(title('index'));
    if (!confirm(`“${title(slug)}” becomes the home page.\n\n“${title('index')}” is no longer the home page and moves to /${old}.`))
      return false;
    changes = [
      { from: slug, to: 'index' },
      { from: 'index', to: old },
    ];
  } else if (type === 'notfound') {
    if (slug === 'index') return (toast('The home page can’t be the 404 page. Choose another page as Home first.', true), false);
    if (pg('404')) {
      if (
        !confirm(
          `“${title('404')}” is already the 404 page.\n\nMake “${title(slug)}” the 404 page instead? The other one becomes a standard page.`,
        )
      )
        return false;
      changes = [
        { from: '404', to: fresh(title('404')) },
        { from: slug, to: '404' },
      ];
    } else changes = [{ from: slug, to: '404' }];
  } else {
    if (cur === 'home')
      return (toast('A site always has a home page. Set another page to Home and this one becomes standard.', true), false);
    changes = [{ from: slug, to: fresh(title(slug)) }];
  }
  try {
    if (S.kind === 'page' && S.dirty && !(await save())) return;
    if (cur === 'thanks') {
      const d = S.kind === 'page' && S.slug === slug ? S.doc : await api(`/api/doc/page/${encodeURIComponent(slug)}`);
      delete d.pageType;
      await put(`/api/doc/page/${encodeURIComponent(slug)}`, d);
    }
    const r = await api('/api/addresses', { method: 'POST', body: JSON.stringify({ changes, redirect: true, retype: true }) });
    const st = await api('/api/state');
    S.pages = st.pages;
    S.menus = st.menus;
    if (!S.styleDraft) S.settings = st.settings;
    const to = S.kind === 'page' ? (r.map && r.map[S.slug]) || S.slug : null;
    refreshDocSelect();
    if (to) await openDoc(`page:${to}`);
    const links = type === 'notfound' ? menuLinksTo('/404') : [];
    toast(type === 'home' ? 'Home page changed' : type === 'notfound' ? '404 page set' : 'Now a standard page');
    if (links.length) warnMenuLinks404(links);
    return true;
  } catch (e) {
    toast(e.message, true);
    return false;
  }
}
function pagePanelHtml() {
  const p = S.doc;
  const tabs = ['page', 'seo', 'advanced'];
  if (!tabs.includes(S.ptab)) S.ptab = 'page';
  let body;
  if (S.ptab === 'page') {
    const ty = pageTypeOf(p.slug, p.pageType);
    body =
      secHtml(
        'Page',
        pageField('title', 'Title') +
          `<div class="field"><label class="lbl"><span>Page type</span><button type="button" class="info" data-info title="More about this">i</button></label><select data-ptype>${PAGE_TYPES.map(([id, l]) => `<option value="${id}" ${id === ty ? 'selected' : ''}>${l}</option>`).join('')}</select><div class="hint">${PAGE_TYPE_HINT[ty]}${ty === 'home' && S.settings.homeFile ? ` Published as “${h(String(S.settings.homeFile).replace(/\s+/g, '_'))}.html” (set in Site settings).` : ''}</div></div>` +
          pageField('slug', 'Slug', {
            disabled: ty === 'home' || ty === 'notfound',
            hint: 'The page’s address. To put a page inside another one, use Parent page below instead of typing a folder. Links and menus follow a change, and the old address forwards. The Home and 404 pages have fixed addresses: change the Page type to move them.',
          }) +
          parentFieldHtml(ty),
      ) +
      secHtml(
        'Titles',
        pageField('pageTitle', 'Browser title', {
          ph: pageTitleText({ ...S.doc, pageTitle: '' }, S.settings, tokenVars(), { keep: true }),
          hint: 'Replaces the title format from Site settings → Search and sharing for this page. Tokens such as {{site.title}} work here.',
          tokens: true,
        }) +
          pageField('description', 'Meta description', { area: true, rows: 3, tokens: true }) +
          pageField('breadcrumbTitle', 'Breadcrumb title', {
            ph: p.title || 'Same as the page title',
            hint: 'The name this page has in automatic breadcrumbs. Leave empty to use the page title, or give a shorter one here.',
          }),
      ) +
      optionalSec('Language', EXT.pageFields.map((x) => x.render({ doc: S.doc, S, h, pageField, slug: S.slug })).join(''));
  } else if (S.ptab === 'seo') {
    body =
      secHtml('Preview', `<div id="seoPrev" class="seoprev">${seoPreviewHtml()}</div>`) +
      secHtml(
        'Share and search',
        pageField('shareTitle', 'Share title', {
          tokens: true,
          ph: 'Same as page title',
          hint: 'Shown when the link is shared. Empty uses the page title.',
        }) +
          pageField('shareDescription', 'Share description', {
            tokens: true,
            area: true,
            rows: 2,
            hint: 'Empty uses the meta description.',
          }) +
          pageField('shareImage', 'Share image', {
            ph: 'media/share.jpg',
            pick: true,
            hint: 'About 1200 × 630 px. Empty uses an image from the page, then the site share image. Needs the site address in Site settings.',
          }) +
          pageField('canonical', 'Canonical address', {
            ph: '/other-page or https://…',
            hint: 'Only if this page repeats another one. Empty uses this page’s own address.',
          }) +
          pageSwitch('noindex', 'Hide from search engines', 'Also leaves the page out of the sitemap.'),
      );
  } else {
    const ty2 = pageTypeOf(p.slug, p.pageType);
    body =
      secHtml(
        'Scripts',
        pageField('scripts', 'Page scripts', { area: true, rows: 3, mono: true, hint: 'One path per line, e.g. js/table.js.' }),
      ) +
      secHtml(
        'Visibility',
        (ty2 === 'home' || ty2 === 'notfound'
          ? ''
          : pageSwitch(
              'draft',
              'Draft: don’t publish this page',
              'The page stays in Kumi and in the preview, but is left out of the built site, the sitemap and the menus, so it never goes online until you turn this off. Links to it from text on other pages will show up as broken links in the build.',
            )) +
          pageSwitch('showHeader', 'Show shared header') +
          pageSwitch('showFooter', 'Show shared footer'),
      );
  }
  return `<div class="pane-top"><span class="ptitle">Page</span></div>${tabsHtml(tabs, S.ptab, 'data-ptab')}<div class="fields">${body}</div>`;
}

// What plugins add to the panel of the header, footer or a block (the language of the version being edited, for one)
const docFieldsHtml = () => {
  const inner = EXT.docFields.map((x) => x.render({ S, h, kind: S.kind, lang: S.docLang || '', doc: S.doc })).join('');
  return inner ? `<div class="fields">${secHtml('Language', inner)}</div>` : '';
};

function renderPanel() {
  const el = $('#panel');
  const info = S.sel && find(S.sel);
  if (S.multi.size > 1) {
    el.innerHTML = multiPanelHtml();
    return;
  }
  if (!info) {
    if (S.kind !== 'page') {
      if (S.kind === 'block') {
        const uses = (S.blocks.find((b) => b.id === S.slug) || {}).uses || [];
        el.innerHTML = `<div class="pane-top"><span class="ptitle">Block: ${h(S.doc.name || S.slug)}</span></div><div class="empty">This is a <b>global block</b>. What you build here appears wherever a <b>Global block</b> element uses it${uses.length ? `: ${h(uses.join(', '))}` : ', but nothing uses it yet'}. Select an element in the layout or preview to edit it.</div>${docFieldsHtml()}<div class="fields">${secHtml('Block', '<div class="field"><button class="btn small" type="button" id="blkRename">Rename this block…</button> <button class="btn small" type="button" id="blkDelete">Delete this block…</button></div>')}</div>`;
        return;
      }
      el.innerHTML = `<div class="pane-top"><span class="ptitle">${S.kind === 'header' ? 'Header' : 'Footer'}</span></div><div class="empty">This is the shared ${S.kind}. It is included on every page. Select an element in the layout or preview to edit it. Put a <b>Navbar</b> element in the header for your menu.</div>${docFieldsHtml()}`;
      return;
    }
    el.innerHTML = pagePanelHtml() + `${pageListHtml()}`;
    return;
  }
  const node = info.node;
  const d = def(node.type);
  // A row nested in a column fills that column, so it has no container width or alignment of its own
  const nestedRow = node.type === 'row' && ['column', 'switcher_item'].includes(find(node.id)?.parent?.type);
  const entries = Object.entries(d.fields).filter(
    ([k, f]) => visible(node, f) && !(nestedRow && (k === 'width' || k === 'block_align')) && !(k === 'name' && !d.item),
  ); // the name box at the top is the one place to name an element
  const TAB_RANK = { overrides: 1, advanced: 2 };
  const tabs = [...new Set(entries.map(([, f]) => f.tab || 'content'))].sort((a, b) => (TAB_RANK[a] || 0) - (TAB_RANK[b] || 0)); // Overrides, then Advanced, are always last
  // Elements made of items (list, accordion, buttons...) get a Content tab that holds the items
  const hasItems = !!d.accepts?.some((t) => def(t).item) && !(node.type === 'breadcrumb' && effective(node, 'auto'));
  if (hasItems && !tabs.includes('content')) tabs.unshift('content');
  if (!d.item && ovKeys(node.type).length && !tabs.includes('overrides')) tabs.push('overrides');
  tabs.sort((a, b) => (TAB_RANK[a] || 0) - (TAB_RANK[b] || 0));
  if (!tabs.includes(S.tab)) S.tab = tabs[0] || 'content';
  const par = d.item && info.parent;
  const up = info.parent;
  const upName = up
    ? def(up.type).title
    : S.kind === 'page'
      ? 'Page'
      : S.kind === 'block'
        ? 'Block'
        : S.kind === 'header'
          ? 'Header'
          : 'Footer';
  const title = par ? `${def(par.type).title} item` : ['section', 'row', 'column'].includes(node.type) ? d.title : `${d.title} element`;
  el.innerHTML = `<div class="pane-top"><button type="button" class="crumb" id="toParent" data-up="${up ? h(up.id) : ''}" title="Back to ${h(upName)} (Esc leaves the element)">‹ ${h(upName)}</button><span class="ptitle">${h(title)}</span></div><div class="pane-head">${
    par
      ? `<span class="grow">${h(itemLabel(node, itemIndex(info)))}</span>`
      : `<span class="grow namebox"><input class="elname" data-k="name" value="${h(node.props?.name || '')}" placeholder="${h(d.title)}" aria-label="Element name" title="Name this element (shown in the layout tree)"></span>`
  }<button class="eye big ${node.props?.hidden ? 'on' : ''}" data-hide title="${node.props?.hidden ? 'Hidden: click to show' : 'Hide'}">◉</button>${d.slot ? '' : '<button class="btn small" id="presetBtn" title="Save this and everything inside it as a preset">☆ Preset</button>'}</div>
    ${tabs.length > 1 ? tabsHtml(tabs, S.tab, 'data-tab') : ''}
    <div class="fields">${node.type === 'row' && S.tab === 'settings' ? `<div class="layoutbox">${layoutBars((node.children || []).map((c) => c.props?.width_medium || '1-1'))}<small>${layoutName(node.children || [])}</small><button class="btn small" id="changeLayout">CHANGE</button></div>` : ''}${
      sectionsHtml(
        node,
        entries.filter(([, f]) => (f.tab || 'content') === S.tab),
      ) ||
      (hasItems && S.tab === 'content'
        ? ''
        : d.slot || (S.tab === 'overrides' && ovKeys(node.type).length)
          ? ''
          : '<div class="hint">No settings.</div>')
    }
    ${hasItems && S.tab === 'content' ? secHtml('Items', itemsHtml(node, d)) : ''}
    ${S.tab === 'overrides' && !d.item ? ovHtml(node) + styleLinksHtml(node, info) : ''}
    ${(d.item || d.slot) && isContainer(node.type) && S.tab === 'content' ? secHtml(d.slot ? 'Elements in this spot' : 'Elements in this item', contentHtml(node)) : ''}</div>
    ${pageListHtml()}`;
  mountRich(el, {
    pickMedia,
    vars: variablesList,
    pickVariable,
    mdTools: {
      toMarkdown: (html) => htmlToMarkdown(html),
      toHtml: async (src) => (await api('/api/markdown', { method: 'POST', body: JSON.stringify({ src }) })).html,
      setFormat: (fmt) => {
        const n = find(S.sel)?.node;
        if (n)
          change(() => {
            n.props ||= {};
            n.props.format = fmt;
          });
      },
    },
  });
}

// "Colors and fonts for this element come from Style": each name jumps to that setting in the Style tab.
// ---- Style tab: per-element overrides ----
const setOv = (node, k, v, co) =>
  change(() => {
    node.props ||= {};
    const ov = { ...(node.props.ov || {}) };
    if (v === '' || v == null) delete ov[k];
    else ov[k] = v;
    if (Object.keys(ov).length) node.props.ov = ov;
    else delete node.props.ov;
  }, co);
function ovHtml(node) {
  const keys = ovKeys(node.type).filter((k) => !OV_NEEDS_LOOK.has(k) || effective(node, 'look'));
  if (!keys.length) return '';
  if (!S.themeVals && !S.ovTried) {
    S.ovTried = true; // the swatches need the real colors, so fetch them once, then draw again
    loadThemeVals().then(() => S.tab === 'overrides' && renderPanel());
  }
  const p = node.props || {},
    on = !!p.ov_on,
    ov = p.ov || {};
  const x = (k) =>
    `<button type="button" class="ovx" data-ovreset="${k}" aria-label="Back to the site setting"${ov[k] ? '' : ' hidden'}>×</button>`;
  const rows = keys
    .map((k) => {
      const d = OV[k],
        v = ov[k] ?? '';
      if (d.type === 'select')
        return `<div class="ovrow"><span class="ovl">${h(d.label)}</span><select data-ovsel="${k}"><option value="">Site setting</option>${d.options.map(([l, o]) => `<option value="${h(o)}"${o === v ? ' selected' : ''}>${h(l)}</option>`).join('')}</select>${x(k)}</div>`;
      if (d.type === 'size')
        return `<div class="ovrow"><span class="ovl">${h(d.label)}</span><input class="ovin" data-ovsize="${k}" value="${h(v)}" placeholder="Site setting, or 18px, 1.2rem" aria-label="${h(d.label)}">${x(k)}</div>${v && OV_REPLACES[node.type]?.[k] ? `<p class="ovnote">Used instead of “${h(OV_REPLACES[node.type][k])}” in Settings.</p>` : ''}`;
      const link = isVarRef(v),
        css = link ? S.themeVals?.[v] || '' : v;
      return `<div class="ovrow"><span class="ovl">${h(d.label)}</span><button type="button" class="ovsw${v ? '' : ' auto'}" data-ovpick="${k}" aria-label="${h(d.label)}"><i style="background:${h(css)}"></i></button><span class="ovv">${v ? (link ? h(mainColors()[v] || 'Site color') : h(v)) : 'Site setting'}</span>${x(k)}</div>${v && OV_REPLACES[node.type]?.[k] ? `<p class="ovnote">Used instead of “${h(OV_REPLACES[node.type][k])}” in Settings.</p>` : ''}`;
    })
    .join('');
  const any = keys.some((k) => ov[k]);
  return `<div class="sec ovbox"><div class="sectitle">Overrides</div><div class="secbody"><label class="ovon"><input type="checkbox" data-ovon${on ? ' checked' : ''}> Override site style settings</label><p class="hint">${on ? 'What you set here replaces the same setting elsewhere, including this element’s Settings tab. Everything else follows the site’s Style tab on the left.' : 'Check the box to change a few settings on this element only. Your choices are kept if you uncheck it, but not used.'}</p>${on ? rows : ''}${any ? '<button type="button" class="btn small" data-ovclear>Clear overrides</button>' : ''}</div></div>`;
}
function styleLinksHtml(node) {
  const light = lightAround(node);
  const list = settingsFor(node, S, (S.styleDraft || S.settings).mode === 'dark' || light);
  if (!list.length) return '';
  const byGroup = new Map();
  for (const x of list) (byGroup.get(x.group) || byGroup.set(x.group, []).get(x.group)).push(x);
  return `<div class="sec stylelinks"><div class="sectitle">Set in the Style tab</div><div class="secbody"><p class="hint">These settings change how this element looks, site-wide. Click one to go to it.${light ? ' This element sits on a <b>light-text</b> background, so it uses the “inverse” (light) colors.' : ''}</p>${[...byGroup].map(([g, xs]) => `<div class="slgroup"><b>${h(g.replace(/ \(.*/, ''))}</b>${xs.map((x) => `<a href="#" data-gostyle="${h(x.name)}">${h(x.label)}</a>`).join('')}</div>`).join('')}</div></div>`;
}
// Is this element on a section that shows light text (so it uses the "inverse" colors)?
function lightAround(node) {
  return ancestors(node.id).some(
    (a) =>
      a.props?.text_color === 'light' ||
      (a.type === 'section' && a.props?.style === 'custom' && !a.props?.text_color && isDarkColor(a.props?.background_color)),
  );
}
function gotoStyleVar(name) {
  hideTip();
  if (S.left !== 'style') {
    S.left = 'style';
    renderTree();
  }
  const row = document.querySelector(`#tree .srow2[data-var="${CSS.escape(name)}"]`);
  if (!row) return;
  const g = row.closest('.sg');
  if (g) {
    document.querySelectorAll('#tree details.sg[open]').forEach((d) => {
      if (d !== g) d.open = false;
    });
    S.openGroups.clear();
    g.open = true;
    S.openGroups.add(g.dataset.g);
  }
  row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  row.classList.add('flash');
  setTimeout(() => row.classList.remove('flash'), 1800);
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-gostyle]');
  if (a) {
    e.preventDefault();
    gotoStyleVar(a.dataset.gostyle);
  }
});
function ancestors(id) {
  const out = [];
  const go = (list, trail) => {
    for (const n of list || []) {
      if (n.id === id) {
        out.push(...trail);
        return true;
      }
      if (go(n.children, [...trail, n])) return true;
    }
    return false;
  };
  go(root(), []);
  return out;
}
function isDarkColor(c) {
  const m = String(c || '').match(/^#([0-9a-f]{6})$/i);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 140;
}

function itemsHtml(node, d) {
  const kids = (node.children || []).filter((c) => !def(c.type).slot);
  const t = def(d.accepts[0]).title.toLowerCase();
  return `<div class="field"><div class="itemlist" data-parent="${node.id}">${kids.map((c, i) => `<div class="irow ${c.props?.hidden ? 'hid' : ''}" draggable="true" data-iid="${c.id}"><span class="grip" title="Drag to reorder">⠿</span><span class="il">${h(itemLabel(c, i))}</span><span class="ia"><button data-iact="hide" class="eye ${c.props?.hidden ? 'on' : ''}" title="Hide">◉</button><button data-iact="dup" title="Duplicate">⧉</button><button data-iact="del" title="Delete">✕</button></span></div>`).join('') || '<div class="hint">No items yet.</div>'}</div><button class="btn" id="addItem" style="margin-top:8px">+ Add ${h(t)}</button></div>`;
}
function contentHtml(node) {
  const kids = node.children || [];
  return `<div class="field"><div class="itemlist" data-parent="${node.id}">${kids.map((c) => `<div class="irow ${c.props?.hidden ? 'hid' : ''}" data-iid="${c.id}"><span class="grip">${icon(c.type)}</span><span class="il">${h(def(c.type).title)} <small>${h(snippet(c))}</small></span><span class="ia"><button data-iact="hide" class="eye ${c.props?.hidden ? 'on' : ''}">◉</button><button data-iact="del">✕</button></span></div>`).join('') || '<div class="hint">Empty. Add elements, or use the “+” in the tree.</div>'}</div><button class="btn" id="addContent" style="margin-top:8px">+ Add element</button></div>`;
}

function setProp(node, k, value, coalesce) {
  change(
    () => {
      node.props ||= {};
      node.props[k] = value;
    },
    coalesce || `${node.id}.${k}`,
  );
}

// Choose a picture for a field of an element, from the panel's Choose button or from an empty picture box in the preview
async function chooseImageFor(node, key) {
  const v = await pickMedia();
  if (!v) return;
  setProp(node, key, v);
  // a free image brings its title: offer it as the starting alt text, to be edited
  const title = S.credits?.[v.replace(/^media\//, '')]?.title;
  if (node.type === 'image' && key === 'src' && title && !node.props?.alt) setProp(node, 'alt', title);
  renderPanel();
  if (node.type === 'image' && key === 'src') fitSizeToPicture(node);
}

function setupPanel() {
  const el = $('#panel');
  bindTagEvents(el);
  let dragId = null;
  el.addEventListener('dragstart', (e) => {
    const r = e.target.closest('[data-iid]');
    if (r && r.draggable) {
      dragId = r.dataset.iid;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
    }
  });
  el.addEventListener('dragover', (e) => {
    const r = e.target.closest('[data-iid]');
    el.querySelectorAll('.idrop').forEach((x) => x.classList.remove('idrop', 'before', 'after'));
    if (
      !dragId ||
      !r ||
      r.dataset.iid === dragId ||
      r.parentElement !== el.querySelector(`.itemlist [data-iid="${dragId}"]`)?.parentElement
    )
      return;
    e.preventDefault();
    const b = r.getBoundingClientRect();
    r.classList.add('idrop', e.clientY < b.top + b.height / 2 ? 'before' : 'after');
  });
  el.addEventListener('drop', (e) => {
    const r = e.target.closest('[data-iid]');
    if (!dragId || !r || r.dataset.iid === dragId) return;
    e.preventDefault();
    const after = r.classList.contains('after');
    el.querySelectorAll('.idrop').forEach((x) => x.classList.remove('idrop', 'before', 'after'));
    const from = find(dragId);
    change(() => {
      from.list.splice(from.index, 1);
      const t = find(r.dataset.iid);
      t.list.splice(t.index + (after ? 1 : 0), 0, from.node);
    });
    dragId = null;
    renderPanel();
  });
  el.addEventListener('dragend', () => {
    dragId = null;
    el.querySelectorAll('.idrop').forEach((x) => x.classList.remove('idrop', 'before', 'after'));
  });
  const onField = (e) => {
    const t = e.target;
    if (t.dataset.multik) {
      const n = find(S.sel)?.node;
      if (n)
        setProp(
          n,
          t.dataset.multik,
          [...el.querySelectorAll(`input[data-multik="${t.dataset.multik}"]:checked`)].map((x) => x.dataset.opt),
        );
      return;
    }
    if (t.dataset.ptype !== undefined) {
      setPageType(S.slug, t.value).then(() => renderPanel());
      return;
    }
    if (t.dataset.parentpage !== undefined) {
      moveUnder(t.value);
      return;
    }
    if (t.dataset.page) {
      change(() => (S.doc[t.dataset.page] = t.value), `page.${t.dataset.page}`);
      if (t.dataset.page === 'title') refreshDocSelect();
      const sp = el.querySelector('#seoPrev');
      if (sp) sp.innerHTML = seoPreviewHtml();
      return;
    }
    if (t.dataset.pageChk) {
      change(() => (S.doc[t.dataset.pageChk] = t.checked));
      if (t.dataset.pageChk === 'draft') refreshDocSelect(); // the page list shows “(draft)”
      return;
    }
    if (t.dataset.ovsize) {
      const node = find(S.sel)?.node;
      if (node) {
        setOv(node, t.dataset.ovsize, t.value.trim(), `ov:${t.dataset.ovsize}`);
        t.parentElement.querySelector('.ovx')?.toggleAttribute('hidden', !t.value.trim());
      }
      return;
    }
    if (t.dataset.rng) {
      const box = el.querySelector(`input[data-k="${t.dataset.rng}"]`);
      box.value = `${t.value}px`;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const k = t.dataset.k;
    if (!k || !S.sel) return;
    const node = find(S.sel).node;
    const f = def(node.type).fields[k];
    let val = t.type === 'checkbox' ? t.checked : t.value;
    if (f?.type === 'number') val = val === '' ? '' : Number(val);
    setProp(node, k, val);
    if (k === 'name') el.querySelectorAll('input[data-k="name"]').forEach((x) => x !== t && (x.value = val));
    if (f?.type === 'color') {
      const sw = el.querySelector(`[data-cfpick="${k}"]`);
      if (sw) {
        sw.classList.toggle('auto', !val);
        sw.querySelector('i').style.background = val;
      }
    }
  };
  el.addEventListener('input', onField);
  el.addEventListener(
    'toggle',
    (e) => {
      const d = e.target.closest?.('[data-sec]');
      if (d) S.sec.set(d.dataset.sec, d.open);
    },
    true,
  );
  // Selects / checkboxes / images may change which fields are visible.
  el.addEventListener('change', (e) => {
    if (e.target.closest('.rte')) return; // the text editor's own menus and popovers never change which fields show
    if (e.target.dataset?.ovsize) return renderPanel(); // show or drop the "used instead of" note
    if (e.target.dataset?.ovon !== undefined || e.target.dataset?.ovsel) {
      const node = find(S.sel)?.node;
      if (!node) return;
      if (e.target.dataset.ovsel) setOv(node, e.target.dataset.ovsel, e.target.value);
      else
        change(() => {
          node.props ||= {};
          if (e.target.checked) node.props.ov_on = true;
          else delete node.props.ov_on;
        });
      return renderPanel();
    }
    const lr = e.target.dataset?.lookrole; // the color role a navigation Look is drawn in
    if (lr) {
      const node = find(S.sel)?.node;
      if (!node) return;
      change(() => {
        node.props ||= {};
        node.props[lr] = lookValue(parseLook(node.props[lr]).id, e.target.value);
      });
      return renderPanel();
    }
    if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || e.target.dataset.k === 'image' || e.target.dataset.k === 'src')
      renderPanel();
    else if (e.target.dataset.k && def(find(S.sel)?.node.type).fields[e.target.dataset.k]?.type === 'image') renderPanel();
  });
  el.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) {
      S.tab = tab.dataset.tab;
      return renderPanel();
    }
    const cfp = e.target.closest('[data-cfpick]');
    if (cfp) {
      const node = find(S.sel)?.node,
        k = cfp.dataset.cfpick;
      if (!node) return;
      const txt = el.querySelector(`input[data-k="${k}"]`);
      return openColorPicker({
        anchor: cfp,
        css: node.props?.[k] || '#000000',
        onChange: (value) => {
          setProp(node, k, value);
          if (txt) txt.value = value;
          cfp.classList.remove('auto');
          cfp.querySelector('i').style.background = value;
        },
        onReset: () => {
          setProp(node, k, '');
          renderPanel();
        },
      });
    }
    const ovp = e.target.closest('[data-ovpick]');
    const ovr = e.target.closest('[data-ovreset]');
    if (ovp || ovr || e.target.closest('[data-ovclear]')) {
      const node = find(S.sel)?.node;
      if (!node) return;
      if (ovr) {
        setOv(node, ovr.dataset.ovreset, '');
        return renderPanel();
      }
      if (!ovp) {
        change(() => delete node.props.ov);
        return renderPanel();
      }
      if (!S.themeVals) await loadThemeVals();
      const k = ovp.dataset.ovpick,
        mains = mainColors(),
        cur = node.props?.ov?.[k] || '';
      return openColorPicker({
        anchor: ovp,
        resetLabel: 'Use the site setting',
        css: (isVarRef(cur) ? S.themeVals?.[cur] : cur) || '#000000',
        linked: isVarRef(cur) ? cur : '',
        mains: Object.entries(mains)
          .filter(([v]) => !/link/.test(v))
          .map(([varName, name]) => ({ varName, name, css: S.themeVals?.[varName] || '#000000' })),
        onChange: (value, linkVar) => {
          setOv(node, k, linkVar || value, `ov:${k}`);
          ovp.classList.remove('auto');
          ovp.querySelector('i').style.background = linkVar ? S.themeVals?.[linkVar] || '' : value;
          ovp.nextElementSibling.textContent = linkVar ? mains[linkVar] || 'Site color' : value;
          ovp.parentElement.querySelector('.ovx')?.removeAttribute('hidden');
        },
        onReset: () => {
          setOv(node, k, '');
          renderPanel();
        },
      });
    }
    const mb = e.target.closest('[data-multi]');
    if (mb) return multiAction(mb.dataset.multi);
    const ptab = e.target.closest('[data-ptab]');
    if (ptab) {
      S.ptab = ptab.dataset.ptab;
      return renderPanel();
    }
    const info = e.target.closest('[data-info]');
    if (info) {
      const hn = info.closest('.field').querySelector('.hint');
      if (hn) hn.hidden = !hn.hidden;
      info.classList.toggle('on', !hn.hidden);
      return;
    }
    const seg = e.target.closest('[data-seg]');
    if (seg) {
      const k = seg.closest('[data-segk]').dataset.segk;
      setProp(find(S.sel).node, k, seg.dataset.seg);
      return renderPanel();
    }
    const spv = e.target.closest('[data-spv]');
    if (spv) {
      S.sharePv = spv.dataset.spv;
      $('#seoPrev').innerHTML = seoPreviewHtml();
      return;
    }
    const pvar = e.target.closest('[data-pvar]');
    if (pvar) {
      const inp = el.querySelector(`[data-page="${pvar.dataset.pvar}"]`);
      const name = await pickVariable();
      if (name == null || !inp) return;
      const a = inp.selectionStart ?? inp.value.length;
      const z = inp.selectionEnd ?? a;
      inp.value = inp.value.slice(0, a) + `{{${name}}}` + inp.value.slice(z);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus();
      return;
    }
    const ppick = e.target.closest('[data-ppick]');
    if (ppick) {
      const v = await pickMedia();
      if (v) {
        change(() => (S.doc[ppick.dataset.ppick] = v), `page.${ppick.dataset.ppick}`);
        renderPanel();
      }
      return;
    }
    if (e.target.id === 'addItem' || e.target.id === 'addContent') return addInto(S.sel);
    const toParent = e.target.closest('#toParent');
    if (toParent) return select(toParent.dataset.up || null);
    const rs = e.target.closest('[data-reset]');
    if (rs) {
      const n = find(S.sel)?.node;
      if (!n) return;
      const k = rs.dataset.reset;
      change(() => {
        if (n.props) delete n.props[k];
      }, `${n.id}.${k}`);
      return renderPanel();
    }
    if (e.target.closest('[data-hide]')) return toggleHide(S.sel);
    const ib = e.target.closest('[data-iact]');
    const ir = e.target.closest('[data-iid]');
    if (ir) {
      const info = find(ir.dataset.iid);
      if (ib) {
        const a = ib.dataset.iact;
        if (a === 'hide') {
          toggleHide(info.node.id);
          return;
        }
        if (a === 'dup') {
          const c = cloneNode(info.node);
          change(() => info.list.splice(info.index + 1, 0, c));
          return renderPanel();
        }
        if (a === 'del') {
          change(() => info.list.splice(info.index, 1));
          return renderPanel();
        }
      }
      return select(info.node.id);
    }
    if (e.target.closest('[data-action="table"]')) return editTable(S.sel);
    if (e.target.closest('[data-action="hsedit"]')) {
      setHotspotEdit(S.hsEdit === S.sel ? null : S.sel);
      return renderPanel();
    }
    if (e.target.closest('[data-action="block"]')) {
      const id = find(S.sel)?.node.props?.block;
      return id ? openBlock(id) : toast('Choose a block first.', true);
    }
    if (e.target.closest('[data-newblock]')) return newBlockFlow(e.target.closest('[data-newblock]').dataset.newblock);
    if (e.target.id === 'blkRename') return renameBlock();
    if (e.target.id === 'blkDelete') return deleteBlockFlow();
    if (e.target.id === 'changeLayout') return changeLayout(S.sel);
    if (e.target.id === 'presetBtn') return savePreset(find(S.sel).node);
    if (e.target.closest('[data-chooselook]')) {
      const node = find(S.sel)?.node;
      if (node) openLookPicker(node, e.target.closest('[data-chooselook]').dataset.chooselook);
      return;
    }
    if (e.target.closest('[data-clearsize]')) {
      const node = find(S.sel).node;
      change(() => {
        delete node.props.width;
        delete node.props.height;
      }, `${node.id}.size`);
      renderPanel();
      toast('Width and Height cleared. The picture keeps its own proportions.');
      return;
    }
    if (e.target.closest('[data-matchpic]')) {
      const node = find(S.sel).node;
      const sz = await pictureSize(node.props?.src);
      if (!sz) return toast("Can't read this picture's size (SVG and other formats). Use Clear size instead.", true);
      const width = Number(node.props.width) || Math.min(sz.w, 2000);
      change(() => {
        node.props.width = width;
        node.props.height = Math.round((width * sz.h) / sz.w);
      }, `${node.id}.size`);
      renderPanel();
      toast(`Now ${width} × ${node.props.height}, the picture's own proportions.`);
      return;
    }
    if (e.target.closest('[data-imgcrop]') || e.target.closest('[data-imgcrop-clear]')) {
      const node = find(S.sel).node,
        p = node.props || {};
      let v;
      if (e.target.closest('[data-imgcrop-clear]')) v = '';
      else v = await cropImage(p.src, p.crop || '', p.width && p.height ? Number(p.width) / Number(p.height) : 0);
      if (v == null) return;
      change(() => {
        node.props.crop = v;
        if (!v) delete node.props.crop;
      }, `${node.id}.crop`);
      renderPanel();
      return;
    }
    const ic = e.target.closest('[data-iconclear]');
    if (ic) {
      setProp(find(S.sel).node, ic.dataset.iconclear, '');
      renderPanel();
      return;
    }
    const ip = e.target.closest('[data-iconpick]');
    if (ip) {
      const v = await pickIcon(effective(find(S.sel).node, ip.dataset.iconpick));
      if (v != null) {
        setProp(find(S.sel).node, ip.dataset.iconpick, v);
        renderPanel();
      }
      return;
    }
    const pick = e.target.closest('[data-pick]');
    if (pick) return chooseImageFor(find(S.sel).node, pick.dataset.pick);
    const vb = e.target.closest('[data-var]');
    if (vb) {
      const inp = el.querySelector(`[data-k="${vb.dataset.var}"]`);
      const name = await pickVariable();
      if (name == null) return;
      if (inp.closest('.rte')?._insert?.(`{{${name}}}`)) return;
      const s = inp.selectionStart ?? inp.value.length;
      const e2 = inp.selectionEnd ?? s;
      inp.value = inp.value.slice(0, s) + `{{${name}}}` + inp.value.slice(e2);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus();
    }
  });
}

// modals & pickers
let modalGuard = null; // asks before a dialog with changes is closed by the ✕, Escape or a click outside
function modal(title, bodyHtml, { wide = false, buttons = [['Close', 'close']] } = {}) {
  const old = $('#modal');
  const m = old.cloneNode(false);
  old.replaceWith(m);
  modalGuard = null;
  m.hidden = false;
  m.innerHTML = `<div class="dlg ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${h(title)}"><header><span class="grow">${h(title)}</span><button class="btn small" data-close aria-label="Close">✕</button></header><div class="body">${bodyHtml}</div>${buttons.length ? `<footer>${buttons.map(([l, a, cls]) => `<button class="btn ${cls || ''}" data-a="${a}">${h(l)}</button>`).join('')}</footer>` : ''}</div>`;
  m.onclick = (e) => {
    if (e.target === m || e.target.closest('[data-close], [data-a="close"]')) closeModal();
  };
  return m;
}
const closeModal = () => {
  const m = $('#modal');
  modalGuard = null;
  m.hidden = true;
  m.innerHTML = '';
  m.onclick = null;
};

function variablesList() {
  const builtins = ['year', 'site.title', 'page.title', ...(def(find(S.sel)?.node.type).fields?.tags ? ['tags'] : [])];
  return [...Object.keys(S.settings.variables || {}), ...builtins];
}
function pickVariable() {
  const vars = variablesList();
  const m = modal(
    'Insert token',
    `<div class="picker">${vars.map((v) => `<button data-v="${h(v)}">{{${h(v)}}}<small>${h(String((S.settings.variables || {})[v] ?? (v === 'year' ? new Date().getFullYear() : '')).slice(0, 36))}</small></button>`).join('')}</div><p class="hint">Tokens are defined in Site settings → Tokens.</p>`,
    { buttons: [] },
  );
  return new Promise((res) => {
    m.onclick = (e) => {
      const b = e.target.closest('[data-v]');
      if (b) {
        closeModal();
        res(b.dataset.v);
      } else if (e.target === m || e.target.closest('[data-close]')) {
        closeModal();
        res(null);
      }
    };
  });
}

function ownMediaGrid() {
  const isImg = (f) => /\.(png|jpe?g|gif|webp|avif|svg|ico)$/i.test(f);
  return `<div class="dropzone" id="dz">Drop files here or <label style="color:var(--accent);cursor:pointer;text-decoration:underline">browse<input type="file" id="upl" multiple hidden></label><br><small>Files are stored in <code>site/media/</code> and copied to the built site.</small></div>
  <div class="media-grid">${S.media.map((f) => `<div class="m" data-path="${h(f.path)}">${isImg(f.name) ? `<img src="/${h(f.path)}" alt="" loading="lazy">` : `<div class="ph">${h(f.name.split('.').pop())}</div>`}<div class="nm" title="${h(f.name)}">${h(f.name)}</div><button class="x" data-del="${h(f.name)}" title="Delete">✕</button></div>`).join('') || '<div class="empty">No media yet.</div>'}</div>`;
}
const FREE = { q: '', page: 1, results: null, pages: 0, total: 0, lic: 'credit', shape: '', size: '', svg: false, busy: false, error: '' };
function mediaGrid() {
  if (S.settings?.freeImages === false && S.mtab === 'free') S.mtab = 'mine';
  const free = S.settings?.freeImages !== false;
  const tabs = free
    ? `<div class="stabs inline"><button type="button" data-mtab="mine" class="${S.mtab !== 'free' ? 'on' : ''}">Your media</button><button type="button" data-mtab="free" class="${S.mtab === 'free' ? 'on' : ''}">Free images</button></div>`
    : '';
  return `${tabs}${S.mtab === 'free' && free ? freeImagesHtml() : ownMediaGrid()}`;
}
const LICENSE_NAME = { cc0: 'CC0', pdm: 'Public domain', by: 'CC BY', 'by-sa': 'CC BY-SA' };
function freeImagesHtml() {
  const f = FREE;
  const card = (r) => `<div class="m fi" data-fid="${h(r.id)}" title="${h(r.title)}">
      <img alt="" data-thumb="${h(r.id)}" loading="lazy"><div class="cap"><b>${h(r.title)}</b><span>${h(r.creator || 'Unknown')} · ${h(LICENSE_NAME[r.license] || r.license)}</span>${r.license === 'cc0' || r.license === 'pdm' ? '' : '<em class="needs">credit needed</em>'}</div></div>`;
  return `<div class="freeimgs">
    <form class="fi-bar" data-fisearch>
      <input name="q" value="${h(f.q)}" placeholder="Search free photos, art and drawings…" aria-label="Search free images" autocomplete="off">
      <button class="btn primary" type="submit">Search</button>
    </form>
    <div class="fi-filters">
      <select data-fif="shape" aria-label="Shape"><option value="">Any shape</option><option value="wide" ${f.shape === 'wide' ? 'selected' : ''}>Wide</option><option value="tall" ${f.shape === 'tall' ? 'selected' : ''}>Tall</option><option value="square" ${f.shape === 'square' ? 'selected' : ''}>Square</option></select>
      <select data-fif="size" aria-label="Size"><option value="">Any size</option><option value="large" ${f.size === 'large' ? 'selected' : ''}>Large only</option></select>
      <label><input type="checkbox" data-fif="svg" ${f.svg ? 'checked' : ''}> Drawings (SVG)</label>
      <select data-fif="lic" aria-label="License"><option value="free" ${f.lic === 'free' ? 'selected' : ''}>No credit needed</option><option value="credit" ${f.lic === 'credit' ? 'selected' : ''}>Credit allowed (CC BY)</option><option value="sharealike" ${f.lic === 'sharealike' ? 'selected' : ''}>Also CC BY-SA</option></select>
    </div>
    <p class="hint">Only images that are free to use, including on commercial sites. CC0 and public domain need no credit; CC BY needs the creator credited, and Kumi adds the credit to the page for you. Searches go to openverse.org. You are responsible for checking the license on the image's own page.</p>
    ${f.error ? `<p class="fi-err">${h(f.error)}</p>` : ''}
    ${f.busy ? '<p class="hint">Searching…</p>' : f.results ? (f.results.length ? `<div class="media-grid">${f.results.map(card).join('')}</div><div class="fi-pager"><button type="button" class="btn small" data-fipage="-1" ${f.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${f.page} of ${Math.max(1, f.pages)} · ${f.total.toLocaleString()} found</span><button type="button" class="btn small" data-fipage="1" ${f.page >= f.pages ? 'disabled' : ''}>Next</button></div>` : '<p class="hint">Nothing found. Try other words.</p>') : ''}
  </div>`;
}
async function freeSearch(root_, refresh, page = 1) {
  FREE.page = page;
  FREE.busy = true;
  FREE.error = '';
  refresh();
  try {
    const q = new URLSearchParams({
      q: FREE.q,
      page: String(page),
      lic: FREE.lic,
      shape: FREE.shape,
      size: FREE.size,
      svg: FREE.svg ? '1' : '0',
    });
    const d = await api(`/api/openverse/search?${q}`);
    FREE.results = d.results;
    FREE.pages = d.pages;
    FREE.total = d.total;
  } catch (e) {
    FREE.error = e.message;
    FREE.results = null;
  }
  FREE.busy = false;
  refresh();
}
// Thumbnails come through Kumi's own server (the editor page can only load images from itself), one at a time.
async function loadThumbs(root_) {
  for (const img of root_.querySelectorAll('img[data-thumb]')) {
    try {
      const r = await fetch(`/api/openverse/thumb?id=${encodeURIComponent(img.dataset.thumb)}`, {
        headers: { 'X-Kumi-Token': TOKEN, ...(S.siteId ? { 'X-Kumi-Site': S.siteId } : {}) },
      });
      if (r.ok && img.isConnected) img.src = URL.createObjectURL(await r.blob());
    } catch {
      /* the card still shows its title */
    }
  }
}
async function upload(files) {
  for (const f of files) {
    // Same name as a file already there: it will be replaced everywhere it is used.
    const clean = f.name.replace(/[^\w.\- ]+/g, '_');
    const old = S.media.find((x) => x.name.toLowerCase() === clean.toLowerCase());
    if (
      old &&
      !confirm(`“${old.name}” is already in your media. Replace it with this file?\n\nEvery place that uses it will show the new image.`)
    )
      continue;
    const r = await fetch(`/api/media?name=${encodeURIComponent(f.name)}`, {
      method: 'POST',
      body: f,
      headers: { 'X-Kumi-Token': TOKEN, ...(S.siteId ? { 'X-Kumi-Site': S.siteId } : {}) },
    });
    const d = await r.json();
    if (!r.ok) toast(d.error || 'Upload failed', true);
    else S.media = d.media;
  }
}
function wireMedia(root_, onPick) {
  const refresh = () => {
    root_.querySelector('.mg-wrap').innerHTML = mediaGrid(!!onPick);
    wire();
  };
  const wire = () => {
    root_.querySelectorAll('[data-mtab]').forEach((b) => {
      b.onclick = () => {
        S.mtab = b.dataset.mtab;
        refresh();
      };
    });
    if (S.mtab === 'free' && S.settings?.freeImages !== false) {
      const form = root_.querySelector('[data-fisearch]');
      form.onsubmit = (e) => {
        e.preventDefault();
        FREE.q = form.q.value.trim();
        if (FREE.q) freeSearch(root_, refresh, 1);
      };
      root_.querySelectorAll('[data-fif]').forEach((el) => {
        el.onchange = () => {
          FREE[el.dataset.fif] = el.type === 'checkbox' ? el.checked : el.value;
          if (FREE.q) freeSearch(root_, refresh, 1);
        };
      });
      root_.querySelectorAll('[data-fipage]').forEach((b) => {
        b.onclick = () => freeSearch(root_, refresh, FREE.page + +b.dataset.fipage);
      });
      root_.querySelectorAll('.fi').forEach((card) => {
        card.onclick = async () => {
          if (card.classList.contains('busy')) return;
          card.classList.add('busy');
          try {
            const d = await api('/api/openverse/import', { method: 'POST', body: JSON.stringify({ id: card.dataset.fid }) });
            S.media = d.media;
            (S.credits ||= {})[d.name] = d.credit;
            toast(
              d.credit.license === 'cc0' || d.credit.license === 'pdm'
                ? 'Added to your media'
                : 'Added to your media. Kumi will show the credit with it.',
            );
            if (onPick) onPick(d.path);
            else {
              S.mtab = 'mine';
              refresh();
            }
          } catch (e) {
            card.classList.remove('busy');
            toast(e.message, true);
          }
        };
      });
      loadThumbs(root_);
      return;
    }
    const dz = root_.querySelector('#dz');
    root_.querySelector('#upl').onchange = async (e) => {
      await upload(e.target.files);
      refresh();
    };
    dz.ondragover = (e) => {
      e.preventDefault();
      dz.classList.add('over');
    };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = async (e) => {
      e.preventDefault();
      dz.classList.remove('over');
      await upload(e.dataTransfer.files);
      refresh();
    };
    root_.querySelectorAll('.m').forEach((m) => {
      m.onclick = async (e) => {
        const del = e.target.closest('[data-del]');
        if (del) {
          let used = [];
          try {
            used = (await api(`/api/media-usage/${encodeURIComponent(del.dataset.del)}`)).used || [];
          } catch {
            /* just ask without the list */
          }
          const where = used.length
            ? `\n\nIt is still used here:\n• ${used.slice(0, 8).join('\n• ')}${used.length > 8 ? `\n• and ${used.length - 8} more` : ''}\n\nThose places will show a broken image.`
            : '\n\nIt is not used anywhere that Kumi can see.';
          if (!confirm(`Delete ${del.dataset.del}?${where}`)) return;
          S.media = (await api(`/api/media/${encodeURIComponent(del.dataset.del)}`, { method: 'DELETE' })).media;
          return refresh();
        }
        if (onPick) onPick(m.dataset.path);
        else navigator.clipboard?.writeText(m.dataset.path).then(() => toast(`Copied ${m.dataset.path}`));
      };
    });
  };
  wire();
}
// Icon picker: every UIkit icon in a searchable grid
let ICONS = null;
const iconSvg = (name) => {
  const i = ICONS?.find((x) => x.n === name);
  return i ? i.svg : '';
};
async function loadIcons() {
  if (ICONS) return ICONS;
  try {
    ICONS = (await api('/api/icons')).icons || [];
  } catch {
    ICONS = [];
  }
  return ICONS;
}
function pickIcon(current) {
  return new Promise((res) => {
    const m = document.createElement('div');
    m.id = 'modal2';
    m.innerHTML = `<div class="dlg wide ipick" role="dialog" aria-modal="true" aria-label="Choose an icon"><header><span class="grow">Choose an icon</span><button class="btn small" data-close aria-label="Close">✕</button></header><div class="body"><div class="ipick-bar"><input type="search" placeholder="Search ${ICONS?.length || ''} icons" aria-label="Search icons" autocomplete="off" spellcheck="false"><button class="btn small" type="button" data-none>No icon</button><span class="ipick-name" aria-live="polite"></span></div><div class="ipick-grid"></div></div></div>`;
    document.body.appendChild(m);
    const grid = m.querySelector('.ipick-grid'),
      input = m.querySelector('input'),
      nameEl = m.querySelector('.ipick-name');
    const done = (v) => {
      m.remove();
      res(v);
    };
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const list = (ICONS || []).filter((i) => !q || i.n.includes(q));
      grid.innerHTML =
        list
          .map(
            (i) =>
              `<button type="button" class="${i.n === current ? 'on' : ''}" data-name="${h(i.n)}" title="${h(i.n)}" aria-label="${h(i.n)}">${i.svg}</button>`,
          )
          .join('') || '<p class="hint">No icon with that name.</p>';
    };
    loadIcons().then(() => {
      input.placeholder = `Search ${ICONS.length} icons`;
      draw();
    });
    input.addEventListener('input', draw);
    grid.addEventListener('mouseover', (e) => {
      const b = e.target.closest('[data-name]');
      nameEl.textContent = b ? b.dataset.name : '';
    });
    grid.addEventListener('focusin', (e) => {
      const b = e.target.closest('[data-name]');
      nameEl.textContent = b ? b.dataset.name : '';
    });
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-name]');
      if (b) return done(b.dataset.name);
      if (e.target.closest('[data-none]')) return done('');
      if (e.target === m || e.target.closest('[data-close]')) done(null);
    });
    m.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done(null);
      }
    });
    input.focus();
  });
}
function pickMedia() {
  const m = modal('Choose media', `<div class="mg-wrap">${mediaGrid(true)}</div>`, { wide: true, buttons: [] });
  return new Promise((res) => {
    wireMedia(m, (p) => {
      closeModal();
      res(p);
    });
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('[data-close]')) res(null);
    });
  });
}

// The same media chooser, opened on a layer of its own so it can sit on top of another window (the site settings).
function pickMediaOver() {
  const m = document.createElement('div');
  m.id = 'modal2';
  m.innerHTML = `<div class="dlg wide" role="dialog" aria-modal="true" aria-label="Choose media"><header><span class="grow">Choose media</span><button class="btn small" data-close aria-label="Close">✕</button></header><div class="body"><div class="mg-wrap">${mediaGrid(true)}</div></div></div>`;
  document.body.appendChild(m);
  return new Promise((res) => {
    const done = (v) => {
      m.remove();
      res(v);
    };
    wireMedia(m, (p) => done(p));
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('[data-close]')) done(null);
    });
  });
}

// site settings (variables, theme, menus, media)
const WEIGHTS = {
  thin: 100,
  hairline: 100,
  extralight: 200,
  ultralight: 200,
  light: 300,
  regular: 400,
  normal: 400,
  book: 400,
  medium: 500,
  semibold: 600,
  demibold: 600,
  bold: 700,
  extrabold: 800,
  ultrabold: 800,
  heavy: 800,
  black: 900,
};
function guessFont(file) {
  const base = file.replace(/\.[^.]+$/, '');
  let weight = 400,
    style = 'normal';
  const parts = base.split(/[-_ ]+|(?<=[a-z])(?=[A-Z])/).filter(Boolean);
  const fam = [];
  for (const part of parts) {
    const low = part.toLowerCase();
    if (/^\d{3}$/.test(low) && +low % 100 === 0) weight = +low;
    else if (low === 'italic' || low === 'oblique') style = 'italic';
    else if (WEIGHTS[low]) weight = WEIGHTS[low];
    else if (/^(latin|ext|variable|vf)$/.test(low)) continue;
    else fam.push(part[0].toUpperCase() + part.slice(1));
  }
  return { file, family: fam.join(' ') || base, weight, style, preload: false };
}

function openSettings(tab = 'site') {
  if (S.styleDraft) {
    S.left = 'style';
    renderTree();
    return toast('Save or revert your Style changes first (left sidebar).', true, 5000);
  }
  const work = { settings: JSON.parse(JSON.stringify(S.settings)) };
  const ws = work.settings;
  ws.snippets ||= [];
  if (ws.headCode?.trim()) {
    ws.snippets.push({ id: uid(), name: 'Extra head code', enabled: true, location: 'head', code: ws.headCode });
    ws.headCode = '';
  }
  if (ws.footCode?.trim()) {
    ws.snippets.push({ id: uid(), name: 'Extra end-of-body code', enabled: true, location: 'body', code: ws.footCode });
    ws.footCode = '';
  }
  ws.fonts = (ws.fonts || []).filter((f) => S.fontFiles.includes(f.file));
  for (const f of S.fontFiles) if (!ws.fonts.some((x) => x.file === f)) ws.fonts.push(guessFont(f));
  tab = sectionId(tab);
  const m = modal('Site settings', '', {
    wide: true,
    buttons: [
      ['Cancel', 'cancel'],
      ['Save settings', 'save', 'primary'],
    ],
  });
  const body = m.querySelector('.body');
  m.querySelector('.dlg').classList.add('sdlg');
  const wrap = Object.assign(document.createElement('div'), { className: 'sset' });
  wrap.append(Object.assign(document.createElement('nav'), { className: 'snav', innerHTML: navHtml(tab) }));
  m.querySelector('.dlg').insertBefore(wrap, body);
  wrap.append(body);

  // Publishing details are kept in Kumi's site list, not in the site's files, so they are loaded and saved on their own.
  const pub = { site: null, publish: null, password: '', output: '', shown: false };
  let dataBox = null;
  const collectPub = () => {
    if (!pub.shown || !body.querySelector('[name="pmethod"]')) return;
    const r = readPublish(body);
    pub.publish = r.publish;
    pub.password = r.password || pub.password;
    pub.output = body.querySelector('[name="poutput"]')?.value.trim() || '';
  };
  const drawPublishing = async () => {
    body.innerHTML = '<p class="hint">Loading…</p>';
    if (!pub.site) {
      try {
        const d = await api('/api/sites');
        pub.site = d.sites.find((x) => x.id === d.active) || null;
        pub.publish = pub.site?.publish || { method: 'none' };
        pub.output = pub.site?.output || '';
      } catch (e) {
        body.innerHTML = `<p class="err">${h(e.message)}</p>`;
        return;
      }
    }
    if (tab !== 'publishing') return; // the user already moved on
    if (!pub.site) {
      body.innerHTML = '<p class="hint">Open a site from the sites menu first.</p>';
      return;
    }
    body.innerHTML = `<div class="sin"><h3 class="sh">Publishing</h3><p class="slead">How this site gets from your computer to the web. Passwords stay in the system keychain, never in the site's files.</p>
      ${scard({
        ic: 'folder',
        title: 'Folders',
        desc: 'Where Kumi reads and writes on this computer.',
        body: `<div class="field"><label class="lbl">Source folder</label><div class="pathshow">${h(pub.site.source)}</div><div class="hint">Where Kumi keeps this site's pages, media and settings. To move a site, remove it from Manage sites and add the new folder.</div></div>
        <div class="field" style="margin:0"><label class="lbl">Output folder</label><span class="row2"><input name="poutput" value="${h(pub.output)}" placeholder="Leave empty to use “dist” inside the source folder"><button class="btn small" type="button" data-pickout>Choose…</button></span><div class="hint">Where the finished site is built. Changing it doesn't move files that were already built.</div></div>`,
      })}
      ${publishFieldsHtml(pub.publish, h)}</div>`;
    pub.shown = true;
    syncPublishFields(body);
    showPasswordState(body, api, pub.site.id);
    showSavedConnection(body, pub.site);
  };

  const draw = () => {
    collectPub();
    pub.shown = false;
    m.querySelectorAll('[data-st]').forEach((b) => b.classList.toggle('on', b.dataset.st === tab));
    const s = work.settings;
    const foot = m.querySelector('footer');
    if (foot) foot.style.display = tab === 'data' ? 'none' : '';
    if (tab === 'data') {
      // made once, so unsaved rows stay while you look at another tab
      if (!dataBox) {
        dataBox = document.createElement('div');
        mountDataEditor(dataBox, { api, put, toast, h, S });
      }
      body.innerHTML = '';
      body.appendChild(dataBox);
      return;
    }
    if (tab === 'publishing') {
      drawPublishing();
      return;
    }
    body.innerHTML = renderSection(tab, {
      s,
      S,
      h,
      openSn,
      openFonts: new Set([...body.querySelectorAll('.sffam[open]')].map((d) => d.dataset.fam)),
      mediaHtml: tab === 'media' ? `<div class="mg-wrap">${mediaGrid(false)}</div>` : '',
    });
    if (tab === 'media') wireMedia(body, null);
    if (tab === 'fonts') wireFonts();
    if (tab === 'tokens') loadTokenInfo();
    if (tab === 'search') wireShareCard(body, work.settings, api);
    if (tab === 'stats') showKeyState(body.querySelector('.sin')).catch(() => {});
    if (tab === 'google') wireSearchConsole(body.querySelector('.sin'), work.settings, api, h, S);
    const ext = EXT.sections.find((x) => x.id === tab);
    if (ext?.bind) ext.bind(body.querySelector('.sin'), { s, S, h, redraw: draw });
    syncDeps();
    body.scrollTop = 0;
  };
  // Options that only matter when another switch is on are greyed out while it is off
  const syncDeps = () =>
    body.querySelectorAll('[data-dep]').forEach((el) => {
      const on = body.querySelector(`[data-sc="${el.dataset.dep}"]`)?.checked !== false;
      el.classList.toggle('off', !on);
      el.querySelectorAll('input,select,button,textarea').forEach((x) => {
        if (x.dataset.sc !== el.dataset.dep) x.disabled = !on;
      });
    });
  // Tokens: how often each is used and which ones point at nothing, read from the saved files
  const openSn = new Set(); // snippets open for editing in the Code section (not saved)
  let tkData = null;
  const tkInfoFor = (name) => {
    const all = tkData ? [...tkData.builtin, ...tkData.user, ...tkData.sources, ...tkData.unknown] : [];
    return all.find((t) => t.name === name);
  };
  const paintTokenUse = () =>
    body.querySelectorAll('[data-use]').forEach((el) => {
      const u = tkInfoFor(el.dataset.use);
      el.textContent = u ? useText(u) : '';
      el.title = useTitle(u);
    });
  // Tokens used on pages but not defined, leaving out the ones just added in this window
  const paintUnknown = () => {
    const el = body.querySelector('#tkUnknown');
    if (!el || !tkData) return;
    const defined = new Set(Object.keys(work.settings.variables || {}));
    el.innerHTML = unknownTokensHtml({ ...tkData, unknown: tkData.unknown.filter((u) => !defined.has(u.name)) }, h);
  };
  const loadTokenInfo = async () => {
    try {
      tkData = await api('/api/tokens');
    } catch {
      return;
    }
    if (tab !== 'tokens') return;
    const info = body.querySelector('#tkInfo');
    if (!info) return;
    info.innerHTML = tokenInfoHtml(tkData, h);
    paintTokenUse();
    paintUnknown();
  };
  // Problems with the names typed in the list: odd characters, repeats, replacing a built-in
  const checkTokenNames = () => {
    const rows = [...body.querySelectorAll('.tkv')];
    const seen = new Set();
    const builtin = new Set([...(tkData?.builtin || []), ...(tkData?.sources || [])].map((t) => t.name));
    let msg = '';
    for (const r of rows) {
      const inp = r.querySelector('input');
      const k = inp.value.trim();
      let bad = '';
      if (k && !/^[\w.-]+$/.test(k)) bad = `“${k}” has characters a token can't use. Use letters, numbers, dots and dashes.`;
      else if (k && seen.has(k)) bad = `“${k}” is listed twice. Only the last one is kept.`;
      else if (k && builtin.has(k)) bad = `“${k}” replaces the built-in token of the same name.`;
      seen.add(k);
      inp.classList.toggle('bad', !!bad);
      if (bad && !msg) msg = bad;
    }
    const el = body.querySelector('#tkMsg');
    if (el) el.textContent = msg;
  };
  // Google Fonts picker: search the list, choose weights, then load from Google or keep a copy on the site
  let gfs = { q: '', cat: '', pick: null, weights: [], italic: false, all: false, busy: false };
  const wireGoogle = async () => {
    const root = body.querySelector('#gfp');
    if (!root) return;
    const res = root.querySelector('#gfres'),
      sel = root.querySelector('#gfsel'),
      msg = root.querySelector('#gfmsg');
    root.querySelector('#gfq').value = gfs.q;
    root.querySelector('#gfc').value = gfs.cat;
    if (!S.gfList) {
      res.innerHTML = '<div class="hint" style="padding:8px">Loading the Google Fonts list…</div>';
      try {
        S.gfList = (await api('/api/googlefonts')).fonts;
      } catch (e) {
        res.innerHTML = `<div class="hint" style="padding:8px">${h(e.message)}</div>`;
        return;
      }
    }
    if (!root.isConnected) return;
    const pick = () => S.gfList.find((f) => f.family === gfs.pick);
    const paintList = () => {
      const q = gfs.q.trim().toLowerCase();
      const all = S.gfList.filter((f) => (!gfs.cat || f.c === gfs.cat) && (!q || f.family.toLowerCase().includes(q)));
      res.innerHTML =
        all
          .slice(0, 30)
          .map(
            (f) =>
              `<button type="button" class="gfrow ${f.family === gfs.pick ? 'on' : ''}" data-gf="${h(f.family)}"><b>${h(f.family)}</b><span>${h(f.c)} · ${f.v ? `${f.v[0]}–${f.v[1]}` : `${f.w.length} weight${f.w.length === 1 ? '' : 's'}`}${f.it ? ' · italic' : ''}</span></button>`,
          )
          .join('') || '<div class="hint" style="padding:8px">No font matches that. Try fewer letters.</div>';
      if (all.length > 30)
        res.insertAdjacentHTML(
          'beforeend',
          `<div class="hint" style="padding:6px 10px">Showing the 30 most popular of ${all.length}. Type to narrow the list.</div>`,
        );
    };
    const paintSel = () => {
      const f = pick();
      sel.hidden = !f;
      if (!f) return;
      sel.innerHTML = `<h4>${h(f.family)}</h4>
        <div class="hint">Weights</div><div class="gfopts">${f.w.map((w) => `<label><input type="checkbox" data-gfw="${w}" ${gfs.weights.includes(w) ? 'checked' : ''}> ${w}</label>`).join('')}</div>
        ${f.it ? `<div class="gfopts"><label><input type="checkbox" id="gfit" ${gfs.italic ? 'checked' : ''}> Include italic</label></div>` : ''}
        <div class="hint">Languages (for a downloaded copy)</div>
        <div class="gfopts"><label><input type="radio" name="gflang" value="" ${gfs.all ? '' : 'checked'}> Latin and Latin Extended (English and most of Europe)</label><label><input type="radio" name="gflang" value="all" ${gfs.all ? 'checked' : ''}> All languages</label></div>
        <div class="gfgo"><button class="btn primary small" type="button" data-gfuse>Use from Google</button><button class="btn small" type="button" data-gflocal>Download and install locally</button></div>
        <div class="hint"><b>Use from Google</b> loads the font from Google’s servers, so each visitor’s address is shared with Google. <b>Download and install locally</b> saves the font files and the font’s license into your site’s fonts folder, and nothing is requested from Google when people visit.</div>`;
    };
    paintList();
    paintSel();
    root.querySelector('#gfq').oninput = (e) => {
      gfs.q = e.target.value;
      paintList();
    };
    root.querySelector('#gfq').onkeydown = (e) => {
      if (e.key === 'Enter') e.preventDefault();
    };
    root.querySelector('#gfc').onchange = (e) => {
      gfs.cat = e.target.value;
      paintList();
    };
    const choice = () => ({ family: gfs.pick, weights: gfs.weights.length ? gfs.weights : ['400'], italic: gfs.italic, all: gfs.all });
    root.onchange = (e) => {
      if (e.target.dataset.gfw) {
        gfs.weights = [...root.querySelectorAll('[data-gfw]:checked')].map((x) => x.dataset.gfw);
      } else if (e.target.id === 'gfit') gfs.italic = e.target.checked;
      else if (e.target.name === 'gflang') gfs.all = e.target.value === 'all';
    };
    root.onclick = async (e) => {
      const row = e.target.closest('[data-gf]');
      if (row) {
        gfs.pick = row.dataset.gf;
        const f = pick();
        gfs.weights = ['400', '700'].filter((w) => f.w.includes(w));
        if (!gfs.weights.length) gfs.weights = [f.w[0]];
        gfs.italic = false;
        msg.textContent = '';
        paintList();
        return paintSel();
      }
      const use = e.target.closest('[data-gfuse]'),
        local = e.target.closest('[data-gflocal]');
      if (!use && !local) return;
      const btns = root.querySelectorAll('[data-gfuse],[data-gflocal]');
      btns.forEach((b) => (b.disabled = true));
      msg.textContent = local ? 'Downloading the font files…' : 'Reading the font from Google…';
      try {
        const c = choice();
        if (use) {
          const d = await api('/api/googlefont/link', { method: 'POST', body: JSON.stringify(c) });
          const list = (work.settings.fontServices ||= []);
          for (const x of d.services) {
            const at = list.findIndex((y) => y.url === x.url);
            if (at >= 0) list[at] = x;
            else list.push(x);
          }
          gfs.pick = null;
          draw();
          toast(`${c.family} will load from Google. It is in the Style tab now.`);
        } else {
          const d = await api('/api/googlefont/local', { method: 'POST', body: JSON.stringify(c) });
          addLocalFonts(d);
          gfs.pick = null;
          draw();
          toast(
            `${c.family} is saved in your site’s fonts folder${d.license ? ` with its ${d.license.name}` : ''}.${d.warnings.length ? ' ' + d.warnings[0] : ''}`,
          );
        }
      } catch (err) {
        msg.textContent = err.message;
        btns.forEach((b) => (b.disabled = false));
      }
    };
  };
  // Files were downloaded and the server already noted them in the saved settings: do the same in this window and the open editor
  const addLocalFonts = (d) => {
    S.fontFiles = d.fonts;
    for (const target of [work.settings, S.settings]) {
      const fl = (target.fonts ||= []);
      for (const e of d.entries) {
        const at = fl.findIndex((x) => x.file === e.file);
        if (at >= 0) fl[at] = { ...fl[at], ...e };
        else fl.push({ ...e, preload: false });
      }
    }
  };
  const gfList = {
    get list() {
      return S.gfList;
    },
    set list(v) {
      S.gfList = v;
    },
  };
  // The file is gone as soon as it is removed, so the saved settings forget it too (also when Settings is then cancelled)
  const removeFontFile = async (file) => {
    S.fontFiles = (await api(`/api/fonts/${encodeURIComponent(file)}`, { method: 'DELETE' })).fonts;
    const without = (s) => (s.fonts || []).filter((x) => x.file !== file);
    for (const s of [work.settings, opened, S.settings]) s.fonts = without(s);
  };
  const wireFonts = () => {
    wireSiteFonts(body, {
      s: work.settings,
      h,
      api,
      token: TOKEN,
      gfList,
      draw: () => {
        const at = body.scrollTop;
        draw();
        body.scrollTop = at;
      },
      toast,
      addLocalFonts,
      removeFile: (file) => removeFontFile(file),
    });
    wireGoogle();
    const up = async (files) => {
      for (const file of files) {
        const r = await fetch(`/api/fonts?name=${encodeURIComponent(file.name)}`, {
          method: 'POST',
          body: file,
          headers: { 'X-Kumi-Token': TOKEN, ...(S.siteId ? { 'X-Kumi-Site': S.siteId } : {}) },
        });
        const d = await r.json();
        if (!r.ok) toast(d.error || 'Upload failed', true);
        else S.fontFiles = d.fonts;
      }
      for (const f of S.fontFiles) if (!work.settings.fonts.some((x) => x.file === f)) work.settings.fonts.push(guessFont(f));
      draw();
    };
    body.querySelector('#fupl').onchange = (e) => up(e.target.files);
    const dz = body.querySelector('#fdz');
    dz.ondragover = (e) => {
      e.preventDefault();
      dz.classList.add('over');
    };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = (e) => {
      e.preventDefault();
      dz.classList.remove('over');
      up(e.dataTransfer.files);
    };
  };
  draw();
  // Closing with the ✕, Cancel, Escape or a click outside asks first when something was changed here.
  const opened = JSON.parse(JSON.stringify(S.settings));
  const state = () =>
    JSON.stringify(work.settings, (k, v) => (v === '' || (v && typeof v === 'object' && !Object.keys(v).length) ? undefined : v));
  const asOpened = state();
  let pubTouched = false;
  body.addEventListener('input', () => tab === 'publishing' && (pubTouched = true));
  modalGuard = () => {
    collectExtra();
    if (S.dataDirty && !confirm('A data table has unsaved changes. Close anyway?')) return false;
    if ((state() !== asOpened || pubTouched) && !confirm('Close without saving your changes?')) return false;
    S.dataDirty = false;
    return true;
  };

  // Title format: chips add text where the cursor is (the other-pages field if none was clicked)
  let lastTitleField = null;
  m.addEventListener('focusin', (e) => {
    if (e.target.matches?.('[data-tfmt]')) lastTitleField = e.target;
  });
  m.onclick = async (e) => {
    const fsd = e.target.closest('[data-fsdel]');
    if (fsd) {
      work.settings.fontServices.splice(+fsd.dataset.fsdel, 1);
      return draw();
    }
    const fsl = e.target.closest('[data-fslocal]');
    if (fsl) {
      const svc = work.settings.fontServices[+fsl.dataset.fslocal];
      fsl.disabled = true;
      const msg = body.querySelector('#fsmsg');
      try {
        for (const f of svc.families) {
          msg.textContent = `Downloading ${f.family}…`;
          const weights = [...new Set(f.weights.flatMap((w) => String(w).split(' ')))];
          addLocalFonts(
            await api('/api/googlefont/local', {
              method: 'POST',
              body: JSON.stringify({ family: f.family, weights, italic: f.styles.includes('italic'), all: false }),
            }),
          );
        }
        work.settings.fontServices.splice(+fsl.dataset.fslocal, 1);
        draw();
        toast('Those fonts are now saved in your site’s fonts folder.');
      } catch (err) {
        msg.textContent = err.message;
        fsl.disabled = false;
      }
      return;
    }
    if (e.target.closest('#fsadd')) {
      const msg = body.querySelector('#fsmsg');
      const btn = e.target.closest('#fsadd');
      msg.textContent = 'Reading the font list…';
      btn.disabled = true;
      try {
        const d = await api('/api/fontservice', { method: 'POST', body: JSON.stringify({ input: body.querySelector('#fsin').value }) });
        const list = (work.settings.fontServices ||= []);
        for (const x of d.services) {
          const at = list.findIndex((y) => y.url === x.url);
          if (at >= 0) list[at] = x;
          else list.push(x);
        }
        draw();
      } catch (err) {
        msg.textContent = err.message;
        btn.disabled = false;
      }
      return;
    }
    const ta = e.target.closest('[data-tkadd]');
    if (ta) {
      (work.settings.variables ||= {})[ta.dataset.tkadd] = '';
      return draw();
    }
    const chip = e.target.closest('[data-chip]');
    if (chip) {
      const inp = lastTitleField?.isConnected ? lastTitleField : body.querySelector('[data-s="titleFormat"]');
      if (!inp) return;
      const a = inp.selectionStart ?? inp.value.length;
      const z = inp.selectionEnd ?? a;
      inp.value = inp.value.slice(0, a) + chip.dataset.chip + inp.value.slice(z);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus();
      const at = a + chip.dataset.chip.length;
      inp.setSelectionRange(at, at);
      return;
    }
    const pm = e.target.closest('[data-pm]');
    if (pm) {
      pickMethod(body, pm);
      if (pub.site) showPasswordState(body, api, pub.site.id);
      return;
    }
    if (e.target.closest('[data-a="testconn"]') && pub.site) return checkConnection(body, api, pub.site.id, pub.site);
    if (e.target.closest('[data-pickout]')) {
      const r = await api('/api/pick-folder', { method: 'POST', body: JSON.stringify({ prompt: 'Choose the output folder' }) });
      if (r.path) body.querySelector('[name="poutput"]').value = r.path;
      else toast('Type the folder path, or use the desktop app to choose it.');
      return;
    }
    if (e.target.closest('[data-estall]')) {
      const out = m.querySelector('#estallout');
      out.textContent = 'Working it out…';
      try {
        const r = await api('/api/image-estimate', { method: 'POST', body: JSON.stringify({ all: true, settings: work.settings }) });
        out.textContent = r.count
          ? `${r.count} picture${r.count === 1 ? '' : 's'}: ${mbs(r.before)} → about ${mbs(r.after)} (${Math.round((1 - r.after / r.before) * 100)}% smaller). Pictures shown smaller than their maximum size shrink further.`
          : 'No JPEG, PNG or WebP pictures in the media folder yet.';
      } catch (err) {
        out.textContent = err.message;
      }
      return;
    }
    const sp = e.target.closest('[data-spick]');
    if (sp) {
      const v = await pickMediaOver();
      if (v) {
        work.settings[sp.dataset.spick] = v;
        draw();
      }
      return;
    }
    const st = e.target.closest('[data-st]');
    if (st) {
      tab = st.dataset.st;
      return draw();
    }
    if (e.target === m || e.target.closest('[data-close]') || e.target.dataset.a === 'cancel') {
      if (!modalGuard?.()) return;
      return closeModal();
    }
    if (e.target.id === 'addVar') {
      (work.settings.variables ||= {})[`var${Object.keys(work.settings.variables).length + 1}`] = '';
      return draw();
    }
    const vd = e.target.closest('[data-vdel]');
    if (vd) {
      const ks = Object.keys(work.settings.variables);
      delete work.settings.variables[ks[+vd.dataset.vdel]];
      return draw();
    }
    if (e.target.id === 'addFontSet') {
      const first = installedFamilies(work.settings)[0] || '';
      (work.settings.fontSets ||= []).push({ name: '', families: [first], fallback: 'sans' });
      return draw();
    }
    const fsetd = e.target.closest('[data-fsetdel]');
    if (fsetd) {
      work.settings.fontSets.splice(+fsetd.dataset.fsetdel, 1);
      return draw();
    }
    const fd = e.target.closest('[data-fdel]');
    if (fd) {
      if (!confirm(`Delete font file ${fd.dataset.fdel}?`)) return;
      await removeFontFile(fd.dataset.fdel);
      return draw();
    }
    const sa = e.target.closest('[data-snadd]');
    if (sa) {
      const T = {
        blank: { name: 'Custom snippet', location: 'body', code: '' },
        goatcounter: {
          name: 'GoatCounter',
          location: 'body',
          code: '<script data-goatcounter="https://YOURCODE.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>',
        },
        plausible: {
          name: 'Plausible',
          location: 'head',
          code: '<script defer data-domain="example.com" src="https://plausible.io/js/script.js"></script>',
        },
      }[sa.dataset.snadd];
      (work.settings.snippets ||= []).push({ id: uid(), enabled: true, ...T });
      openSn.add(work.settings.snippets.length - 1); // a new one opens for editing
      return draw();
    }
    const se = e.target.closest('[data-snedit]');
    if (se) {
      const i = +se.dataset.snedit;
      if (openSn.has(i)) openSn.delete(i);
      else openSn.add(i);
      return draw();
    }
    const sd = e.target.closest('[data-sndel]');
    if (sd) {
      work.settings.snippets.splice(+sd.dataset.sndel, 1);
      openSn.clear();
      return draw();
    }
    if (e.target.dataset.a === 'save') {
      collectExtra();
      collectPub();
      try {
        const r = await putChanges('/api/settings', opened, work.settings);
        S.settings = r.settings;
        refreshStatsButton();
        refreshLive();
        // the site list: the label follows the Site title, and publishing details are saved if the tab was opened
        const label = String(S.settings.title || '').trim();
        const site = pub.site || (S.siteId ? { id: S.siteId } : null);
        if (site && (pub.site || (label && label !== S.siteName))) {
          const saved = await savePublish(api, site, {
            publish: pub.publish || pub.site?.publish || { method: 'none' },
            password: pub.password,
            output: pub.output,
            name: label || '',
          });
          if (pub.site) pub.site = saved.site || pub.site;
        }
        if (label) {
          S.siteName = label;
          $('#siteName').textContent = label;
          document.title = `${label} · Kumi`;
        }
        if (r.lessError) {
          closeModal();
          S.left = 'style';
          renderTree();
          $('#styleErr').textContent = r.lessError;
          return toast('Saved, but the Less has an error — see the Style tab.', true, 6000);
        }
        closeModal();
        toast('Settings saved');
        auditPanel?.touch();
        renderPanel();
        // some settings only change the theme CSS (link underlines, fonts), which a body-only patch would not reload
        S.liveCss = null;
        S.themeVals = null;
        S.ovTried = false;
        $('#preview').dataset.sig = '';
        schedulePreview(true);
      } catch (err) {
        toast(err.message, true);
      }
    }
  };
  const collectExtra = () => {
    const ex = body.querySelector('#extraVars');
    if (!ex) return;
    const th = work.settings.theme || {};
    for (const k of Object.keys(th)) if (!S.themeGroups.some((g) => g.vars.some((v) => v[0] === k))) delete th[k];
    for (const line of ex.value.split('\n')) {
      const mm = line.match(/^\s*(@[\w-]+)\s*:\s*(.+?);?\s*$/);
      if (mm) th[mm[1]] = mm[2];
    }
  };
  m.addEventListener('change', async (e) => {
    if (e.target.name === 'pmethod') return syncPublishFields(body);
    const t = e.target;
    if (!t.dataset.sp) return;
    const before = JSON.parse(JSON.stringify(S.settings));
    const cur = S.pages.find((x) => x.slug === (t.dataset.sp === 'home' ? 'index' : '404'));
    if (t.dataset.sp === 'home') await setPageType(t.value, 'home');
    else if (t.value) await setPageType(t.value, 'notfound');
    else if (cur) await setPageType('404', 'standard');
    // the address changes also touched settings (forwarding lines, links), so keep this window's copy up to date
    for (const k of Object.keys(S.settings))
      if (JSON.stringify(S.settings[k]) !== JSON.stringify(before[k])) work.settings[k] = S.settings[k];
    draw();
  });
  m.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'snavq') {
      e.preventDefault();
      e.target.closest('.snav').querySelector('[data-st]:not([hidden])')?.click();
    }
  });
  m.addEventListener('input', (e) => {
    const t = e.target,
      s = work.settings;
    if (t.id === 'snavq') return filterNav(t.closest('.snav'), t.value);
    if (t.dataset.fn) {
      const [i, k] = t.dataset.fn.split(':');
      s.fonts[+i][k] = t.type === 'checkbox' ? t.checked : t.value;
    }
    if (t.dataset.fset) {
      const [i, k] = t.dataset.fset.split(':');
      const f = s.fontSets[+i];
      if (k === 'name' || k === 'fallback') f[k] = t.value;
      else (f.families ||= [])[+k.slice(1)] = t.value;
    }
    if (t.dataset.sn) {
      const [i, k] = t.dataset.sn.split(':');
      s.snippets[+i][k] = t.type === 'checkbox' ? t.checked : t.value;
    }
    if (t.dataset.s === 'imgQuality') {
      const o = m.querySelector('#imgqv');
      if (o) o.textContent = t.value;
    }
    if (t.dataset.cwell) {
      // the color well was used: copy its color into the text box
      const x = m.querySelector(`[data-s="${CSS.escape(t.dataset.cwell)}"]`);
      if (x) x.value = t.value;
      s[t.dataset.cwell] = t.value;
      t.style.opacity = 1;
    }
    if (t.dataset.s) {
      // moving from flat files to folders: keep the old addresses working
      if (t.dataset.s === 'urlStyle' && s.urlStyle === 'flat' && t.value === 'folders') {
        s.redirectHtml = true;
        const box = body.querySelector('[data-sc="redirectHtml"]');
        if (box) box.checked = true;
      }
      s[t.dataset.s] = t.value;
      const cw = m.querySelector(`[data-cwell="${CSS.escape(t.dataset.s)}"]`); // and the other way round
      if (cw) {
        const v = t.value.trim();
        if (v) {
          const { hex, a } = parseColor(v);
          cw.value = hex;
          cw.style.opacity = a || 1;
        } else cw.style.opacity = 0.15;
      }
    }
    if (['phost', 'pport', 'puser', 'psecure', 'pbucket', 'pregion', 'pnsite'].includes(t.name)) {
      body.querySelectorAll('#testout, #testout2').forEach((o) => delete o.dataset.live); // typing changes the server, so the remembered check no longer applies
      showSavedConnection(body, pub.site);
    }
    if (t.matches?.('[data-tfmt]')) {
      const ex = body.querySelector('#titleEx');
      if (ex) ex.innerHTML = titleExampleHtml(s, S, h);
    }
    if (t.dataset.sc) {
      s[t.dataset.sc] = t.checked;
      syncDeps();
    }
    const bl = body.querySelector('#buildList');
    if (bl) bl.innerHTML = buildListHtml(s, h);
    if (t.dataset.vk != null || t.dataset.vv != null) {
      const rows = [...body.querySelectorAll('.kv')];
      rows.forEach((r) => {
        const u = r.querySelector('[data-use]');
        if (u) u.dataset.use = r.querySelector('input').value.trim();
      });
      s.variables = {};
      rows.forEach((r) => {
        const [k, v] = r.querySelectorAll('input');
        if (k.value.trim()) s.variables[k.value.trim()] = v.value;
      });
      paintTokenUse();
      checkTokenNames();
      paintUnknown();
    }
    if (t.dataset.t) {
      (s.theme ||= {})[t.dataset.t] = t.value;
      const c = body.querySelector(`[data-tc="${t.dataset.t}"]`);
      if (c && /^#[0-9a-f]{6}$/i.test(t.value)) c.value = t.value;
    }
    if (t.dataset.tc) {
      (s.theme ||= {})[t.dataset.tc] = t.value;
      body.querySelector(`[data-t="${t.dataset.tc}"]`).value = t.value;
    }
  });
}

// inline text editing (headline + text)
const INLINE = { headline: 'title', text: 'content', site_title: 'text' };
function editTable(id) {
  const n = find(id).node;
  openTableEditor({
    data: n.props?.data,
    headerRows: +effective(n, 'header_rows') || 0,
    headerCols: +effective(n, 'header_cols') || 0,
    pickMedia,
    h,
    onApply: (data) => {
      change(() => {
        n.props ||= {};
        n.props.data = data;
      });
      renderPanel();
    },
  });
}
const pillHtml = (k) => `<span class="pb-var" contenteditable="false" data-var="${h(k)}">${h(k)}</span>`;
async function inlineEdit(id) {
  const n = find(id).node,
    key = INLINE[n.type];
  if (n.type === 'table_builder') {
    select(id);
    return editTable(id);
  }
  if (!key) return select(id);
  select(id);
  const send = (m) => $('#preview').contentWindow?.postMessage({ pb: 'edit', id, ...m }, '*');
  if (n.type === 'site_title') return send({}); // plain text, no variables
  const format = n.type === 'text' ? effective(n, 'format') : 'html';
  let r;
  try {
    r = await api('/api/inline-source', { method: 'POST', body: JSON.stringify({ type: n.type, src: String(effective(n, key)), format }) });
  } catch (e) {
    return toast(`Can't edit here: ${e.message}`, true);
  }
  if (r.unsafe) return toast("This text uses a layout the inline editor can't keep intact, so edit it in the panel on the right.");
  S.inl = { id, locks: r.locks || [] };
  S.inline = true;
  // Markdown has no underline, so Cmd-U is off there.
  const html = r.html.replace(/\uE000([\w.-]+)\uE001/g, (_, k) => pillHtml(k));
  // An empty text box starts with a paragraph, so what is typed is a paragraph too
  send({ html: html || (n.type === 'text' ? '<p><br></p>' : ''), ul: format !== 'markdown', next: n.type === 'headline' });
}
// Text of an item (button label, list item, accordion title ...): double-click it in the preview.
async function inlineEditItem(ref) {
  const [id, key] = ref.split(':');
  const info = find(id);
  if (!info) return;
  const n = info.node;
  const rich = (n.type === 'accordion_item' || n.type === 'process_item') && key === 'content';
  select(id);
  let r;
  try {
    r = await api('/api/inline-source', {
      method: 'POST',
      body: JSON.stringify({ type: rich ? 'text' : 'plain', src: String(effective(n, key) ?? ''), format: 'html' }),
    });
  } catch (e) {
    return toast(`Can't edit here: ${e.message}`, true);
  }
  if (r.unsafe) return toast("This text uses a layout the inline editor can't keep intact, so edit it in the panel on the right.");
  S.inline = true;
  $('#preview').contentWindow?.postMessage(
    {
      pb: 'edit',
      id: ref,
      html: r.html.replace(/\uE000([\w.-]+)\uE001/g, (_, k) => pillHtml(k)),
      ul: true,
      line: !rich,
      next: n.type === 'list_item',
    },
    '*',
  );
}
// Return at the end of a list item: add the next one and carry on typing there
async function nextListItem(id) {
  const at = find(id);
  if (!at?.parent) return refreshPreview();
  const icon = at.node.props?.icon;
  const item = makeNode('list_item', { content: '', ...(icon ? { icon } : {}) });
  change(() => at.list.splice(at.index + 1, 0, item));
  S.newItem = item.id;
  clearTimeout(previewTimer); // draw once, now: a later redraw would take the cursor out of the new item
  await refreshPreview();
  await inlineEditItem(`${item.id}:content`);
}
// Return at the end of a headline: add a text element underneath, ready to type in
async function textAfter(id) {
  const at = find(id);
  if (!at) return refreshPreview();
  const text = makeNode('text', { content: '' });
  change(() => at.list.splice(at.index + 1, 0, text));
  S.newItem = text.id;
  clearTimeout(previewTimer);
  await refreshPreview();
  await inlineEdit(text.id);
}
// A new list item or text that was left empty is taken out again
function dropEmptyItem(id) {
  const at = id === S.newItem && find(id);
  S.newItem = null;
  if (!at) return;
  const content = String(at.node.props?.content ?? '');
  if (/<(img|hr|table|iframe|video)\b/i.test(content) || content.replace(/<[^>]*>|&nbsp;/g, '').trim()) return;
  change(() => at.list.splice(at.index, 1));
  if (S.sel === id) S.sel = (at.node.type === 'text' ? at.list[at.index - 1]?.id : at.parent?.id) || null;
  clearTimeout(previewTimer);
  renderAll();
}
function inlineSaveItem(ref, html) {
  const [id, key] = ref.split(':');
  const info = find(id);
  if (!info) return;
  const n = info.node;
  const rich = (n.type === 'accordion_item' || n.type === 'process_item') && key === 'content';
  html = html.replace(/<span class="pb-var"[^>]*?data-var="([^"]*)"[^>]*>[^<]*<\/span>/g, (_, k) => `{{${k}}}`);
  let v = html.replace(/&nbsp;/g, ' ');
  v = rich
    ? v
        .replace(/<div>/g, '<p>')
        .replace(/<\/div>/g, '</p>')
        .replace(/<br\s*\/?>\s*$/, '')
    : v
        .replace(/<\/?(div|p)>/g, ' ')
        .replace(/<br\s*\/?>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
  if (v === String(effective(n, key) ?? '')) return;
  change(() => {
    n.props ||= {};
    n.props[key] = v;
  }, `inline-${id}-${key}`);
  renderPanel();
}
function inlineSave(id, html) {
  const n = find(id).node,
    key = INLINE[n.type];
  const md = n.type === 'text' && effective(n, 'format') === 'markdown';
  if (n.type === 'site_title') {
    // plain text. Leaving it unchanged keeps it attached to the Site title setting
    const t = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
    if (!t || (t === String(S.settings.title || '').trim() && !String(n.props?.text || '').trim())) return;
    if (t === String(n.props?.text || '')) return;
    change(() => {
      n.props ||= {};
      n.props.text = t;
    }, `inline-${id}`);
    renderPanel();
    return;
  }
  html = html.replace(/<span class="pb-var"[^>]*?data-var="([^"]*)"[^>]*>[^<]*<\/span>/g, (_, k) => `{{${k}}}`); // pills back to {{variables}}
  let v = (md ? html : html.replace(/<div>/g, '<p>').replace(/<\/div>/g, '</p>')).replace(/<br\s*\/?>\s*$/, '').replace(/&nbsp;/g, ' ');
  if (n.type === 'headline') v = v.replace(/<\/?(p|div)>/g, '');
  if (md) v = htmlToMarkdown(v, S.inl?.id === id ? S.inl.locks : []);
  if (v === String(effective(n, key))) return;
  change(() => {
    n.props[key] = v;
  }, `inline-${id}`);
  renderPanel();
}
function htmlToMarkdown(html, locks = []) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  // Spaces go outside the marks: "** bold**" is not bold in markdown.
  const wrap = (m, t) => {
    const [, a, b, z] = t.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return b ? `${a}${m}${b}${m}${z}` : t;
  };
  const walk = (node, list = 0) =>
    [...node.childNodes]
      .map((c) => {
        if (c.nodeType === 3) return c.textContent;
        if (c.nodeType !== 1) return '';
        const inner = () => walk(c, list);
        if (c.classList?.contains('pb-lock')) return `${locks[+c.dataset.lock] ?? ''}\n\n`; // a locked block goes back exactly as it was
        switch (c.tagName) {
          case 'STRONG':
          case 'B':
            return wrap('**', inner());
          case 'EM':
          case 'I':
            return wrap('*', inner());
          case 'CODE':
            return wrap('`', inner());
          case 'A':
            return `[${inner()}](${c.getAttribute('href') || ''})`;
          case 'BR':
            return '  \n';
          case 'P':
          case 'DIV':
            return `${inner()}\n\n`; // Enter in the editor makes a <div>
          case 'H2':
          case 'H3':
          case 'H4':
          case 'H5':
          case 'H6':
            return `${'#'.repeat(+c.tagName[1])} ${inner()}\n\n`;
          case 'UL':
            return `${[...c.children].map((li) => `- ${walk(li)}`).join('\n')}\n\n`;
          case 'OL':
            return `${[...c.children].map((li, i) => `${i + 1}. ${walk(li)}`).join('\n')}\n\n`;
          default:
            return inner();
        }
      })
      .join('');
  return walk(doc.body)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// preview
let previewTimer;

// Style panel (left sidebar): live theme editing
function ensureDraft() {
  if (!S.styleDraft) {
    S.styleBase = JSON.parse(JSON.stringify(S.settings));
    S.styleDraft = JSON.parse(JSON.stringify(S.settings));
    S.styleDraft.theme ||= {};
  }
  return S.styleDraft;
}
function styleChanged() {
  const f = $('#tree');
  const st = f.querySelector('#styleState');
  if (st) st.textContent = 'Unsaved style changes: Save is at the top';
  f.querySelectorAll('#styleRevert').forEach((b) => (b.disabled = false));
  const tab = f.querySelector('[data-ltab=style]');
  if (tab && !tab.textContent.includes('•')) tab.textContent = 'Style •';
  setDirty(S.dirty);
  clearTimeout(S.liveTimer);
  S.liveTimer = setTimeout(liveCompile, 350);
}
let liveBusy = false,
  livePending = false;
async function liveCompile() {
  if (!S.styleDraft) return;
  if (liveBusy) {
    livePending = true;
    return;
  }
  liveBusy = true;
  try {
    const r = await api('/api/theme-preview', { method: 'POST', body: JSON.stringify(S.styleDraft) });
    const err = $('#styleErr');
    if (r.error) {
      if (err) err.textContent = r.error;
    } else {
      if (err) err.textContent = '';
      S.liveCss = r.css;
      if (r.values) {
        S.themeVals = r.values;
        if (S.left === 'style') paintWells($('#tree'), S.themeVals);
      }
      applyLiveCss();
    }
  } catch (e) {
    toast(`Style preview failed: ${e.message}`, true);
  }
  liveBusy = false;
  if (livePending) {
    livePending = false;
    liveCompile();
  }
}
function applyLiveCss() {
  if (S.liveCss) $('#preview').contentWindow?.postMessage({ pb: 'css', css: S.liveCss }, '*');
}
function readExtra(draft) {
  const known = new Set(S.themeGroups.flatMap((g) => g.vars.map((v) => v[0])));
  const th = (draft.theme ||= {});
  for (const k of Object.keys(th)) if (!known.has(k)) delete th[k];
  for (const line of ($('#sExtra')?.value || '').split('\n')) {
    const mm = line.match(/^\s*(@[\w-]+)\s*:\s*(.+?);?\s*$/);
    if (mm) th[mm[1]] = mm[2];
  }
}
// The main colors (the Colors group), for the picker's top row and for knowing which values are links to them
const ROLE_ORDER = [
  'background',
  'muted-background',
  'primary-background',
  'secondary-background',
  'color',
  'emphasis-color',
  'muted-color',
  'border',
];
const mainColors = () => {
  const vars = (S.themeGroups.find((g) => g.group === 'Colors')?.vars || []).filter((v) => !/link/.test(v[0]));
  const rank = (n) => {
    const i = ROLE_ORDER.indexOf(n.replace('@global-', ''));
    return i < 0 ? 99 : i;
  };
  const names = {
    '@global-background': 'Default background',
    '@global-muted-background': 'Muted background',
    '@global-primary-background': 'Primary',
    '@global-secondary-background': 'Secondary',
  };
  return Object.fromEntries([...vars].sort((a, b) => rank(a[0]) - rank(b[0])).map((v) => [v[0], names[v[0]] || v[1].replace(/ \(.*/, '')]));
};

// Whether a theme variable's value differs from its default, which is what shows its reset button
const styleEdited = (name, value) => isChanged(value, S.themeGroups.flatMap((g) => g.vars).find((v) => v[0] === name)?.[3]);

function setupStyle() {
  const tree = $('#tree');
  tree.addEventListener('change', (e) => {
    if (e.target.id !== 'styleTipsOpt') return;
    localStorage.setItem('kumi.styleTips', e.target.checked ? '1' : '0');
    if (!e.target.checked) hideTip();
  });
  // Put one setting back to its default and update everything that shows it
  const resetVar = (name) => {
    const d = ensureDraft();
    const old = d.theme[name];
    delete d.theme[name];
    tree.querySelectorAll(`[data-sv="${CSS.escape(name)}"]`).forEach((x) => {
      x.value = '';
      x.closest('.srow2')?.classList.remove('edited');
      const b = x.closest('.srow2')?.querySelector('.sw');
      if (b) {
        b.dataset.link = '';
        b.nextElementSibling?.setAttribute('hidden', '');
      }
    });
    styleChanged();
    if (old !== undefined)
      undoToast('Put back to the default.', () => {
        ensureDraft().theme[name] = old;
        renderStyle();
        styleChanged();
      });
  };
  const pickColor = (btn) => {
    const name = btn.dataset.pick;
    const mains = mainColors();
    const hid = tree.querySelector(`[data-sv="${CSS.escape(name)}"]`);
    const apply = (value, linkVar) => {
      const d = ensureDraft();
      d.theme[name] = value;
      tree.querySelectorAll(`[data-sv="${CSS.escape(name)}"]`).forEach((x) => {
        x.value = value;
        const row = x.closest('.srow2'),
          sw = row?.querySelector('.sw');
        row?.classList.toggle('edited', styleEdited(name, value));
        if (sw) {
          sw.querySelector('i').style.background = linkVar ? S.themeVals?.[linkVar] || '' : value;
          sw.dataset.link = linkVar ? mains[linkVar] : '';
          sw.nextElementSibling?.toggleAttribute('hidden', !linkVar);
          sw.classList.toggle('none', !linkVar && /^(transparent|rgba\(\d+,\d+,\d+,0\))$/.test(value));
          sw.classList.toggle('tr', !linkVar && parseColor(value).a < 1);
        }
      });
      styleChanged();
    };
    const cur = hid?.value || '';
    openColorPicker({
      anchor: btn,
      css: mains[cur] ? S.themeVals?.[cur] : cur || S.themeVals?.[name] || '#000000',
      linked: mains[cur] ? cur : '',
      mains: Object.entries(mains)
        .filter(([v]) => v !== name && !/link/.test(v))
        .map(([varName, label]) => ({ varName, name: label, css: S.themeVals?.[varName] || '#000000' })),
      onChange: apply,
      onReset: () => resetVar(name),
    });
  };
  tree.addEventListener('click', async (e) => {
    const lt = e.target.closest('[data-ltab]');
    const pk = e.target.closest('[data-pick]');
    if (pk && !pk.disabled) return pickColor(pk);
    if (e.target.closest('#sLessGrow')) {
      const b = e.target.closest('#sLessGrow'),
        box = $('#sLess'),
        on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on);
      b.textContent = on ? 'Shrink' : 'Expand';
      box.classList.toggle('big', on);
      return;
    }
    const rx = e.target.closest('[data-sreset]');
    if (rx) return resetVar(rx.dataset.sreset);
    if (e.target.closest('#styleClear')) {
      const q = $('#styleSearch');
      q.value = '';
      q.dispatchEvent(new Event('input', { bubbles: true }));
      return q.focus();
    }
    const om = e.target.closest('#styleOpts');
    if (om) {
      const m = $('#styleOptMenu');
      m.hidden = !m.hidden;
      return;
    }
    if (!e.target.closest('#styleOptMenu')) {
      const m = $('#styleOptMenu');
      if (m) m.hidden = true;
    }
    if (lt) {
      S.left = lt.dataset.ltab;
      hideTip();
      return renderTree();
    }
    const lk = e.target.closest('[data-linkprimary]');
    if (lk) {
      // link color follows Primary, or goes back to its own value (keeping the color it has now)
      const th = ensureDraft().theme;
      if (th['@global-link-color'] === '@global-primary-background')
        th['@global-link-color'] = S.themeVals?.['@global-primary-background'] || th['@global-primary-background'] || '#1e87f0';
      else th['@global-link-color'] = '@global-primary-background';
      renderStyle();
      styleChanged();
      return;
    }
    if (e.target.id === 'styleRevert') {
      if (!confirm('Discard your unsaved style changes?')) return;
      S.styleDraft = null;
      S.liveCss = null;
      S.themeVals = null;
      S.ovTried = false;
      $('#preview').dataset.sig = '';
      setDirty(S.dirty);
      renderStyle();
      schedulePreview(true);
    }
  });
  tree.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.closest('.stylepane')) return;
    if (t.id === 'styleSearch') {
      S.styleQ = t.value;
      t.closest('.ssearch')?.classList.toggle('has', !!t.value);
      applyStyleSearch();
      return;
    }
    const d = ensureDraft(),
      th = d.theme;
    if (t.dataset.sv) {
      th[t.dataset.sv] = t.value;
      tree.querySelectorAll(`[data-sv="${CSS.escape(t.dataset.sv)}"]`).forEach((x) => {
        if (x !== t) x.value = t.value; // the same setting shown in a second section
      });
      tree
        .querySelectorAll(`[data-sv="${CSS.escape(t.dataset.sv)}"]`)
        .forEach((x) => x.closest('.srow2')?.classList.toggle('edited', styleEdited(t.dataset.sv, t.value)));
    } else if (t.id === 'sExtra') readExtra(d);
    else if (t.id === 'sLess') d.customLess = t.value;
    else return;
    styleChanged();
  });
  // Style groups behave as an accordion: opening one closes the others, which keeps the panel short.
  tree.addEventListener(
    'toggle',
    (e) => {
      const g = e.target.dataset?.g;
      if (!g) return;
      if (!e.target.open) return void S.openGroups.delete(g);
      S.openGroups.clear();
      S.openGroups.add(g);
      tree.querySelectorAll('details.sg[open]').forEach((d) => {
        if (d !== e.target) d.open = false;
      });
    },
    true,
  );
}

// Hover tooltip over the preview: which style settings affect the element under the pointer.
let tip = null;
let tipTimer = 0;
let tipSwap = 0;
function hideTip() {
  clearTimeout(tipTimer);
  clearTimeout(tipSwap);
  tip?.remove();
  tip = null;
  document.querySelectorAll('#tree .srow2.hl, #tree .sg.hl').forEach((x) => x.classList.remove('hl'));
}
// The pointer leaving the preview (e.g. to move onto the popup) only hides the popup after a short delay.
function leaveTip() {
  clearTimeout(tipTimer);
  tipTimer = setTimeout(hideTip, 450);
}
function showTip(m) {
  if (localStorage.getItem('kumi.styleTips') !== '1') return; // off unless checked at the top of the Style tab
  if (!m.id) {
    if (tip) leaveTip();
    return;
  }
  // Same element as the popup already shown (e.g. the pointer crossing a link inside it): keep it, only cancel the pending hide.
  if (tip && tip.dataset.for === m.id) {
    clearTimeout(tipTimer);
    clearTimeout(tipSwap);
    return;
  }
  // A different element while a popup is open (the pointer is probably on its way to the popup): wait a moment before replacing it.
  if (tip && !m.now) {
    clearTimeout(tipSwap);
    tipSwap = setTimeout(() => showTip({ ...m, now: true }), 450);
    return;
  }
  clearTimeout(tipSwap);
  hideTip();
  if (S.left !== 'style') return;
  const info = find(m.id);
  if (!info) return;
  const list = settingsFor(info.node, S, (S.styleDraft || S.settings).mode === 'dark' || lightAround(info.node));
  const byGroup = new Map();
  for (const x of list) (byGroup.get(x.group) || byGroup.set(x.group, []).get(x.group)).push(x);
  const label = def(info.node.type).title;
  tip = document.createElement('div');
  tip.id = 'stip';
  tip.dataset.for = m.id;
  tip.innerHTML = `<b>${h(label)}</b>${list.length ? [...byGroup].map(([g, xs]) => `<div><u>${h(g.replace(/ \(.*/, ''))}</u> ${xs.map((x) => `<a href="#" data-tipvar="${h(x.name)}">${h(x.label)}</a>`).join(', ')}</div>`).join('') : '<div class="none">No style settings affect this element directly.</div>'}`;
  document.body.appendChild(tip);
  const fr = $('#preview').getBoundingClientRect();
  // sits over the top-left of the hovered element, so the pointer can slide straight onto it
  const ax = m.px ?? m.x,
    ay = m.py ?? m.y; // next to the pointer, so the popup is right under it
  const x = Math.max(8, Math.min(fr.left + ax - 14, window.innerWidth - tip.offsetWidth - 8));
  const y = Math.max(8, Math.min(fr.top + ay - 14, window.innerHeight - tip.offsetHeight - 8));
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
  tip.addEventListener('mouseenter', () => {
    clearTimeout(tipTimer);
    clearTimeout(tipSwap);
  });
  tip.addEventListener('mouseleave', leaveTip);
  tip.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-tipvar]');
    if (!a) return;
    ev.preventDefault();
    gotoStyleVar(a.dataset.tipvar);
  });
  for (const x2 of list) {
    const r = document.querySelector(`#tree .srow2[data-var="${CSS.escape(x2.name)}"]`);
    if (r) {
      r.classList.add('hl');
      r.closest('.sg')?.classList.add('hl');
    }
  }
}

function schedulePreview(now = false) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(refreshPreview, now ? 0 : 220);
}
let previewSeq = 0;
async function refreshPreview() {
  const frame = $('#preview');
  const seq = ++previewSeq;
  try {
    const r = await api(`/api/render?y=${Math.round(S.pvY || 0)}`, {
      method: 'POST',
      body: JSON.stringify({
        kind: S.kind,
        lang: S.docLang || '',
        doc: S.kind === 'page' || S.kind === 'block' ? S.doc : { layout: S.doc.layout },
      }),
    });
    if (seq !== previewSeq) return;
    // Update in place when only the page body changed (no reload, so no flash and no scroll jump while typing).
    // Anything else (styles, scripts, first load) reloads the frame. The preview is sandboxed, so it does the swap itself, on request.
    const next = new DOMParser().parseFromString(r.html, 'text/html');
    const scripts = [...next.body.querySelectorAll('script')]
      .map((x) => x.outerHTML)
      .filter((x) => !x.includes('__pbScroll'))
      .join('');
    // Element styles, the title and the description change while editing. They are left out of the comparison,
    // because a reload for each one makes the preview jump.
    const pageCss = next.getElementById('kumi-page-css')?.textContent || '';
    const head = next.head.cloneNode(true);
    head.querySelectorAll('#kumi-page-css, title, meta[name="description"]').forEach((n) => n.remove());
    const sig = head.innerHTML.replace(/\n\s*(?=\n)/g, '') + '\u0000' + scripts;
    if (S.pvLoaded && frame.dataset.sig === sig) {
      const html = [...next.body.children]
        .filter((n) => n.tagName !== 'SCRIPT' && n.id !== 'pb-style')
        .map((n) => n.outerHTML)
        .join('');
      frame.contentWindow.postMessage({ pb: 'patch', html, css: pageCss }, '*');
    } else {
      frame.dataset.sig = sig;
      S.pvLoaded = false;
      const { url } = await api('/api/preview', {
        method: 'POST',
        body: JSON.stringify({ html: '<!DOCTYPE html>\n' + next.documentElement.outerHTML }),
      });
      if (seq !== previewSeq) return;
      frame.src = url;
    }
    if (r.warnings?.length) $('#status').title = r.warnings.join('\n');
  } catch (e) {
    toast(`Preview error: ${e.message}`, true);
  }
}

// documents
function refreshDocSelect() {
  updatePluginBar();
  const cur = S.kind === 'header' || S.kind === 'footer' ? S.kind : S.kind === 'block' ? `block:${S.slug}` : docKey(); // a language version shows under its default entry
  const canDel = S.kind === 'page' && S.slug !== 'index';
  $('#docSelect').innerHTML =
    `<option value="__new">+ New page…</option><optgroup label="Pages">${S.pages.map((p) => `<option value="page:${h(p.slug)}">${h(S.kind === 'page' && p.slug === S.slug ? S.doc.title || p.title : p.title)}${p.slug === 'index' ? ' (home)' : ''}${(S.kind === 'page' && p.slug === S.slug ? S.doc.draft : p.draft) ? ' (draft)' : ''}</option>`).join('')}</optgroup><optgroup label="Shared"><option value="header">Header</option><option value="footer">Footer</option></optgroup><optgroup label="Global blocks">${S.blocks.map((b) => `<option value="block:${h(b.id)}">${h(S.kind === 'block' && b.id === S.slug ? S.doc.name || b.name : b.name)}</option>`).join('')}<option value="__newblock">+ New block…</option></optgroup><option value="__menus">Manage menus…</option><option value="__addr">Manage page addresses…</option>${canDel ? '<option value="__del">Delete this page…</option>' : ''}`;
  $('#docSelect').value = cur;
}

// ---- Global blocks ----
// Open a block for editing (asks about unsaved changes first, like the header and footer).
async function openBlock(id) {
  const lang = S.kind === 'page' ? S.doc.lang || '' : S.docLang || ''; // a block opened from a page in another language opens in that language
  if (S.kind === 'block' && S.slug === id && (S.docLang || '') === lang) return;
  if (S.dirty && !confirm('You have unsaved changes. Switch anyway?')) return;
  await openDoc(`block:${id}${lang ? ':' + lang : ''}`);
}
// Ask for a name, create the block, and either put it in the selected Global block element (key given) or open it.
async function newBlockFlow(key) {
  const name = await askText('New block', 'Name (for example Sidebar or Newsletter signup)', '');
  if (!name || !name.trim()) return;
  try {
    const r = await api('/api/blocks', { method: 'POST', body: JSON.stringify({ name: name.trim() }) });
    S.blocks = r.blocks;
    const info = key && S.sel ? find(S.sel) : null;
    if (info) {
      change(() => (info.node.props[key] = r.id));
      renderPanel();
      toast('Block created. Use “Edit this block…” to fill it.');
    } else {
      if (S.dirty && !confirm('You have unsaved changes. Switch anyway?')) return refreshDocSelect();
      await openDoc(`block:${r.id}`);
    }
  } catch (e) {
    toast(e.message, true);
  }
}
async function renameBlock() {
  const name = await askText('Rename block', 'Name', S.doc.name || '');
  if (!name || !name.trim()) return;
  S.doc.name = name.trim();
  setDirty(true);
  refreshDocSelect();
  renderPanel();
}
async function deleteBlockFlow() {
  if (!confirm(`Delete the block “${S.doc.name || S.slug}”? This can’t be undone.`)) return;
  try {
    const r = await api(`/api/doc/block/${encodeURIComponent(S.slug)}`, { method: 'DELETE' });
    S.blocks = r.blocks;
    setDirty(false);
    await openDoc('page:index');
    toast('Block deleted.');
  } catch (e) {
    toast(e.message, true); // still used: the message says where
  }
}

// Menu / link clicked in the preview: go to that page (asking about unsaved changes first).
async function navigateTo(href) {
  const [path, hash = ''] = String(href).split('#');
  const slug = path.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '') || 'index';
  const page = S.pages.find((p) => p.slug === slug);
  if (!page) return toast(`No page for “${h(href)}” yet.`, true);
  if (S.kind === 'page' && S.slug === slug) {
    if (hash) $('#preview').contentWindow.postMessage({ pb: 'goto', hash, smooth: true }, '*');
    return;
  }
  if (S.dirty) {
    const m = modal('Unsaved changes', `<p>Save your changes to this ${S.kind} before opening “${h(page.title)}”?</p>`, {
      buttons: [
        ['Cancel', 'cancel'],
        ['Discard', 'discard'],
        ['Save and open', 'save', 'primary'],
      ],
    });
    const a = await new Promise((res) => {
      m.onclick = (e) => {
        const x = e.target.dataset.a;
        if (x) res(x);
        else if (e.target === m || e.target.closest('[data-close]')) res('cancel');
      };
    });
    closeModal();
    if (a === 'cancel') return;
    if (a === 'save' && !(await save())) return;
  }
  await openDoc(`page:${slug}`);
  if (hash) setTimeout(() => $('#preview').contentWindow.postMessage({ pb: 'goto', hash }, '*'), 500);
}

// ---- History and recovery ----
const docRef = () =>
  `kind=${S.kind}&id=${encodeURIComponent(S.kind === 'page' || S.kind === 'block' ? S.slug : '')}${S.docLang ? `&lang=${encodeURIComponent(S.docLang)}` : ''}`;
const when = (iso) => {
  const d = new Date(iso),
    day =
      new Date().toDateString() === d.toDateString()
        ? 'Today'
        : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return `${day}, ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
};
async function openHistory() {
  let items = [];
  try {
    items = (await api(`/api/history?${docRef()}`)).items;
  } catch (e) {
    return toast(e.message, true);
  }
  const rows = items.length
    ? items
        .map(
          (v, i) =>
            `<div class="hrow"><div class="grow"><b>${h(when(v.t))}</b><div class="hint">${v.by === 'claude' ? 'Before a change by Claude' : 'Before your save'} · ${v.elements} element${v.elements === 1 ? '' : 's'}</div></div><button class="btn small" data-restore="${i}">Restore</button></div>`,
        )
        .join('')
    : '<p>No earlier versions yet. Each time you press Save, Kumi keeps the version it replaces here.</p>';
  const m = modal(
    `History: ${docWord()}`,
    `<p class="hint">Restoring puts that version in the editor as an unsaved change. Undo brings back what you had, and nothing is replaced until you Save. Kumi keeps the last ${40} versions.</p><div class="hlist">${rows}</div>`,
    { wide: true },
  );
  m.querySelectorAll('[data-restore]').forEach((b) =>
    b.addEventListener('click', async () => {
      const v = items[+b.dataset.restore];
      try {
        const old = await api(`/api/history/doc?${docRef()}&v=${encodeURIComponent(v.v)}`);
        closeModal();
        change(() => {
          const slug = S.doc.slug;
          S.doc = old;
          if (S.kind === 'page') S.doc.slug = slug;
          S.doc.layout ||= [];
        });
        S.sel = null;
        renderAll();
        toast(`Restored the version from ${when(v.t)}. Save to keep it, or Undo.`);
      } catch (e) {
        toast(e.message, true);
      }
    }),
  );
}
// Unsaved edits are copied to the site's .kumi folder every few seconds, so a crash or power cut doesn't lose them.
let draftAt = -1,
  autosaveFailed = false;
async function autosaveDraft() {
  if (!S.dirty || !S.doc || draftAt === S.editN || $('#claudebar')) return;
  const at = S.editN;
  try {
    await api(`/api/draft?${docRef()}`, { method: 'PUT', body: JSON.stringify(S.doc) });
    draftAt = at;
    autosaveFailed = false;
  } catch (e) {
    if (!autosaveFailed) toast(`Could not keep a recovery copy: ${e.message}`, true, 6000);
    autosaveFailed = true; // said once, then it keeps trying
  }
}
setInterval(autosaveDraft, 10000);
async function offerDraft() {
  let d;
  try {
    d = await api(`/api/draft?${docRef()}`);
  } catch {
    return;
  }
  if (!d?.doc) return;
  if (JSON.stringify(d.doc.layout) === JSON.stringify(S.doc.layout))
    return void api(`/api/draft?${docRef()}`, { method: 'DELETE' }).catch(() => {});
  const m = modal(
    'Unsaved changes found',
    `<p>This ${docWord()} had unsaved changes from <b>${h(when(d.t))}</b>. Kumi was closed before they were saved.</p><p>Restore them to carry on where you left off, or discard them and keep the saved version.</p>`,
    {
      buttons: [
        ['Discard them', 'discard'],
        ['Restore them', 'restore', 'primary'],
      ],
    },
  );
  m.onclick = async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a && e.target !== m && !e.target.closest('[data-close]')) return;
    closeModal();
    if (a === 'restore') {
      change(() => {
        const slug = S.doc.slug;
        S.doc = d.doc;
        if (S.kind === 'page') S.doc.slug = slug;
        S.doc.layout ||= [];
      });
      S.sel = null;
      renderAll();
      toast('Restored your unsaved changes. Save to keep them.');
    } else if (a === 'discard') api(`/api/draft?${docRef()}`, { method: 'DELETE' }).catch(() => {});
  };
}

// value: page:<address>, header[:<lang>], footer[:<lang>] or block:<id>[:<lang>]. A language is the version of the header, footer or block for that language.
const docUrl = (kind = S.kind, slug = S.slug, lang = S.docLang) =>
  `/api/doc/${kind}${kind === 'page' || kind === 'block' ? '/' + encodeURIComponent(slug) : ''}${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`;
let openSeq = 0;
async function openDoc(value) {
  const [kind, a, b] = value.split(':');
  const slug = kind === 'page' || kind === 'block' ? a : '';
  const lang = kind === 'block' ? b || '' : kind === 'page' ? '' : a || '';
  const seq = ++openSeq;
  const doc = await api(docUrl(kind, slug, lang));
  if (seq !== openSeq) return; // another document was picked while this one was loading
  S.kind = kind;
  S.slug = slug || kind;
  S.docLang = lang;
  S.doc = doc;
  S.docRev = doc._rev;
  S.doc.layout ||= [];
  S.reviewSig = S.doc.review ? JSON.stringify(S.doc.layout) : null; // a starter template page: unchanged means not reviewed yet
  S.sel = null;
  S.hist = [];
  S.fut = [];
  S.inline = false;
  setDirty(false);
  draftAt = -1;
  refreshDocSelect();
  renderAll();
  refreshPreview();
  if ($('#claudebar')) {
    // the warning was about the document that was just left
    $('#claudebar').remove();
    await applyClaude();
  }
  offerDraft();
}

// A starter template page (such as the privacy policy) can't be saved until it has been edited at least a little.
async function reviewNotice() {
  const m = modal(
    'Edit this page before saving',
    `<p>This page is a <b>generic starting point</b>, not legal advice. It doesn't know what your site really does.</p><p>Read it through, replace everything marked <mark>[in brackets]</mark>, remove what doesn't apply and add what's missing. Change at least something, then save. Once you publish it, you are responsible for what it says.</p>`,
    { buttons: [["OK, I'll edit it", 'ok', 'primary']] },
  );
  await new Promise((res) => {
    m.onclick = (e) => {
      if (e.target.dataset.a === 'ok' || e.target === m || e.target.closest('[data-close]')) res();
    };
  });
  closeModal();
}

// The Save button and ⌘S: the open page (or header, footer, block) and any unsaved Style changes, in one go.
async function saveAll() {
  const style = !!S.styleDraft;
  if (S.dirty || !style) await save();
  if (style) await saveStyle();
}
let styleSaving = false;
async function saveStyle() {
  const d = S.styleDraft;
  if (!d || styleSaving) return;
  styleSaving = true;
  if ($('#sExtra')) readExtra(d); // only while the Style tab is showing: its box is not on the page otherwise
  const sent = JSON.stringify(d);
  try {
    const r = await putChanges('/api/settings', S.styleBase || S.settings, JSON.parse(sent));
    S.settings = r.settings;
    if (JSON.stringify(d) !== sent) {
      S.styleBase = JSON.parse(sent); // changed again while saving: those changes are still unsaved
    } else {
      S.styleDraft = null;
      S.liveCss = null;
      S.themeVals = null;
      S.ovTried = false;
      $('#preview').dataset.sig = '';
    }
    if (r.lessError) {
      setDirty(S.dirty);
      S.left = 'style'; // the message is shown at the bottom of the Style panel
      renderTree();
      $('#styleErr').textContent = r.lessError;
      return toast('Saved, but the Less has an error.', true, 6000);
    }
    toast('Saved');
    setDirty(S.dirty);
    renderTree();
    if (!S.styleDraft) {
      if (S.left !== 'style') loadThemeVals();
      schedulePreview(true);
    }
  } catch (err) {
    toast(err.message, true);
  } finally {
    styleSaving = false;
  }
}

// Saves run one at a time: a second Save (or Build) while one is in flight waits its turn, and sees the page address the first one set.
let saveChain = Promise.resolve();
function save() {
  const run = saveChain.then(doSave);
  saveChain = run.catch(() => {});
  return run;
}
async function doSave() {
  let editsAtSave;
  if ($('#claudebar')) {
    // Claude changed this page while there were unsaved edits: saving now would silently replace Claude's version
    toast('Claude changed this page while you were editing. Choose “Load Claude’s version” or “Keep mine” in the bar first.', true);
    return false;
  }
  try {
    if (S.kind === 'page' && S.doc.review) {
      if (JSON.stringify(S.doc.layout) === S.reviewSig) {
        await reviewNotice();
        return false;
      }
      delete S.doc.review;
      S.reviewSig = null;
    }
    if (S.kind === 'page') {
      const oldSlug = S.slug;
      S.doc.slug = S.doc.slug || oldSlug;
      const wanted = S.doc.slug;
      S.doc.slug = oldSlug;
      editsAtSave = S.editN;
      S.docRev = (await put(`/api/doc/page/${encodeURIComponent(oldSlug)}`, S.doc, S.docRev))._rev;
      if (wanted !== oldSlug) {
        // renaming goes through the addresses logic so links and menus follow and the old address forwards
        try {
          await api('/api/addresses', {
            method: 'POST',
            body: JSON.stringify({ changes: [{ from: oldSlug, to: wanted }], redirect: true }),
          });
          S.doc.slug = wanted;
          S.slug = wanted;
          // moving a page rewrites links, which may include links on this page
          const fresh = await api(docUrl());
          S.docRev = fresh._rev;
          if (S.editN === editsAtSave && JSON.stringify(fresh.layout) !== JSON.stringify(S.doc.layout)) {
            S.doc = fresh;
            renderAll();
            schedulePreview();
          }
        } catch (e) {
          S.doc.slug = oldSlug;
          throw e;
        }
      }
      const st = await api('/api/state');
      S.pages = st.pages;
      S.menus = st.menus;
      S.blocks = st.blocks || S.blocks;
    } else if (S.kind === 'block') {
      editsAtSave = S.editN;
      const r = await put(docUrl(), S.doc, S.docRev);
      S.docRev = r._rev;
      if (r.blocks) S.blocks = r.blocks;
    } else {
      editsAtSave = S.editN;
      S.docRev = (await put(docUrl(), S.doc, S.docRev))._rev;
    }
    // anything typed while the save was running is not saved yet, so it stays marked as unsaved
    if (S.editN === editsAtSave) setDirty(false);
    refreshDocSelect();
    toast('Saved');
    auditPanel?.touch();
    return true;
  } catch (e) {
    if (e.conflict) claudeBar('This was changed somewhere else while you were editing it.');
    else toast(e.message, true);
    return false;
  }
}

let building = false;
async function buildSite() {
  if (building) return;
  building = true;
  if (S.dirty && !(await save())) {
    building = false;
    return;
  }
  try {
    const r = await api('/api/build', { method: 'POST' });
    const w = r.warnings?.length ? `<br><small>${r.warnings.map(h).join('<br>')}</small>` : '';
    toast(
      `Built ${r.pages.length} page(s) → <code>dist/</code> · <a href="/dist/" target="_blank">Open built site</a> · <a href="#" data-showbuild>Show build folder</a>${w}`,
      false,
      12000,
      true,
    );
  } catch (e) {
    toast(`Build failed: ${e.message}`, true, 8000);
  }
  building = false;
}

function renderAll() {
  renderTree();
  renderPanel();
  updatePluginBar();
}

// The strip above the preview that plugins can fill (the language tabs, for one)
function updatePluginBar() {
  const bar = $('#pluginBar');
  if (!bar || !S.doc) return;
  const html = EXT.bars.map((x) => x.render({ S, h, kind: S.kind, lang: S.docLang || '', doc: S.doc })).join('');
  bar.hidden = !html;
  bar.innerHTML = html;
}

// boot
const showAddresses = async () => {
  if (S.dirty && !(await save())) return;
  openAddresses({
    api,
    h,
    toast,
    pages: S.pages,
    menus: S.menus,
    settings: S.settings,
    onSaved: async (map) => {
      const st = await api('/api/state');
      Object.assign(S, { pages: st.pages, menus: st.menus, settings: st.settings });
      const cur = S.kind === 'page' ? `page:${map[S.slug] || S.slug}` : docKey();
      await openDoc(cur);
    },
  });
};
const showMenus = async (start) => {
  if (S.dirty && !(await save())) return;
  openMenus({
    start,
    api,
    h,
    toast,
    menus: S.menus,
    pages: S.pages,
    pickMedia,
    onSaved: async (m) => {
      S.menus = m;
      if (S.kind === 'header') await openDoc('header');
      else {
        renderPanel();
        schedulePreview(true);
      }
    },
  });
};
const showSites = (forced = false) =>
  openSites({
    api,
    h,
    toast,
    dirty: () => !!(S.dirty || S.styleDraft || S.typed),
    leave: () => (S.leaving = true),
    forced,
    onSettings: () => openSettings('publishing'),
  });

// App-wide preferences (not per site). Kept by the server so every site sees the same ones.
let prefs = { spellCheck: true, liveAudit: true, defaultDevice: 'desktop' };
let auditPanel = null;
const DEVICES = { desktop: 0, tablet: 1, mobile: 2 };
function applyDevice(name) {
  const b = document.querySelectorAll('#devices button')[DEVICES[name] ?? 0];
  if (b) b.click();
}
async function openPreferences(tab = 'general') {
  const TABS = [
    ['general', 'General'],
    ['checking', 'Checking'],
    ['claude', 'Claude'],
  ];
  const m = modal('Preferences', '', { buttons: [['Done', 'close', 'primary']] });
  m.querySelector('.dlg').insertBefore(
    Object.assign(document.createElement('div'), {
      className: 'stabs',
      innerHTML: TABS.map(([k, l]) => `<button data-pt="${k}">${l}</button>`).join(''),
    }),
    m.querySelector('.body'),
  );
  const body = m.querySelector('.body');
  const draw = () => {
    m.querySelectorAll('[data-pt]').forEach((b) => b.classList.toggle('on', b.dataset.pt === tab));
    body.innerHTML =
      tab === 'general'
        ? `<div class="fields" style="padding:0"><div class="field"><label class="lbl">Preview size when a site opens</label><select data-pref="defaultDevice">${['desktop', 'tablet', 'mobile'].map((d) => `<option value="${d}" ${prefs.defaultDevice === d ? 'selected' : ''}>${d[0].toUpperCase()}${d.slice(1)}</option>`).join('')}</select></div><p class="hint">These preferences apply to every site. Settings for one site are under Site settings.</p></div>`
        : tab === 'checking'
          ? `<div class="fields" style="padding:0"><div class="field check"><label><input type="checkbox" data-pref="spellCheck" ${prefs.spellCheck ? 'checked' : ''}> Check spelling in Preflight</label><div class="hint">Words a site should accept are kept in that site's settings.</div></div><div class="field check"><label><input type="checkbox" data-pref="liveAudit" ${prefs.liveAudit ? 'checked' : ''}> Keep the Audit panel up to date as I save</label><div class="hint">When the panel is open, Kumi checks again a moment after each save, and fixed items drop off the list. The speed test never runs by itself.</div></div></div>`
          : `<p>Claude can build and edit pages in Kumi through a connector. Set it up once and it works with every site.</p><p><button class="btn" data-a="claude">Set up Claude…</button></p>`;
  };
  draw();
  m.addEventListener('click', (e) => {
    const t = e.target.closest('[data-pt]');
    if (t) {
      tab = t.dataset.pt;
      draw();
    } else if (e.target.closest('[data-a="close"]')) closeModal();
    else if (e.target.closest('[data-a="claude"]')) {
      closeModal();
      openConnect({ api, h, toast });
    }
  });
  m.addEventListener('change', async (e) => {
    const k = e.target.dataset.pref;
    if (!k) return;
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    try {
      prefs = await put('/api/prefs', { [k]: v });
      if (k === 'defaultDevice') applyDevice(v);
      toast('Saved');
    } catch (err) {
      toast(err.message, true);
    }
  });
}

// Menu icons: the same 16px outline style as the header buttons
const mi = (d) =>
  `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const MENU_ICON = {
  check: mi('<path d="M2.4 3.6l1.1 1.1 2-2.2M2.4 8l1.1 1.1 2-2.2M2.4 12.4l1.1 1.1 2-2.2M8 3.6h5.6M8 8h5.6M8 12.4h5.6" />'),
  access: mi('<circle cx="8" cy="3.2" r="1.3" /><path d="M2.8 5.6h10.4M8 5.6v3.2M5.4 14l2.6-5.2 2.6 5.2" />'),
  speed: mi('<path d="M3.76 13.24A6 6 0 1 1 12.24 13.24M8 9l2.6-3.2M8 9h.01" />'),
  build: mi('<path d="M3 13l5.5-5.5M9.5 3.2l3.3 3.3-1.7 1.7-3.3-3.3zM8.2 5.5L4.6 9.1" />'),
  globe: mi('<circle cx="8" cy="8" r="6" /><path d="M2 8h12M8 2c2 1.8 3 3.8 3 6s-1 4.2-3 6c-2-1.8-3-3.8-3-6s1-4.2 3-6z" />'),
  publish: mi('<path d="M4.8 11.5a3.1 3.1 0 01-.2-6.2 4 4 0 017.7 1.1 2.6 2.6 0 01-.5 5.1M8 14V8M5.8 10L8 7.8 10.2 10" />'),
};

// A small menu under a header button
function dropMenu(btn, items) {
  if ($('#dmenu')) return closeDropMenu();
  const m = document.createElement('div');
  m.id = 'dmenu';
  m.setAttribute('role', 'menu');
  m.innerHTML = items
    .map((it, i) =>
      it === '-'
        ? '<hr>'
        : `<button class="manage" role="menuitem" data-i="${i}"><span class="mic" aria-hidden="true">${MENU_ICON[it.icon] || ''}</span>${h(it.label)}${it.note ? `<small>${h(it.note)}</small>` : ''}</button>`,
    )
    .join('');
  const cover = document.createElement('div');
  cover.id = 'sitemenu-cover';
  cover.onclick = closeDropMenu;
  document.body.appendChild(cover);
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  m.style.top = `${r.bottom + 6}px`;
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  btn.setAttribute('aria-expanded', 'true');
  m.dataset.btn = btn.id;
  m.onclick = (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    closeDropMenu();
    items[+b.dataset.i].run();
  };
  m.querySelector('button')?.focus();
  setTimeout(() => document.addEventListener('keydown', escDropMenu, true));
}
function closeDropMenu() {
  const m = $('#dmenu');
  if (m) {
    const b = document.getElementById(m.dataset.btn);
    if (b) b.setAttribute('aria-expanded', 'false');
    m.remove();
  }
  $('#sitemenu-cover')?.remove();
  document.removeEventListener('keydown', escDropMenu, true);
}
function escDropMenu(e) {
  if (e.key === 'Escape') closeDropMenu();
}

// Site menu in the top bar: the sites Kumi manages, click one to open it.
async function toggleSiteMenu() {
  const btn = $('#siteBtn');
  if ($('#sitemenu')) return closeSiteMenu();
  let data;
  try {
    data = await api('/api/sites');
  } catch (e) {
    return toast(e.message, true);
  }
  const m = document.createElement('div');
  m.id = 'sitemenu';
  m.setAttribute('role', 'menu');
  m.innerHTML =
    data.sites
      .filter((x) => !x.hidden || x.id === data.active) // hidden sites stay out, but the open one is always listed
      .map(
        (x) =>
          `<div class="srow3 ${x.id === data.active ? 'cur' : ''}" data-id="${h(x.id)}"><button class="nm" data-sm="open" role="menuitem" ${x.exists ? '' : 'disabled'}>${h(x.name)}${x.exists ? '' : '<small>folder missing</small>'}</button></div>`,
      )
      .join('') +
    '<hr><button class="manage" data-sm="manage">Manage sites…</button><button class="manage" data-sm="prefs">Preferences…</button><button class="manage" data-sm="about">About Kumi…</button>';
  // The preview is its own document, so clicks in it never reach this page: a see-through cover over everything catches them.
  const cover = document.createElement('div');
  cover.id = 'sitemenu-cover';
  cover.onclick = closeSiteMenu;
  document.body.appendChild(cover);
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect();
  m.style.left = `${Math.max(8, r.left)}px`;
  m.style.top = `${r.bottom + 6}px`;
  btn.setAttribute('aria-expanded', 'true');
  m.onclick = async (e) => {
    const b = e.target.closest('[data-sm]');
    if (!b) return;
    const id = e.target.closest('.srow3')?.dataset.id;
    closeSiteMenu();
    if (b.dataset.sm === 'open' && id === data.active) return; // already open: just close the menu
    if (b.dataset.sm === 'about') return openAbout({ api, h }).catch((err) => toast(err.message, true));
    if (b.dataset.sm === 'manage') return showSites();
    if (b.dataset.sm === 'prefs') return openPreferences();
    if ((S.dirty || S.styleDraft || S.typed) && !confirm('You have unsaved changes in the open site. Open another site anyway?')) return;
    try {
      await api(`/api/sites/${id}/activate`, { method: 'POST' });
      S.leaving = true; // already asked
      location.reload();
    } catch (err) {
      toast(err.message, true);
    }
  };
  setTimeout(() => {
    document.addEventListener('mousedown', outSiteMenu, true);
    document.addEventListener('keydown', escSiteMenu, true);
  });
}
function closeSiteMenu() {
  $('#sitemenu')?.remove();
  $('#sitemenu-cover')?.remove();
  $('#siteBtn').setAttribute('aria-expanded', 'false');
  document.removeEventListener('mousedown', outSiteMenu, true);
  document.removeEventListener('keydown', escSiteMenu, true);
}
function outSiteMenu(e) {
  if (!e.target.closest('#sitemenu') && !e.target.closest('#siteBtn')) closeSiteMenu();
}
function escSiteMenu(e) {
  if (e.key === 'Escape') closeSiteMenu();
}
// changes made by Claude (the connector)
// The connector writes through the server and bumps a counter; the open editor notices and loads the new version.
// Your own unsaved edits are never replaced without asking, and Claude's change can be undone with Cmd+Z.
// A window or field that is holding on to part of the page. Changes from outside wait until it is closed.
const overlayOpen = () => !$('#modal').hidden || !!document.querySelector('#modal2:not([hidden]), #sites-ov, #tbl-ov, .ask-wrap');
async function syncFromClaude() {
  let r;
  try {
    r = await api('/api/rev');
  } catch {
    return;
  }
  if (S.rev == null) {
    S.rev = r.n;
    return;
  }
  if (r.n === S.rev || overlayOpen() || S.inline) return; // a busy window looks again on the next check
  S.rev = r.n;
  await applyClaude();
}
// Load what changed on disk. Unsaved edits to the open document are only replaced when you ask for it.
async function applyClaude({ discard = false } = {}) {
  $('#claudebar')?.remove();
  try {
    const st = await api('/api/state');
    S.pages = st.pages;
    S.menus = st.menus;
    S.blocks = st.blocks || S.blocks;
    S.media = st.media;
    if (JSON.stringify(st.settings) !== JSON.stringify(S.settings)) {
      S.settings = st.settings; // unsaved Style changes stay: saving writes only what you changed
      if (!S.styleDraft) {
        S.themeVals = null;
        S.ovTried = false;
        S.liveCss = null;
        $('#preview').dataset.sig = '';
        if (S.left === 'style') renderStyle();
      }
    }
    const gone =
      (S.kind === 'page' && !st.pages.some((p) => p.slug === S.slug)) ||
      (S.kind === 'block' && !(st.blocks || []).some((b) => b.id === S.slug));
    if (gone) {
      refreshDocSelect();
      if (S.dirty && !discard) return toast('This was deleted somewhere else. Saving creates it again.', true, 8000);
      return openDoc('page:index');
    }
    const at = `${S.kind}:${S.slug}:${S.docLang}`;
    const fresh = await api(docUrl());
    if (at !== `${S.kind}:${S.slug}:${S.docLang}`) return;
    fresh.layout ||= [];
    if (fresh._rev !== S.docRev || discard) {
      if (S.dirty && !discard) return claudeBar();
      if (JSON.stringify(fresh) !== JSON.stringify(S.doc)) {
        S.hist.push(JSON.stringify(S.doc));
        if (S.hist.length > 120) S.hist.shift();
        S.fut = [];
        S.doc = fresh;
        if (S.sel && !find(S.sel)) S.sel = null;
        S.reviewSig = S.doc.review ? JSON.stringify(S.doc.layout) : null;
        setDirty(false);
        toast('Claude updated this page. Undo (Cmd or Ctrl+Z) reverses it.');
      }
      S.docRev = fresh._rev;
    }
    refreshDocSelect();
    // don't redraw the panel under a field that is being typed in
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) renderAll();
    schedulePreview(true);
  } catch (e) {
    toast(`Could not load Claude's changes: ${e.message}`, true);
  }
}
function claudeBar(message = 'Claude changed this page while you have unsaved edits here.') {
  if ($('#claudebar')) return;
  const b = document.createElement('div');
  b.id = 'claudebar';
  b.innerHTML = `<span>${h(message)}</span><button class="btn small" data-a="load">Load the other version (discard my edits)</button><button class="btn small" data-a="keep">Keep mine</button>`;
  b.onclick = async (e) => {
    const a = e.target.dataset.a;
    if (a === 'load') {
      api(`/api/draft?${docRef()}`, { method: 'DELETE' }).catch(() => {});
      applyClaude({ discard: true });
    } else if (a === 'keep') {
      try {
        S.docRev = (await api(docUrl()))._rev; // the next save may now replace it
        b.remove();
      } catch (err) {
        toast(err.message, true);
      }
    }
  };
  document.body.appendChild(b);
}

// Plugins that add to the editor (see editor/plugin-ui.js). A broken one is mentioned once and the editor carries on.
async function startPluginUi() {
  try {
    const lib = await api('/api/library');
    const problems = await loadPluginUi(lib.plugins || [], {
      h,
      api,
      put,
      toast,
      modal,
      closeModal,
      S,
      change,
      find,
      openDoc,
      refreshDocSelect,
      save,
      renderPanel: () => renderPanel(),
    });
    for (const t of EXT.pageTools) t.bind?.($('#panel'));
    for (const t of EXT.bars) t.bind?.($('#pluginBar'));
    if (problems.length) toast(`A plugin did not start: ${problems[0]}`, true);
  } catch (e) {
    toast(`Plugins did not load: ${e.message}`, true);
  }
}

async function boot() {
  const st = await api('/api/state');
  try {
    prefs = await api('/api/prefs');
  } catch {
    /* the defaults will do */
  }
  $('#siteBtn').onclick = () => toggleSiteMenu();
  if (st.noSite) {
    document.title = 'Kumi';
    return showSites(true);
  }
  const cur = st.sites?.sites.find((x) => x.id === st.sites.active);
  S.siteId = st.sites?.active || null;
  if (cur) {
    S.siteName = cur.name;
    $('#siteName').textContent = cur.name;
    document.title = `${cur.name} · Kumi`;
  }
  Object.assign(S, {
    schema: st.schema,
    settings: st.settings,
    menus: st.menus,
    tags: st.tags,
    blocks: st.blocks || [],
    pages: st.pages,
    media: st.media,
    fontFiles: st.fonts,
    presets: st.presets,
    layouts: st.layouts || [],
    sitePath: st.sitePath,
    themeGroups: st.themeGroups,
    styleLayout: st.styleLayout || [],
  });
  $('#siteBtn').title = `Site folder: ${st.sitePath}\nBuilds to: ${st.output}`;
  await startPluginUi();
  initTags({
    S,
    h,
    api,
    toast,
    modal,
    closeModal,
    find,
    select,
    setProp,
    renderPanel,
    refreshPreview,
    save,
    reopen: () => openDoc(docKey()),
  });
  setupDnd();
  setupPanel();
  setupStyle();
  setInterval(syncFromClaude, 1500);
  const setW = (w) => {
    document.documentElement.style.setProperty('--treew', `${Math.max(240, Math.min(720, w))}px`);
  };
  setW(+localStorage.getItem('pb-treew') || 340);
  $('#splitter').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    $('#splitter').setPointerCapture(e.pointerId);
    document.body.classList.add('resizing');
    const mv = (m) => setW(m.clientX);
    const up = () => {
      $('#splitter').removeEventListener('pointermove', mv);
      $('#splitter').removeEventListener('pointerup', up);
      document.body.classList.remove('resizing');
      localStorage.setItem('pb-treew', Math.round($('#tree').getBoundingClientRect().width));
    };
    $('#splitter').addEventListener('pointermove', mv);
    $('#splitter').addEventListener('pointerup', up);
  });
  $('#splitter').addEventListener('dblclick', () => {
    setW(340);
    localStorage.setItem('pb-treew', 340);
  });

  const setP = (w) => {
    document.documentElement.style.setProperty('--panelw', `${Math.max(280, Math.min(900, w))}px`);
  };
  setP(+localStorage.getItem('pb-panelw') || 340);
  $('#splitter2').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const sp = $('#splitter2');
    sp.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing');
    const mv = (m) => setP(window.innerWidth - m.clientX);
    const up = () => {
      sp.removeEventListener('pointermove', mv);
      sp.removeEventListener('pointerup', up);
      document.body.classList.remove('resizing');
      localStorage.setItem('pb-panelw', Math.round($('#panel').getBoundingClientRect().width));
    };
    sp.addEventListener('pointermove', mv);
    sp.addEventListener('pointerup', up);
  });
  $('#splitter2').addEventListener('dblclick', () => {
    setP(340);
    localStorage.setItem('pb-panelw', 340);
  });

  $('#tree').addEventListener('click', (e) => {
    if (e.target.id === 'addRoot') return addInto(null);
    if (e.target.closest('#linkBtn')) {
      localStorage.setItem('pb-follow', following() ? '0' : '1');
      sendFollow();
      toast(following() ? 'Links are active: clicking one takes you to it.' : 'Links are off: clicking one only selects it.');
      return renderTree();
    }
    if (e.target.closest('#libBtn')) return openLibrary();
    if (e.target.closest('#prevBtn')) {
      localStorage.setItem('pb-treeprev', localStorage.getItem('pb-treeprev') === '0' ? '1' : '0');
      return renderTree();
    }
    const rl = e.target.closest('[data-relayout]');
    if (rl) return changeLayout(rl.dataset.relayout);
    const rs = e.target.closest('[data-rowsel]');
    if (rs) return select(rs.dataset.rowsel);
    const rd = e.target.closest('[data-rowdel]');
    if (rd) {
      const info = find(rd.dataset.rowdel);
      if (!info) return;
      if (!confirmDelete(info.node)) return;
      if (contains(info.node, S.sel)) S.sel = null;
      change(() => info.list.splice(info.index, 1));
      return renderAll();
    }
    const g = e.target.closest('.gap');
    if (g) return addInto(g.dataset.gap || null, +g.dataset.index);
    if (!e.target.closest('.trow')) {
      const c = e.target.closest('.colcell');
      if (c) return select(c.dataset.colid);
      const r = e.target.closest('.rowgrid');
      if (r) return select(r.dataset.rowid);
    }
    nodeActions(e);
  });
  $('#docSelect').addEventListener('change', async (e) => {
    const v = e.target.value;
    if (v === '__new') {
      refreshDocSelect();
      return newPageFlow();
    }
    if (v === '__newblock') {
      refreshDocSelect();
      return newBlockFlow();
    }
    if (v === '__menus') {
      refreshDocSelect();
      return showMenus();
    }
    if (v === '__addr') {
      refreshDocSelect();
      return showAddresses();
    }
    if (v === '__del') {
      refreshDocSelect();
      return deletePageFlow();
    }
    if (S.dirty && !confirm('You have unsaved changes. Switch anyway?')) {
      refreshDocSelect();
      return;
    }
    openDoc(v);
  });
  const newPageFlow = async () => {
    let tpls = [];
    try {
      tpls = (await api('/api/templates')).pages;
    } catch {
      /* no templates: the picker stays empty */
    }
    const saved = (S.layouts || []).filter((x) => x.type === 'page');
    let sel = '',
      pane = 'templates';
    const cards = () => (pane === 'templates' ? cardsHtml(tpls, sel, h, { blank: true }) : savedCardsHtml(saved, sel, h));
    const m = modal(
      'New page',
      `<form id="npForm"><label class="lbl">Page title<input id="npTitle" placeholder="About us" autofocus></label>
      <div class="stabs" id="npTabs" style="margin-top:12px"><button type="button" data-np="templates" class="on">Templates</button><button type="button" data-np="saved">Saved layouts</button></div>
      <div id="npCards">${cards()}</div><div class="err" id="npErr"></div></form>`,
      { wide: true, buttons: [['Create page', 'ok']] },
    );
    bindFilters(m);
    const title = m.querySelector('#npTitle');
    const pick = () => (sel.startsWith('saved:') ? saved.find((x) => `saved:${x.id}` === sel) : tpls.find((x) => x.id === sel));
    m.addEventListener('click', (e) => {
      const t = e.target.closest('[data-np]');
      if (!t) return;
      pane = t.dataset.np;
      m.querySelectorAll('#npTabs button').forEach((b) => b.classList.toggle('on', b === t));
      m.querySelector('#npCards').innerHTML = cards();
      bindFilters(m);
    });
    m.addEventListener('change', (e) => {
      if (e.target.name === 'tpl') {
        sel = e.target.value;
        m.querySelectorAll('.tcard').forEach((c) => c.classList.toggle('on', c.querySelector('input').checked));
        const t = pick();
        if (t && !title.value.trim()) title.placeholder = t.name.replace(/^Home: /, '');
      }
    });
    const create = async () => {
      const t = pick();
      const name = title.value.trim() || (t ? t.name.replace(/^Home: /, '').replace(/ \(.*/, '') : '');
      if (!name) {
        m.querySelector('#npErr').textContent = 'Give the page a title.';
        return;
      }
      try {
        const body = { title: name };
        if (sel.startsWith('saved:')) body.layout = (t?.layout || []).map(cloneNode);
        else if (sel) body.template = sel;
        const r = await api('/api/pages', { method: 'POST', body: JSON.stringify(body) });
        S.pages = (await api('/api/state')).pages;
        closeModal();
        await openDoc(`page:${r.slug}`);
      } catch (e) {
        m.querySelector('#npErr').textContent = e.message;
      }
    };
    m.querySelector('#npForm').onsubmit = (e) => {
      e.preventDefault();
      create();
    };
    m.querySelector('[data-a="ok"]').onclick = create;
    title.focus();
  };
  const deletePageFlow = async () => {
    if (!confirm(`Delete page “${S.doc.title}”? This cannot be undone.`)) return;
    await api(`/api/doc/page/${encodeURIComponent(S.slug)}`, { method: 'DELETE' });
    S.pages = (await api('/api/state')).pages;
    openDoc('page:index');
  };
  const preflightFix = async (fix) => {
    if (fix.type === 'page') {
      if (S.dirty && !(await save())) return;
      if (`${S.kind}:${S.slug}` !== `page:${fix.slug}`) await openDoc(`page:${fix.slug}`);
    } else if (fix.type === 'settings') openSettings(fix.tab || 'site');
    else if (fix.type === 'style') document.querySelector('[data-ltab="style"]')?.click();
    else if (fix.type === 'a11y') auditPanel.open('a11y', { run: true });
    else if (fix.type === 'newpage') newPageFlow();
    else if (fix.type === 'publish') {
      if (S.dirty && !(await save())) return;
      openPublish({ api, h, toast, onPreflight: () => openAudit('pre', true), onSettings: openSettings });
    } else openSettings('publishing');
  };
  // "Accept this word": add it to the site's list of words the spell check allows, and save the settings
  const acceptWords = async (words) => {
    const before = JSON.parse(JSON.stringify(S.settings));
    const have = String(S.settings.spellIgnore || '')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
    S.settings.spellIgnore = [...new Set([...have, ...words])].join('\n');
    S.settings = (await putChanges('/api/settings', before, S.settings)).settings;
  };
  const gotoNode = async (slug, kind, id) => {
    if (S.dirty && !(await save())) return;
    const want = kind === 'page' ? `page:${slug}` : kind;
    if (`${S.kind}:${S.slug}` !== (kind === 'page' ? want : `${kind}:${kind}`)) await openDoc(want);
    if (id) select(id, { scroll: true });
  };
  // The floating Audit panel: Preflight, accessibility and speed. It checks again after each save.
  auditPanel = mountAudit({
    api,
    h,
    toast,
    getState: () => S,
    goto: gotoNode,
    onFix: preflightFix,
    onAccept: acceptWords,
    live: () => prefs.liveAudit,
  });
  const openAudit = async (tab, run) => {
    if (S.dirty && !(await save())) return;
    auditPanel.open(tab, { run });
  };
  $('#preflight').onclick = () =>
    dropMenu($('#preflight'), [
      { icon: 'check', label: 'Preflight check', run: () => openAudit('pre', true) },
      { icon: 'access', label: 'Accessibility scan', run: () => openAudit('a11y', true) },
      { icon: 'speed', label: 'Speed test', note: 'desktop app', run: () => openAudit('speed', false) },
    ]);
  $('#publish').onclick = () =>
    dropMenu($('#publish'), [
      { icon: 'build', label: 'Build site', run: buildSite },
      { icon: 'globe', label: 'Live site audit', run: () => openAudit('live', false) },
      '-',
      {
        icon: 'publish',
        label: 'Publish site…',
        run: async () => {
          if (S.dirty && !(await save())) return;
          openPublish({ api, h, toast, onPreflight: () => openAudit('pre', true), onSettings: openSettings });
        },
      },
    ]);
  $('#undo').onclick = undo;
  $('#redo').onclick = redo;
  $('#save').onclick = saveAll;
  $('#revert').onclick = revertDoc;
  $('#history').onclick = openHistory;
  // Live goes to the real website when everything is published, and to the copy on this computer when it isn't.
  // Option-click (Alt-click on Windows) always opens the local copy.
  $('#openLive').onclick = (e) => {
    const slug = livePageSlug();
    if (LIVE.url && LIVE.slug === slug && !S.dirty && !S.styleDraft && !e.altKey) window.open(LIVE.url, '_blank', 'noopener');
    else window.open(`/live/${slug}.html`, 'pb-live');
  };
  $('#openLive').onmouseenter = $('#openLive').onfocus = refreshLive;
  window.addEventListener('focus', refreshLive);
  document.addEventListener('kumi:published', refreshLive);
  refreshLive();
  $('#openSettings').onclick = () => openSettings();
  initStats({ api, modal });
  // any "Go there now" link in a message opens that section of Site settings
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-gosettings]');
    if (!a) return;
    e.preventDefault();
    openSettings(a.dataset.gosettings);
  });
  $('#devices').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $('#devices .on').classList.remove('on');
    b.classList.add('on');
    $('#frameWrap').style.width = b.dataset.w;
  });
  if (prefs.defaultDevice !== 'desktop') applyDevice(prefs.defaultDevice);
  // the Mac menu bar (Kumi → Preferences…, Help) calls these
  window.kumiPrefs = () => openPreferences();
  window.kumiClaude = () => openConnect({ api, h, toast });
  window.kumiAbout = () => openAbout({ api, h }).catch((err) => toast(err.message, true));

  window.addEventListener('message', (e) => {
    if (e.source !== $('#preview').contentWindow) return; // only the preview frame may speak here
    if (e.data?.pb === 'typing') S.typed = true;
    if (e.data?.pb === 'edited' || e.data?.pb === 'loaded') S.inline = S.typed = false;
    if (e.data?.pb === 'scroll') S.pvY = e.data.y;
    if (e.data?.pb === 'patched') postSelect(false);
    if (e.data?.pb === 'select' && e.data.id && find(e.data.id)) select(e.data.id);
    if (e.data?.pb === 'deselect') select(null); // a pop-up in the preview was closed
    if (e.data?.pb === 'loaded') {
      S.pvLoaded = true;
      sendFollow();
      if (S.hsEdit) setHotspotEdit(S.hsEdit);
      postSelect(false);
      applyLiveCss();
    }
    if (e.data?.pb === 'hover') showTip(e.data);
    if (e.data?.pb === 'hspos' && find(e.data.id)?.node.type === 'hotspot') {
      const n = find(e.data.id).node;
      const x = Math.min(100, Math.max(0, Number(e.data.x))),
        y = Math.min(100, Math.max(0, Number(e.data.y)));
      if (Number.isFinite(x) && Number.isFinite(y))
        change(() => {
          n.props ||= {};
          n.props.x = String(x);
          n.props.y = String(y);
        }, `${n.id}.pos`);
    }
    if (e.data?.pb === 'linkask')
      askText('Link', 'Address (https://…, /page or #anchor). Leave empty to remove the link.', e.data.cur || '').then((u) =>
        $('#preview').contentWindow?.postMessage({ pb: 'linkset', url: u === null ? null : u.trim() }, '*'),
      );
    if (e.data?.pb === 'nav' && following()) navigateTo(e.data.href);
    if (e.data?.pb === 'shared' && (e.data.kind === 'header' || e.data.kind === 'footer')) {
      if (S.dirty && !confirm('You have unsaved changes. Switch anyway?')) return;
      openDoc(S.kind === 'page' && S.doc.lang ? `${e.data.kind}:${S.doc.lang}` : e.data.kind);
    }
    if (e.data?.pb === 'dblclick' && e.data.ie) inlineEditItem(e.data.ie);
    if (e.data?.pb === 'dblclick' && find(e.data.id)?.node.type === 'global' && find(e.data.id).node.props?.block)
      openBlock(find(e.data.id).node.props.block);
    else if (e.data?.pb === 'dblclick' && find(e.data.id)) inlineEdit(e.data.id);
    if (e.data?.pb === 'edited' && e.data.id.includes(':')) {
      if (e.data.html != null) inlineSaveItem(e.data.id, e.data.html);
      const item = e.data.id.split(':')[0];
      if (e.data.next) nextListItem(item);
      else {
        dropEmptyItem(item);
        refreshPreview();
      }
    } else if (e.data?.pb === 'edited' && find(e.data.id)) {
      if (e.data.html != null) inlineSave(e.data.id, e.data.html);
      if (e.data.next) textAfter(e.data.id);
      else {
        dropEmptyItem(e.data.id);
        refreshPreview();
      }
    } // redraw either way, so pills and locks go back to the real page
    if (e.data?.pb === 'addinto' && find(e.data.id)) addInto(e.data.id); // the empty-section / empty-column box
    if (e.data?.pb === 'pick' && find(e.data.id) && /^[a-z_]+$/.test(e.data.key || '')) chooseImageFor(find(e.data.id).node, e.data.key); // the empty picture box
    if (e.data?.pb === 'add' && find(e.data.id)) {
      // the plus under an element: pick something to put right after it
      const at = find(e.data.id);
      if (at.parent) addInto(at.parent.id, at.index + 1);
    }
    if (e.data?.pb === 'action' && find(e.data.id)) {
      const info = find(e.data.id),
        id = e.data.id;
      if (e.data.act === 'select') INLINE[info.node.type] || info.node.type === 'table_builder' ? inlineEdit(id) : select(id);
      else if (e.data.act === 'tree') select(id, { scroll: true });
      else if (e.data.act === 'dup') {
        if (!canCopy(info)) return;
        const c = cloneNode(info.node);
        change(() => info.list.splice(info.index + 1, 0, c));
        select(c.id);
      } else if (e.data.act === 'replace') replaceNode(id);
      else if (e.data.act === 'save') savePreset(info.node);
      else if (e.data.act === 'hide') toggleHide(id);
      else if (e.data.act === 'del') {
        if (!confirmDelete(info.node)) return;
        change(() => info.list.splice(info.index, 1));
        if (S.sel === id || contains(info.node, S.sel)) S.sel = null;
        renderAll();
      }
    }
  });
  window.addEventListener('keydown', (e) => {
    const typing =
      /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) ||
      !!document.activeElement?.isContentEditable ||
      !!document.activeElement?.closest?.('[contenteditable="true"]');
    const mod = e.metaKey || e.ctrlKey;
    // With a dialog open, Undo, Copy, Paste, Duplicate and Delete must not act on the page behind it
    if (overlayOpen() && e.key !== 'Escape') {
      if (mod && e.key === 's') e.preventDefault();
      return;
    }
    if (mod && e.key === 's') {
      e.preventDefault();
      saveAll();
    } else if (mod && e.key === 'z' && !typing) {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
    } else if (mod && e.key === 'c' && !typing && S.sel && !getSelection().toString()) {
      S.clip = JSON.stringify(find(S.sel).node);
      toast('Copied');
    } else if (mod && e.key === 'v' && !typing && S.clip) {
      e.preventDefault();
      const n = cloneNode(JSON.parse(S.clip));
      const t = S.sel && find(S.sel);
      change(() => {
        if (t && canContain(t.node.type, n.type, t.node.id, n)) (t.node.children ||= []).push(n);
        else if (t && canContain(t.parent ? t.parent.type : 'root', n.type, t.parent?.id, n)) t.list.splice(t.index + 1, 0, n);
        else if (n.type === 'section') root().push(n);
        else return toast('Nowhere to paste that here.', true);
      });
      select(n.id, { scroll: true });
    } else if (mod && e.key === 'd' && !typing && S.sel) {
      e.preventDefault();
      const i = find(S.sel);
      if (!canCopy(i)) return;
      const c = cloneNode(i.node);
      change(() => i.list.splice(i.index + 1, 0, c));
      select(c.id);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && S.sel && $('#modal').hidden) {
      e.preventDefault();
      const i = find(S.sel);
      if (!confirmDelete(i.node)) return;
      change(() => i.list.splice(i.index, 1));
      S.sel = null;
      renderAll();
    } else if (e.key === 'Escape' && !$('#modal').hidden) {
      if (!modalGuard || modalGuard()) closeModal();
    } else if (e.key === 'Escape' && !typing && S.sel && !overlayOpen()) select(null);
  });
  window.addEventListener('beforeunload', (e) => {
    if (!S.leaving && (S.dirty || S.styleDraft || S.typed)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  window.addEventListener('unhandledrejection', (e) => toast(e.reason?.message || 'Something went wrong.', true, 6000));
  await openDoc('page:index');
  // "Settings" on another site in Your sites: that site was just opened, so show its settings now.
  if (sessionStorage.getItem('kumi.openSettings')) {
    sessionStorage.removeItem('kumi.openSettings');
    openSettings('publishing');
  }
  loadIcons().then(() => S.sel && renderPanel()); // the icon previews in the panel need the drawings
}
boot().catch((e) => {
  document.body.insertAdjacentHTML('afterbegin', `<pre style="color:#c00;padding:20px">${h(e.stack)}</pre>`);
});
