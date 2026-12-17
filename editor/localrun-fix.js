// Local run structure keeps every page at one level, so a page whose address has a folder in it ("tutorials/adapdf") stops the build.
// This asks what was meant and changes the settings or the addresses to match.
export const LOCALRUN_ERR = /Local run structure can.t hold/;

const flatName = (slug, taken) => {
  const base = slug.replace(/\//g, '-');
  let n = base,
    i = 2;
  while (taken.has(n)) n = `${base}-${i++}`;
  taken.add(n);
  return n;
};

export async function openLocalRunFix({ api, h, toast, onDone }) {
  const st = await api('/api/state');
  const deep = st.pages.filter((p) => p.slug.includes('/') && !p.draft);
  if (!st.settings.localRun || !deep.length) {
    toast('Nothing to fix: no page address has a folder in it while Local run is on.');
    return;
  }
  const taken = new Set(st.pages.map((p) => p.slug));
  const renames = deep.map((p) => ({ from: p.slug, to: flatName(p.slug, taken), title: p.title }));
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  const list = (rows) =>
    `<ul class="lr-list">${rows.map((r) => `<li><code>${h(r.from)}</code>${r.to ? ` → <code>${h(r.to)}</code>` : ''}</li>`).join('')}</ul>`;
  ov.innerHTML = `<div class="sites-win lr-win" role="dialog" aria-modal="true" aria-label="Fix the page addresses"><header><b>Folders and “Local run” don’t go together</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header>
    <div class="sbody">
      <p class="hint" style="margin-top:0">“Local run structure” (for a site people open straight from a folder) puts every page side by side, so a page address with a folder in it can’t be built. These pages have one:</p>
      ${list(deep.map((p) => ({ from: p.slug })))}
      <p><b>What did you mean to do?</b></p>
      <div class="lr-choice"><b>Keep folders in the addresses</b><p class="hint">Turns off Local run. Pages are built as real files in folders, like <code>${h(deep[0].slug)}.html</code>, and the home page becomes <code>index.html</code>. Choose this for a normal website.</p><button class="btn primary" data-a="folders">Turn off Local run and keep the folders</button></div>
      <div class="lr-choice"><b>Keep Local run and drop the folders</b><p class="hint">Every page stays at one level. The addresses become:</p>${list(renames)}<button class="btn" data-a="flat">Keep Local run and rename these pages</button></div>
    </div></div>`;
  ov.addEventListener('click', async (e) => {
    if (e.target === ov) return ov.remove();
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'close') return ov.remove();
    try {
      if (a === 'folders') {
        await api('/api/settings', {
          method: 'PUT',
          body: JSON.stringify({ ...st.settings, localRun: false, urlStyle: 'flat', homeFile: '' }),
        });
        toast('Local run is off. Folders are kept; build again.');
      } else if (a === 'flat') {
        await api('/api/addresses', {
          method: 'POST',
          body: JSON.stringify({ changes: renames.map((r) => ({ from: r.from, to: r.to })), redirect: false }),
        });
        toast(`Renamed ${renames.length} page${renames.length > 1 ? 's' : ''}. Build again.`);
      }
      ov.remove();
      onDone?.();
    } catch (err) {
      toast(err.message, true);
    }
  });
}
