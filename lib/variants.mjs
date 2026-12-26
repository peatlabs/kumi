// Language versions of the shared header, footer and of global blocks. They live in the same file as the default version:
//   { layout: [...], i18n: { fr: { layout: [...] } } }
// A language with no entry uses the default layout. The editor works on one language at a time as an ordinary document,
// so the functions here turn the stored file into that document and back.
export const LANG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
export const langOf = (url) => {
  const l = url.searchParams.get('lang') || '';
  return LANG.test(l) ? l : '';
};
const copy = (x) => JSON.parse(JSON.stringify(x));

// A short fingerprint of some content (FNV-1a), to tell whether a translation is older than the text it came from.
export function hashOf(value) {
  let x = 0x811c9dc5;
  for (const c of JSON.stringify(value ?? null)) {
    x ^= c.codePointAt(0);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x.toString(36);
}

// The stored file as a plain document for one language (a copy of the default layout when it has no version yet).
export function variantDoc(base, lang) {
  const { i18n, ...rest } = base || {};
  const v = i18n?.[lang];
  return {
    ...rest,
    layout: copy(v?.layout ?? rest.layout ?? []),
    lang,
    translated: !!v,
    machineTranslated: !!v?.machineTranslated,
    sourceHash: v?.sourceHash || '',
    stale: !!(v?.sourceHash && v.sourceHash !== hashOf(rest.layout)), // the default version changed after this one was written
  };
}
// The file to store after the editor saved a language's document.
// machineTranslated and sourceHash are kept too. The sourceHash "@now" means "written from the default version as it is now".
export const withVariant = (base, lang, doc) => ({
  ...(base || {}),
  i18n: {
    ...(base?.i18n || {}),
    [lang]: {
      layout: Array.isArray(doc?.layout) ? doc.layout : [],
      ...(doc?.machineTranslated ? { machineTranslated: true } : {}),
      ...(doc?.sourceHash ? { sourceHash: doc.sourceHash === '@now' ? hashOf(base?.layout || []) : String(doc.sourceHash) } : {}),
    },
  },
});
export function withoutVariant(base, lang) {
  const { i18n, ...rest } = base || {};
  const left = { ...(i18n || {}) };
  delete left[lang];
  return Object.keys(left).length ? { ...rest, i18n: left } : rest;
}
// Saving the default version must not lose the translations stored beside it.
export const keepVariants = (base, doc) => (base?.i18n && doc.i18n === undefined ? { ...doc, i18n: base.i18n } : doc);
