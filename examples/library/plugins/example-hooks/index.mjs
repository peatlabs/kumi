// A plugin is a folder in <Kumi data>/library/plugins/ with plugin.json and an entry file like this one.
// It registers functions for hooks. Each function receives the current value (and some context) and returns a changed value,
// or nothing to leave it as it is. A plugin should do nothing unless the site has switched it on in its own settings.
export default (kumi) => {
  const on = (site) => site.settings.exampleHooks === true;

  // An extra tag in every page's <head>.
  kumi.on('page.head', (tags, { site }) => (on(site) ? '<meta name="generator" content="Kumi + example-hooks">' : tags));

  // A new {{token}} that works in any text field: {{example.pages}}.
  kumi.on('page.vars', (vars, { site }) => (on(site) ? { ...vars, 'example.pages': String(site.pages.length) } : vars));

  // An extra file in the built site: humans.txt.
  kumi.on('files.extra', (files, { site }) => {
    if (on(site)) files['humans.txt'] = `Built with Kumi.\nPages: ${site.pages.length}\n`;
    return files;
  });
};
