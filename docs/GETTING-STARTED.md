# Getting started

## What you need

The easiest way is to download the app from the [Releases](https://github.com/peatlabs/kumi/releases) page. There are versions for Mac (Apple silicon) and Windows (x64 and ARM).

If you want to run it from the code, you'll need Node.js 20 or newer. The desktop app is built with Electron. You can also run the editor in any modern browser.

## Running it from the code

```bash
npm install
npm run app                        # desktop app
npm start                          # editor in your browser at http://localhost:4000
npm start -- ~/Sites/my-site       # open a site folder (Kumi remembers it)
npm run build -- ~/Sites/my-site   # build without the editor
```

On Windows, write the folder as a Windows path, like `C:\Users\you\Sites\my-site`.

## Sites

You can have as many sites as you like. Click the site name at the top left, then **Your sites**. From there you can create a site, add an existing folder, switch between sites or change a site's folders. If you don't want a site to show in the site menu, click the eye icon. It stays in **Your sites**, so you can still open it from there.

Each site has two folders:

- The **source folder** is what you edit. It holds your pages, media and settings.
- The **output folder** is the finished site, ready to upload.

Kumi keeps your list of sites in its own data folder, not inside any site. For the desktop app, that's here:

- **Mac:** `~/Library/Application Support/Kumi/sites.json`
- **Windows:** `%APPDATA%\Kumi\sites.json`

If you run the editor in your browser on Windows, it uses `%USERPROFILE%\.kumi` instead.

 Removing a site only removes it from the list. Your files stay where they are.

Building never deletes files that Kumi didn't make. That means your output folder can be a git repository. Files like `.git` and `CNAME` are left alone.

## The basics

- Drag sections, rows and elements around in the Layout panel on the left.
- Undo, redo and save are in the top bar. You can also save with ⌘S (Ctrl+S on Windows).
- Give your sections names so they're easy to find.
- Click ☆ to save a section or element as a preset. Your presets show up when you add something new.
- **Site settings** is where you find fonts, tokens, code and tracking, media and publishing.
- To make the whole site dark, go to Site settings → General and change **Mode**.
- When you build your site, Kumi shows a list of any accessibility problems it finds. For example, an image with no description (alt text), a link with no text, or headings that are out of order.

## Free images

In the media browser, the **Free images** tab searches [Openverse](https://openverse.org) for photos, art and drawings. They are all free to use, including on commercial sites. When you choose one, Kumi copies it into your site's `media/` folder. Your site never links to Openverse.

- **CC0 and public domain** images don't need a credit. Choose **No credit needed** in the search to only see these.
- **CC BY and CC BY-SA** images need you to credit the creator. Kumi remembers the credit and shows it with the image. It can be a caption below the image or a small box in the bottom right corner. You can set this in Site settings → Media, or change it on each image under **Photo credit**.

It's your responsibility to check the license on the image's own page. Your searches are sent to openverse.org. If you don't want this feature, you can turn it off in Site settings → Media.

## Adding your own element

If you're a developer, you can add elements in `lib/elements.mjs` or `lib/elements-extra.mjs`. The `fields` list creates the settings panel, and `render` returns the HTML. You can also add one without changing Kumi at all. See [Add-ons](ADD-ONS.md).
