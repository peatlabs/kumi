# Running Kumi on a web server

Kumi is made to run on your own computer. It could also be changed to run at a web host, and it would still put out the same flat files. That work has not been done yet. This page is for a host or developer who wants to do it.

## The idea

A small web host installs Kumi once for each user or account. The user signs in to their site admin panel at the host, the same way they always do, then clicks on Kumi. All their sites are there, and they can edit and publish them.

In this setup Kumi doesn't need its own login, because the host's admin panel handles that. It doesn't need multiple users either, because each account has its own copy. Kumi can already manage more than one site, so one copy is enough for all of an account's sites.

Publishing can be simple too. Set a site's output folder to the account's web folder, and **Build** puts the site live. Building never deletes files that Kumi didn't make.

If a host would rather have one install for everyone, they would need to write the part that keeps the accounts separate.

## What a host would need to do

- **Only let the right person in.** Kumi trusts anyone who can reach it. The only way in should be through the admin panel, for the signed-in owner of that copy. This includes other accounts on the same server, which must not be able to connect to it. Never put it on a public address.
- **Keep each account to its own files.** Users can type folder paths, and plugins are code that runs on the server. A separate system account or a container for each copy takes care of this.
- **Change how Kumi is reached.** It only listens on the server itself (`127.0.0.1`) and refuses requests sent to any other address. The page preview uses a `preview.localhost` address, which would not work over the internet. Please don't just remove these checks. Replace them with checks that do the same job.
- **Store publishing passwords.** This is only needed if users publish somewhere else, like SFTP or S3. Saving passwords needs the desktop app, so a host would need another safe place to keep them.

Some things need the desktop app, so they would be missing or need more work. These include the file and folder pickers, the speed test and the pictures of saved layouts. Kumi on Linux has not been tested.

Kumi doesn't use PHP, but it is still a program that can change a site, so treat it that way.

## A simple way for one person

If you only want to reach your own Kumi on your own server, you can use an SSH tunnel. Nothing is opened to the public.

On the server, run `npm start`. On your computer, run this, using your own user name and server:

```bash
ssh -L 4000:127.0.0.1:4000 you@your-server.example.com
```

Then open http://localhost:4000 in your browser. Keep the port number the same on both ends. I haven't tested this.

## One more thing

Kumi is open source under the [Apache 2.0](../LICENSE) license, so you can build on it. If you share a changed version, please give it a different name. See [TRADEMARK](../TRADEMARK.md).
