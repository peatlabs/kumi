# Publishing

Each site has a publish method: site menu → Settings → Publish. **Publish…** builds the site, lists new, changed and removed files, and sends them only after you confirm.

- **GitHub / git**: the output folder is a git repository. Kumi commits and pushes it using your existing git login.
- **SFTP / FTP**: uploads only files that changed since the last publish and can delete files you removed. The password is stored in the macOS Keychain, never in a file. Use **Check connection** to test the details before you close the panel.
- **Zip**: writes a clean zip of the site (no hidden files) to a folder you choose, ready to upload by hand.
- **Nova**: opens the output folder in Nova so you can publish with its own server settings.

Images are compressed and resized at build time (Site settings → Images), so you can drop in full-size originals.
