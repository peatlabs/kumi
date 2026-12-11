# Site folder reference

- `pages/*.json`: one file per page (section → row → column → elements)
- `partials/header.json`, `footer.json`: shared header and footer, built like pages
- `menus.json`: named menus used by the Navbar and Menu elements
- `settings.json`: title, light/dark mode, URL style, `{{variables}}`, theme variables, fonts, scripts and tracking
  - `localRun` (true/false) and `homeFile`: **Local run structure**, for a site opened straight from a folder, drive or share. The build is just the home page (named by `homeFile`, default “Start_Here”; spaces in the name become underscores) plus `content/` (every other page) and `content/site-assets/` (css, js, fonts, media, downloads). No `_headers`, sitemap, robots or 404. Not for a site you publish online.
- `presets.json`: "My Presets" for this site (presets for all sites live in the builder's own `presets.json`)
- `media/`, `fonts/`: images and installed fonts, copied to the built site
- `css/`, `js/`: your own stylesheets and scripts; every `css/*.css` is linked after the theme CSS
- `static/`: copied to the output root untouched (robots.txt, CNAME, ...)
- `dist/`: the built site (default output folder)
