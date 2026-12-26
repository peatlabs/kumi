# Plugins

A plugin changes what Kumi **builds**. It keeps the core small: things like multiple languages can live in a plugin
instead of in the app. A plugin can also bring its own elements and sources (see [ADD-ONS.md](ADD-ONS.md)).

Plugins are code that runs on your computer with your permissions. Install only ones you trust.
Kumi reads plugins only from its own library folder, never from a site's folder, so opening someone else's site can't run code.

## Where they live

The Kumi data folder is `~/Library/Application Support/Kumi` on a Mac and `%APPDATA%\Kumi` on Windows.

```
<Kumi data folder>/library/plugins/<id>/
  plugin.json      who it is
  index.mjs        the entry file (name set by "entry" in plugin.json)
  elements/*.mjs   optional, same shape as add-on elements
  sources/*.mjs    optional, same shape as add-on sources
```

The folder name must equal the plugin's `id`. A plugin with an empty folder name, a bad manifest, or a hook that does not exist is skipped and listed in the add-on status with the reason. To switch one off without deleting it, set `"enabled": false` in `plugin.json` or put an empty file called `.disabled` in its folder.

## plugin.json

```json
{ "id": "my-plugin", "name": "My plugin", "version": "1.0.0", "description": "What it does.", "api": 1, "entry": "index.mjs" }
```

`api` is the version of the hook contract the plugin was written for. A plugin that asks for a newer one than the app has is skipped.

## The entry file

```js
export default (kumi) => {
  kumi.on('page.head', (tags, { site, page }) => tags + '<meta name="x" content="y">');
};
```

`kumi` has `id`, `version`, `folder`, `kit` (the same helpers add-on elements receive) and `on(hook, fn)`.

A hook function receives the current value and a context. Return a changed value, or nothing to leave it as it was.
Hooks must answer straight away (no promises). If one throws, the build carries on and the error shows up as a warning.
**A plugin should do nothing until the site switches it on in its own settings**, so installing one never changes existing sites.

## Hooks

| Hook               | Value                              | Context                    | Use it to                                                   |
| ------------------ | ---------------------------------- | -------------------------- | ----------------------------------------------------------- |
| `site.loaded`      | the whole site object              | none                       | add or change pages, menus or settings after a site is read |
| `build.pages`      | the list of pages to build         | `{ site }`                 | add language versions of pages, or drop pages               |
| `page.vars`        | the `{{token}}` values             | `{ site, page, editor }`   | add tokens, or swap values per language                     |
| `page.menus`       | menus (name → items)               | `{ site, page, editor }`   | give a page its own menus                                   |
| `page.lang`        | the language code                  | `{ site, page }`           | set `<html lang>` per page                                  |
| `page.head`        | extra `<head>` HTML (starts empty) | `{ site, page, editor }`   | add tags such as hreflang                                   |
| `page.html`        | the finished page HTML             | `{ site, page, editor }`   | last-moment changes                                         |
| `preflight.checks` | the groups of Preflight checks     | `{ site, pages, siteDir }` | add a group of checks                                       |
| `files.extra`      | `{ path: text }` of extra files    | `{ site, warnings }`       | add or change sitemap.xml, robots.txt, redirects…           |

`editor` is true while the page is drawn in the editor preview, so a plugin can skip things that only matter in a real build.

## Editor extensions

A plugin with an `editor.js` next to its `plugin.json` is loaded when the editor starts (served from the plugin's own folder, and only for plugins that loaded):

```js
export default (kumi) => {
  kumi.settingsSection({ id: 'my-section', label: 'My plugin', icon: 'globe', render: ({ s, card }) => '<h3 class="sh">…</h3>', bind: (root, { s, redraw }) => {} });
  kumi.pageFields({ render: ({ doc, S, h }) => '<div class="field">…<select data-page="myKey">…</select></div>' });
  kumi.pageTools({ bind: (panel) => panel.addEventListener('click', …) });
};
```

- `settingsSection` adds a section under **Plugins** in Site settings. Inputs with `data-s="key"` (text or select) and `data-sc="key"` (switch) save straight to the site's settings. `bind` runs after each draw and gets the section's element. Call `redraw()` after changing the settings object yourself.
- `pageFields` adds HTML to the Page tab of page settings. Inputs with `data-page="key"` save to the page.
- `docFields` adds HTML to the panel of the header, footer and global blocks. `pageBar` fills a strip above the preview (`render` returns HTML, `bind` is called once).
- `pageTools` is for click handlers on that panel (it is wired once).
- `kumi` also carries `h` (escape), `api`, `put`, `toast`, `S` (editor state), `change`, `openDoc`, `save`, `modal` and `closeModal`.

## Bundled plugins

Plugins in the app's own `bundled-plugins/` folder load the same way and are marked as bundled. A plugin in your library folder can't reuse a bundled plugin's id. The first one is [Multiple languages](LANGUAGES.md).

Not yet covered, to be added when a real plugin needs them: new menu item types, per-language header and footer, and Preflight checks from a plugin.

See `examples/library/plugins/example-hooks/` for a small working plugin.
