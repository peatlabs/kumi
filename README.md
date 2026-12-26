# Kumi

> **Heads up, this is a beta.** It's early software, so you may hit a few rough edges. Keep a copy of your site folder. It's just plain files, so that's easy. If you find a bug or have an idea, let me know.

Kumi (組み, "to put together") is a visual page builder for small, fast websites. You stack up sections, rows and elements, and Kumi writes clean [UIkit](https://getuikit.com) code for you. What you end up with is a plain folder of files you can host anywhere. No database, no server to babysit.

![The Kumi editor with the Peat Labs home page open](docs/images/editor.png)

## Why I made it

I love making things. I'm a designer, not a programmer, so I came up with the ideas, fussed over the interface, and tested it over and over. Claude Code wrote the code. I made it for myself first. My own site, [peatlabs.dev](https://peatlabs.dev), is built with it. Now I'm sharing it.

## What it does

**Build**
- Drag and drop, with undo, a live preview, and tablet and phone views. You can type right on the page
- You don't have to start from a blank page. There are site templates (even a company intranet), dozens of page templates and ready-made sections, all with pictures. Filter them by page type and style
- Global blocks. Build a sidebar or any shared piece once, drop it on as many pages as you like, and change it everywhere at once
- A shared header and footer, menus with dropdowns, and a Library to save your favorite sections, pages and presets
- Site-wide tokens (`{{variables}}`), a data tab for tables, and a Form element. A static site has no server of its own, so forms send to a form service or your own address (see [Forms](docs/FORMS.md))

**Style**
- Theme colors, dark mode, spacing, and style controls for each element
- Fonts your way. Upload your own, link a font service, or pick a Google font. You can load it from Google, or download it into your site with its license

**Check before you publish**
- Preflight looks for the stuff that's easy to miss. Titles, descriptions, links, images, accessibility basics, spelling, leftover placeholder text and more. Click a problem and it takes you right there
- Run an accessibility scan and a speed test, on your built site or the live one
- Get your site into Google Search. Kumi walks you through Search Console, checks your live site and hands you what to paste. Nothing extra gets tracked
- Images get compressed and resized when you build, and unused CSS gets trimmed

**Publish**
- Git (GitHub Pages and friends), SFTP or FTP, Netlify, S3-style storage (Amazon S3, Cloudflare R2, Backblaze B2), or a clean zip. Kumi shows you what's new, changed or removed first, and sends nothing until you say so. See [Publishing](docs/PUBLISHING.md)

**Work with Claude (if you want to)**
- There's an optional connector that lets Claude read and edit the site you have open in Kumi, global blocks included. It can't publish. That part is up to you

No accounts, no tracking. Kumi only goes online when you ask it to (free images, Google Fonts, publishing, live checks).

![The Style settings](docs/images/style.png)

## Getting it running

Grab the app from the [Releases](https://github.com/peatlabs/kumi/releases) page. There's one for Apple silicon Macs, and two for Windows (x64 and ARM). The Windows apps are lightly tested and not signed, so you may see a SmartScreen warning.

To run it from the code, you'll need Node.js 20 or newer.

```bash
npm install
npm run app     # desktop app (Electron)
npm start       # or the editor in your browser at http://localhost:4000
```

Make a new site from the site menu at the top left, edit it, and press **Build** or **Publish…**.

Want to package your own? Use `npm run package` (macOS) or `npm run package:win` (on Windows). There's a Linux script too (`npm run package:linux`), but I haven't tested it.

## Useful commands

```bash
npm test                          # smoke tests: builds every template and checks the editor's pieces
npm run lint                      # ESLint
npm run build -- ~/Sites/my-site  # build a site without the editor
npm run thumbs                    # retake the template and section pictures
```

## Documentation

- [Getting started](docs/GETTING-STARTED.md): installing, sites, the command line
- [Site folder reference](docs/SITE-FOLDER.md): what each file in a site does
- [Publishing](docs/PUBLISHING.md): git, SFTP/FTP, Netlify, S3 and zip
- [Forms](docs/FORMS.md): contact forms on a static site
- [Add-ons](docs/ADD-ONS.md): custom elements and data sources
- [Plugins](docs/PLUGINS.md): hooks that change what Kumi builds (a plugin can also bring elements and sources)
- [Multiple languages](docs/LANGUAGES.md): language versions of pages, hreflang and a language switcher (bundled plugin)
- [Security](SECURITY.md) and [third-party software](THIRD-PARTY.md)

## Contributing

Bug reports, ideas and pull requests are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[Apache 2.0](LICENSE). UIkit is © YOOtheme GmbH and MIT licensed. Kumi is independent and not affiliated with YOOtheme.
