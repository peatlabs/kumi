# Contributing

Thanks for wanting to help. You don't need to write code to do that. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Bugs and ideas

Open an [issue](https://github.com/peatlabs/kumi/issues/new/choose) and pick **Bug report** or **Feature request**.

For a bug, tell me what you did, what you expected and what happened instead. The version number is in the About window. Please don't include passwords or private content from your site. If it's a security problem, [report it privately](https://github.com/peatlabs/kumi/security/advisories/new).

For an idea, start with what you're trying to do. Kumi is meant to stay small. It makes flat file sites, with no database, logins or CMS. Ideas that fit that are the easiest to say yes to.

If it's a big change, please open an issue before you write any code. That way you don't spend time on something I can't use.

## Changing the code

You'll need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 20 or newer.

First, **fork** this repository on GitHub. That makes your own copy to work in. Then download your copy and start a new **branch**, which keeps your change separate from everything else. Replace `YOUR-NAME` with your GitHub user name.

```bash
git clone https://github.com/YOUR-NAME/kumi.git
```

```bash
cd kumi
```

```bash
git checkout -b my-change
```

Install the other software Kumi is built on. You only need to do this once, or again when that list changes.

```bash
npm install
```

Run Kumi to see your changes. This opens the desktop app.

```bash
npm run app
```

The app keeps your real list of sites, so try your changes on a test site.

## Before you send it

Run the tests. They build the templates and check that the editor's parts still work. They should end with "all passed".

```bash
npm test
```

Check the code for common mistakes.

```bash
npm run lint
```

Tidy the code so it matches the rest of the project.

```bash
npm run format
```

## Sending your change

Save your work as a **commit** with a short note about what you did. The `-s` adds a line with your name and email. It says that you wrote the change, or have the right to share it. This is called the [Developer Certificate of Origin](https://developercertificate.org).

```bash
git add -A
```

```bash
git commit -s -m "Say what you changed"
```

```bash
git push -u origin my-change
```

Then open a **pull request** on GitHub. This asks me to add your change to Kumi. Say what you changed and why. Small changes that do one thing are much easier to review. If your change affects how Kumi works, please update the documents too.

## If you used AI

That's fine. I did too. Please read what it wrote, try it in Kumi and run the tests before you send it. You should be able to say what your change does.

## License

Anything you contribute is shared under the [Apache License 2.0](LICENSE).
