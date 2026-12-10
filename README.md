# Kumi

Kumi (組み, "to put together") is a visual page builder for small, fast static websites. Arrange sections, rows and elements in an editor; Kumi writes clean [UIkit](https://getuikit.com) markup and builds a plain site you can host anywhere.

- Drag-and-drop editor with undo, presets and a live preview
- Built-in accessibility checks, image compression and responsive sizes
- Site-wide variables, fonts, theme colors, dark mode and menus
- Publish to git, SFTP/FTP or a zip, or open the output in Nova
- Works with Claude through an optional connector
- No database, no accounts, no tracking: your site is a folder of files

## Quick start

Requires Node.js 20 or newer.

```bash
npm install
npm run app     # desktop app (Electron, macOS)
npm start       # or the editor in your browser at http://localhost:4000
```

Create a site from the site menu at the top left, edit it, and press **Build** or **Publish…**.

## Documentation

- [Getting started](docs/GETTING-STARTED.md): installing, sites, the command line
- [Site folder reference](docs/SITE-FOLDER.md): what each file in a site does
- [Publishing](docs/PUBLISHING.md): git, SFTP/FTP, zip and Nova
- [Forms](docs/FORMS.md): contact forms on a static site
- [Add-ons](docs/ADD-ONS.md): custom elements and data sources
- [Security](SECURITY.md) and [third-party software](THIRD-PARTY.md)

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## Licence

[Apache 2.0](LICENSE). UIkit is © YOOtheme GmbH and MIT licensed. Kumi is independent and not affiliated with YOOtheme.
