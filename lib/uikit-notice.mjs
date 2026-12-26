// UIkit's MIT license asks for its notice to stay with copies of its code. Minifying removes it from the stylesheet,
// so the build puts this line back. (@charset has to stay the very first thing in a stylesheet.)
import { createRequire } from 'node:module';

const { version } = createRequire(import.meta.url)('uikit/package.json');
export const UIKIT_NOTICE = `/*! UIkit ${version} | https://www.getuikit.com | (c) YOOtheme | MIT License */`;

export function withUikitNotice(css) {
  if (css.includes(UIKIT_NOTICE)) return css;
  const charset = /^@charset [^;]+;/i.exec(css)?.[0] || '';
  return `${charset}${charset ? '\n' : ''}${UIKIT_NOTICE}\n${css.slice(charset.length).replace(/^\n/, '')}`;
}
