# Kumi

> **Beta.** Kumi is early software, so expect some rough edges. Keep a copy of your site folder. It's just plain files, so that's easy. Feedback and bug reports are welcome.

Kumi (組み, "to put together") is a visual page builder for small, fast static websites. You arrange sections, rows and elements in an editor. Kumi writes clean [UIkit](https://getuikit.com) markup and builds a plain site you can host anywhere. There's no database and no server to run. Your site is a folder of files.

![The Kumi editor with a sample site open](docs/images/editor.png)

## What it does

**Build**
- Drag-and-drop editor with undo, a live preview and tablet and phone views. You can edit text right on the page
- Ready-made starting points, each with a picture. There are site templates (including a company intranet), dozens of page templates and ready-made sections. You can filter them by page type and style
- Global blocks. Build a sidebar or any shared piece once, place it on as many pages as you like, and change it everywhere at once
- Shared header and footer, menus with dropdowns, a Library for saved sections, pages and presets
- Site-wide tokens (`{{variables}}`), a data tab for tables, and a Form element. A static site has no server of its own, so the form sends answers to a form service or your own address (see [Forms](docs/FORMS.md))

**Style**
- Theme colors, dark mode, spacing and per-element style controls
- Fonts. Upload your own, link a font service, or pick from Google Fonts. You can use a Google font from Google, or download it into your site with its license

**Check before you publish**
- Preflight checks titles, descriptions, links, images, accessibility basics, spelling, leftover placeholders and more. You can jump right to each problem
- Accessibility scan and speed test, on the built site or on the live one
- Images are compressed and resized at build time, and unused CSS is trimmed

**Publish**
- Git (GitHub Pages and similar), SFTP or FTP, Netlify, S3-compatible storage (Amazon S3, Cloudflare R2, Backblaze B2), or a clean zip. Kumi lists what's new, changed or removed, and sends nothing until you confirm. See [Publishing](docs/PUBLISHING.md)

**Work with Claude (optional)**
- An optional connector lets Claude read and edit the site that is open in Kumi, including global blocks. It never publishes, that's up to you

No accounts, no tracking. Kumi only talks to the network when you ask it to (free images, Google Fonts, publishing, live checks).

![The Style settings](docs/images/style.png)

## Quick start

Requires Node.js 20 or newer.

```bash
npm install
npm run app     # desktop app (Electron)
npm start       # or the editor in your browser at http://localhost:4000
```

Create a site from the site menu at the top left, edit it, and press **Build** or **Publish…**.

A ready-made Mac app (Apple silicon) is on the [Releases](https://github.com/peatlabs/kumi/releases) page. Windows apps (x64 and ARM) are coming soon. To package your own, use `npm run package` (macOS) or `npm run package:win` (on Windows). There's also a Linux script (`npm run package:linux`), but it's untested.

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

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[Apache 2.0](LICENSE). UIkit is © YOOtheme GmbH and MIT licensed. Kumi is independent and not affiliated with YOOtheme.
