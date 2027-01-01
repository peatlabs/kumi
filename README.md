# Kumi

Kumi (組み, "to put together") is a visual page builder for small, fast websites. You stack up sections, rows and elements, and Kumi writes clean [UIkit](https://getuikit.com) code for you. What you end up with is a plain folder of files you can host anywhere. No database, no server to babysit.

Kumi is in beta, so expect bugs or issues. It's a work in progress, so new versions may be posted at any time. If you have a feature request or issue, please submit them!

<a href="https://github.com/peatlabs/kumi/releases"><img src="https://img.shields.io/badge/Download-Kumi%20beta%20for%20Mac%20and%20Windows-2e5281?style=for-the-badge&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjEwIDEwIDEwMCAxMDAiPjxwYXRoIGZpbGw9Im5vbmUiIHN0cm9rZT0iI2ZmZiIgc3Ryb2tlLXdpZHRoPSI3IiBkPSJNMjggMTRIOTJMMTA2IDI4VjkyTDkyIDEwNkgyOEwxNCA5MlYyOFoiLz48cGF0aCB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMC4yNjEgODIuNzI0KSBzY2FsZSgwLjA1OTk1NykiIGZpbGw9IiNmZmYiIGQ9Ik05NCAtMjcwQzgzIC0xODIgNjIgLTkzIDI5IC0zMkM0NSAtMjcgNzUgLTEzIDg3IC00QzEyMCAtNjggMTQ0IC0xNjQgMTU4IC0yNThaTTM2MiAtMzQzQzM3MSAtMzIyIDM3NyAtMzAzIDM4MSAtMjg2TDQ0MCAtMzE0QzQyNiAtMzY4IDM4MyAtNDUzIDM0MSAtNTE3TDI4NiAtNDkzQzMwMyAtNDY2IDMyMCAtNDM1IDMzNSAtNDA0QzI4MCAtNDAyIDIyNSAtMzk5IDE3NSAtMzk3QzI0NCAtNDgzIDMyNCAtNjAxIDM4MiAtNjk1TDMxOCAtNzIzQzI5MCAtNjY5IDI1MiAtNjA0IDIxMSAtNTQxQzE5NSAtNTYyIDE3NCAtNTg2IDE1MCAtNjEwQzE4OCAtNjY0IDIzMCAtNzQ0IDI2NCAtODExTDE5OCAtODM2QzE3NyAtNzgxIDE0MiAtNzA2IDEwOSAtNjUwQzk5IC02NTkgODkgLTY2OCA3OSAtNjc2TDQxIC02MjhDODggLTU4NiAxNDIgLTUyOSAxNzIgLTQ4NEMxNTAgLTQ1MiAxMjcgLTQyMSAxMDUgLTM5NUM4MiAtMzk0IDU5IC0zOTMgMzkgLTM5M0w0NSAtMzI2TDIwOCAtMzM0TDIwOCA3OEwyNzYgNzhMMjc2IC0zMzhaTTMxMSAtMjU2QzMzOCAtMTk0IDM2NiAtMTE0IDM3NSAtNjJMNDM0IC04MkM0MjUgLTEzNCAzOTYgLTIxMyAzNjcgLTI3NFpNNTU5IC0yMTFMODEzIC0yMTFMODEzIC0yMEw1NTkgLTIwWk04MTMgLTcxM0w4MTMgLTUyOUw1NTkgLTUyOUw1NTkgLTcxM1pNODEzIC0yNzhMNTU5IC0yNzhMNTU5IC00NjJMODEzIC00NjJaTTg4NiAtMjBMODg2IC03ODBMNDg3IC03ODBMNDg3IC0yMEwzODEgLTIwTDM4MSA0OEw5NjMgNDhMOTYzIC0yMFoiLz48L3N2Zz4=" alt="Download Kumi beta for Mac and Windows"></a>

![The Kumi editor with the Peat Labs home page open](docs/images/editor.png)

## Why I made it

I love making things, but I'm a designer, not a coder. I have been frustrated lately with having to keep up with lots of software updates with various CMS solutions, and with all the PHP issues going on, I decided it was time to try something different. What if I built a page builder that made creating the site easy, but compiled and published standard HTML files with only CSS and JS files along with them? Then, since I was familiar with YOOtheme's UIkit framework, I decided to use that. The result is Kumi, a free site building tool that makes flat file websites.

## What it does

**Build**
- Drag and drop elements, inline text editing, a live preview, and tablet and phone views
- Built-in starter site templates (even a company intranet). Both page templates and ready-made sections are included
- Global blocks that let you place an element in the block and load the block on any page, so the same content loads anywhere the block is placed
- A shared header and footer with a menu builder and a preset or customizable mobile menu
- A built-in connector to [Openverse](https://openverse.org) so you can pull images and icons into your site easily
- Site-wide tokens (`{{variables}}`), a data tab for tables, and a Form element. A static site has no server of its own, so forms send to a form service or your own address (see [Forms](docs/FORMS.md))

**Style**
- Theme colors, dark mode, spacing, and style controls for each element
- Use Google Fonts (linked or locally downloaded), add your own font files or enter a link to Adobe Fonts

**Check before you publish**
- Visitor statistics inside Kumi, with a free [GoatCounter](https://www.goatcounter.com) account. No cookies
- Preflight looks for any issues before publishing. Titles, descriptions, links, images, accessibility basics, spelling, leftover placeholder text and more. Click a problem and it takes you right there
- Run an accessibility scan and a speed test, on your built site or the live one
- A Google Search setup assistant walks you through Search Console, checks your live site and hands you what to paste. Nothing extra gets tracked
- Images get compressed and resized when you build, and unused CSS gets trimmed

**Publish**
- Git (GitHub Pages and friends), SFTP or FTP, Netlify, S3-style storage (Amazon S3, Cloudflare R2, Backblaze B2), or a clean zip. Kumi shows you what's new, changed or removed first, and sends nothing until you click publish. See [Publishing](docs/PUBLISHING.md)

**Work with Claude (if you want to)**
- There's an optional connector that lets Claude read and edit the site you have open in Kumi. It can't publish, but it can build for you, or assist you as much or as little as you want.

## What your site can score

These are the scores for [peatlabs.dev](https://peatlabs.dev), which is built with Kumi, on [PageSpeed Insights](https://pagespeed.web.dev). Mobile and desktop got the same scores (December 2026). Your scores will depend on your images, fonts and anything else you add.

If your scores are lower, you can ask Claude for help through the connector. Run your site through PageSpeed Insights, then give Claude the results or a screenshot. It can fix things like page descriptions, image descriptions and heading order right in Kumi. For things it can't change itself, it can explain what to do.

<img src="docs/images/pagespeed.png" width="606" alt="PageSpeed scores: 100 for Performance, Accessibility, Best Practices and SEO, and 2 of 2 for Agentic Browsing">

## Getting it running

Download the app from the [Releases](https://github.com/peatlabs/kumi/releases) page. There's one for Apple silicon Macs, and two for Windows (x64 and ARM). The Windows apps are lightly tested and not signed, so you may see a SmartScreen warning.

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
npm run build -- ~/Sites/my-site  # build a site without the editor (on Windows, use a path like C:\Sites\my-site)
npm run thumbs                    # retake the template and section pictures
```

## Why UIkit?

I chose UIkit because I was already familiar with the structure and classes. I also knew it had a specific look to it that was different from Tailwind, which AI tends to use a lot. While Bootstrap is perfectly fine as a framework, I just prefer UIkit and went with that. You can find more info about it at [GetUIkit.com](https://getuikit.com).

## Can it use Bootstrap, Tailwind or another framework?

Maybe you only use Bootstrap, or you'd like Tailwind CSS. Kumi can't do that right now. It's tightly tied to YOOtheme's UIkit framework. Changing it would take a lot of work, but it isn't out of the question. The app itself could stay as it is, with a framework choice for each site. Each element would need a new version for that framework, and so would the style settings. Some things, like sliders, might work differently or need extra code.

## No affiliate links

Kumi has no affiliate links and gets no kickbacks. The outside services it connects to or suggests are only there to make things easier. None of them pay us anything.

## Documentation

- [Getting started](docs/GETTING-STARTED.md): installing, sites, the command line
- [Site folder reference](docs/SITE-FOLDER.md): what each file in a site does
- [Publishing](docs/PUBLISHING.md): git, SFTP/FTP, Netlify, S3 and zip
- [Forms](docs/FORMS.md): contact forms on a static site
- [Add-ons](docs/ADD-ONS.md): custom elements and data sources
- [Plugins](docs/PLUGINS.md): hooks that change what Kumi builds (a plugin can also bring elements and sources)
- [Multiple languages](docs/LANGUAGES.md): language versions of pages, hreflang and a language switcher (bundled plugin)
- [Running Kumi on a web server](docs/WEB-SERVER.md): how a web host could offer it inside their admin panel (needs work first)
- [Security](SECURITY.md) and [third-party software](THIRD-PARTY.md)

## Contributing

Bug reports, ideas and pull requests are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[Apache 2.0](LICENSE). UIkit is © YOOtheme GmbH and MIT licensed. Kumi is independent and not affiliated with YOOtheme.
