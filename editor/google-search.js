// Site settings → Google Search: the things Google asks a site owner to do, in order, with what to paste where.
import { verifyTag, verifyDns, domainOf, propertyOf, consoleUrl } from './google-setup.js';

// Links into Search Console. Their addresses are filled in by wireGoogle, which knows the property and account.
const open = (page, text) => `<a class="btn small" data-gopen="${page}" target="_blank" rel="noopener">${text}</a>`;
const copy = (value, h) =>
  `<div class="row2"><input readonly value="${h(value)}" aria-label="Text to copy"><button class="btn small" type="button" data-gcopy="${h(value)}">Copy</button></div>`;

// What Kumi can tell from the settings alone, before anything is published
export function readiness(s, pages, open) {
  const base = String(s.siteUrl || '')
    .trim()
    .replace(/\/+$/, '');
  // the page open in the editor may be newer than the list
  const all = (pages || []).map((p) => (open && p.slug === open.slug ? { ...p, ...open } : p));
  const home = all.find((p) => p.slug === 'index') || {};
  const hidden = all.filter((p) => p.noindex && p.slug !== '404' && p.pageType !== 'thanks');
  return [
    [/^https:\/\/[^\s/?#]+/i.test(base), 'Site address starts with https', 'Set it under Pages and addresses.'],
    [!s.noindexSite && !home.noindex, 'The site is not hidden from search', 'Check Search and sharing, and the home page’s settings.'],
    [s.seoFiles !== false, 'Sitemap and robots.txt are written', 'Switch it on under Search and sharing.'],
    [!!home.description, 'The home page has a description', 'Add it in the home page’s settings.'],
    [!!s.favicon, 'The site has an icon', 'Google shows it in results. Add one under General, square and 512 px.'],
    [!!s.ldType || !!s.siteNameLd, 'Google is told the site’s name', 'Turn on the switch below.'],
    [
      !hidden.length,
      'No other pages are hidden from search',
      `Hidden: ${hidden.map((p) => p.title || p.slug).join(', ')}. Fine if you meant it.`,
    ],
  ];
}

const list = (rows, h) =>
  `<ul class="gchecks">${rows
    .map(
      ([ok, title, help]) =>
        `<li class="${ok ? 'ok' : 'no'}"><span aria-label="${ok ? 'Done' : 'Needs attention'}">${ok ? '✓' : '!'}</span><div><b>${h(title)}</b>${ok ? '' : `<small>${h(help)}</small>`}</div></li>`,
    )
    .join('')}</ul>`;

export function renderGoogle({ s, S, h, card, opt, sw, field }) {
  const base = String(s.siteUrl || '')
    .trim()
    .replace(/\/+$/, '');
  const domain = domainOf(base);
  const pasted = (key, ok, example, bad) =>
    `<input data-s="${key}" value="${h(s[key] || '')}" placeholder="${h(example)}" spellcheck="false" autocomplete="off">${s[key] && !ok ? `<div class="hint gwarn">${bad}</div>` : ''}`;
  return `
    <h3 class="sh">Google Search</h3><p class="slead">Get your site into Google Search Console, Google's free tool for site owners. No sign-in inside Kumi, and nothing extra is added to track your visitors.</p>
    ${card({
      ic: 'shield',
      title: '1. Get the site ready',
      body:
        `<div data-gready>${list(readiness(s, S.pages, S.doc), h)}</div>` +
        opt(
          'Tell Google your site’s name',
          'Adds a few hidden lines to the home page with the site title and address. Not needed if “About you or your business” is filled in.',
          sw('siteNameLd', !!s.siteNameLd),
        ),
    })}
    ${card({
      ic: 'search',
      title: '2. Add your site to Search Console',
      desc: 'Google suggests a Domain property. One entry covers http and https, with and without www.',
      body: domain
        ? field(
            'Your Google account (optional)',
            '<input type="email" data-gaccount placeholder="you@gmail.com" autocomplete="off">',
            'If you have more than one, the buttons here open this one. Kept on this computer, not in your site.',
          ) +
          `<p>${open('/welcome', 'Open Search Console')}</p>` +
          field('Choose “Domain” and enter this', copy(domain, h)) +
          field(
            'Google gives you a TXT record. Paste it here',
            pasted('googleDns', verifyDns(s.googleDns), 'google-site-verification=…', 'That does not look like Google’s TXT record.'),
            'Then add the same record where you manage your domain (its DNS settings). Use “Check my live site” below, then click Verify in Google.',
          )
        : '<p class="hint">Add your site address under Pages and addresses first.</p>',
    })}
    ${card({
      ic: 'code',
      title: 'No access to your DNS?',
      desc: 'Use a “URL prefix” property instead. It covers only the exact address you enter.',
      body:
        (base ? field('Choose “URL prefix” and enter this', copy(`${base}/`, h)) : '') +
        field(
          'Pick “HTML tag”, then paste the tag here',
          pasted(
            'googleVerify',
            verifyTag(s.googleVerify),
            '<meta name="google-site-verification" content="…">',
            'That does not look like Google’s tag.',
          ),
          'Kumi puts it on your home page. Publish, check below, then click Verify. Leave it here, Google looks for it again later.',
        ),
    })}
    ${card({
      ic: 'globe',
      title: '3. Check the published site',
      desc: 'Looks at your own site: every form of the address, your verification, the sitemap and robots.txt.',
      body: '<button class="btn small" type="button" data-gcheck>Check my live site</button><div data-gresult aria-live="polite"></div>',
    })}
    ${card({
      ic: 'sitemap',
      title: '4. Send your sitemap',
      body: base
        ? (propertyOf(s).startsWith('sc-domain:')
            ? field('In Search Console, open Sitemaps and submit this', copy(`${base}/sitemap.xml`, h))
            : field(
                'In Search Console, open Sitemaps and type this',
                copy('sitemap.xml', h),
                'Your address is already filled in there. A Domain property needs the whole thing: <code>' +
                  h(`${base}/sitemap.xml`) +
                  '</code>',
              )) + `<p>${open('/sitemaps', 'Open Sitemaps')}</p>`
        : '<p class="hint">Add your site address first.</p>',
    })}
    ${card({
      ic: 'arrow',
      title: '5. Ask Google to look at your home page',
      body:
        `<p>${open('', 'Open Search Console')}</p>` +
        (base
          ? field('Copy your home page address', copy(`${base}/`, h)) +
            '<ol class="gsteps"><li>In Search Console, click the search bar across the top. It says “Inspect any URL in…”</li><li>Paste the address there and press Return.</li><li>Wait for the report, then click <b>Request indexing</b>.</li></ol>'
          : '') +
        '<p class="hint">If it already says “URL is on Google”, you don’t need to do anything. New sites can take a few days to show up.</p>',
    })}`;
}

export function wireGoogle(box, s, api, h, S) {
  const account = box.querySelector('[data-gaccount]');
  let who = '';
  const link = () =>
    box.querySelectorAll('[data-gopen]').forEach((a) => {
      // adding a property has none to pick yet
      a.href = consoleUrl(a.dataset.gopen, a.dataset.gopen === '/welcome' ? '' : propertyOf(s), who);
    });
  link();
  api('/api/prefs').then((p) => {
    who = p.googleAccount || '';
    if (account) account.value = who;
    link();
  });
  account?.addEventListener('change', async () => {
    who = (await api('/api/prefs', { method: 'PUT', body: JSON.stringify({ googleAccount: account.value }) })).googleAccount;
    account.value = who;
    link();
  });
  // keep the check marks and the warnings current as things are switched and pasted
  box.addEventListener('change', (e) => {
    const key = e.target.dataset.s;
    link();
    box.querySelector('[data-gready]').innerHTML = list(readiness(s, S.pages, S.doc), h);
    if (key !== 'googleDns' && key !== 'googleVerify') return;
    e.target.parentElement.querySelector('.gwarn')?.remove();
    const good = key === 'googleDns' ? verifyDns(s[key]) : verifyTag(s[key]);
    if (s[key] && !good)
      e.target.insertAdjacentHTML(
        'afterend',
        `<div class="hint gwarn">That does not look like Google’s ${key === 'googleDns' ? 'TXT record' : 'tag'}.</div>`,
      );
  });
  box.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-gcopy]');
    if (c) {
      await navigator.clipboard.writeText(c.dataset.gcopy);
      c.textContent = 'Copied';
      setTimeout(() => (c.textContent = 'Copy'), 1500);
      return;
    }
    const b = e.target.closest('[data-gcheck]');
    if (!b) return;
    const out = box.querySelector('[data-gresult]');
    b.disabled = true;
    out.textContent = 'Checking…';
    try {
      const { siteUrl, googleVerify, googleDns } = s;
      const r = await api('/api/google/check', { method: 'POST', body: JSON.stringify({ siteUrl, googleVerify, googleDns }) });
      out.innerHTML = list(
        r.checks.map((x) => [
          x.ok,
          `${x.title}: ${x.detail}`,
          x.id === 'variant' ? 'Turn on “Send everyone to one secure address” under Server, or set a redirect at your host.' : '',
        ]),
        h,
      );
    } catch (err) {
      out.textContent = err.message;
    }
    b.disabled = false;
  });
}
