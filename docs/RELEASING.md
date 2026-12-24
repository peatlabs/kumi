# Releasing Kumi

A checklist for taking a release live. Check these off in order.

## Before the release

1. `main` has everything (merge `windows-support`), and CI is green on Mac, Linux and Windows.
2. `npm run lint` and `npm test` pass locally.
3. Bump `version` in `package.json` (Beta 1 = `0.1.0-beta.1`), then tag: `git tag v0.1.0-beta.1`.
4. Skim the history and README once for anything you would not want public.

## Build and sign

- **macOS:** `npm run package`, then `KUMI_SIGN_IDENTITY="Developer ID Application: Name (TEAMID)" node scripts/sign-mac.mjs`. It signs with the hardened runtime, sends the app to Apple, staples the ticket, checks it and writes `release/Kumi-<version>-mac-arm64.zip`. Save the Apple login once first: `xcrun notarytool store-credentials kumi-notary`.
- **Windows:** `npm run package:win` on Windows. For x64 from an ARM machine, first `npm ci --cpu=x64 --os=win32`, then `node scripts/package.mjs win32 x64`. Unsigned builds show a SmartScreen warning. Say so in the release notes.
- Open each build on a clean machine (or a fresh user account) before uploading.

## Publish

1. Make the repository public (Settings → Danger zone).
2. Turn on, under Settings → Code security: private vulnerability reporting (SECURITY.md and the issue chooser point to it), Dependabot alerts, secret scanning.
3. Turn on branch protection for `main` (require CI to pass) and "Automatically delete head branches".
4. Create a GitHub Release from the tag, attach the Mac zip and Windows build, and write short notes (what's new, known rough edges).
5. Mark it as a pre-release while it is a beta.
