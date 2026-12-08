# Kumi code audit and add-on design

Branch `audit-and-plugins`. Nothing here is pushed or packaged.

## Fixed on this branch

| # | Problem | Fix |
|---|---------|-----|
| 1 | **Any website could control the editor server.** It listened on 127.0.0.1 but never checked who was asking. A page open in your browser could `PUT` pages, change a site's publish host, or start a publish (which sends the Keychain password to that host). Confirmed on a scratch server before the fix. | `server.mjs` rejects any request whose `Host` is not 127.0.0.1/localhost or whose `Origin` is another site (403). The editor, the Claude connector and the Electron window are unaffected. |
| 2 | Uploads had no size limit. | 256 MB cap. |
| 3 | Toast messages were inserted as HTML, so a preset or file name containing markup would run in the editor. | `toast()` is text unless the caller passes `html = true` (only the Build message does). |
| 4 | A copied site's `.kumi/manifest.json` could list `../` paths that Build would then delete. | Build only deletes inside the output folder. |
| 5 | Dead code: 4 unused imports, `hasSite`, `esc0`. | Removed. |
| 7 | **The preview could reach the editor.** It was an `srcdoc` frame, which shares the editor's origin, so any script in a page (an HTML element, Head code, pasted embed code, or something Claude wrote through the connector) could call the editor API. Tested with a hostile script before and after. | The preview now loads from its own address, `preview.localhost:PORT`, which the browser treats as a different site. That address is served only the site's files (css, js, fonts, media), never the API or the editor. The editor and preview talk by message only, and the editor ignores messages from anything but the preview frame. The accessibility scan uses the same arrangement. After the change, a test script in a page got: editor DOM blocked, editor API blocked, own-address API 403, writes 403. |
| 6 | One element that throws broke the whole page render. | Render errors become a warning (and a red box in the editor). |

## Still open, in order of importance

1. **FTP publishing sends the password in clear text unless "secure" is set.** Make FTPS the default, and warn on plain FTP.
2. **`editor/app.js` is one 1,630-line, 105 KB file** with 25 `innerHTML` assignments that rely on remembering to call `h()`. Split by panel (it already has `*-panel.js` files) and use a tagged template that escapes by default.
3. **Tests are minimal.** `npm test` runs `test/smoke.mjs`: element schema checks, a build of every template site, and the add-on loader. Still missing: the accessibility scan and anything that clicks through the editor.
4. `server.mjs` holds the whole preview script as one long string. Move it to `editor/preview.js`.
5. `elements.mjs` and `elements-extra.mjs` are split by history, not by purpose. Group by category (text, media, layout, navigation).
6. 27 lines are over 400 characters (mostly `fields` definitions). They work, but are hard to diff.
7. Comments: mostly short and useful. I did not mass-edit them. The long header blocks in `uikit-trim.mjs`, `optimize.mjs` and `mcpb.mjs` could shrink by half.

## Add-ons: elements and sources

**Can an Electron app read a library folder? Yes.** Kumi already stores its site list in the user data folder (`~/Library/Application Support/Kumi`, which is `KUMI_HOME`). Add-ons live in `library/` inside it, outside `Kumi.app`, so they survive app updates and don't need a new release.

```
~/Library/Application Support/Kumi/library/
  elements/data_table.mjs     an element (shows up in the "add element" picker)
  sources/weather.mjs         a source (provides {{weather.today}} and/or rows)
```

Add-on files are small JS modules, shaped like the built-in elements:

```js
export default (kit) => ({
  id: 'my_thing', title: 'My thing', group: 'basic',
  fields: { text: kit.txt('Text') },
  render: (p, ctx) => `<p>${kit.esc(p.text)}</p>`,
});
```

`examples/library/elements/data_table.mjs` is a working element that fills a table from a CSV in the site's `data/` folder.

### What a source is

A source is `{ id, title, tokens(site), names(site), rows(site, name) }`, every part optional:

- `tokens` gives `{{id.key}}` variables that work in any text field, link or title. These come built in from **`block`** (a `data/blocks.json` file, so `{{block.hours}}` is your reusable text) and from any add-on source.
- `names` lists what exists, so an element can offer a dropdown (field `options` can now be a function).
- `rows` returns a list of records for tables and lists. The built-in **`table`** source reads `data/*.csv`.

Elements ask for data with `ctx.rows('table', 'prices')`.

### Local files vs remote data (the part you asked about)

A published Kumi site is plain files, so there are two ways to use data from somewhere else:

1. **At build time (what sources do now).** Kumi reads the file or fetches the URL while building and writes the result into the HTML. Fast, works everywhere, but the data is only as fresh as your last Build and Publish. A source can read any local file, or fetch a URL when it builds.
2. **In the visitor's browser.** The page loads a small script that calls `fetch('https://…/data.json')` when it opens and fills in the content. Data stays live without rebuilding, but the other server has to allow it (CORS), the content is not in the HTML for search engines, and it needs a fallback if the request fails. The source format leaves room for this (a source could return a script to include), but nothing implements it yet.

### Trust and safety

- Add-ons are code with your permissions. They are loaded **only from the library folder**, never from a site's own folder, so a site you download cannot run code on your machine.
- Names can't override built-in elements or sources. A file with an error is skipped and listed under `GET /api/library`; the rest still load.
- A safer second tier (elements defined by JSON plus a template, with no code) is possible later for sharing with other people.

### Not built yet

- A "Reload add-ons" button in the editor. `POST /api/library/reload` exists. For now restart Kumi after adding a file.
- A screen listing installed add-ons and their errors (data is in `/api/state` under `library`).
- A field type for choosing a block or table that refreshes without reloading the page.
- Per-site add-ons, and installing from a zip.
- Packaging check: I ran everything through the Node server, not the packaged Electron app.

## Things I did not test

The editor UI after the toast change (a one-line change, but I did not click through it), the packaged Electron app, and the accessibility scan on the new example element. While testing I ran `npm run build` twice, which rebuilt the Peat Labs output folder from the open site. It only rewrites files whose content changed.

## Search and sharing (added after the audit)

Site settings → **Search & sharing**: site address, share image, theme color, "hide the whole site from search engines", sitemap/robots on or off, security headers, redirects. Each page gets: hide from search, canonical address, share title, share description, share image. A page with the slug `404` is built as `404.html`, hidden from search and left out of the sitemap.

The build now writes `sitemap.xml`, `robots.txt`, `_headers` (security headers for Netlify and Cloudflare Pages, also added to `.htaccess`), `_redirects`, and a small forwarding page at each old address you list. Head tags added to every page: canonical, `robots` noindex where it applies, Open Graph and Twitter card tags, theme color. Nothing is added in the editor preview. Also added: a **link check** at build time (links, images and `#sections` that lead nowhere are listed in the build warnings), and links typed by hand in text, such as `/about`, are now rewritten to the page's real address (`about.html` or `about/index.html`). Before this, the Project showcase template's `/project-one` links only worked on hosts that hide `.html`.

Also added: **Nofollow and Noreferrer** on every element where you choose a link (image, icon, button, list item, grid item, nav and subnav items, panel, overlay and slider items; the logo and site title always link home, so they don't have them), and **structured data** (Site settings → Search & sharing): the home page says who the site belongs to (organization, person or local business, with phone, email, address and profile links) plus the site itself, and other pages get a breadcrumb. Written only when the site address is set.

Not done yet: a search/share preview in the editor, and the tabbed right panel it would live in.

## Editor interface (right and left panels)

- **Right panel:** icon tabs (Content, Style, Advanced; Page, Search and share, Advanced for page settings), collapsible sections, compact rows, segmented controls, switches, the `{{ }}` button inside fields, hints behind an "i". Sections come from `lib/panel-groups.mjs` (one table, all built-in elements); add-on elements can set `group` on a field, and fields without one group by key prefix.
- **Search and share tab:** Google-style result preview with character counts and a share-card preview (Facebook, X, Messages). One share image per page; per-platform images are not built.
- **Left panel:** pill tabs, icon toolbar, Style groups as cards.
- **Layout tree:** Cmd/Ctrl-click and Shift-click select several elements, which then drag, hide, duplicate or delete together. Items (accordion, list, grid, gallery...) show in the tree and can be reordered there. Section, column and item levels are styled differently.
- Not tested: the packaged Electron app, real mouse drags (tested with scripted drag events), Header and Footer views after these changes.
