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

## Translating with Claude

With the Kumi connector, Claude can write the translations. Ask it to translate a page; it will:

1. `kumi_get_languages`: see what is missing, and your _don't translate_ list (Site settings → Languages → Translations by AI).
2. `kumi_set_languages`: add a language, only if you ask (it replaces the list).
3. `kumi_start_translation`: create the translated page as a copy, then rewrite its texts with the usual tools (`kumi_update_element`, `kumi_set_page`, and `kumi_set_menu` on a menu named like `main.fr`).
4. Translate the header, footer and blocks with the targets `header@fr`, `footer@fr` and `block:<id>@fr`.
5. `kumi_translation_done` when a translation matches the default version as it is now.

Everything Claude writes in a language other than the default is marked **Written by AI**:

- the language tab shows a small **AI** mark, the page settings show a note with **Mark as reviewed**, and Preflight warns until a person presses it;
- only a person can clear the mark: a save from the connector sets it again, so any later edit by Claude needs a new review;
- if the default version changes after a translation was written, the tab shows ⚠ and Preflight says the translation is older than its source; **Mark as up to date** clears that.

### Translation notice (optional)

Turn on **Show a “translated by AI” notice** for a language, write the wording in that language, and add a **Translation notice** element to the footer. It shows only on pages marked as written by AI, and goes away after review unless you switch on **Keep the notice after review**.

## Not yet

A visitor banner that offers another language, and menus that carry the AI mark.
