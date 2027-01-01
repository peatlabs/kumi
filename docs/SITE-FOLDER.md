# Site folder reference

- `pages/*.json`: one file per page (section → row → column → elements). A page with `"draft": true` is left out of the build, sitemap and menus
- `partials/header.json`, `footer.json`: shared header and footer, built like pages
- `blocks/<id>.json`: global blocks (named pieces of layout placed on many pages with the Global block element). Built into every page that uses them
- `menus.json`: named menus used by the Navbar and Menu elements
- `settings.json`: title, light/dark mode, URL style, `{{variables}}`, theme variables, fonts, scripts and tracking, and the publishing choices (method, host, Netlify site, S3 bucket. Passwords and tokens are never in this file. They are kept in the Keychain on a Mac, or encrypted in Kumi's data folder on Windows)
  - `localRun` (true/false) and `homeFile`: **Local run structure**, for a site opened straight from a folder, drive or share. The build is just the home page (named by `homeFile`, default “Start_Here”. Spaces in the name become underscores) plus `content/` (every other page, keeping its folders: a page with pages under it is `folder/index.html`, the pages under it are `folder/name.html`) and `content/site-assets/` (css, js, fonts, media, downloads). Links are rewritten for every depth. No `_headers`, sitemap, robots or 404. Not for a site you publish online.
- `data/*.csv`: data tables used by Data elements, and `credits.json`: picture credits kept from Openverse
- `presets.json`: "My Presets" for this site (presets for all sites are kept in Kumi's data folder)
- `media/`, `fonts/`: images and installed fonts, copied to the built site
- `css/`, `js/`: your own stylesheets and scripts. Every `css/*.css` is linked after the theme CSS
- `static/`: copied to the output root (HTML, CSS and JS in it are tidied like the rest of the site) (robots.txt, CNAME, ...)
- `.kumi/`: Kumi's own working files (publish record, picture cache, build list, `trash/` holding deleted pages, blocks, pictures, fonts and tables for 60 days). Never exported or published
- `dist/`: the built site (default output folder)
