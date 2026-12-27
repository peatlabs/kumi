// About Kumi: version, license, and acknowledgements for the open-source packages that ship with the app.
export async function openAbout({ api, h }) {
  const ov = document.createElement('div');
  ov.id = 'sites-ov';
  document.body.appendChild(ov);
  const close = () => ov.remove();
  let info;
  try {
    info = await api('/api/about');
  } catch (e) {
    ov.remove();
    throw e;
  }
  const rows = info.packages
    .map(
      (p) =>
        `<tr><td>${p.homepage ? `<a href="${h(p.homepage)}" target="_blank" rel="noopener noreferrer">${h(p.name)}</a>` : h(p.name)}</td><td>${h(p.version)}</td><td>${h(p.license)}</td><td><button class="btn small" data-lic="${h(p.name)}">License</button></td></tr>`,
    )
    .join('');
  ov.innerHTML = `<div class="sites-win about-win" role="dialog" aria-modal="true" aria-label="About Kumi"><header><b>About Kumi</b><span class="grow"></span><button class="btn small" data-a="close">✕</button></header>
    <div class="sbody">
      <p><b>Kumi ${h(info.version)}</b>, a visual page builder that compiles to a static site. Released under the ${h(info.license)} license.</p>
      <p>Kumi has no affiliate links and gets no kickbacks. The outside services it connects to or suggests are only there to make things easier. None of them pay us anything.</p>
      <p>Kumi is built with open-source software. Thank you to everyone who makes and maintains it.</p>
      <table class="about-table"><thead><tr><th>Package</th><th>Version</th><th>License</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <pre class="about-lic" hidden></pre>
      <p class="hint">UIkit and YOOtheme are names of YOOtheme GmbH. Kumi is independent and is not affiliated with or endorsed by them.</p>
    </div></div>`;
  ov.addEventListener('click', async (e) => {
    if (e.target === ov || e.target.closest('[data-a=close]')) return close();
    const b = e.target.closest('[data-lic]');
    if (!b) return;
    const box = ov.querySelector('.about-lic');
    box.hidden = false;
    box.textContent = 'Loading…';
    try {
      const r = await api(`/api/about?license=${encodeURIComponent(b.dataset.lic)}`);
      box.textContent = `${b.dataset.lic}\n\n${r.text || 'No license file is included with this package.'}`;
    } catch (err) {
      box.textContent = err.message;
    }
    box.scrollIntoView({ block: 'nearest' });
  });
  ov.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}
