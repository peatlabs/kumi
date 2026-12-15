// The "how this site goes online" fields, shared by Site settings → Publishing.
// The values live in Kumi's own site list (not in the site's files), so they are read and saved separately from the other settings.
import { card, opt, icon } from '/editor/settings-sections.js';
const METHODS = [
  ['none', 'Not set up', 'circle'],
  ['git', 'GitHub / git', 'git'],
  ['sftp', 'SFTP', 'lock'],
  ['ftp', 'FTP / FTPS', 'server'],
  ['zip', 'Zip file', 'file'],
];
export function publishFieldsHtml(p, h) {
  p = p || { method: 'none' };
  const mac = /Mac/.test(navigator.platform);
  const tiles = (mac ? [...METHODS, ['nova', 'Open in Nova', 'code']] : METHODS)
    .map(
      ([v, t, ic]) =>
        `<button type="button" class="mtile ${p.method === v ? 'on' : ''}" data-pm="${v}">${icon(ic, 18)}<span>${t}</span></button>`,
    )
    .join('');
  const hints = {
    none: 'Choose how this site gets online.',
    git: 'The output folder is a git repository. Publishing commits and pushes it.',
    sftp: 'Uploads over SSH. The safest way to upload to your own server.',
    ftp: 'Uploads by FTP. Use FTPS if your host offers it.',
    zip: 'Makes a clean zip you can upload by hand.',
    nova: 'Opens the output folder in Nova.',
  };
  return `${card({
    ic: 'cloud',
    title: 'Publish method',
    desc: 'Where Publish site… sends the build.',
    body: `<input type="hidden" name="pmethod" value="${h(p.method || 'none')}"><div class="mtiles">${tiles}</div><div class="hint" id="pmhint" data-hints='${h(JSON.stringify(hints))}'>${h(hints[p.method] || '')}</div>`,
  })}
    <div class="pub-zip">${card({
      ic: 'file',
      title: 'Zip file',
      body:
        `<div class="field"><label class="lbl">Save the zip in</label><input name="pzip" value="${h(p.zipFolder || '')}" placeholder="~/Downloads"></div>` +
        opt(
          'Leave out _headers',
          'Only Netlify and Cloudflare Pages use it.',
          `<input type="checkbox" class="switch" name="pznh" ${p.zipNoHeaders ? 'checked' : ''}>`,
        ),
    })}</div>
    <div class="pub-remote">${card({
      ic: 'plug',
      title: 'Server connection',
      right: '<span class="hint" id="testout"></span><button class="btn small" type="button" data-a="testconn">Check connection</button>',
      body: `<div class="scols wide2"><div class="field"><label class="lbl">Server</label><input name="phost" value="${h(p.host || '')}" placeholder="example.com"></div><div class="field"><label class="lbl">Port</label><input name="pport" value="${h(p.port || '')}" placeholder="22"></div></div>
      <div class="scols"><div class="field"><label class="lbl">User name</label><input name="puser" value="${h(p.username || '')}"></div>
      <div class="field"><label class="lbl">Password <small id="pwstate"></small></label><input name="ppass" type="password" placeholder="Leave blank to keep the saved one" autocomplete="new-password"></div></div>
      <div class="hint" style="margin:-4px 0 10px">Kept in the macOS Keychain, or encrypted by Windows for your account. Never saved as plain text. For SFTP you can use a key file instead, and the password then unlocks it.</div>
      <div class="field pub-sftp"><label class="lbl">Key file (optional)</label><input name="pkey" value="${h(p.keyFile || '')}" placeholder="~/.ssh/id_ed25519"></div>
      <div class="field pub-ftp"><label class="lbl">Security</label><select name="psecure"><option value="" ${!p.secure ? 'selected' : ''}>Plain FTP</option><option value="explicit" ${p.secure === 'explicit' ? 'selected' : ''}>FTPS (explicit, usual)</option><option value="implicit" ${p.secure === 'implicit' ? 'selected' : ''}>FTPS (implicit)</option></select></div>
      <div class="field" style="margin:0"><label class="lbl">Folder on the server</label><input name="ppath" value="${h(p.remotePath || '')}" placeholder="/public_html"></div>`,
    })}
    ${card({
      ic: 'trash',
      title: 'Cleaning up',
      desc: 'What happens to files you have removed.',
      cls: 'warn',
      body: opt(
        'Delete files on the server that I’ve removed from the site',
        'Keeps the server matching your build exactly. Files someone else uploaded to that folder would be removed too.',
        `<input type="checkbox" class="switch" name="pdel" ${p.deleteRemoved ? 'checked' : ''}>`,
      ),
    })}</div>`;
}

// A method tile was clicked
export function pickMethod(root, btn) {
  const inp = q(root, 'pmethod');
  if (!inp) return;
  inp.value = btn.dataset.pm;
  root.querySelectorAll('.mtile').forEach((b) => b.classList.toggle('on', b === btn));
  const hint = root.querySelector('#pmhint');
  if (hint) hint.textContent = JSON.parse(hint.dataset.hints)[btn.dataset.pm] || '';
  syncPublishFields(root);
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

// What identifies a connection: if any of these change, the remembered check no longer applies
export const connectionFp = (p) => [p.method, p.host, p.port, p.username, p.secure].join('|');
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const hr = Math.round(m / 60);
  if (hr < 24) return `${hr} hour${hr === 1 ? '' : 's'} ago`;
  const d = Math.round(hr / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
};
// Show the last check for this server, if it was made with the same settings
export function showSavedConnection(root, site) {
  const out = root.querySelector('#testout');
  const c = site?.connection;
  if (!out || out.dataset.live) return;
  const same = c && c.fp === connectionFp(readPublish(root).publish);
  out.className = 'hint';
  out.title = same ? c.note : '';
  out.textContent = same ? (c.ok ? `✓ Connected ${ago(c.at)}` : `✗ Last check failed ${ago(c.at)}`) : '';
  out.style.color = same ? (c.ok ? '#1a7f37' : '#b3261e') : '';
}

export async function checkConnection(root, api, siteId, site) {
  const out = root.querySelector('#testout');
  out.className = 'hint';
  out.style.color = '';
  out.textContent = 'Connecting…';
  const { publish, password } = readPublish(root);
  out.dataset.live = '1';
  try {
    const r = await api(`/api/sites/${siteId}/test-connection`, {
      method: 'POST',
      body: JSON.stringify({ publish, password, fp: connectionFp(publish) }),
    });
    if (site) site.connection = { ok: !!r.ok, note: r.note, at: Date.now(), fp: connectionFp(publish) };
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
