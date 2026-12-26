# Add-ons: elements and sources

Kumi stores its site list in its data folder:

- **Mac:** `~/Library/Application Support/Kumi`
- **Windows:** `%APPDATA%\Kumi` (or `%USERPROFILE%\.kumi` if you run the editor in your browser)

You can also choose another folder with the `KUMI_HOME` setting. Add-ons live in `library/` inside the data folder, not inside the app. That way they stay put when you update Kumi.

```
<Kumi data folder>/library/
  elements/data_table.mjs     an element (shows up in the "add element" picker)
  sources/weather.mjs         a source (provides {{weather.today}} and/or rows)
```

Add-on files are small JS modules, shaped like the built-in elements:

```js
export default (kit) => ({
  id: 'my_thing',
  title: 'My thing',
  group: 'basic',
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

### Local files vs remote data

A published Kumi site is plain files, so there are two ways to use data from somewhere else:

1. **At build time (what sources do now).** Kumi reads the file or fetches the URL while building and writes the result into the HTML. Fast, works everywhere, but the data is only as fresh as your last Build and Publish. A source can read any local file, or fetch a URL when it builds.
2. **In the visitor's browser.** The page loads a small script that calls `fetch('https://…/data.json')` when it opens and fills in the content. Data stays live without rebuilding, but the other server has to allow it (CORS), the content is not in the HTML for search engines, and it needs a fallback if the request fails. The source format leaves room for this (a source could return a script to include), but nothing implements it yet.

### Trust and safety

- Add-ons are code with your permissions. They are loaded **only from the library folder**, never from a site's own folder, so a site you download cannot run code on your machine.
- Names can't override built-in elements or sources. A file with an error is skipped and listed under `GET /api/library`. The rest still load.
- A safer second tier (elements defined by JSON plus a template, with no code) is possible later for sharing with other people.
