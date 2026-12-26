// Trim UIkit's JavaScript and icons to what the built pages use. A site using none gets no UIkit script.
// The full UIkit is kept if anything looks unsafe (your own scripts mention UIkit, a build error). Setting: trimUikit.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { build as esbuild } from 'esbuild';
import { ROOT } from './render.mjs';

const UIKIT = path.join(ROOT, 'node_modules/uikit');
const SRC = path.join(UIKIT, 'src/js');
const hyphenate = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const walk = (d, base = '') =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]));

// name used in markup (uk-<name>) → { file, exp } for every component UIkit registers
function registry() {
  const reg = {};
  for (const [index, dir] of [
    ['core/index.js', 'core'],
    ['components/index.js', 'components'],
  ]) {
    const src = fs.readFileSync(path.join(SRC, index), 'utf8');
    for (const m of src.matchAll(/export\s*\{([^}]+)\}\s*from\s*'\.\/([^']+)'/g)) {
      for (const item of m[1]
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)) {
        const [exp, alias] = item.split(/\s+as\s+/);
        reg[hyphenate(alias || exp)] = { file: `${dir}/${m[2]}`, exp: alias ? exp : exp };
      }
    }
  }
  return reg;
}

// components that create other components or icons at runtime
const NEEDS = {
  navbar: ['dropnav', 'drop'],
  dropnav: ['drop'],
  dropdown: ['drop'],
  offcanvas: ['modal'],
  lightbox: ['lightbox-panel', 'inverse', 'slidenav-next', 'slidenav-previous', 'close', 'spinner', 'icon'],
  'lightbox-panel': ['inverse', 'slidenav-next', 'slidenav-previous', 'close', 'spinner', 'icon'],
  notification: ['close'],
};
const ICON_PREFIX = {
  lightbox: ['close', 'slidenav', 'spinner', 'bolt'],
  'lightbox-panel': ['close', 'slidenav', 'spinner', 'bolt'],
  notification: ['close'],
};
const ICON_COMPONENTS = [
  'icon',
  'spinner',
  'slidenav-next',
  'slidenav-previous',
  'pagination-next',
  'pagination-previous',
  'close',
  'marker',
  'totop',
  'search-icon',
  'overlay-icon',
  'navbar-toggle-icon',
  'nav-parent-icon',
  'accordion-icon',
  'drop-parent-icon',
  'navbar-parent-icon',
];
const swapDir = (n) =>
  n.replace(/left|right|previous|next/g, (w) => ({ left: 'right', right: 'left', previous: 'next', next: 'previous' })[w]);

// every named icon UIkit ships (the same table uikit-icons.min.js installs)
function allIcons() {
  let table = {};
  const UIkit = {
    icon: {
      add: (o) => {
        table = o;
      },
    },
    use(p) {
      p(this);
    },
  };
  const win = { UIkit };
  vm.runInNewContext(fs.readFileSync(path.join(UIKIT, 'dist/js/uikit-icons.js'), 'utf8'), {
    window: win,
    UIkit,
    self: win,
    globalThis: win,
  });
  return table;
}

export function scan(html) {
  const comps = new Set(),
    iconNames = new Set();
  const iconAttr = new Set();
  for (const h of html) {
    const body = h
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '');
    for (const tag of body.matchAll(/<[a-zA-Z][^>]*>/g)) {
      const t = tag[0];
      for (const m of t.matchAll(/\s(?:data-)?uk-icon\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) iconAttr.add(m[1] ?? m[2]);
      const bare = t.replace(/=\s*"[^"]*"|=\s*'[^']*'/g, '=""');
      for (const m of bare.matchAll(/\s(?:data-)?uk-([a-z][a-z0-9-]*)/g)) comps.add(m[1]);
    }
  }
  for (const v of iconAttr) {
    const m = /icon\s*:\s*([a-z0-9-]+)/i.exec(v) || /^\s*([a-z0-9-]+)\s*(?:;|$)/i.exec(v);
    if (m) iconNames.add(m[1]);
    comps.add('icon');
  }
  return { comps, iconNames };
}

// Scripts the site brings itself: a call to the UIkit API means "keep everything"; uk-xyz names inside them
// (markup they create at runtime) are counted as used components.
function ownScripts(dist, files, html) {
  const found = { api: null, names: new Set() };
  const look = (code, where) => {
    if (/\bUIkit\b/.test(code)) found.api ||= where;
    for (const m of code.matchAll(/\buk-([a-z][a-z0-9-]*)/g)) found.names.add(m[1]);
  };
  for (const f of files.filter((x) => /^js\/.+\.js$/.test(x) && !/(^|\/)uikit[^/]*\.js$/.test(x)))
    look(fs.readFileSync(path.join(dist, f), 'utf8'), f);
  for (const h of html)
    for (const m of h.matchAll(/<script\b(?![^>]*\b(?:src=|data-kumi))[^>]*>([\s\S]*?)<\/script>/gi)) look(m[1], 'an inline script'); // Kumi's own helper scripts only use components already on the page
  return found;
}

export async function trimUikit(dist, settings, warnings) {
  if (settings.trimUikit === false) return null;
  const files = walk(dist);
  const pages = files.filter((f) => f.endsWith('.html'));
  const html = pages.map((f) => fs.readFileSync(path.join(dist, f), 'utf8'));
  const coreFile = path.join(dist, 'js/uikit.min.js');
  const iconFile = path.join(dist, 'js/uikit-icons.min.js');
  if (!fs.existsSync(coreFile)) return null;
  const before = fs.statSync(coreFile).size + (fs.existsSync(iconFile) ? fs.statSync(iconFile).size : 0);

  const own = ownScripts(dist, files, html);
  if (own.api) {
    warnings.push(`UIkit scripts were not trimmed: ${own.api} calls the UIkit API, so the full UIkit was kept.`);
    return null;
  }

  try {
    const reg = registry();
    const { comps, iconNames } = scan(html);
    const need = new Set();
    const add = (n) => {
      if (reg[n] && !need.has(n)) {
        need.add(n);
        (NEEDS[n] || []).forEach(add);
      }
    };
    for (const n of comps) add(n);
    for (const n of own.names) add(n);
    if (iconNames.size) add('icon');

    // components
    const core = need.size ? await bundleCore(reg, [...need]) : null;
    const stripTag = (re) =>
      pages.forEach((f, i) => {
        html[i] = html[i].replace(re, '');
      });
    if (core) fs.writeFileSync(coreFile, core);
    else {
      fs.rmSync(coreFile, { force: true });
      stripTag(/<script src="[^"]*uikit\.min\.js"><\/script>\n?/g);
    }

    // icons
    let kept = 0;
    const wantIcons = core && [...need].some((n) => ICON_COMPONENTS.includes(n));
    if (wantIcons) {
      const table = allIcons();
      const keep = new Set();
      const take = (n) => {
        if (table[n]) keep.add(n);
        const s = swapDir(n);
        if (table[s]) keep.add(s);
      };
      iconNames.forEach((n) => {
        take(n);
        if (n === 'twitter') take('x');
      });
      const prefixes = new Set();
      for (const n of need) {
        if (!ICON_COMPONENTS.includes(n)) {
          (ICON_PREFIX[n] || []).forEach((p) => prefixes.add(p));
          continue;
        }
        prefixes.add(n.replace(/-(next|previous|icon)$/, ''));
        (ICON_PREFIX[n] || []).forEach((p) => prefixes.add(p));
      }
      for (const k of Object.keys(table)) if ([...prefixes].some((p) => p && (k === p || k.startsWith(p + '-')))) keep.add(k);
      kept = keep.size;
      if (kept) {
        const subset = Object.fromEntries([...keep].sort().map((k) => [k, table[k]]));
        fs.writeFileSync(
          iconFile,
          `/*! UIkit icons (only the ones used, by Kumi) | https://www.getuikit.com | MIT License */\n!function(){var i=${JSON.stringify(subset)};window.UIkit&&UIkit.icon&&UIkit.icon.add(i)}();\n`,
        );
      }
    }
    if (!kept) {
      fs.rmSync(iconFile, { force: true });
      stripTag(/<script src="[^"]*uikit-icons\.min\.js"><\/script>\n?/g);
    }
    pages.forEach((f, i) => fs.writeFileSync(path.join(dist, f), html[i]));

    const after = (fs.existsSync(coreFile) ? fs.statSync(coreFile).size : 0) + (fs.existsSync(iconFile) ? fs.statSync(iconFile).size : 0);
    return { components: [...need].sort(), icons: kept, before, after };
  } catch (e) {
    warnings.push(`UIkit scripts were not trimmed (${e.message}); the full UIkit was kept.`);
    return null;
  }
}

async function bundleCore(reg, names) {
  const imports = [],
    regs = [];
  names.forEach((n, i) => {
    const { file, exp } = reg[n];
    imports.push(
      exp === 'default' || /^default/.test(exp)
        ? `import c${i} from ${JSON.stringify(path.join(SRC, file))};`
        : `import { ${exp} as c${i} } from ${JSON.stringify(path.join(SRC, file))};`,
    );
    regs.push(`UIkit.component(${JSON.stringify(n)}, c${i});`);
  });
  const entry = `import boot from ${JSON.stringify(path.join(SRC, 'api/boot'))};
import UIkit from ${JSON.stringify(path.join(SRC, 'api/index'))};
${imports.join('\n')}
${regs.join('\n')}
boot(UIkit);
window.UIkit = UIkit;
`;
  const version = JSON.parse(fs.readFileSync(path.join(UIKIT, 'package.json'), 'utf8')).version;
  const out = await esbuild({
    stdin: { contents: entry, resolveDir: SRC, sourcefile: 'uikit-trimmed.js' },
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2019',
    write: false,
    legalComments: 'none',
    logLevel: 'silent',
    alias: { 'uikit-util': path.join(SRC, 'util/index.js') },
    banner: { js: `/*! UIkit ${version} (only the parts this site uses, by Kumi) | https://www.getuikit.com | MIT License */` },
    plugins: [
      {
        name: 'uikit-extras',
        setup(b) {
          b.onResolve({ filter: /^virtual:log$/ }, () => ({ path: 'virtual:log', namespace: 'kumi-v' }));
          b.onResolve({ filter: /^virtual:version$/ }, () => ({ path: 'virtual:version', namespace: 'kumi-v' }));
          b.onLoad({ filter: /.*/, namespace: 'kumi-v' }, (a) => ({
            contents: `export default ${a.path === 'virtual:log' ? 'false' : JSON.stringify(version)};`,
            loader: 'js',
          }));
          b.onLoad({ filter: /\.svg$/ }, (a) => ({
            contents: `export default ${JSON.stringify(fs.readFileSync(a.path, 'utf8').replace(/(?<=>)\n\s+|\n\s+(?=<)/g, ''))};`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  return out.outputFiles[0].text;
}
