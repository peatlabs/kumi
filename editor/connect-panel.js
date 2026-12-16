// "Connect Claude": the exact settings to paste so Claude (Desktop or Claude Code) can build in this app.
export async function openConnect({ api, h, toast }) {
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  const close = () => ov.remove();
  let info;
  try {
    info = await api('/api/connect-info');
  } catch (e) {
    toast(e.message, true);
    ov.remove();
    return;
  }
  const env = info.electron ? { ELECTRON_RUN_AS_NODE: '1' } : null;
  const cfg = JSON.stringify({ mcpServers: { kumi: { command: info.node, args: [info.script], ...(env ? { env } : {}) } } }, null, 2);
  const q = (s) => `"${s}"`;
  const cc = `claude mcp add kumi ${env ? '-e ELECTRON_RUN_AS_NODE=1 ' : ''}-- ${q(info.node)} ${q(info.script)}`;
  ov.innerHTML = `<div class="sites-win a11y-win" role="dialog" aria-modal="true" aria-label="Connect Claude"><header><b>Connect Claude</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header><div class="sbody">
    <p>Let Claude build in this app while you talk to it. It reads and edits the open site through Kumi, so its changes show up here right away, and <b>Cmd+Z</b> (Ctrl+Z on Windows) undoes them. It can <b>not publish</b>: that stays your button.</p>
    <h4>Claude Desktop: one click</h4>
    <p class="cx-dl"><a class="btn primary" href="/kumi.mcpb?t=${encodeURIComponent(document.querySelector('meta[name=kumi-token]')?.content || '')}" download="kumi.mcpb">Download the Kumi extension</a><span class="hint">Saved to Downloads and shown in your file manager.</span></p>
    <ol><li>Open the downloaded <b>kumi.mcpb</b> (double-click it), or drag it into <b>Settings → Desktop app → Extensions</b> in Claude Desktop, and choose Install.</li><li>Keep Kumi open with your site, and ask Claude to build.</li></ol>
    <h4>Claude Desktop: by hand</h4>
    <ol><li>Open Claude Desktop's config file: <b>Settings → Desktop app → Extensions (Manage) → Local MCP servers → Edit config</b>. (Older versions call it Developer → Edit Config. You can also open <code>~/Library/Application Support/Claude/claude_desktop_config.json</code> in any text editor.)</li><li>Add this (if the file already has <code>mcpServers</code>, add just the <code>kumi</code> part):</li></ol>
    <pre class="cfg" id="cfg1">${h(cfg)}</pre><button class="btn small" data-copy="cfg1">Copy</button>
    <ol start="3"><li>Quit and reopen Claude Desktop. Keep Kumi open with your site.</li><li>Ask something like: <i>"Using Kumi, add a pricing section to the home page."</i></li></ol>
    <h4>Claude Code (including the Code tab in the Claude app)</h4><p class="hint" style="margin:0">Run this once in a terminal. It is simpler than the file above.</p>
    <pre class="cfg" id="cfg2">${h(cc)}</pre><button class="btn small" data-copy="cfg2">Copy</button>
    <p class="hint" style="margin-top:12px">Kumi has to be running, with a site open. Claude works on the site that is open now and can't switch sites. These settings point at this copy of Kumi (<code>${h(info.script)}</code>), so redo them if you move the app. It only talks to your own computer.</p>
  </div></div>`;
  ov.addEventListener('click', (e) => {
    if (e.target.closest('[data-a="close"]') || e.target === ov) return close();
    const c = e.target.closest('[data-copy]');
    if (c) {
      navigator.clipboard?.writeText(ov.querySelector('#' + c.dataset.copy).textContent);
      c.textContent = 'Copied';
    }
  });
}
