# Third-party software

Kumi builds on, and its output or packaged app includes, the following open-source software. The About window in the app lists the exact versions and licences installed.

| Package | Licence | Used for |
|---|---|---|
| [UIkit](https://getuikit.com) 3.x | MIT, © YOOtheme GmbH | The front-end framework Kumi writes markup for. Its CSS and JS are copied into built sites with the licence header intact. |
| [Less](https://lesscss.org) | Apache-2.0 | Compiles the UIkit theme. |
| [markdown-it](https://github.com/markdown-it/markdown-it), [markdown-it-attrs](https://github.com/arve0/markdown-it-attrs) | MIT | Markdown in Text elements. |
| [esbuild](https://esbuild.github.io) | MIT | Minifies the built CSS and scripts. |
| [sharp](https://sharp.pixelplumbing.com) and [libvips](https://www.libvips.org) | Apache-2.0 and LGPL-3.0-or-later | Image compression, resizing, cropping and icons. libvips is used as a separate shared library. |
| [axe-core](https://github.com/dequelabs/axe-core) | MPL-2.0 | Accessibility checks. |
| [ssh2-sftp-client](https://github.com/theophilusx/ssh2-sftp-client), [ssh2](https://github.com/mscdex/ssh2) | Apache-2.0, MIT | SFTP publishing. |
| [basic-ftp](https://github.com/patrickjuchli/basic-ftp) | MIT | FTP and FTPS publishing. |
| [yauzl](https://github.com/thejoshwolfe/yauzl), [yazl](https://github.com/thejoshwolfe/yazl) | MIT | Reading and writing zip files (site export and import, Netlify and zip publishing). |
| [nspell](https://github.com/wooorm/nspell), [dictionary-en](https://github.com/wooorm/dictionaries), [dictionary-en-gb](https://github.com/wooorm/dictionaries) | MIT; dictionaries are MIT and BSD (derived from SCOWL and Hunspell word lists) | The spelling check. Each dictionary's own licence file ships with it. |
| [Electron](https://www.electronjs.org) and [Chromium](https://www.chromium.org) | MIT and others | The desktop app. Chromium's licences are included in the packaged app. |
| [Noto Sans CJK JP](https://github.com/notofonts/noto-cjk) | SIL Open Font License 1.1 | The shape of the 組 character in the app icon. |

"UIkit" and "YOOtheme" are names of YOOtheme GmbH. Kumi is independent and not affiliated with or endorsed by them. It contains no YOOtheme Pro code.
