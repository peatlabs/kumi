// Plain-language versions of the accessibility checker's most common findings: what it means, and what to do in Kumi.
// The checker's own wording is kept as the fallback for anything not listed here.
const T = {
  'color-contrast': [
    'The text is too close in color to what is behind it, so people with weaker eyesight (or a screen in sunlight) can’t read it.',
    'Make the text darker or the background lighter (or the other way round in dark areas). The suggested color above is the nearest one that passes.',
  ],
  'image-alt': [
    'A screen reader has nothing to say for this picture.',
    'Select the image, and type a short description in Alt text. If it’s only decoration, turn on “Decorative image”.',
  ],
  'link-name': [
    'A link with no readable text: a screen reader can only say “link”.',
    'Give the link some text, or for an icon or picture link add a label that says where it goes.',
  ],
  'button-name': [
    'A button with no text: a screen reader can only say “button”.',
    'Type the button’s text, or give an icon button a label.',
  ],
  'heading-order': [
    'The headings jump a level (for example an H2 followed by an H4), which makes the outline confusing for screen readers.',
    'Change the heading level (HTML element in the headline’s Settings) so the levels go down one step at a time. Looks are separate: use the size setting to restyle.',
  ],
  'page-has-heading-one': [
    'Every page should have one main heading (H1) that says what the page is.',
    'Open the page’s top headline and set its HTML element to H1.',
  ],
  'empty-heading': ['A heading with nothing in it.', 'Type the heading text, or delete the element.'],
  'landmark-banner-is-top-level': [
    'The page has a header inside another header or landmark. Screen readers list these as “banner” areas, and it should be one, at the top level.',
    'Kumi’s header is already the banner. Any Section in it that has its HTML element set to “header” should be changed back to the default (Settings, Advanced). Kumi now does this for you when it builds.',
  ],
  'landmark-no-duplicate-banner': [
    'The page has more than one “banner” (header) area; there should be exactly one.',
    'Kumi’s header is already the banner. Set any Section inside it to the default HTML element rather than “header”. Kumi now does this for you when it builds.',
  ],
  'landmark-contentinfo-is-top-level': [
    'A footer area sits inside another landmark; it should be the one at the bottom level of the page.',
    'Set any Section inside the footer to the default HTML element rather than “footer”. Kumi now does this for you when it builds.',
  ],
  'landmark-no-duplicate-contentinfo': [
    'The page has more than one “footer” area; there should be exactly one.',
    'Set any Section inside the footer to the default HTML element rather than “footer”.',
  ],
  'landmark-unique': [
    'Two areas of the page have the same role and name, so a screen reader user can’t tell them apart.',
    'Usually a side effect of two headers or footers, or two menus. Give each menu its own label (Advanced tab), or remove the duplicate.',
  ],
  region: [
    'Some content isn’t inside a main area, header or footer, so screen reader users can’t jump to it.',
    'Keep page content in Sections inside the page itself, not outside the header, page and footer.',
  ],
  'document-title': ['The page has no title in browser tabs and search results.', 'Fill in “Browser title” in the page’s settings.'],
  'html-has-lang': ['The site doesn’t say which language it’s written in.', 'Choose the language in Site settings.'],
  label: ['A form field has no label, so people using screen readers don’t know what to type.', 'Give the field a Label.'],
  'duplicate-id': [
    'Two things on the page share the same ID, which can break links and screen readers.',
    'Change the Anchor on one of them.',
  ],
  'meta-viewport': [
    'The page stops people from zooming on a phone.',
    'Remove any custom <meta viewport> that sets user-scalable=no or a maximum scale.',
  ],
  'link-in-text-block': [
    'Links inside text are only told apart by color.',
    'Turn on underlines for links in Style (Links), or make the link color stronger.',
  ],
};
export const plainFor = (rule) => (T[rule] ? { what: T[rule][0], fix: T[rule][1] } : null);
