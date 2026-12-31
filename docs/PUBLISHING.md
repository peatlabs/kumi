# Publishing

Each site has a publish method: site menu → Settings → Publish. **Publish…** builds the site, lists new, changed and removed files, and sends them only after you confirm.

- **GitHub / git**: the output folder is a git repository. Kumi commits and pushes it using your existing git login.
- **SFTP / FTP**: uploads only files that changed since the last publish and can delete files you removed. Your password is never saved in your site's files. On a Mac it's kept in the Keychain. On Windows the desktop app saves it encrypted for your Windows account. Use **Check connection** to test the details before you close the panel.
- **Zip**: writes a clean zip of the site (no hidden files) to a folder you choose, ready to upload by hand.
- **Netlify**: sends the whole site to Netlify as one deploy, which goes live when Netlify has finished (visitors never see a half-updated site). You need a Netlify account and a personal access token (app.netlify.com → User settings → Applications). Leave **Netlify site** empty the first time and Kumi creates a new site and remembers it. The token is stored like a password.
- **S3 storage**: uploads only the files that changed to Amazon S3 or any storage that speaks the S3 protocol, such as Cloudflare R2 or Backblaze B2. Fill in the endpoint, region, bucket, access key ID and secret access key from your provider, and turn on public access or the website setting for the bucket there. Kumi sets the right file types, so pages open instead of downloading.

Other hosts work through the methods above. GitHub Pages, GitLab Pages, Cloudflare Pages and Vercel all publish a git repository, so use **GitHub / git** and connect the repository to the host once. Dropbox and Google Drive no longer serve websites, so they can't be used.

## Don't have a host?

Netlify has a free plan and is an easy place to start.

1. Make a free account at [netlify.com](https://www.netlify.com).
2. In your Netlify account, [make a personal access token](https://app.netlify.com/user/applications) and copy it.
3. In Kumi, open Settings → Publish, choose **Netlify** and paste in the token. Leave the site name empty.
4. Save the settings, then click Publish.

Your site gets an address ending in netlify.app. You can add your own domain in Netlify later. The free plan has a monthly limit and each publish uses some of it, so check [Netlify's pricing page](https://www.netlify.com/pricing/).

Kumi has no affiliate links and gets no kickbacks. We don't get any money for suggesting Netlify or any other service.

Images are compressed and resized at build time (Site settings → Images), so you can drop in full-size originals.

## The Live button

The button next to Save opens your page in a new tab. It shows **Preview** when it opens the copy on your computer.

It shows **Live**, with a green dot, when it opens your real website. That happens when all of these are true:

- You published from Kumi, using anything except a zip file.
- Nothing has changed since then.
- Your website address is filled in under Site settings.

Hold Option (Alt on Windows) and click to open the copy on your computer instead. Kumi can't see changes made on your web server by other tools.
