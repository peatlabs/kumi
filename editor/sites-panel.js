import { bindFilters, cardsHtml } from './templates-ui.js';
// The Sites screen: the list of sites Kumi manages, each with a source folder (what you edit)
// and an output folder (the built files you upload or push).
export function openSites({ api, h, toast, dirty, forced = false, onSettings = () => {} }) {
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
      <div class="sbtn">${s.id === data.active ? '' : `<button class="btn small primary" data-a="open" ${s.exists ? '' : 'disabled'}>Open</button>`}<button class="btn small" data-a="share" title="Save this site as one .kumisite file to open on another computer">Share</button>${s.id === data.active ? '<button class="btn small" data-a="settings" title="Name, publishing and the other settings for the open site">Settings</button>' : ''}<button class="btn small" data-a="hide" title="${s.hidden ? 'List this site in the site menu again' : 'Leave this site out of the site menu. It stays in this list.'}">${s.hidden ? 'Show in menu' : 'Hide from menu'}</button><button class="btn small" data-a="remove">Remove</button></div>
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
        await api(`/api/sites/${r.site.id}/activate`, { method: 'POST' });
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
      close();
      return onSettings();
    }
    if (a === 'open') {
      if (dirty() && !confirm('You have unsaved changes in the open site. Open another site anyway?')) return;
      try {
        await api(`/api/sites/${id}/activate`, { method: 'POST' });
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
        await api(`/api/sites/${r.site.id}/activate`, { method: 'POST' });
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
