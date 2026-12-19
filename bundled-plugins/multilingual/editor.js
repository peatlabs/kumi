/* global confirm */
// The editor side of the Multiple languages plugin: a Languages section in Site settings, and language fields on every page.
import { COMMON, CODE, languagesOf, isMulti, pageLang, defaultCode, nameOf, translationSlug } from './editor/shared.js';

export default (kumi) => {
  const { h, api, put, toast, S, change, openDoc } = kumi;

  // ---- Site settings → Languages ----
  kumi.settingsSection({
    id: 'languages',
    label: 'Languages',
    icon: 'globe',
    keywords: 'language languages translate translation multilingual hreflang french german spanish folder switcher rtl',
    render({ s, card }) {
      const d = defaultCode(s);
      const extra = s.languages || [];
      const used = new Set([d, ...extra.map((l) => l.code)]);
      const rows = extra
        .map(
          (l, i) => `<div data-ml-row="${i}" style="display:flex;gap:8px;margin-bottom:6px;align-items:center">
            <input data-ml="code" value="${h(l.code)}" aria-label="Language code" style="max-width:90px" placeholder="fr">
            <input data-ml="name" value="${h(l.name || '')}" aria-label="Name as visitors see it" style="flex:1;min-width:0" placeholder="${h(COMMON[l.code] || 'Name')}">
            <button type="button" class="btn" style="flex:none" data-ml-del="${i}" title="Remove this language">Remove</button></div>`,
        )
        .join('');
      const options = Object.entries(COMMON)
        .filter(([c]) => !used.has(c))
        .map(([c, n]) => `<option value="${c}">${h(n)} (${c})</option>`)
        .join('');
      return `<h3 class="sh">Languages</h3>
        <p class="slead">Each language version of a page is its own page, tied to the others as a translation. Visitors choose with a Language switcher element.</p>
        ${card({
          ic: 'globe',
          title: 'Default language',
          desc: 'The language of the pages with no other language set. Change it in General → Language.',
          body: `<div class="pathshow">${h(nameOf(d, s))} (${h(d)})</div>`,
        })}
        ${card({
          ic: 'plus',
          title: 'Other languages',
          desc: 'Their pages live in a folder named after the code, such as fr/about. Use the code in page addresses and in menus named like main.fr.',
          body: `${rows || '<p class="hint">No other languages yet.</p>'}
            <div class="field" style="margin-top:10px"><span class="row2"><select id="mlAdd"><option value="">Add a language…</option>${options}</select></span><span class="row2" style="margin-top:6px"><input id="mlOther" placeholder="Other code, such as pt-BR" style="max-width:220px"><button type="button" class="btn" id="mlOtherAdd">Add</button></span></div>
            <p class="hint">Translation pages for the default language start from a copy: open a page, then use <b>Translations</b> in its page settings. Also add the sitemap address under Pages and addresses so hreflang tags can be written.</p>`,
        })}`;
    },
    bind(root, { s, redraw }) {
      s.languages = (s.languages || []).map((l) => ({ ...l }));
      const add = (code, name) => {
        if (!CODE.test(code) || code === defaultCode(s) || s.languages.some((l) => l.code === code))
          return toast('Use a new language code such as fr or pt-BR.', true);
        s.languages.push({ code, name: name || COMMON[code] || code });
        redraw();
      };
      root.addEventListener('change', (e) => {
        const t = e.target;
        if (t.id === 'mlAdd' && t.value) {
          add(t.value, '');
        }
        const row = t.closest?.('[data-ml-row]');
        if (row && t.dataset.ml) {
          const l = s.languages[+row.dataset.mlRow];
          l[t.dataset.ml] = t.value.trim();
        }
      });
      root.addEventListener('click', (e) => {
        if (e.target.id === 'mlOtherAdd') return add(root.querySelector('#mlOther').value.trim(), '');
        const del = e.target.closest('[data-ml-del]');
        if (!del) return;
        s.languages.splice(+del.dataset.mlDel, 1);
        redraw();
      });
    },
  });

  // ---- Page settings: language and translations ----
  const stamp = () => Math.random().toString(36).slice(2, 8);
  kumi.pageFields({
    render({ doc, S: st, slug }) {
      const s = st.settings;
      if (!isMulti(s)) return '';
      const langs = languagesOf(s);
      const mine = pageLang(doc, s);
      const group = doc.group;
      const rows = langs
        .filter((l) => l.code !== mine)
        .map((l) => {
          const other = group ? st.pages.find((p) => p.slug !== slug && p.group === group && pageLang(p, s) === l.code) : null;
          return `<div class="mltr"><span>${h(l.name)}</span>${
            other
              ? `<button type="button" class="btn" data-ml-open="${h(other.slug)}">${h(other.title || other.slug)} → open</button>`
              : `<button type="button" class="btn" data-ml-create="${h(l.code)}">Create a ${h(l.name)} version</button>`
          }</div>`;
        })
        .join('');
      return `<div class="field"><label class="lbl"><span>Language</span></label><select data-page="lang"><option value="">${h(nameOf(defaultCode(s), s))} (default)</option>${langs
        .filter((l) => !l.isDefault)
        .map((l) => `<option value="${h(l.code)}" ${doc.lang === l.code ? 'selected' : ''}>${h(l.name)}</option>`)
        .join('')}</select></div>
        <div class="field"><label class="lbl"><span>Translations</span></label><div class="ctl mlbox">${rows}</div>
        <div class="hint">A new version starts as a copy of this page, with its address in the language folder. Pages are tied together so visitors and search engines find the matching one.</div></div>`;
    },
  });
  // The header, footer and global blocks: one version per language
  const docValue = (kind, code) => (kind === 'block' ? `block:${S.slug}${code ? ':' + code : ''}` : `${kind}${code ? ':' + code : ''}`);
  kumi.docFields({
    render({ S: st, lang, doc }) {
      const s = st.settings;
      if (!isMulti(s)) return '';
      const langs = languagesOf(s);
      const opts = langs
        .map(
          (l) =>
            `<option value="${l.isDefault ? '' : h(l.code)}" ${(l.isDefault ? '' : l.code) === lang ? 'selected' : ''}>${h(l.name)}${l.isDefault ? ' (default)' : ''}</option>`,
        )
        .join('');
      const name = nameOf(lang || defaultCode(s), s);
      const note = !lang
        ? `The default version. Pages in other languages use it until they get a version of their own.`
        : doc.translated
          ? `The ${h(name)} version. Pages in ${h(name)} use it.`
          : `No ${h(name)} version yet: this is a copy of the default. Change it and save to create the version. Until then ${h(name)} pages use the default.`;
      return `<div class="field"><label class="lbl"><span>Language version</span></label><select data-ml-doclang>${opts}</select><div class="hint">${note}</div>${
        lang && doc.translated
          ? `<button type="button" class="btn small" data-ml-undoc style="margin-top:8px">Remove this version</button>`
          : ''
      }</div>`;
    },
  });
  kumi.pageTools({
    bind(panel) {
      panel.addEventListener('change', async (e) => {
        const sel = e.target.closest?.('[data-ml-doclang]');
        if (!sel) return;
        if (S.dirty && !confirm('You have unsaved changes. Switch anyway?')) return kumi.renderPanel();
        await openDoc(docValue(S.kind, sel.value));
      });
      panel.addEventListener('click', async (e) => {
        if (!e.target.closest('[data-ml-undoc]')) return;
        if (!confirm('Remove this language version? Pages in this language will use the default version.')) return;
        try {
          await api(
            `/api/doc/${S.kind}${S.kind === 'block' ? '/' + encodeURIComponent(S.slug) : ''}?lang=${encodeURIComponent(S.docLang)}`,
            { method: 'DELETE' },
          );
          await openDoc(docValue(S.kind, S.docLang));
          toast('Removed');
        } catch (err) {
          toast(err.message, true);
        }
      });
    },
  });
  // A new language version of the open page: a copy in the language folder, tied to this page
  const createTranslation = async (code) => {
    if (S.kind !== 'page') return;
    const s = S.settings;
    try {
      if (!S.doc.group) change(() => (S.doc.group = `g${stamp()}${stamp()}`));
      await kumi.save();
      const slug = translationSlug(S.slug, pageLang(S.doc, s), code, s);
      const copy = { ...JSON.parse(JSON.stringify(S.doc)), slug, lang: code === defaultCode(s) ? '' : code };
      delete copy.review;
      await put(`/api/doc/page/${encodeURIComponent(slug)}`, copy);
      S.pages = (await api('/api/state')).pages;
      await openDoc(`page:${slug}`);
      toast(`Created ${nameOf(code, s)} version: ${slug}`);
    } catch (err) {
      toast(err.message, true);
    }
  };
  kumi.pageTools({
    bind(panel) {
      panel.addEventListener('click', (e) => {
        const open = e.target.closest('[data-ml-open]');
        if (open) return openDoc(`page:${open.dataset.mlOpen}`);
        const mk = e.target.closest('[data-ml-create]');
        if (!mk) return;
        mk.disabled = true;
        createTranslation(mk.dataset.mlCreate).finally(() => (mk.disabled = false));
      });
    },
  });

  // Language tabs above the preview: flip between the versions of this page (or of the header, footer or block)
  kumi.pageBar({
    render({ S: st, kind, lang, doc }) {
      const s = st.settings;
      if (!isMulti(s)) return '';
      const langs = languagesOf(s);
      const here = kind === 'page' ? pageLang(doc, s) : lang || defaultCode(s);
      const chips = langs
        .map((l) => {
          if (l.code === here) return `<button type="button" class="mltab on" aria-current="true">${h(l.name)}</button>`;
          if (kind !== 'page')
            return `<button type="button" class="mltab" data-ml-go="${l.isDefault ? '' : h(l.code)}">${h(l.name)}</button>`;
          const other = doc.group ? st.pages.find((p) => p.slug !== st.slug && p.group === doc.group && pageLang(p, s) === l.code) : null;
          return other
            ? `<button type="button" class="mltab" data-ml-open="${h(other.slug)}">${h(l.name)}</button>`
            : `<button type="button" class="mltab new" data-ml-create="${h(l.code)}" title="Create the ${h(l.name)} version of this page">+ ${h(l.name)}</button>`;
        })
        .join('');
      return `<style>.mltab{border:1px solid #b9bec9;background:#fff;border-radius:14px;padding:3px 12px;font:inherit;cursor:pointer;color:#333}.mltab.on{background:#1e87f0;border-color:#1e87f0;color:#fff;cursor:default}.mltab.new{border-style:dashed;color:#666}.mltab:hover:not(.on){border-color:#1e87f0}</style><span style="color:#555;margin-right:4px">Language</span>${chips}`;
    },
    bind(bar) {
      bar.addEventListener('click', async (e) => {
        const open = e.target.closest('[data-ml-open]');
        const go = e.target.closest('[data-ml-go]');
        const mk = e.target.closest('[data-ml-create]');
        if (!open && !go && !mk) return;
        if (mk) return void (await createTranslation(mk.dataset.mlCreate)); // saves the page first
        if (S.dirty && !confirm('You have unsaved changes. Switch anyway?')) return;
        if (open) return openDoc(`page:${open.dataset.mlOpen}`);
        if (go) return openDoc(docValue(S.kind, go.dataset.mlGo));
      });
    },
  });
};
