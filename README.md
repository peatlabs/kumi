# Kumi

Kumi (組み, "to put together") is a local visual page builder. You arrange sections, rows and elements in an editor; Kumi writes plain [UIkit](https://getuikit.com) markup and compiles it to a static site you can upload anywhere.

## Requirements
Node.js 20 or newer. The desktop app is built with Electron (macOS today; the editor itself runs in any modern browser).

## Install
    npm install


    npm run app                        # the desktop app (Electron): window with the editor
    npm start                          # same editor in your browser at http://localhost:4000
    npm start -- ~/Sites/my-site       # open (and remember) a specific site folder
    npm run build -- ~/Sites/my-site   # compile without the editor

## Sites
Kumi manages any number of sites. Click the site name at the top left → **Your sites** to create a new site, add an existing folder, switch, or change a site's folders.
Each site has a **source folder** (pages, media, settings: what you edit) and an **output folder** (the built, uploadable site). The list lives in Kumi's own app-data folder
(`~/Library/Application Support/Kumi/sites.json`), not inside any site. Removing a site only removes it from the list.
Building never deletes files it didn't write, so the output folder can be a git repository (`.git`, `CNAME` and other files are left alone).

## A site folder contains
- `pages/*.json`          one file per page (section → row → column → elements)
- `partials/header.json`, `footer.json`   shared header and footer, built like pages
- `menus.json`            named menus (Navbar and Menu elements use them)
- `settings.json`         title, mode (light/dark), URL style, `{{variables}}`, theme variables, fonts, scripts & tracking
- `presets.json`          "My Presets" for this site (presets for all sites live in the builder's own `presets.json`)
- `media/`, `fonts/`      images and installed fonts (copied to the built site)
- `css/`, `js/`           your own stylesheets/scripts; every `css/*.css` is linked after the theme CSS
- `static/`               copied to the output root untouched (robots.txt, appcast.xml, CNAME…)
- `dist/`                 the built site

## Editor features
- Named sections (Settings → Name), drag-and-drop tree, undo/redo, ⌘S save.
- ☆ Save any section/element as a preset; presets appear in the add picker.
- Site settings: Variables, Fonts (upload, variable-font ranges like `300 700`), Scripts & tracking (each snippet on/off), Theme (UIkit Less variables), Menus, Media.
- Dark mode is one switch; the whole site is inverse and the Theme → Dark mode colors apply.
- Build prints accessibility warnings: missing alt text, skipped heading levels, extra/missing h1, empty links, duplicate ids.

## Adding an element
Add it to `lib/elements.mjs` (or `lib/elements-extra.mjs`): `fields` drive the settings panel, `render` returns HTML.

## Publishing

Each site has a publish method (site name menu → Settings → Publish):

- **GitHub / git** – the output folder is a git repository; Kumi commits and pushes it using your existing git login.
- **SFTP / FTP** – uploads only the files that changed since the last publish; optionally deletes files you removed. The password is stored in the macOS Keychain, never in a file.
- **Nova** – opens the output folder in Nova so you can publish with its own server settings.

**Publish…** builds the site, lists the new / changed / removed files, and only sends them after you confirm.

## More
- [Add-ons: custom elements and data sources](docs/ADD-ONS.md)
- [Security](SECURITY.md)
- [Third-party software](NOTICE.md)

## Licence
MIT. See [LICENSE](LICENSE). UIkit is © YOOtheme GmbH and MIT licensed; Kumi is independent and not affiliated with YOOtheme.
