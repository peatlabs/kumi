import { bindFilters, cardsHtml } from './templates-ui.js';
// Drawings from UIkit's icon set (MIT, YOOtheme GmbH).
const ICONS = {
  cog: '<circle cx="10" cy="10" r="3.31"/><path d="M18.49,12.29 L16.2,16.24 C15.32,15.5 14.19,15.28 13.3,15.79 C12.43,16.29 12.05,17.37 12.25,18.5 L7.74,18.5 C7.94,17.37 7.55,16.3 6.68,15.79 C5.8,15.27 4.66,15.49 3.77,16.24 L1.5,12.29 C2.57,11.87 3.32,11 3.32,9.99 C3.31,8.98 2.57,8.12 1.5,7.72 L3.77,3.78 C4.65,4.52 5.79,4.74 6.69,4.23 C7.56,3.72 7.94,2.64 7.74,1.5 L12.26,1.5 C12.07,2.64 12.44,3.71 13.31,4.22 C14.21,4.73 15.34,4.52 16.23,3.79 L18.49,7.71 C17.4,8.12 16.66,8.99 16.67,10.01 C16.67,11.02 17.42,11.88 18.49,12.29 Z"/>',
  upload:
    '<line x1="10" y1="15.17" x2="10" y2="3.17"/><polyline points="13.84 6.63 10 2.8 6.16 6.64"/><line x1="3.5" y1="17.5" x2="16.5" y2="17.5"/>',
  eye: '<circle cx="10" cy="10" r="3.45"/><path d="m19.5,10c-2.4,3.66-5.26,7-9.5,7s-7.1-3.34-9.49-7C2.89,6.34,5.75,3,9.99,3s7.11,3.34,9.5,7Z"/>',
  eyeSlash:
    '<path d="m7.56,7.56c.62-.62,1.49-1.01,2.44-1.01,1.91,0,3.45,1.54,3.45,3.45,0,.95-.39,1.82-1.01,2.44"/><path d="m19.5,10c-2.4,3.66-5.26,7-9.5,7s-7.1-3.34-9.49-7C2.89,6.34,5.75,3,9.99,3s7.11,3.34,9.5,7Z"/><line x1="2.5" y1="2.5" x2="17.5" y2="17.5"/>',
  trash:
    '<polyline points="6.5 3 6.5 1.5 13.5 1.5 13.5 3"/><polyline points="4.5 4 4.5 18.5 15.5 18.5 15.5 4"/><line x1="8.5" y1="7" x2="8.5" y2="16"/><line x1="11.5" y1="7" x2="11.5" y2="16"/><line x1="2" y1="3.5" x2="18" y2="3.5"/>',
};
const iconBtn = (act, ic, label, off = false) =>
  `<button class="btn small sicon" data-a="${act}" title="${label}" aria-label="${label}" ${off ? 'disabled' : ''}><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true">${ICONS[ic]}</svg></button>`;
// The Sites screen: the list of sites Kumi manages, each with a source folder (what you edit)
// and an output folder (the built files you upload or push).
export function openSites({ api, h, toast, dirty, leave = () => {}, forced = false, onSettings = () => {} }) {
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  let data = null,
    mode = 'list',
    editing = null,
    tpls = null,
    tplSel = '';

  const close = () => ov.remove();
  const pick = async (prompt) => (await api('/api/pick-folder', { method: 'POST', body: JSON.stringify({ prompt }) })).path;

  async function load() {
    data = await api('/api/sites');
    try {
      tpls = (await api('/api/templates')).sites;
    } catch {
      tpls = [];
    }
    draw();
  }

  function drawList() {
    const rows =
      data.sites
        .map(
          (s) => `<div class="srow ${s.id === data.active ? 'on' : ''}" data-id="${h(s.id)}">
      <div class="sinfo"><b>${h(s.name)}</b>${s.id === data.active ? ' <span class="pill">open</span>' : ''}${!s.exists ? ' <span class="pill bad">folder missing</span>' : ''}${s.hidden ? ' <span class="pill">hidden from menu</span>' : ''}
        <small>Edit: ${h(s.source)}</small><small>Build to: ${h(s.output)}</small></div>
      <div class="sbtn">${s.id === data.active ? '' : `<button class="btn small primary" data-a="open" ${s.exists ? '' : 'disabled'}>Open</button>`}${iconBtn(
        'settings',
        'cog',
        s.id === data.active ? 'Site settings' : 'Open this site and its settings',
        !s.exists,
      )}${iconBtn('share', 'upload', 'Share: save this site as one .kumisite file')}${iconBtn(
        'hide',
        s.hidden ? 'eyeSlash' : 'eye',
        s.hidden ? 'Show in the site menu' : 'Hide from the site menu',
      )}${iconBtn('remove', 'trash', 'Remove from this list (your files are kept)')}</div>
    </div>`,
        )
        .join('') || '<div class="empty">No sites yet. Create a new site or add a folder you already have.</div>';
    const form = mode === 'list' ? '' : formHtml();
    ov.innerHTML = `<div class="sites-win${mode === 'new' ? ' tall' : ''}" role="dialog" aria-modal="true" aria-label="Sites">
      <header><b>Your sites</b><span class="grow"></span>${forced ? '' : '<button class="btn small" data-a="close">✕</button>'}</header>
      <div class="sbody">${
        mode === 'list'
          ? `<div class="slist">${rows}</div><div class="sfoot"><button class="btn primary" data-a="new">+ New site</button><button class="btn" data-a="existing">Add existing folder</button><button class="btn" data-a="openshared" title="Open a .kumisite file someone (or you) shared">Open shared site…</button><button class="btn" data-a="installpack" title="Add the templates from a .kumipack file to the New site and New page choosers">Install template pack…</button></div>
      <p class="hint">Removing a site only takes it off this list. Your files are never deleted.</p>`
          : form
      }</div></div>`;
    bindFilters(ov);
  }

  function formHtml() {
    const s = editing || {};
    const isNew = mode === 'new';
    const title = isNew ? 'New site' : 'Add an existing site folder';
    return `<form id="sform" autocomplete="off">
      <div class="sform-scroll">
      <div class="sform-top">
      <h3>${title}</h3>
      <label>Name<input name="name" value="${h(s.name || '')}" placeholder="My site" required></label>
      <label>Source folder <small>(where Kumi keeps this site's pages, media and settings)</small>
        <span class="row2"><input name="source" value="${h(s.source || '')}" placeholder="${/win/i.test(navigator.platform) ? 'C:\\Users\\you\\Sites\\my-site' : '/Users/you/Sites/my-site'}" required><button class="btn small" type="button" data-pick="source">Choose…</button></span></label>
      <label>Output folder <small>(where the finished site is built, ready to upload or push)</small>
        <span class="row2"><input name="output" value="${h(s.output || '')}" placeholder="Leave empty to use “dist” inside the source folder"><button class="btn small" type="button" data-pick="output">Choose…</button></span></label>
      </div>
      ${isNew && tpls?.length ? `<div class="sform-pick"><div class="lbl2">Start from</div>${cardsHtml(tpls, tplSel, h, { blank: true })}</div>` : ''}
      </div>
      <div class="sform-foot">
      ${isNew ? '<p class="hint">If the source folder is empty or doesn\'t exist yet, Kumi creates a starter site there.</p>' : ''}
      <div class="err" id="serr"></div>
      <div class="sfoot"><button class="btn" type="button" data-a="back">Back</button><button class="btn primary" type="submit">${isNew ? 'Create site' : 'Add site'}</button></div>
      </div></form>`;
  }
  ov.addEventListener('change', (e) => {
    if (e.target.name === 'tpl') {
      tplSel = e.target.value;
      ov.querySelectorAll('.tcard').forEach((c) => c.classList.toggle('on', c.querySelector('input').checked));
    }
  });
  function draw() {
    drawList();
  }

  ov.addEventListener('click', async (e) => {
    if (e.target.name === 'tpl') return;
    const a = e.target.closest('[data-a]')?.dataset.a;
    const id = e.target.closest('.srow')?.dataset.id;
    const pk = e.target.closest('[data-pick]');
    if (pk) {
      const f = pk.dataset.pick,
        form = ov.querySelector('#sform');
      const p = await pick(f === 'source' ? "Choose the site's source folder" : 'Choose the output folder');
      if (p) {
        form.elements[f].value = p;
        if (f === 'source' && !form.elements.name.value) form.elements.name.value = p.split(/[\\/]/).pop();
      } else toast('Type the folder path, or use the desktop app to choose it.', false);
      return;
    }
    if (a === 'share') {
      const s = data.sites.find((x) => x.id === id);
      const dir = await pick(`Choose where to save “${s.name}” as a .kumisite file`);
      if (!dir) return;
      if (
        s.id === data.active &&
        dirty() &&
        !confirm('You have unsaved changes. The shared file only includes what is saved. Share anyway?')
      )
        return;
      try {
        const r = await api(`/api/sites/${id}/export`, { method: 'POST', body: JSON.stringify({ folder: dir }) });
        toast(
          `Saved ${r.file.split(/[\\/]/).pop()} (${(r.bytes / 1048576).toFixed(1)} MB). It holds your pages, media and settings, not passwords.`,
          true,
        );
      } catch (err) {
        toast(h(err.message), false);
      }
      return;
    }
    if (a === 'openshared') {
      const file = (await api('/api/pick-file', { method: 'POST', body: JSON.stringify({ prompt: 'Choose a .kumisite file' }) })).path;
      if (!file) return;
      try {
        const info = await api('/api/kumisite/inspect', { method: 'POST', body: JSON.stringify({ file }) });
        const dir = await pick('Choose the folder to put the site in (Kumi makes a new folder inside it)');
        if (!dir) return;
        if (
          !confirm(
            `Open “${info.name}”?\n\n${info.pages} pages, ${info.files} files, ${(info.bytes / 1048576).toFixed(1)} MB. It will be unpacked into a new folder inside:\n${dir}`,
          )
        )
          return;
        const r = await api('/api/kumisite/import', { method: 'POST', body: JSON.stringify({ file, folder: dir, name: info.name }) });
        if (dirty() && !confirm('You have unsaved changes in the open site. Open the new one anyway?')) return load();
        await api(`/api/sites/${r.site.id}/activate`, { method: 'POST' });
        leave();
        return location.reload();
      } catch (err) {
        toast(h(err.message), false);
      }
      return;
    }
    if (a === 'installpack') {
      const file = (await api('/api/pick-file', { method: 'POST', body: JSON.stringify({ prompt: 'Choose a .kumipack file' }) })).path;
      if (!file) return;
      try {
        const info = await api('/api/packs/inspect', { method: 'POST', body: JSON.stringify({ file }) });
        const list = info.templates
          .map((t) => `• ${t.name} (${t.kind === 'sites' ? 'site' : t.kind === 'pages' ? 'page' : 'section'})`)
          .join('\n');
        const who = [
          info.author && `by ${info.author}`,
          info.version && `version ${info.version}`,
          info.license && `license ${info.license}`,
        ]
          .filter(Boolean)
          .join(', ');
        const notes = info.notes.length ? `\n\nWorth knowing:\n${info.notes.map((n) => `• ${n}`).join('\n')}` : '';
        if (
          !confirm(
            `Install “${info.name}”${who ? ` (${who})` : ''}?\n\n${list}\n\nThey will appear${info.tab ? ` on a “${info.tab}” tab` : ''} when you start a new site or page.${notes}`,
          )
        )
          return;
        const r = await api('/api/packs/install', { method: 'POST', body: JSON.stringify({ file }) });
        toast(`Installed ${r.installed} template${r.installed === 1 ? '' : 's'} from “${info.name}”.`, false);
      } catch (err) {
        toast(h(err.message), false);
      }
      return;
    }
    if (a === 'close') return close();
    if (a === 'back') {
      mode = 'list';
      return draw();
    }
    if (a === 'new' || a === 'existing') {
      mode = a;
      editing = null;
      return draw();
    }
    if (a === 'settings') {
      if (id === data.active) {
        close();
        return onSettings();
      }
      // Settings belong to the open site, so open this one first and show them after the reload.
      if (dirty() && !confirm('You have unsaved changes in the open site. Open another site anyway?')) return;
      try {
        await api(`/api/sites/${id}/activate`, { method: 'POST' });
        sessionStorage.setItem('kumi.openSettings', '1');
        leave();
        location.reload();
      } catch (err) {
        toast(h(err.message), true);
      }
      return;
    }
    if (a === 'open') {
      if (dirty() && !confirm('You have unsaved changes in the open site. Open another site anyway?')) return;
      try {
        await api(`/api/sites/${id}/activate`, { method: 'POST' });
        leave();
        location.reload();
      } catch (err) {
        toast(h(err.message), true);
      }
    }
    if (a === 'hide') {
      const s = data.sites.find((x) => x.id === id);
      try {
        await api(`/api/sites/${id}`, { method: 'PUT', body: JSON.stringify({ hidden: !s.hidden }) });
        await load();
      } catch (err) {
        toast(h(err.message), true);
      }
      return;
    }
    if (a === 'remove') {
      const s = data.sites.find((x) => x.id === id);
      if (!confirm(`Remove “${s.name}” from Kumi's list?\n\nYour files stay where they are.`)) return;
      try {
        await api(`/api/sites/${id}`, { method: 'DELETE' });
        if (id === data.active) return location.reload();
        await load();
      } catch (err) {
        toast(h(err.message), true);
      }
    }
  });

  ov.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.elements,
      err = ov.querySelector('#serr');
    const body = { name: f.name.value.trim(), source: f.source.value.trim(), output: f.output.value.trim() || undefined };
    try {
      const r = await api('/api/sites', {
        method: 'POST',
        body: JSON.stringify({ ...body, create: mode === 'new', template: mode === 'new' ? tplSel : '' }),
      });
      if (!data.active || forced) {
        if (dirty() && !confirm('You have unsaved changes in the open site. Open the new one anyway?')) return load();
        await api(`/api/sites/${r.site.id}/activate`, { method: 'POST' });
        leave();
        return location.reload();
      }
      mode = 'list';
      await load();
    } catch (x) {
      err.textContent = x.message;
    }
  });

  load();
  return { close };
}
