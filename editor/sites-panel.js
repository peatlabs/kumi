import { cardsHtml } from './templates-ui.js';
// The Sites screen: the list of sites Kumi manages, each with a source folder (what you edit)
// and an output folder (the built files you upload or push).
export function openSites({ api, h, toast, dirty, forced = false, editId = '' }) {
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
    if (editId) {
      editing = data.sites.find((x) => x.id === editId) || null;
      if (editing) mode = 'edit';
      editId = '';
    }
    draw();
  }

  function drawList() {
    const rows =
      data.sites
        .map(
          (s) => `<div class="srow ${s.id === data.active ? 'on' : ''}" data-id="${h(s.id)}">
      <div class="sinfo"><b>${h(s.name)}</b>${s.id === data.active ? ' <span class="pill">open</span>' : ''}${!s.exists ? ' <span class="pill bad">folder missing</span>' : ''}
        <small>Edit: ${h(s.source)}</small><small>Build to: ${h(s.output)}</small></div>
      <div class="sbtn">${s.id === data.active ? '' : `<button class="btn small primary" data-a="open" ${s.exists ? '' : 'disabled'}>Open</button>`}<button class="btn small" data-a="share" title="Save this site as one .kumisite file to open on another computer">Share</button><button class="btn small" data-a="edit">Settings</button><button class="btn small" data-a="remove">Remove</button></div>
    </div>`,
        )
        .join('') || '<div class="empty">No sites yet. Create a new site or add a folder you already have.</div>';
    const form = mode === 'list' ? '' : formHtml();
    ov.innerHTML = `<div class="sites-win" role="dialog" aria-label="Sites">
      <header><b>Your sites</b><span class="grow"></span>${forced ? '' : '<button class="btn small" data-a="close">✕</button>'}</header>
      <div class="sbody">${
        mode === 'list'
          ? `<div class="slist">${rows}</div><div class="sfoot"><button class="btn primary" data-a="new">+ New site</button><button class="btn" data-a="existing">Add existing folder</button><button class="btn" data-a="openshared" title="Open a .kumisite file someone (or you) shared">Open shared site…</button></div>
      <p class="hint">Removing a site only takes it off this list. Your files are never deleted.</p>`
          : form
      }</div></div>`;
  }

  function formHtml() {
    const s = editing || {};
    const isNew = mode === 'new',
      isEdit = mode === 'edit';
    const title = isNew ? 'New site' : isEdit ? `Settings: ${h(s.name)}` : 'Add an existing site folder';
    return `<form id="sform" autocomplete="off">
      <h3>${title}</h3>
      <label>Name<input name="name" value="${h(s.name || '')}" placeholder="My site" required></label>
      <label>Source folder <small>(where Kumi keeps this site's pages, media and settings)</small>
        <span class="row2"><input name="source" value="${h(s.source || '')}" placeholder="/Users/you/Sites/my-site" required><button class="btn small" type="button" data-pick="source">Choose…</button></span></label>
      <label>Output folder <small>(where the finished site is built, ready to upload or push)</small>
        <span class="row2"><input name="output" value="${h(s.output || '')}" placeholder="Leave empty to use “dist” inside the source folder"><button class="btn small" type="button" data-pick="output">Choose…</button></span></label>
      ${isNew && tpls?.length ? `<div class="lbl2">Start from</div>${cardsHtml(tpls, tplSel, h, { blank: true })}` : ''}
      ${isNew ? '<p class="hint">If the source folder is empty or doesn\'t exist yet, Kumi creates a starter site there.</p>' : ''}
      ${isEdit ? '<p class="hint">Changing the output folder doesn\'t move files that were already built.</p>' : ''}
      ${isEdit ? publishHtml(s) : ''}
      <div class="sfoot"><button class="btn" type="button" data-a="back">Back</button><button class="btn primary" type="submit">${isEdit ? 'Save' : isNew ? 'Create site' : 'Add site'}</button></div>
      <div class="err" id="serr"></div></form>`;
  }

  function publishHtml(s) {
    const p = s.publish || { method: 'none' };
    const opt = (v, t) => `<option value="${v}" ${p.method === v ? 'selected' : ''}>${t}</option>`;
    return `<fieldset class="pubset"><legend>Publish</legend>
      <label>Method<select name="pmethod">${opt('none', 'Not set up yet')}${opt('git', 'GitHub / git push (output folder is a repository)')}${opt('sftp', 'SFTP (SSH) upload')}${opt('ftp', 'FTP / FTPS upload')}${opt('zip', 'Zip file (clean, ready to upload by hand)')}${/Mac/.test(navigator.platform) ? opt('nova', 'Open the output folder in Nova') : ''}</select></label>
      <div class="pub-zip">
        <label>Save the zip in<input name="pzip" value="${h(p.zipFolder || '')}" placeholder="~/Downloads"></label>
        <label class="chk"><input type="checkbox" name="pznh" ${p.zipNoHeaders ? 'checked' : ''}> Leave out <code>_headers</code> (only Netlify and Cloudflare Pages use it)</label>
      </div>
      <div class="pub-remote">
        <label>Server<span class="row2"><input name="phost" value="${h(p.host || '')}" placeholder="example.com"><input name="pport" value="${h(p.port || '')}" placeholder="port" style="max-width:80px"></span></label>
        <label>User name<input name="puser" value="${h(p.username || '')}"></label>
        <label>Password <small id="pwstate"></small><input name="ppass" type="password" placeholder="Leave blank to keep the saved one" autocomplete="new-password"></label>
        <p class="hint">Kept in the macOS Keychain, or encrypted by Windows for your account. Never saved as plain text. For SFTP you can use a key file instead, and the password then unlocks it.</p>
        <label class="pub-sftp">Key file (optional)<input name="pkey" value="${h(p.keyFile || '')}" placeholder="~/.ssh/id_ed25519"></label>
        <label class="pub-ftp">Security<select name="psecure"><option value="" ${!p.secure ? 'selected' : ''}>Plain FTP</option><option value="explicit" ${p.secure === 'explicit' ? 'selected' : ''}>FTPS (explicit, usual)</option><option value="implicit" ${p.secure === 'implicit' ? 'selected' : ''}>FTPS (implicit)</option></select></label>
        <div class="pub-test"><button class="btn small" type="button" data-a="testconn">Check connection</button> <span class="hint" id="testout"></span></div>
        <label>Folder on the server<input name="ppath" value="${h(p.remotePath || '')}" placeholder="/public_html"></label>
        <label class="chk"><input type="checkbox" name="pdel" ${p.deleteRemoved ? 'checked' : ''}> Also delete files on the server that I've removed from the site</label>
      </div></fieldset>`;
  }
  const syncPub = () => {
    const f = ov.querySelector('#sform')?.elements;
    if (!f?.pmethod) return;
    const m = f.pmethod.value;
    ov.querySelector('.pub-zip').style.display = m === 'zip' ? '' : 'none';
    ov.querySelector('.pub-remote').style.display = m === 'sftp' || m === 'ftp' ? '' : 'none';
    ov.querySelectorAll('.pub-sftp').forEach((x) => (x.style.display = m === 'sftp' ? '' : 'none'));
    ov.querySelectorAll('.pub-ftp').forEach((x) => (x.style.display = m === 'ftp' ? '' : 'none'));
  };
  ov.addEventListener('change', (e) => {
    if (e.target.name === 'pmethod') syncPub();
    if (e.target.name === 'tpl') {
      tplSel = e.target.value;
      ov.querySelectorAll('.tcard').forEach((c) => c.classList.toggle('on', c.querySelector('input').checked));
    }
  });
  function draw() {
    drawList();
    syncPub();
    if (mode === 'edit' && editing)
      api(`/api/sites/${editing.id}/secret`)
        .then((r) => {
          const el = ov.querySelector('#pwstate');
          if (el) el.textContent = r.has ? '(saved ✓)' : '(none saved)';
        })
        .catch(() => {});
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
        if (f === 'source' && !form.elements.name.value) form.elements.name.value = p.split('/').pop();
      } else toast('Type the folder path, or use the desktop app to choose it.', false);
      return;
    }
    if (a === 'testconn') {
      const f = ov.querySelector('#sform').elements,
        out = ov.querySelector('#testout');
      out.className = 'hint';
      out.textContent = 'Connecting…';
      const publish = {
        method: f.pmethod.value,
        host: f.phost.value.trim(),
        port: f.pport.value.trim(),
        username: f.puser.value.trim(),
        keyFile: f.pkey.value.trim(),
        secure: f.psecure.value,
        remotePath: f.ppath.value.trim(),
      };
      try {
        const r = await api(`/api/sites/${editing ? editing.id : 'new'}/test-connection`, {
          method: 'POST',
          body: JSON.stringify({ publish, password: f.ppass.value }),
        });
        out.textContent = (r.ok ? '✓ ' : '✗ ') + r.note;
        out.style.color = r.ok ? '#1a7f37' : '#b3261e';
      } catch (err) {
        out.textContent = '✗ ' + err.message;
        out.style.color = '#b3261e';
      }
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
          `Saved ${r.file.split('/').pop()} (${(r.bytes / 1048576).toFixed(1)} MB). It holds your pages, media and settings, not passwords.`,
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
    if (a === 'edit') {
      mode = 'edit';
      editing = data.sites.find((s) => s.id === id);
      return draw();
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
      if (mode === 'edit') {
        body.publish = {
          method: f.pmethod.value,
          host: f.phost.value.trim(),
          port: f.pport.value.trim(),
          username: f.puser.value.trim(),
          keyFile: f.pkey.value.trim(),
          secure: f.psecure.value,
          remotePath: f.ppath.value.trim(),
          deleteRemoved: f.pdel.checked,
          zipFolder: f.pzip.value.trim(),
          zipNoHeaders: f.pznh.checked,
        };
        if (f.ppass.value)
          await api(`/api/sites/${editing.id}/secret`, {
            method: 'PUT',
            body: JSON.stringify({ password: f.ppass.value, account: f.puser.value.trim() }),
          });
        await api(`/api/sites/${editing.id}`, { method: 'PUT', body: JSON.stringify(body) });
        if (editing.id === data.active) return location.reload();
      } else {
        const r = await api('/api/sites', {
          method: 'POST',
          body: JSON.stringify({ ...body, create: mode === 'new', template: mode === 'new' ? tplSel : '' }),
        });
        if (!data.active || forced) {
          await api(`/api/sites/${r.site.id}/activate`, { method: 'POST' });
          return location.reload();
        }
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
