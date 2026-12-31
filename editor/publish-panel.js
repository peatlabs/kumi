// Publish: build, show exactly which files will change, and only send them after the user confirms.
import { fetchPreflight, summaryText } from '/editor/preflight-panel.js';
export async function openPublish({ api, h, toast, onPreflight, onSettings, zipNow = false }) {
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  const close = () => {
    clearInterval(timer);
    ov.remove();
  };
  let timer = null;
  const win = (inner) => {
    ov.innerHTML = `<div class="sites-win" role="dialog" aria-modal="true" aria-label="Publish"><header><b>Publish</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header><div class="sbody">${inner}</div></div>`;
  };
  ov.addEventListener('click', (e) => {
    if (e.target.closest('[data-a="close"]')) close();
    if (e.target.closest('[data-a="gosettings"]')) {
      close();
      onSettings?.('publishing');
    }
    if (e.target.closest('[data-a="zipnow"]')) {
      close();
      openPublish({ api, h, toast, onPreflight, onSettings, zipNow: true });
    }
    if (e.target.closest('#pfopen')) {
      close();
      onPreflight();
    }
  });
  win('<p>Building and comparing…</p>');

  let plan, pf;
  try {
    await api('/api/build', { method: 'POST' });
    [plan, pf] = await Promise.all([
      api('/api/publish/plan', { method: 'POST', body: JSON.stringify({ zipNow }) }),
      fetchPreflight(api).catch(() => null),
    ]);
  } catch (e) {
    win(`<p class="err">${h(e.message)}</p>`);
    return;
  }

  const list = (title, files, cls) =>
    files.length
      ? `<details ${files.length <= 12 ? 'open' : ''}><summary><b>${title}</b> (${files.length})</summary><ul class="pubfiles ${cls}">${files
          .slice(0, 500)
          .map((f) => `<li>${h(f)}</li>`)
          .join('')}${files.length > 500 ? `<li>…and ${files.length - 500} more</li>` : ''}</ul></details>`
      : '';

  const c = pf && pf.counts;
  const banner = c
    ? `<div class="pf-note ${c.bad ? 'bad' : c.warn ? '' : 'ok'}"><span class="grow"><b>Preflight:</b> ${h(summaryText(c))}. ${c.bad || c.warn ? 'You can still publish.' : ''}</span>${onPreflight ? '<button class="btn small" id="pfopen">Review</button>' : ''}</div>`
    : '';
  if (!plan.ok) {
    if (plan.method === 'none')
      win(`${banner}<p><b>Publishing isn't set up for this site yet.</b></p>
        <p>You can make a zip of the finished site now and upload it yourself, or set up where it should go.</p>
        <div class="sfoot"><button class="btn" data-a="gosettings">Set up publishing</button><button class="btn primary" data-a="zipnow">Make a zip for now</button></div>`);
    else
      win(
        `${banner}<p>${h(plan.note)}</p><p class="hint">Set the method up under Site settings → Publishing. <a href="#" data-a="gosettings">Go there now →</a></p>`,
      );
    return;
  }

  const first = plan.first
    ? '<p class="hint">First publish for this server: every file will be sent. If some are already up there, they\'ll be overwritten.</p>'
    : '';
  const del =
    (plan.method === 'sftp' || plan.method === 'ftp' || plan.method === 's3') && plan.removed.length
      ? `<label class="chk"><input type="checkbox" id="pdel" ${plan.deleteRemoved ? 'checked' : ''}> Also delete the ${plan.removed.length} removed file(s) from the server</label>`
      : '';
  const msg = plan.method === 'git' && !plan.nothing ? '<label>Commit message<input id="pmsg" placeholder="Publish"></label>' : '';
  const label =
    plan.method === 'netlify'
      ? 'Deploy to Netlify'
      : plan.method === 'zip'
        ? 'Build & make zip'
        : plan.method === 'git'
          ? 'Commit & push'
          : 'Upload';
  const zipNote = zipNow
    ? '<p class="hint">No publishing method is set up, so this makes a zip you can upload yourself. <a href="#" data-a="gosettings">Set up publishing</a></p>'
    : '';
  win(`${banner}${zipNote}${plan.target ? `<p>To: <code>${h(plan.target)}</code></p>` : ''}${plan.note ? `<p>${h(plan.note)}</p>` : ''}${first}
    ${plan.method === 'netlify' || plan.method === 'zip' ? '' : plan.nothing && plan.method !== 'git' ? '<p><b>Nothing to publish.</b> Everything on the server is already up to date.</p>' : `${list('New files', plan.added, 'add')}${list('Changed files', plan.changed, 'chg')}${list('Removed files', plan.removed, 'del')}`}
    ${del}${msg}
    <div class="sfoot"><button class="btn" data-a="close">Cancel</button>${plan.nothing && plan.method !== 'git' && plan.method !== 'zip' && plan.method !== 'netlify' ? '<button class="btn" id="pforce">Re-send everything</button>' : `<button class="btn primary" id="pgo">${label}</button>`}</div>
    <pre id="plog" class="plog" hidden></pre>`);

  const run = async (force) => {
    const opts = { zipNow, force, deleteRemoved: !!ov.querySelector('#pdel')?.checked, message: ov.querySelector('#pmsg')?.value };
    ov.querySelectorAll('button').forEach((b) => {
      if (b.id) b.disabled = true;
    });
    const log = ov.querySelector('#plog');
    log.hidden = false;
    try {
      await api('/api/publish/run', { method: 'POST', body: JSON.stringify(opts) });
    } catch (e) {
      log.textContent = e.message;
      return;
    }
    timer = setInterval(async () => {
      const s = await api('/api/publish/status').catch(() => null);
      if (!s) return;
      log.textContent = s.log.join('\n') + (s.error ? `\n\n✗ ${s.error}` : s.done ? `\n\n✓ ${s.message}` : '');
      log.scrollTop = log.scrollHeight;
      if (s.done) {
        clearInterval(timer);
        if (!s.error) toast(s.message);
        document.dispatchEvent(new CustomEvent('kumi:published'));
      }
    }, 500);
  };
  ov.querySelector('#pgo')?.addEventListener('click', () => run(false));
  ov.querySelector('#pforce')?.addEventListener('click', () => run(true));
}
