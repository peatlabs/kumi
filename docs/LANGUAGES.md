# Multiple languages

A bundled plugin (`bundled-plugins/multilingual`). A site with no extra languages is not changed in any way.

## Set up

1. **Site settings → General → Language** is the site's default language (for example `en`).
2. **Site settings → Languages** (under Plugins): add the other languages. Visitors see the name you give each one.
3. Set the **site address** (Pages and addresses) so the hreflang tags and sitemap can use full web addresses.

## Pages

Each language version of a page is its own page, and pages that translate each other share a hidden group.

- Open a page. On the Page tab, **Language** says which language it is in, and **Translations** lists the other languages.
- **Create a Français version** copies the page to the language folder (`about` → `fr/about`, the home page → `fr`), ties the two together and opens the copy. Translate its text in the editor as usual.
- Addresses are ordinary page addresses, so the Manage page addresses tool and redirects work on them.

## What gets built

- `<html lang="fr">`, and `dir="rtl"` for Arabic, Hebrew, Persian and Urdu.
- `<link rel="alternate" hreflang>` tags for every translation, including the page itself, plus `x-default` for the default language.
- The same alternates in `sitemap.xml`.
- **Language switcher** element: links to the matching page in each language, or to that language's home page if a page has no translation. Show names or codes, as a row of links or a dropdown.
- Tokens `{{lang}}`, `{{lang.name}}`, `{{lang.dir}}`.
- Menus: a menu named `main.fr` replaces the menu `main` on French pages.

## Language tabs

A strip above the preview shows one tab per language. The tab for the open page is highlighted; the others open that page's translation, or, with a dashed **+** tab, create it. On the header, footer and global blocks the tabs switch the language version.

## Preflight

A **Languages** group lists pages with no version in a language, two pages in one language tied together, pages using a language that is not set up, pages outside their language folder, a missing site address (needed for hreflang), and a header or footer translated for some languages but not all.

## Header, footer and global blocks

Each can have a version per language. Open the header (or footer, or a global block) and choose the language under **Language version** in its panel. A language with no version yet shows a copy of the default; change it and save to create the version. Until a version exists, pages in that language use the default one. **Remove this version** goes back to the default.

The shared header's pencil, and a Global block opened from a page, open the version for that page's language. Each version keeps its own History and recovery of unsaved work.

## Not yet

A visitor banner that offers another language, and the "machine translated" and "reviewed" flags for translations written by Claude.
