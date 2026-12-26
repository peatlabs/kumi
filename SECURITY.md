# Security

## Model

Kumi is a local app. Its editor server listens on `127.0.0.1` only, and every request is checked:

- the `Host` header must be the local address (blocks DNS rebinding)
- the `Origin` header must match it (blocks other websites from sending changes)
- the page preview runs on a separate origin, in a sandboxed frame, and can only read files from an allow-list
- file names, page slugs and media names are validated, and paths are resolved inside the site folder
- Build only deletes files Kumi wrote earlier, and only inside the output folder
- external programs (`git`, `zip`, `security`) are started with argument lists, never through a shell
- Publishing passwords and tokens are never saved in a site's files. On a Mac they are kept in the Keychain. On Windows the desktop app saves them encrypted for your Windows account, in Kumi's own data folder.

Free image downloads only come from addresses Openverse returns. They must be https, are checked against private and local network addresses (also when the connection is made, and after redirects), accept only picture types, and are capped at 25 MB.

Add-ons (see `docs/ADD-ONS.md`) are code that runs with your permissions. They load only from Kumi's own library folder, never from a site folder.

## Known limits

- Anything you add as custom HTML, head code or scripts is published as written.
- Plain FTP sends the password unencrypted. Use FTPS or SFTP.

## Reporting a problem

Please open a private security advisory on the project's repository instead of a public issue.
