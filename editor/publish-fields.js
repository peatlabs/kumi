// The "how this site goes online" fields, shared by Site settings → Publishing.
// The values are kept in Kumi's own site list (not in the site's files), so they are read and saved separately from the other settings.
import { card, opt, icon } from '/editor/settings-sections.js';
const METHODS = [
  ['none', 'Not set up', 'circle'],
  ['git', 'GitHub / git', 'git'],
  ['sftp', 'SFTP', 'lock'],
  ['ftp', 'FTP / FTPS', 'server'],
  ['netlify', 'Netlify', 'cloud'],
  ['s3', 'S3 storage', 'server'],
  ['zip', 'Zip file', 'file'],
];
export function publishFieldsHtml(p, h) {
  p = p || { method: 'none' };
  const tiles = METHODS.map(
    ([v, t, ic]) =>
      `<button type="button" class="mtile ${p.method === v ? 'on' : ''}" data-pm="${v}">${icon(ic, 18)}<span>${t}</span></button>`,
  ).join('');
  const hints = {
    none: 'Choose how this site gets online.',
    git: 'The output folder is a git repository. Publishing commits and pushes it.',
    sftp: 'Uploads over SSH. The safest way to upload to your own server.',
    ftp: 'Uploads by FTP. Use FTPS if your host offers it.',
    netlify: 'Sends the whole site to Netlify as one deploy. Needs a free Netlify account and an access token.',
    s3: 'Uploads to Amazon S3, Cloudflare R2, Backblaze B2 or any storage that speaks the S3 protocol.',
    zip: 'Makes a clean zip you can upload by hand.',
  };
  return `${card({
    ic: 'cloud',
    title: 'Publish method',
    desc: 'Where Publish site… sends the build.',
    body: `<input type="hidden" name="pmethod" value="${h(p.method || 'none')}"><div class="mtiles">${tiles}</div><div class="hint" id="pmhint" data-hints='${h(JSON.stringify(hints))}'>${h(hints[p.method] || '')}</div>`,
  })}
    <details class="nohost pub-nohost"><summary>Don’t have a host?</summary>
      <p>Netlify has a free plan and is an easy place to start.</p>
      <ol>
        <li>Make a free account at <a href="https://www.netlify.com" target="_blank" rel="noopener">netlify.com</a>.</li>
        <li>In your Netlify account, <a href="https://app.netlify.com/user/applications" target="_blank" rel="noopener">make a personal access token</a> and copy it.</li>
        <li>Choose Netlify above and paste in the token. Leave the site name empty.</li>
        <li>Save these settings, then click Publish.</li>
      </ol>
      <p>Your site gets an address ending in netlify.app. You can add your own domain in Netlify later. The free plan has a monthly limit and each publish uses some of it, so check <a href="https://www.netlify.com/pricing/" target="_blank" rel="noopener">Netlify’s pricing page</a>.</p>
      <p class="hint">Kumi doesn’t get any money for suggesting Netlify or any other service.</p>
    </details>
    <div class="pub-zip">${card({
      ic: 'file',
      title: 'Zip file',
      body:
        `<div class="field"><label class="lbl">Save the zip in</label><input name="pzip" value="${h(p.zipFolder || '')}" placeholder="${/win/i.test(navigator.platform) ? 'C:\\Users\\you\\Downloads' : '~/Downloads'}"></div>` +
        opt(
          'Leave out _headers',
          'Only Netlify and Cloudflare Pages use it.',
          `<input type="checkbox" class="switch" name="pznh" ${p.zipNoHeaders ? 'checked' : ''}>`,
        ),
    })}</div>
    <div class="pub-netlify">${card({
      ic: 'cloud',
      title: 'Netlify',
      right: '<span class="hint" id="testout2"></span><button class="btn small" type="button" data-a="testconn">Check connection</button>',
      body: `<div class="field"><label class="lbl">Netlify site <small>(optional)</small></label><input name="pnsite" value="${h(p.netlifySite || '')}" placeholder="my-site or my-site.netlify.app"></div>
      <div class="hint" style="margin:-4px 0 10px">Leave it empty the first time: Kumi creates a new Netlify site and fills this in for you.</div>
      <div class="field"><label class="lbl">Access token <small id="pwstate2"></small></label><input name="ptoken" type="password" placeholder="Leave blank to keep the saved one" autocomplete="new-password"></div>
      <div class="hint" style="margin:-4px 0 0">Make one at app.netlify.com → User settings → Applications → Personal access tokens. It is kept in the macOS Keychain, or encrypted by Windows for your account.</div>`,
    })}</div>
    <div class="pub-remote">${card({
      ic: 'plug',
      title: 'Server connection',
      right: '<span class="hint" id="testout"></span><button class="btn small" type="button" data-a="testconn">Check connection</button>',
      body: `<div class="scols wide2"><div class="field"><label class="lbl"><span class="pl-std">Server</span><span class="pl-s3">Endpoint</span></label><input name="phost" value="${h(p.host || '')}" placeholder="example.com"></div><div class="field pub-port"><label class="lbl">Port</label><input name="pport" value="${h(p.port || '')}" placeholder="22"></div><div class="field pub-s3"><label class="lbl">Region</label><input name="pregion" value="${h(p.region || '')}" placeholder="us-east-1"></div></div>
      <div class="field pub-s3"><label class="lbl">Bucket</label><input name="pbucket" value="${h(p.bucket || '')}" placeholder="my-site-bucket"></div>
      <div class="hint pub-s3" style="margin:-4px 0 10px">Endpoint examples: s3.us-east-1.amazonaws.com, &lt;account&gt;.r2.cloudflarestorage.com (region “auto”), s3.us-west-004.backblazeb2.com. Turn on public access or a website setting for the bucket at your provider.</div>
      <div class="scols"><div class="field"><label class="lbl"><span class="pl-std">User name</span><span class="pl-s3">Access key ID</span></label><input name="puser" value="${h(p.username || '')}"></div>
      <div class="field"><label class="lbl"><span class="pl-std">Password</span><span class="pl-s3">Secret access key</span> <small id="pwstate"></small></label><input name="ppass" type="password" placeholder="Leave blank to keep the saved one" autocomplete="new-password"></div></div>
      <div class="hint" style="margin:-4px 0 10px">Kept in the macOS Keychain, or encrypted by Windows for your account. Never saved as plain text.<span class="pl-std"> For SFTP you can use a key file instead, and the password then unlocks it.</span></div>
      <div class="field pub-sftp"><label class="lbl">Key file (optional)</label><input name="pkey" value="${h(p.keyFile || '')}" placeholder="${/win/i.test(navigator.platform) ? 'C:\\Users\\you\\.ssh\\id_ed25519' : '~/.ssh/id_ed25519'}"></div>
      <div class="field pub-ftp"><label class="lbl">Security</label><select name="psecure"><option value="" ${p.method === 'ftp' && !p.secure ? 'selected' : ''}>Plain FTP</option><option value="explicit" ${p.secure === 'explicit' || (p.method !== 'ftp' && !p.secure) ? 'selected' : ''}>FTPS (explicit, usual)</option><option value="implicit" ${p.secure === 'implicit' ? 'selected' : ''}>FTPS (implicit)</option></select></div>
      <div class="field" style="margin:0"><label class="lbl"><span class="pl-std">Folder on the server</span><span class="pl-s3">Folder in the bucket (optional)</span></label><input name="ppath" value="${h(p.remotePath || '')}" placeholder="/public_html (S3: a folder name, or empty)"></div>`,
    })}
    ${card({
      ic: 'trash',
      title: 'Cleaning up',
      cls: 'warn pub-clean',
      desc: 'What happens to files you have removed.',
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
  // help for people without a host, until they've chosen another one
  root.querySelector('.pub-nohost').style.display = m === 'none' || m === 'netlify' ? '' : 'none';
  root.querySelector('.pub-zip').style.display = m === 'zip' ? '' : 'none';
  root.querySelector('.pub-remote').style.display = m === 'sftp' || m === 'ftp' || m === 's3' ? '' : 'none';
  root.querySelector('.pub-netlify').style.display = m === 'netlify' ? '' : 'none';
  root.querySelectorAll('.pub-s3, .pl-s3').forEach((x) => (x.style.display = m === 's3' ? '' : 'none'));
  root.querySelectorAll('.pl-std').forEach((x) => (x.style.display = m === 's3' ? 'none' : ''));
  root.querySelectorAll('.pub-port').forEach((x) => (x.style.display = m === 's3' ? 'none' : ''));
  root.querySelector('.pub-clean')?.style.setProperty('display', m === 'netlify' ? 'none' : '');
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
      netlifySite: v('pnsite'),
      bucket: v('pbucket'),
      region: v('pregion'),
    },
    password: (v('pmethod') === 'netlify' ? q(root, 'ptoken')?.value : q(root, 'ppass')?.value) || '',
  };
}

// What identifies a connection: if any of these change, the remembered check no longer applies
export const connectionFp = (p) => [p.method, p.host, p.port, p.username, p.secure, p.bucket, p.region, p.netlifySite].join('|');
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
  const c = site?.connection;
  for (const out of root.querySelectorAll('#testout, #testout2')) {
    if (out.dataset.live) continue;
    const same = c && c.fp === connectionFp(readPublish(root).publish);
    out.className = 'hint';
    out.title = same ? c.note : '';
    out.textContent = same ? (c.ok ? `✓ Connected ${ago(c.at)}` : `✗ Last check failed ${ago(c.at)}`) : '';
    out.style.color = same ? (c.ok ? '#1a7f37' : '#b3261e') : '';
  }
}

export async function checkConnection(root, api, siteId, site) {
  const outs = [...root.querySelectorAll('#testout, #testout2')];
  const show = (text, color = '') =>
    outs.forEach((o) => {
      o.className = 'hint';
      o.style.color = color;
      o.textContent = text;
      o.dataset.live = '1';
    });
  show('Connecting…');
  const { publish, password } = readPublish(root);
  try {
    const r = await api(`/api/sites/${siteId}/test-connection`, {
      method: 'POST',
      body: JSON.stringify({ publish, password, fp: connectionFp(publish) }),
    });
    if (site) site.connection = { ok: !!r.ok, note: r.note, at: Date.now(), fp: connectionFp(publish) };
    show((r.ok ? '✓ ' : '✗ ') + r.note, r.ok ? '#1a7f37' : '#b3261e');
  } catch (err) {
    show('✗ ' + err.message, '#b3261e');
  }
}

export async function showPasswordState(root, api, siteId) {
  try {
    // each kind of host keeps its own saved secret (server login, S3 key, Netlify token)
    const method = q(root, 'pmethod')?.value || '';
    const r = await api(`/api/sites/${siteId}/secret?m=${encodeURIComponent(method)}`);
    root.querySelectorAll('#pwstate, #pwstate2').forEach((el) => (el.textContent = r.has ? '(saved ✓)' : '(none saved)'));
  } catch {
    /* the note is a nicety */
  }
}

// Save the publishing details for a site: the password goes to the keychain, the rest to Kumi's site list.
export async function savePublish(api, site, { publish, password, output, name }) {
  if (password)
    await api(`/api/sites/${site.id}/secret?m=${encodeURIComponent(publish.method || '')}`, {
      method: 'PUT',
      body: JSON.stringify({ password, account: publish.username }),
    });
  const body = { publish };
  if (output) body.output = output;
  if (name) body.name = name;
  return api(`/api/sites/${site.id}`, { method: 'PUT', body: JSON.stringify(body) });
}
