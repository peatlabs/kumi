// Shared by the plugin's build code (index.mjs, the switcher) and its editor panels (editor.js). Plain functions, no imports.

export const COMMON = {
  en: 'English',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  it: 'Italiano',
  pt: 'Português',
  nl: 'Nederlands',
  sv: 'Svenska',
  da: 'Dansk',
  nb: 'Norsk',
  fi: 'Suomi',
  pl: 'Polski',
  cs: 'Čeština',
  tr: 'Türkçe',
  ru: 'Русский',
  uk: 'Українська',
  el: 'Ελληνικά',
  ar: 'العربية',
  he: 'עברית',
  fa: 'فارسی',
  hi: 'हिन्दी',
  ja: '日本語',
  ko: '한국어',
  zh: '中文',
};
export const RTL = new Set(['ar', 'he', 'fa', 'ur']);
export const CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

export const defaultCode = (settings) => (CODE.test(settings?.lang || '') ? settings.lang : 'en');
export const nameOf = (code, settings) =>
  (settings?.languages || []).find((l) => l.code === code)?.name || COMMON[code] || COMMON[code.split('-')[0]] || code;

// The default language first, then the ones added in Site settings (a repeated or invalid code is ignored).
export function languagesOf(settings) {
  const d = defaultCode(settings);
  const seen = new Set([d]);
  const out = [{ code: d, name: nameOf(d, settings), isDefault: true }];
  for (const l of settings?.languages || []) {
    if (!l || !CODE.test(l.code || '') || seen.has(l.code)) continue;
    seen.add(l.code);
    out.push({ code: l.code, name: l.name || COMMON[l.code] || l.code, isDefault: false });
  }
  return out;
}
export const isMulti = (settings) => languagesOf(settings).length > 1;
export const pageLang = (page, settings) => {
  const known = languagesOf(settings).some((l) => l.code === page?.lang);
  return known ? page.lang : defaultCode(settings);
};
export const dirOf = (code) => (RTL.has(code.split('-')[0]) ? 'rtl' : 'ltr');

// The pages that are translations of each other, as { code → page }. A page with no group stands alone.
export function translationsOf(pages, page, settings) {
  const out = {};
  const mine = pageLang(page, settings);
  out[mine] = page;
  if (!page?.group) return out;
  for (const p of pages) if (p !== page && p.slug !== page.slug && p.group === page.group && !p.draft) out[pageLang(p, settings)] ||= p;
  return out;
}

// The address a translation of this page would have: the language folder in front of the page's own address.
export function translationSlug(slug, fromCode, toCode, settings) {
  const d = defaultCode(settings);
  let base = slug;
  if (fromCode !== d && (slug === fromCode || slug.startsWith(`${fromCode}/`)))
    base = slug === fromCode ? 'index' : slug.slice(fromCode.length + 1);
  if (toCode === d) return base;
  return base === 'index' ? toCode : `${toCode}/${base}`;
}

// The home page of a language: the page with the address "fr", else "index" for the default language.
export const homeOf = (pages, code, settings) => {
  const d = defaultCode(settings);
  return pages.find((p) => !p.draft && pageLang(p, settings) === code && (code === d ? p.slug === 'index' : p.slug === code)) || null;
};
