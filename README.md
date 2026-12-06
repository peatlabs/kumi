# Kumi

Kumi (組み, "to put together") is a local visual page builder that writes plain UIkit markup and compiles to a static site. No Eleventy.


    npm start                          # editor at http://localhost:4000 (uses ./site)
    npm start -- sites/patchdex        # edit a different site folder
    npm run build -- sites/patchdex    # compile without the editor → <site>/dist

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
