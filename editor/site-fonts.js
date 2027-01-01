// Site settings → Fonts: the two choices most people need (text and headings), the families on the site one line each,
// and a font picker that shows every font as a sample. A choice is stored as a CSS font list in the theme, the same
// value the Style tab edits.

export const TEXT_VAR = '@global-font-family';
export const HEAD_VAR = '@base-heading-font-family';
const WEIGHT_VAR = '@base-heading-font-weight';

const GENERIC = [
  ['sans-serif', 'Plain sans-serif'],
  ['serif', 'Plain serif'],
  ['monospace', 'Plain monospace'],
];
// [name in the CSS, name shown, note]
const SYSTEM = [
  ['system-ui', 'The visitor’s system font', 'San Francisco on Apple, Segoe on Windows'],
  ['Helvetica Neue', 'Helvetica Neue', 'Apple'],
  ['Helvetica', 'Helvetica', 'Apple'],
  ['Avenir Next', 'Avenir Next', 'Apple'],
  ['Segoe UI', 'Segoe UI', 'Windows'],
  ['Arial', 'Arial', 'Apple and Windows'],
  ['Verdana', 'Verdana', 'Apple and Windows'],
  ['Trebuchet MS', 'Trebuchet MS', 'Apple and Windows'],
  ['Georgia', 'Georgia', 'Apple and Windows'],
  ['Palatino', 'Palatino', 'Apple'],
  ['Times New Roman', 'Times New Roman', 'Apple and Windows'],
  ['Courier New', 'Courier New', 'Apple and Windows'],
  ['Menlo', 'Menlo', 'Apple'],
];
const BARE = /^(sans-serif|serif|monospace|system-ui|-apple-system|blinkmacsystemfont)$/i;
const isGeneric = (f) => GENERIC.some(([v]) => v === String(f).toLowerCase());
const quote = (f) => (BARE.test(f) ? f : `"${f.replace(/["\\;{}]/g, '')}"`);

const parts = (stack) =>
  (String(stack || '').match(/"[^"]*"|'[^']*'|[^,]+/g) || []).map((f) => f.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);

// { first, second, fallback, more: names past the second that a change here would drop }
export function readStack(stack) {
  const list = parts(stack);
  const fallback = list.length && isGeneric(list.at(-1)) ? list.pop().toLowerCase() : 'sans-serif';
  return { first: list[0] || '', second: list[1] || '', fallback, more: list.slice(2) };
}
export const writeStack = ({ first, second, fallback }) =>
  [...[first, second].filter(Boolean).map(quote), fallback || 'sans-serif'].join(', ');

const label = (f) => (f === 'system-ui' || f === '-apple-system' ? 'System font' : f);
const sameAsText = (v) => String(v || '').trim() === TEXT_VAR;

const familiesOf = (s) => {
  const out = new Map();
  for (const f of s.fonts || []) (out.get(f.family) || out.set(f.family, []).get(f.family)).push(f);
  return out;
};

// Where the site's style names a family. Custom CSS typed on one element is not looked at, so say "in your site style".
function usedBy(s, family) {
  const has = (v) => parts(v).some((f) => f.toLowerCase() === family.toLowerCase());
  const out = [];
  if (has(s.theme?.[TEXT_VAR])) out.push('Text');
  if (has(s.theme?.[HEAD_VAR])) out.push('Headings');
  if (!out.length) {
    const rest = JSON.stringify([s.theme, s.customLess, s.fontSets, s.snippets]).toLowerCase();
    if (rest.includes(family.toLowerCase())) out.push('other styles');
  }
  return out;
}

function roleHtml(s, h, v, title) {
  const raw = s.theme?.[v] ?? '';
  const head = v === HEAD_VAR;
  const same = head && (sameAsText(raw) || !raw);
  const c = readStack(same ? s.theme?.[TEXT_VAR] : raw);
  const btn = (slot, text, empty) =>
    `<button type="button" class="btn sfpick ${empty ? 'empty' : ''}" data-sfpick="${v}|${slot}">${h(text)}</button>`;
  const weight = String(s.theme?.[WEIGHT_VAR] || '400');
  const css = `font-family:${same || raw ? writeStack(c) : 'system-ui'};${head ? `font-weight:${/^\d00$/.test(weight) ? weight : 400}` : ''}`;
  return `<div class="sfrole">
    <div class="sftitle">${title}</div>
    <div class="sfchoices">
      <div><small>First font</small>${btn('first', same ? 'Same as text' : label(c.first) || 'Default', false)}</div>
      ${
        same
          ? ''
          : `<div><small>If that is missing</small>${btn('second', label(c.second) || 'Add a second font', !c.second)}</div>
      <div><small>Last resort</small><select data-sffall="${v}" aria-label="${title}: last resort">${GENERIC.map(([g, n]) => `<option value="${g}"${g === c.fallback ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`
      }
      ${head ? `<div><small>Weight</small><select data-sfweight aria-label="Heading weight">${['300', '400', '500', '600', '700', '800', '900'].map((w) => `<option${w === weight ? ' selected' : ''}>${w}</option>`).join('')}</select></div>` : ''}
    </div>
    <div class="sfsample ${head ? 'big' : ''}" style="${h(css)}">${head ? 'Never lose track of a sound again' : 'The quick brown fox jumps over the lazy dog. 0123456789'}</div>
    ${!same && c.more.length ? `<div class="hint">This list also has ${h(c.more.map(label).join(', '))}. Choosing a font here shortens it to the ones shown.</div>` : ''}
  </div>`;
}

export const siteFontRoles = (s, h) => roleHtml(s, h, TEXT_VAR, 'Text') + roleHtml(s, h, HEAD_VAR, 'Headings');

// One line per family. `fileRows(files)` draws the per-file fields, shown only when asked for.
export function familyList(s, h, open, fileRows) {
  const fams = familiesOf(s);
  if (!fams.size) return '<div class="empty">No fonts are saved in this site yet. System fonts need no files.</div>';
  return [...fams]
    .map(([name, files]) => {
      const used = usedBy(s, name);
      const from = files.every((f) => f.source === 'Google Fonts') ? 'Google Fonts · ' : '';
      return `<details class="sffam" data-fam="${h(name)}" ${open.has(name) ? 'open' : ''}><summary>
        <span class="aa" style="font-family:${h(quote(name))},system-ui">Aa</span><b>${h(name)}</b>
        <span class="sfmeta">${from}${files.length} file${files.length === 1 ? '' : 's'}</span>
        <span class="sfuse ${used.length ? '' : 'off'}">${used.length ? `Used for ${h(used.join(' and ').toLowerCase())}` : 'Not used in your site style'}</span>
        <button type="button" class="btn small danger" data-sfremove="${h(name)}">Remove</button>
      </summary>${fileRows(files)}</details>`;
    })
    .join('');
}

// ---- samples ----
const loaded = new Set();
// The site's own files, so their samples show in the real font
export function loadSiteFaces(s) {
  for (const f of s.fonts || []) {
    if (loaded.has(f.file)) continue;
    loaded.add(f.file);
    const face = new FontFace(f.family, `url("/fonts/${encodeURIComponent(f.file)}")`, {
      weight: String(f.weight || 400),
      style: f.style || 'normal',
      ...(f.range ? { unicodeRange: f.range } : {}),
    });
    face.load().then(
      (x) => document.fonts.add(x),
      () => loaded.delete(f.file),
    );
  }
}

const samples = new Map();
function loadGoogleSample(row, family, token) {
  const alias = `sample ${family}`;
  if (!samples.has(family))
    samples.set(
      family,
      fetch(`/api/googlefonts/sample?family=${encodeURIComponent(family)}`, { headers: { 'X-Kumi-Token': token } })
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('no sample'))))
        .then((buf) => new FontFace(alias, buf).load())
        .then((face) => document.fonts.add(face)),
    );
  samples.get(family).then(
    () => (row.querySelector('.sfdemo').style.fontFamily = `"${alias}"`),
    () => samples.delete(family),
  );
}

// ---- the picker ----
// Resolves to { name, google } (google: the catalog entry to download first), { name: '' } for none,
// { same: true } for "Same as text", or null when closed.
export function pickFont({ s, h, api, token, gfList, title, none = false, same = false }) {
  const m = document.createElement('div');
  m.id = 'modal2';
  m.innerHTML = `<div class="dlg sfdlg" role="dialog" aria-modal="true" aria-label="${h(title)}"><header><span class="grow">${h(title)}</span><button type="button" class="btn small" data-close aria-label="Close">✕</button></header>
    <div class="body"><input type="search" class="sfq" placeholder="Search fonts, or type the name of one" aria-label="Search fonts"><div class="sflist"></div></div></div>`;
  document.body.appendChild(m);
  const list = m.querySelector('.sflist');
  const q = m.querySelector('.sfq');
  const mine = [...familiesOf(s).keys()];
  let google = gfList.list;
  let failed = '';
  const watch = new IntersectionObserver(
    (seen) => {
      for (const e of seen)
        if (e.isIntersecting) {
          watch.unobserve(e.target);
          loadGoogleSample(e.target, e.target.dataset.name, token);
        }
    },
    { root: m.querySelector('.body'), rootMargin: '200px' },
  );
  const row = (name, shown, note, attrs = '', font = quote(name)) =>
    `<button type="button" class="sfrow" data-name="${h(name)}" ${attrs}><span class="sfdemo" style="${font ? `font-family:${h(font)},system-ui` : ''}">${h(shown)}</span><small>${h(note)}</small></button>`;
  const paint = () => {
    watch.disconnect();
    const t = q.value.trim().toLowerCase();
    const hit = (n) => !t || n.toLowerCase().includes(t);
    const own = mine.filter(hit);
    const sys = SYSTEM.filter(([v, n]) => hit(v) || hit(n));
    const web = (google || []).filter((f) => !mine.includes(f.family) && hit(f.family));
    const typed = q.value.trim().replace(/["\\;{},]/g, '');
    const known = [...mine, ...SYSTEM.map((x) => x[0]), ...web.map((f) => f.family)].some((n) => n.toLowerCase() === t);
    list.innerHTML = [
      !t && same ? row('', 'Same as text', 'Follows the text font', 'data-same', '') : '',
      !t && none ? row('', 'None', 'Go straight to the last resort', 'data-none', '') : '',
      own.length ? `<h5>Saved in this site</h5>${own.map((n) => row(n, n, 'Every visitor sees it')).join('')}` : '',
      sys.length
        ? `<h5>Already on visitors’ computers</h5>${sys.map(([v, n, note]) => row(v, n, note, '', BARE.test(v) ? v : quote(v))).join('')}`
        : '',
      `<h5>Google Fonts (saved into your site when you choose one)</h5>`,
      failed
        ? `<div class="hint">${h(failed)}</div>`
        : !google
          ? '<div class="hint">Loading the list…</div>'
          : web
              .slice(0, 40)
              .map((f) => row(f.family, f.family, f.c, 'data-google', ''))
              .join('') + (web.length > 40 ? '<div class="hint">Showing the 40 most popular. Type to find others.</div>' : ''),
      typed && !known ? `<h5>Something else</h5>${row(typed, typed, 'A font visitors may already have')}` : '',
    ].join('');
    for (const el of list.querySelectorAll('[data-google]')) watch.observe(el);
  };
  paint();
  q.oninput = paint;
  if (!google)
    api('/api/googlefonts').then(
      (d) => {
        google = gfList.list = d.fonts;
        paint();
      },
      (e) => {
        failed = e.message;
        paint();
      },
    );
  q.focus();
  return new Promise((done) => {
    // heard on the window and first, so Escape closes this and never the Settings window underneath
    const onEscape = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      close(null);
    };
    window.addEventListener('keydown', onEscape, true);
    const close = (v) => {
      window.removeEventListener('keydown', onEscape, true);
      watch.disconnect();
      m.remove();
      done(v);
    };
    m.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === m || e.target.closest('[data-close]')) return close(null);
      const r = e.target.closest('.sfrow');
      if (!r) return;
      if (r.hasAttribute('data-same')) return close({ same: true });
      const name = r.dataset.name;
      close({ name, google: r.hasAttribute('data-google') ? google.find((f) => f.family === name) : null });
    });
  });
}

// ---- wiring ----
export function wireSiteFonts(body, ctx) {
  const { s, h, api, token, gfList, draw, toast, addLocalFonts, removeFile } = ctx;
  s.theme ||= {};
  loadSiteFaces(s);
  const set = (v, patch) => {
    const raw = s.theme[v];
    const base = readStack(sameAsText(raw) ? s.theme[TEXT_VAR] : raw);
    s.theme[v] = writeStack({ ...base, ...patch });
    draw();
  };
  for (const b of body.querySelectorAll('[data-sfpick]'))
    b.onclick = async () => {
      const [v, slot] = b.dataset.sfpick.split('|');
      const role = v === TEXT_VAR ? 'Text' : 'Headings';
      const got = await pickFont({
        s,
        h,
        api,
        token,
        gfList,
        title: `${role}: ${slot} font`,
        none: slot === 'second',
        same: v === HEAD_VAR && slot === 'first',
      });
      if (!got) return;
      if (got.same) {
        s.theme[v] = TEXT_VAR;
        return draw();
      }
      if (got.google) {
        const g = got.google;
        const want = ['400', '500', '600', '700'].filter((w) => g.w.includes(w));
        toast(`Downloading ${g.family} into your site…`);
        try {
          const d = await api('/api/googlefont/local', {
            method: 'POST',
            body: JSON.stringify({ family: g.family, weights: want.length ? want : [g.w[0]], italic: g.it, all: false }),
          });
          addLocalFonts(d);
          toast(`${g.family} is saved in your site.${d.warnings.length ? ' ' + d.warnings[0] : ''}`);
        } catch (e) {
          return toast(e.message, true, 6000);
        }
      }
      set(v, { [slot]: got.name });
    };
  for (const el of body.querySelectorAll('[data-sffall]')) el.onchange = () => set(el.dataset.sffall, { fallback: el.value });
  const weight = body.querySelector('[data-sfweight]');
  if (weight)
    weight.onchange = () => {
      s.theme[WEIGHT_VAR] = weight.value;
      draw();
    };
  for (const b of body.querySelectorAll('[data-sfremove]'))
    b.onclick = async (e) => {
      e.preventDefault(); // the button sits in the summary, which would otherwise open
      const name = b.dataset.sfremove;
      const files = (s.fonts || []).filter((f) => f.family === name);
      const inUse = usedBy(s, name);
      if (
        !confirm(
          `Remove ${name} and its ${files.length} file${files.length === 1 ? '' : 's'} from this site?${inUse.length ? `\n\nYour site style still names it, so visitors would get the next font in the list.` : ''}`,
        )
      )
        return;
      try {
        for (const f of files) await removeFile(f.file);
      } catch (err) {
        toast(err.message, true);
      }
      draw();
    };
}
