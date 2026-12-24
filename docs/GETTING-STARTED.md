# Getting started

## Requirements

Node.js 20 or newer. The desktop app is Electron (macOS today). The editor itself runs in any modern browser.

## Run it

```bash
npm install
npm run app                        # desktop app
npm start                          # editor in your browser at http://localhost:4000
npm start -- ~/Sites/my-site       # open (and remember) a site folder
npm run build -- ~/Sites/my-site   # build without the editor
```

## Sites

Kumi manages any number of sites. Click the site name at the top left, then **Your sites**, to create a site, add an existing folder, switch, or change a site's folders.

Each site has a **source folder** (pages, media, settings: what you edit) and an **output folder** (the built, uploadable site). The list is stored in Kumi's own app-data folder (`~/Library/Application Support/Kumi/sites.json`), not inside any site. Removing a site only removes it from the list.

Building never deletes files it didn't write, so the output folder can be a git repository (`.git`, `CNAME` and other files are left alone).

## Editor basics

- Drag sections, rows and elements in the layout tree. Undo, redo and save (⌘S) are in the top bar.
- Name sections (Settings → Name) to find them quickly.
- Save any section or element as a preset with ☆. Presets appear in the add picker.
- Site settings hold variables, fonts, scripts and tracking, theme variables, menus and media.
- Dark mode is one switch for the whole site.
- Builds print accessibility warnings: missing alt text, skipped heading levels, extra or missing h1, empty links, duplicate ids.

## Adding an element

Add it to `lib/elements.mjs` (or `lib/elements-extra.mjs`). `fields` drive the settings panel and `render` returns the HTML. See [Add-ons](ADD-ONS.md) to ship one without changing Kumi itself.

## Free images

In the media browser, the **Free images** tab searches [Openverse](https://openverse.org) for photos, art and drawings that are free to use, including on commercial sites. Choosing one copies it into your site's `media/` folder, so your site never links to Openverse.

- **CC0 and public domain** images need no credit. Choose "No credit needed" in the search to see only these.
- **CC BY and CC BY-SA** images need the creator credited. Kumi remembers the credit (in `credits.json`) and shows it with the image, either as a caption below or as a small box in the bottom right corner. Set the default in Site settings → Images. Each image can override it under **Photo credit**.
- You are responsible for checking the license on the image's own page. Searches are sent to openverse.org. Turn the feature off in Site settings → Images.
