// The tag box on grid and gallery items, and the dialogs for the site's tag list.
// The list (name + color per tag, plus how {{tags}} is drawn) is in S.tags. See editor/tags.js.
import { TAG_COLORS, TAG_LOOKS, SEPARATORS, colorById, parseTags, joinTags, tagSlug, tagsLess, normalizeTags } from '/editor/tags.js';

let X = null; // the editor's own helpers, handed over once by app.js

export function initTags(helpers) {
  X = helpers;
  if (!document.getElementById('kumi-tags-css')) {
    const st = document.createElement('style');
    st.id = 'kumi-tags-css';
    st.textContent = tagsLess();
    document.head.append(st);
  }
}

const reg = () => (X.S.tags ||= normalizeTags());
const pill = (t, extra = '') =>
  `<span class="kt kt-${colorById(reg().tags[t.slug]?.color).id}"${extra}>${X.h(reg().tags[t.slug]?.name || t.label)}</span>`;

// The field in the panel: this item's tags as colored chips, a box to add more, and a way to open the list.
export function tagFieldHtml(node, k, f, value) {
  const { h } = X;
  const mine = parseTags(value);
  const known = Object.entries(reg().tags).filter(([s]) => !mine.some((t) => t.slug === s));
  const chips = mine
    .map(
      (t) =>
        `<span class="tagchip"><button type="button" class="tagname" data-tagedit="${h(t.slug)}" title="Change the color of “${h(t.label)}”, rename it or delete it">${pill(t)}</button><button type="button" class="tagx" data-tagrm="${h(t.slug)}" aria-label="Remove ${h(t.label)} from this item" title="Remove from this item">×</button></span>`,
    )
    .join('');
  return `<div class="field"><label class="lbl" for="f_${k}"><span>${h(f.label)}</span><span class="lblr"><button type="button" class="info" data-info title="More about this">i</button></span></label>
    <div class="tagbox" data-tagbox="${k}">${chips}<input id="f_${k}" class="taginput" data-taginput autocomplete="off" placeholder="${mine.length ? 'Add a tag' : h(f.placeholder || 'Add a tag')}" aria-label="Add a tag"></div>
    <div class="tagsug" data-tagsug hidden>${known.map(([s, t]) => `<button type="button" data-tagpick="${h(s)}">${pill({ slug: s, label: t.name })}</button>`).join('')}</div>
    <div class="row2 tagtools"><button type="button" class="btn small" data-tagmanage>All tags…</button></div>
    ${f.hint ? `<div class="hint" hidden>${h(f.hint)}</div>` : ''}</div>`;
}

async function saveList() {
  X.S.tags = normalizeTags(await X.api('/api/tags', { method: 'PUT', body: JSON.stringify(reg()) }));
  X.refreshPreview();
}

// the next color in turn, so new tags don't all look the same
const nextColor = () => TAG_COLORS[1 + (Object.keys(reg().tags).length % (TAG_COLORS.length - 1))].id;

async function addTag(node, k, text) {
  const t = parseTags(text)[0];
  if (!t) return;
  const have = parseTags(node.props?.[k]);
  if (have.some((x) => x.slug === t.slug)) return;
  const r = reg();
  let label = t.label;
  if (r.tags[t.slug]) label = r.tags[t.slug].name;
  else {
    r.tags[t.slug] = { name: t.label, color: nextColor() };
    await saveList().catch((e) => X.toast(e.message, true));
  }
  X.setProp(node, k, joinTags([...have, { slug: t.slug, label }]));
  X.renderPanel();
  document.querySelector('[data-taginput]')?.focus();
}

function showSuggestions(box, q) {
  const list = box.closest('.field').querySelector('[data-tagsug]');
  const want = tagSlug(q);
  let any = false;
  for (const b of list.children) {
    const show = !want || b.dataset.tagpick.includes(want);
    b.hidden = !show;
    any ||= show;
  }
  list.hidden = !any;
}

export function bindTagEvents(panel) {
  const nodeOf = () => X.find(X.S.sel)?.node;
  panel.addEventListener('focusin', (e) => {
    const inp = e.target.closest('[data-taginput]');
    if (inp) showSuggestions(inp, inp.value);
  });
  panel.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-taginput]');
    if (inp) {
      showSuggestions(inp, inp.value);
      if (inp.value.includes(',')) {
        const node = nodeOf();
        const parts = inp.value.split(',');
        inp.value = parts.pop();
        if (node) parts.reduce((p, t) => p.then(() => addTag(node, inp.closest('[data-tagbox]').dataset.tagbox, t)), Promise.resolve());
      }
    }
  });
  panel.addEventListener('keydown', (e) => {
    const inp = e.target.closest('[data-taginput]');
    if (!inp) return;
    const node = nodeOf();
    const k = inp.closest('[data-tagbox]').dataset.tagbox;
    if (e.key === 'Enter') {
      e.preventDefault();
      const v = inp.value;
      inp.value = '';
      if (node && v.trim()) addTag(node, k, v);
    } else if (e.key === 'Backspace' && !inp.value && node) {
      const have = parseTags(node.props?.[k]);
      if (have.length) {
        X.setProp(node, k, joinTags(have.slice(0, -1)));
        X.renderPanel();
      }
    } else if (e.key === 'Escape' && inp.value) {
      inp.value = '';
      showSuggestions(inp, '');
      e.stopPropagation();
    }
  });
  panel.addEventListener('focusout', (e) => {
    const box = e.target.closest?.('[data-tagbox]');
    if (!box) return;
    // a tag typed and left in the box counts when you leave it
    const inp = box.querySelector('[data-taginput]');
    const next = e.relatedTarget;
    if (next?.closest?.('[data-tagsug]')) return; // clicking a suggestion
    const list = box.closest('.field').querySelector('[data-tagsug]');
    if (list) list.hidden = true;
    const node = nodeOf();
    const v = inp.value;
    inp.value = '';
    if (node && v.trim()) addTag(node, box.dataset.tagbox, v);
  });
  panel.addEventListener('click', (e) => {
    const node = nodeOf();
    const pick = e.target.closest('[data-tagpick]');
    if (pick && node) {
      const box = pick.closest('.field').querySelector('[data-tagbox]');
      addTag(node, box.dataset.tagbox, reg().tags[pick.dataset.tagpick]?.name || pick.dataset.tagpick);
      return;
    }
    const rm = e.target.closest('[data-tagrm]');
    if (rm && node) {
      const k = rm.closest('[data-tagbox]').dataset.tagbox;
      X.setProp(node, k, joinTags(parseTags(node.props?.[k]).filter((t) => t.slug !== rm.dataset.tagrm)));
      X.renderPanel();
      return;
    }
    const ed = e.target.closest('[data-tagedit]');
    if (ed) return void openTagEdit(ed.dataset.tagedit);
    if (e.target.closest('[data-tagmanage]')) return void openTagManager();
  });
}

// how many items use each tag: the open page is saved first, because the count is read from the saved files
async function usage() {
  if (X.S.dirty) await X.save();
  return X.api('/api/tags/usage');
}
const items = (n) => (n === 1 ? '1 item' : `${n} items`);

// the open page is read again after the files changed under it
async function reload() {
  const was = X.S.sel;
  await X.reopen();
  if (was && X.find(was)) X.select(was);
}

export async function openTagEdit(slug) {
  const { h } = X;
  const t = reg().tags[slug] || { name: slug.replace(/-/g, ' '), color: 'gray' };
  if (!reg().tags[slug]) {
    reg().tags[slug] = t;
    await saveList().catch(() => {});
  }
  const uses = (await usage().catch(() => ({})))[slug] || 0;
  const swatches = () =>
    TAG_COLORS.map(
      (c) =>
        `<button type="button" class="tagsw ${reg().tags[slug]?.color === c.id ? 'on' : ''}" data-tagcolor="${c.id}" style="background:${c.bg};color:${c.fg}" title="${c.name}" aria-label="${c.name}" aria-pressed="${reg().tags[slug]?.color === c.id}">Aa</button>`,
    ).join('');
  const m = X.modal(
    'Tag',
    `<div class="field"><label class="lbl" for="tagName"><span>Name</span></label><div class="row2"><input id="tagName" value="${h(t.name)}"><button type="button" class="btn" data-a="rename">Rename</button></div></div>
     <div class="field"><label class="lbl"><span>Color</span></label><div class="tagsws" id="tagSws">${swatches()}</div></div>
     <p class="hint">Used on ${items(uses)}. The name and color are the same everywhere.</p>`,
    {
      buttons: [
        ['Delete tag', 'del', 'danger'],
        ['Done', 'close', 'primary'],
      ],
    },
  );
  m.onclick = async (e) => {
    if (e.target === m || e.target.closest('[data-close], [data-a="close"]')) return X.closeModal();
    const sw = e.target.closest('[data-tagcolor]');
    if (sw) {
      reg().tags[slug].color = sw.dataset.tagcolor;
      m.querySelector('#tagSws').innerHTML = swatches();
      await saveList().catch((er) => X.toast(er.message, true));
      return X.renderPanel();
    }
    const a = e.target.closest('[data-a]')?.dataset.a;
    try {
      if (a === 'rename') {
        const name = m.querySelector('#tagName').value.trim().replace(/\s+/g, ' ');
        if (!name) return X.toast('Give the tag a name.', true);
        const to = tagSlug(name);
        if (to !== slug && reg().tags[to]) return X.toast(`There is already a tag called “${reg().tags[to].name}”.`, true);
        if (X.S.dirty && !(await X.save())) return;
        const r = await X.api('/api/tags/rewrite', { method: 'POST', body: JSON.stringify({ from: slug, to: name }) });
        X.S.tags = normalizeTags(r.tags);
        X.closeModal();
        await reload();
        X.toast(r.items ? `Renamed on ${items(r.items)}` : 'Renamed');
      } else if (a === 'del') {
        if (uses && !confirmDelete(m, t.name, uses)) return;
        if (X.S.dirty && !(await X.save())) return;
        const r = await X.api('/api/tags/rewrite', { method: 'POST', body: JSON.stringify({ from: slug, to: null }) });
        X.S.tags = normalizeTags(r.tags);
        X.closeModal();
        await reload();
        X.toast(r.items ? `Deleted. Removed from ${items(r.items)}` : 'Deleted');
      }
    } catch (er) {
      X.toast(er.message, true);
    }
  };
}

// a second click on Delete confirms, so a tag that is in use is never lost by accident
function confirmDelete(m, name, uses) {
  const b = m.querySelector('[data-a="del"]');
  if (b.dataset.sure) return true;
  b.dataset.sure = '1';
  b.textContent = `Delete from ${items(uses)}`;
  m.querySelector('.hint').textContent = `“${name}” will be removed from ${items(uses)}. Click again to delete it.`;
  return false;
}

export async function openTagManager() {
  const { h } = X;
  const counts = await usage().catch(() => ({}));
  const all = Object.entries(reg().tags).sort((a, b) => a[1].name.localeCompare(b[1].name, undefined, { sensitivity: 'base' }));
  const body = () => {
    const op = reg().options;
    return `<h4 class="tagh">The {{tags}} token</h4>
    <p class="hint">Put <code>{{tags}}</code> in an item’s Meta line, the bottom of its Content or any text, and it shows that item’s tags.</p>
    <div class="field"><label class="lbl"><span>Look</span></label><div class="seg" data-tagopt="look">${TAG_LOOKS.map(([id, name]) => `<button type="button" data-v="${id}" class="${op.look === id ? 'on' : ''}">${h(name)}</button>`).join('')}</div></div>
    ${op.look === 'one' ? `<div class="field"><label class="lbl"><span>Color</span></label><div class="tagsws">${TAG_COLORS.map((c) => `<button type="button" class="tagsw ${op.color === c.id ? 'on' : ''}" data-tagopt="color" data-v="${c.id}" style="background:${c.bg};color:${c.fg}" title="${c.name}" aria-label="${c.name}">Aa</button>`).join('')}</div></div>` : ''}
    ${op.look === 'plain' ? `<div class="field"><label class="lbl"><span>Separator</span></label><div class="seg" data-tagopt="sep">${SEPARATORS.map(([s, name]) => `<button type="button" data-v="${h(s)}" class="${op.sep === s ? 'on' : ''}">${h(name)}</button>`).join('')}</div></div>` : ''}
    <h4 class="tagh">All tags</h4>
    ${all.length ? `<div class="taglist">${all.map(([s, t]) => `<button type="button" class="tagrow" data-tagedit="${h(s)}">${pill({ slug: s, label: t.name })}<small>${items(counts[s] || 0)}</small></button>`).join('')}</div>` : '<p class="hint">No tags yet. Type one in an item’s Tags box and it appears here.</p>'}`;
  };
  const m = X.modal('Tags', `<div id="tagMgr">${body()}</div>`, { buttons: [['Done', 'close', 'primary']] });
  m.onclick = async (e) => {
    if (e.target === m || e.target.closest('[data-close], [data-a="close"]')) return X.closeModal();
    const ed = e.target.closest('[data-tagedit]');
    if (ed) return void openTagEdit(ed.dataset.tagedit);
    const opt = e.target.closest('[data-tagopt] [data-v], [data-tagopt][data-v]');
    if (opt) {
      const key = (opt.closest('[data-tagopt]') || opt).dataset.tagopt;
      reg().options[key] = opt.dataset.v;
      m.querySelector('#tagMgr').innerHTML = body();
      await saveList().catch((er) => X.toast(er.message, true));
    }
  };
}
