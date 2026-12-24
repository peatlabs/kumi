# Testing Kumi on Windows

The tests pass on Windows and the ARM app starts. The rest of this list still needs checking by hand (Parallels Windows 11, or any Windows PC).

## Set up

1. Install Node 22 (nodejs.org) and Git.
2. `git clone https://github.com/peatlabs/kumi.git`, then `git checkout windows-support`.
3. `npm ci`

## Checks, in order (note the first one that fails and paste its message)

1. `npm test` — should end with "all passed".
2. `npm run app` — the desktop app opens. Make a site from a template.
3. Build it and open the output folder from Kumi (Explorer should open with the file selected).
4. Site settings → Publishing → Zip: publish, open the zip, check it has no `.git` or `_headers` (if "no _headers" is checked).
5. Save a publishing password (SFTP or S3), close and reopen Kumi, check it says "saved ✓".
6. Export the site as a `.kumisite`, import it back as a new site.
7. Pick a folder and a picture with the file dialogs. Use Page addresses to rename a page into a folder (`services/work`).
8. `npm run package:win` — makes `release\Kumi-win32-x64`. Run `Kumi.exe` from there (expect a SmartScreen warning: it is unsigned).
9. Install the Claude connector (Connect Claude) and ask Claude to list the pages.
10. Site settings → Search and sharing → Share card: switch it on (set the site address first). The three layouts should show text in a real font, not boxes or blanks. Build, and check `share\home.png` exists. Text is drawn from the site's own font file when one is in the Fonts list, otherwise from a font Windows has (Georgia, Arial ...).

## Known limits

- The Windows build must be packaged on Windows (the image and build tools are native).
- Unsigned, so SmartScreen warns on first run.
- Google Fonts download, Creative Cloud fonts and real Netlify/S3 publishing are untested everywhere.
