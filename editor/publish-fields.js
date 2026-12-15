// The "how this site goes online" fields, shared by Site settings → Publishing.
// The values live in Kumi's own site list (not in the site's files), so they are read and saved separately from the other settings.
export function publishFieldsHtml(p, h) {
  p = p || { method: 'none' };
  const opt = (v, t) => `<option value="${v}" ${p.method === v ? 'selected' : ''}>${t}</option>`;
  return `<div class="field"><label class="lbl">Method</label><select name="pmethod">${opt('none', 'Not set up yet')}${opt('git', 'GitHub / git push (output folder is a repository)')}${opt('sftp', 'SFTP (SSH) upload')}${opt('ftp', 'FTP / FTPS upload')}${opt('zip', 'Zip file (clean, ready to upload by hand)')}${/Mac/.test(navigator.platform) ? opt('nova', 'Open the output folder in Nova') : ''}</select></div>
    <div class="pub-zip">
      <div class="field"><label class="lbl">Save the zip in</label><input name="pzip" value="${h(p.zipFolder || '')}" placeholder="~/Downloads"></div>
      <div class="field"><label class="chk"><input type="checkbox" name="pznh" ${p.zipNoHeaders ? 'checked' : ''}> Leave out <code>_headers</code> (only Netlify and Cloudflare Pages use it)</label></div>
    </div>
    <div class="pub-remote">
      <div class="field"><label class="lbl">Server</label><span class="row2"><input name="phost" value="${h(p.host || '')}" placeholder="example.com"><input name="pport" value="${h(p.port || '')}" placeholder="port" style="max-width:80px"></span></div>
      <div class="field"><label class="lbl">User name</label><input name="puser" value="${h(p.username || '')}"></div>
      <div class="field"><label class="lbl">Password <small id="pwstate"></small></label><input name="ppass" type="password" placeholder="Leave blank to keep the saved one" autocomplete="new-password"><div class="hint">Kept in the macOS Keychain, or encrypted by Windows for your account. Never saved as plain text. For SFTP you can use a key file instead, and the password then unlocks it.</div></div>
      <div class="field pub-sftp"><label class="lbl">Key file (optional)</label><input name="pkey" value="${h(p.keyFile || '')}" placeholder="~/.ssh/id_ed25519"></div>
      <div class="field pub-ftp"><label class="lbl">Security</label><select name="psecure"><option value="" ${!p.secure ? 'selected' : ''}>Plain FTP</option><option value="explicit" ${p.secure === 'explicit' ? 'selected' : ''}>FTPS (explicit, usual)</option><option value="implicit" ${p.secure === 'implicit' ? 'selected' : ''}>FTPS (implicit)</option></select></div>
      <div class="field"><button class="btn small" type="button" data-a="testconn">Check connection</button> <span class="hint" id="testout"></span></div>
      <div class="field"><label class="lbl">Folder on the server</label><input name="ppath" value="${h(p.remotePath || '')}" placeholder="/public_html"></div>
      <div class="field"><label class="chk"><input type="checkbox" name="pdel" ${p.deleteRemoved ? 'checked' : ''}> Also delete files on the server that I've removed from the site</label></div>
    </div>`;
}

const q = (root, n) => root.querySelector(`[name="${n}"]`);

// Show only the fields that belong to the chosen method
export function syncPublishFields(root) {
  const sel = q(root, 'pmethod');
  if (!sel) return;
  const m = sel.value;
  root.querySelector('.pub-zip').style.display = m === 'zip' ? '' : 'none';
  root.querySelector('.pub-remote').style.display = m === 'sftp' || m === 'ftp' ? '' : 'none';
  root.querySelectorAll('.pub-sftp').forEach((x) => (x.style.display = m === 'sftp' ? '' : 'none'));
  root.querySelectorAll('.pub-ftp').forEach((x) => (x.style.display = m === 'ftp' ? '' : 'none'));
}

export function readPublish(root) {
  const v = (n) => q(root, n)?.value.trim() || '';
  return {
    publish: {
      method: v('pmethod') || 'none',
      host: v('phost'),
      port: v('pport'),
      username: v('puser'),
      keyFile: v('pkey'),
      secure: q(root, 'psecure')?.value || '',
      remotePath: v('ppath'),
      deleteRemoved: !!q(root, 'pdel')?.checked,
      zipFolder: v('pzip'),
      zipNoHeaders: !!q(root, 'pznh')?.checked,
    },
    password: q(root, 'ppass')?.value || '',
  };
}

export async function checkConnection(root, api, siteId) {
  const out = root.querySelector('#testout');
  out.className = 'hint';
  out.style.color = '';
  out.textContent = 'Connecting…';
  const { publish, password } = readPublish(root);
  try {
    const r = await api(`/api/sites/${siteId}/test-connection`, { method: 'POST', body: JSON.stringify({ publish, password }) });
    out.textContent = (r.ok ? '✓ ' : '✗ ') + r.note;
    out.style.color = r.ok ? '#1a7f37' : '#b3261e';
  } catch (err) {
    out.textContent = '✗ ' + err.message;
    out.style.color = '#b3261e';
  }
}

export async function showPasswordState(root, api, siteId) {
  try {
    const r = await api(`/api/sites/${siteId}/secret`);
    const el = root.querySelector('#pwstate');
    if (el) el.textContent = r.has ? '(saved ✓)' : '(none saved)';
  } catch {
    /* the note is a nicety */
  }
}

// Save the publishing details for a site: the password goes to the keychain, the rest to Kumi's site list.
export async function savePublish(api, site, { publish, password, output, name }) {
  if (password) await api(`/api/sites/${site.id}/secret`, { method: 'PUT', body: JSON.stringify({ password, account: publish.username }) });
  const body = { publish };
  if (output) body.output = output;
  if (name) body.name = name;
  return api(`/api/sites/${site.id}`, { method: 'PUT', body: JSON.stringify(body) });
}
