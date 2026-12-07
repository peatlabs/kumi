// Publish: build, show exactly which files will change, and only send them after the user confirms.
export async function openPublish({ api, h, toast }) {
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  const close = () => { clearInterval(timer); ov.remove(); };
  let timer = null;
  const win = (inner) => { ov.innerHTML = `<div class="sites-win" role="dialog" aria-label="Publish"><header><b>Publish</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header><div class="sbody">${inner}</div></div>`; };
  ov.addEventListener('click', (e) => { if (e.target.closest('[data-a="close"]')) close(); });
  win('<p>Building and comparing…</p>');

  let plan;
  try { await api('/api/build', { method: 'POST' }); plan = await api('/api/publish/plan', { method: 'POST', body: '{}' }); }
  catch (e) { win(`<p class="err">${h(e.message)}</p>`); return; }

  const list = (title, files, cls) => files.length ? `<details ${files.length <= 12 ? 'open' : ''}><summary><b>${title}</b> (${files.length})</summary><ul class="pubfiles ${cls}">${files.slice(0, 500).map((f) => `<li>${h(f)}</li>`).join('')}${files.length > 500 ? `<li>…and ${files.length - 500} more</li>` : ''}</ul></details>` : '';

  if (!plan.ok) { win(`<p>${h(plan.note)}</p><p class="hint">Set the method up from the site name menu → Settings.</p>`); return; }

  const first = plan.first ? '<p class="hint">First publish for this server: every file will be sent. If some are already up there, they\'ll be overwritten.</p>' : '';
  const del = (plan.method === 'sftp' || plan.method === 'ftp') && plan.removed.length ? `<label class="chk"><input type="checkbox" id="pdel"> Also delete the ${plan.removed.length} removed file(s) from the server</label>` : '';
  const msg = plan.method === 'git' && !plan.nothing ? '<label>Commit message<input id="pmsg" placeholder="Publish"></label>' : '';
  const label = plan.method === 'nova' ? 'Open in Nova' : plan.method === 'git' ? 'Commit & push' : 'Upload';
  win(`${plan.target ? `<p>To: <code>${h(plan.target)}</code></p>` : ''}${plan.note ? `<p>${h(plan.note)}</p>` : ''}${first}
    ${plan.method === 'nova' ? '' : plan.nothing && plan.method !== 'git' ? '<p><b>Nothing to publish.</b> Everything on the server is already up to date.</p>' : `${list('New files', plan.added, 'add')}${list('Changed files', plan.changed, 'chg')}${list('Removed files', plan.removed, 'del')}`}
    ${del}${msg}
    <div class="sfoot"><button class="btn" data-a="close">Cancel</button>${plan.nothing && plan.method !== 'git' ? '<button class="btn" id="pforce">Re-send everything</button>' : `<button class="btn primary" id="pgo">${label}</button>`}</div>
    <pre id="plog" class="plog" hidden></pre>`);

  const run = async (force) => {
    const opts = { force, deleteRemoved: !!ov.querySelector('#pdel')?.checked, message: ov.querySelector('#pmsg')?.value };
    ov.querySelectorAll('button').forEach((b) => { if (b.id) b.disabled = true; });
    const log = ov.querySelector('#plog'); log.hidden = false;
    try { await api('/api/publish/run', { method: 'POST', body: JSON.stringify(opts) }); } catch (e) { log.textContent = e.message; return; }
    timer = setInterval(async () => {
      const s = await api('/api/publish/status').catch(() => null); if (!s) return;
      log.textContent = s.log.join('\n') + (s.error ? `\n\n✗ ${s.error}` : s.done ? `\n\n✓ ${s.message}` : '');
      log.scrollTop = log.scrollHeight;
      if (s.done) { clearInterval(timer); if (!s.error) toast(s.message); }
    }, 500);
  };
  ov.querySelector('#pgo')?.addEventListener('click', () => run(false));
  ov.querySelector('#pforce')?.addEventListener('click', () => run(true));
}
