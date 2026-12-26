# Kumi

Kumi (組み, "to put together") is a visual page builder for small, fast websites. You stack up sections, rows and elements, and Kumi writes clean [UIkit](https://getuikit.com) code for you. What you end up with is a plain folder of files you can host anywhere. No database, no server to babysit.

Kumi is in beta, so expect bugs or issues. It's a work in progress, so new versions may be posted at any time. If you have a feature request or issue, please submit them!

<a href="https://github.com/peatlabs/kumi/releases"><img src="https://img.shields.io/badge/Download-Kumi%20beta%20for%20Mac%20and%20Windows-2e5281?style=for-the-badge&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjQgNCA0MyAzNSI+PHBhdGggZD0iTTM0LjUxNDcsNi4wMTQ3bC0yMC42MDgxLDIuMTY2Yy01LjQyNjMuNTcwMy05LjM3NjgsNS40NDg4LTguODA2NCwxMC44NzUxbC43MDgxLDYuNzM3NmMuNTcwMyw1LjQyNjIsNS40NDg4LDkuMzc2NywxMC44NzUxLDguODA2NGwxNC4zNDgxLTEuNTA4Yy41ODY1LS4wNjE3LDEuMDgwNi0uNDQyNSwxLjI4OTItLjk5MzkuMjA5LS41NTExLjA5MTYtMS4xNjM3LS4zMDY1LTEuNTk4bC0xLjM3MDMtMS40OTY4Yy0uMzMwOS0uMzYxNy0uODE5NC0uNTQ2OS0xLjMwNzItLjQ5NTZsLTEzLjE0ODQsMS4zODJjLTIuODI5LjI5NzMtNS4zNzIzLTEuNzYyMi01LjY2OTYtNC41OTEybC0uNzA4My02LjczODVjLS4yOTczLTIuODI5MSwxLjc2MjItNS4zNzIzLDQuNTkxMi01LjY2OTdsMjAuNjA3NC0yLjE2NTljMi44Mjk0LS4yOTc0LDUuMzczLDEuNzYyNyw1LjY3MDQsNC41OTJsLjcwODEsNi43Mzc2Yy4yNTIyLDIuMzk5Mi0xLjIzMDQsNC42Njg5LTMuNDg5NSw1LjQzMDJsLTIuNDY5Ny0yLjY5ODRjLS4zMzA5LS4zNjE3LS44MTk4LS41NDcxLTEuMzA3My0uNDk1OWwtMi4wMTgzLjIxMjJjLS41ODYzLjA2MTYtMS4wODAzLjQ0MjQtMS4yODkzLjk5MzVzLS4wOTE2LDEuMTYzOC4zMDY1LDEuNTk4NGw3LjM4OTUsOC4wNzE0Yy4zMzA5LjM2MTcuODE5NC41NDY4LDEuMzA2OS40OTU2bDIuMDE3OC0uMjEyMWMuNTg2Mi0uMDYxNiwxLjA4MDMtLjQ0MjQsMS4yODkzLS45OTM1LjIwODktLjU1MTUuMDkxMi0xLjE2NC0uMzA2OS0xLjU5ODNsLTEuNTc1My0xLjcyMTRjMy4zMzM5LTEuOTUzLDUuMjY0MS01LjY5OTcsNC44NTY3LTkuNTc2N2wtLjcwODItNi43Mzc2QzQ0LjgxOTQsOS4zOTQ5LDM5Ljk0MDksNS40NDQ0LDM0LjUxNDcsNi4wMTQ3WiIgZmlsbD0iI2ZmZiIvPjwvc3ZnPg==" alt="Download Kumi beta for Mac and Windows"></a>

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
