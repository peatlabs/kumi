// Local editor server:  npm start  →  http://localhost:4000
import { checkGoogle } from './lib/googlesearch.mjs';
import { exportSite, inspect as inspectKumisite, unpack as unpackKumisite } from './lib/kumisite.mjs';
import { buildDataScripts, listTables, readTable, writeTable, deleteTable } from './lib/data.mjs';
import http from 'node:http';
import { pipeline } from 'node:stream';
import { toTrash } from './lib/trash.mjs';
import * as history from './lib/history.mjs';
import * as packs from './lib/packs.mjs';
import { esc } from './lib/h.mjs';
import { LOOKS, PLAIN, looksFor, sampleHtml, parseLook } from './editor/looks.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import * as openverse from './lib/openverse.mjs';
import {
  ROOT,
  SITE,
  DIST,
  loadSite,
  renderPage,
  homeFileOf,
  readJson,
  writeJson,
  listDir,
  migrateDoc,
  migratePresets,
} from './lib/render.mjs';
import { scanTokens } from './lib/tokens.mjs';
import {
  findUrls,
  serviceOf,
  parseFaces,
  parseCatalog,
  googleCssUrl,
  parseGoogleFaces,
  keepSubset,
  localName,
  licenseCandidates,
  FAMILY_NAME,
} from './lib/fontservice.mjs';
import { readPrefs, writePrefs } from './lib/prefs.mjs';
import { BLOCK_ID, blockSlug, blockUsage, deleteBlock, loopsIn, readBlock, writeBlock } from './lib/blocks.mjs';
import { writeTags, tagUsage, tagsWithUsed, rewriteTag } from './lib/tagsite.mjs';
import { renderCard, CARD_LAYOUTS } from './lib/sharecard.mjs';
import { listSites, addSite, updateSite, removeSite, activate, initActive, getSite, HOME } from './lib/sites.mjs';
import * as stats from './lib/stats.mjs';
const statsSeen = new Map(); // GoatCounter code -> has it counted anything (asked at most every ten minutes)
import * as publisher from './lib/publish.mjs';
import { schemaForClient } from './lib/elements.mjs';
import { compileTheme, compileThemeWithValues, THEME_GROUPS, STYLE_LAYOUT, OVERRIDE_COLOR_VARS } from './lib/styles.mjs';
import { build, stage, dropStage } from './build.mjs';
import { runSpeed } from './lib/audit.mjs';
import { measurePage } from './lib/measure.mjs';
import { runLiveAudit, fileUrl } from './lib/liveaudit.mjs';
import { siteBase, pageUrl } from './lib/seo.mjs';
import { mediaUsage } from './lib/mediausage.mjs';
import { analyze, MANUAL } from './lib/preflight.mjs';
import { reveal } from './lib/reveal.mjs';
import { applyChanges, badNewAddress } from './lib/addresses.mjs';
import { buildExtension } from './lib/mcpb.mjs';
import * as hooks from './lib/hooks.mjs';
import { LANG, langOf, variantDoc, withVariant, withoutVariant, keepVariants } from './lib/variants.mjs';
import { loadLibrary, status as library, pluginDir } from './lib/plugins.mjs';
import { renderMenu } from './lib/menus.mjs';
import { inlineSource } from './lib/inline.mjs';
import { renderMarkdown } from './lib/markdown.mjs';
import { about, licenseText } from './lib/about.mjs';
import { estimateOne, parseCrop } from './lib/images.mjs';

let PORT = process.env.PORT || 4000;
// Changes made by the Claude connector (MCP). The open editor polls this and reloads when it moves.
let REV = { n: 0, by: '', what: '' };
// Audit: a speed measurement of the built site, run in the background; the editor polls for progress.
let AUDIT = { running: false, done: false, error: null, progress: { done: 0, total: 0, current: '' }, result: null };
let LIVE = { running: false, done: false, error: null, progress: { step: '', done: 0, total: 0 }, result: null };
let LIVE_ABORT = null;
let BUILDING = 0; // builds started from the editor that haven't finished
const AUDIT_SITES = new Map(); // token → folder holding the build being measured (served at /audit-site/<token>/)
let PUBLISH = { running: false, log: [], done: false, error: null, message: '' };
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
};
const FONT_EXT = /\.(woff2?|ttf|otf)$/i;
const IMG_EXT = /\.(png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|pdf)$/i;

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const MAX_BODY = 256 * 1024 * 1024;
const readBody = (req) =>
  new Promise((ok, fail) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        fail(new Error('That upload is too large.'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
// What the doc.save hook is told about a save
const saveCtx = (req, kind, slug, lang) => ({ kind, slug, lang, by: byOf(req), pages: () => loadSite().pages });
const byOf = (req) => (req.headers['x-kumi-source'] === 'mcp' ? 'claude' : 'you'); // edits made through the Claude connector are marked in History
const json = async (req) => JSON.parse((await readBody(req)).toString() || '{}');

// A short fingerprint of a document as the editor was given it. The editor sends it back when it saves, so a save that
// would silently replace somebody else's change (another window, the Claude connector) is refused.
const revOf = (doc) =>
  crypto
    .createHash('sha1')
    .update(JSON.stringify({ ...doc, stale: undefined, translated: undefined }))
    .digest('hex');
const sendDoc = (res, doc, body = doc) => {
  res.setHeader('X-Kumi-Rev', revOf(doc));
  return send(res, 200, body);
};
const outdated = (req, res, doc) => {
  const base = req.headers['x-kumi-base'];
  if (!base || base === revOf(doc)) return false;
  send(res, 409, { conflict: true, error: 'This was changed somewhere else since you opened it, so it was not saved.' });
  return true;
};

// Save only what the editor changed. It sends the copy it started from ($base) and its new copy ($next), and anything
// it did not touch keeps what is on disk now. A plain body (the connector) is written as it is.
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function mergeChanges(current, base, next) {
  const out = { ...current };
  for (const k of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (JSON.stringify(base[k]) === JSON.stringify(next[k])) continue;
    if (isMap(out[k]) && isMap(next[k])) out[k] = mergeChanges(out[k], isMap(base[k]) ? base[k] : {}, next[k]);
    else if (next[k] === undefined) delete out[k];
    else out[k] = next[k];
  }
  return out;
}
const mergeBody = (file, body) => (body?.$next ? mergeChanges(readJson(file, {}), body.$base || {}, body.$next) : body);

// Saved elements that every site can use. They live with Kumi's own data, not inside the app.
const GLOBAL_PRESETS = path.join(HOME, 'presets.json');
const OLD_GLOBAL_PRESETS = path.join(ROOT, 'presets.json');
const globalPresets = () => readJson(fs.existsSync(GLOBAL_PRESETS) ? GLOBAL_PRESETS : OLD_GLOBAL_PRESETS, []);

// Only allow simple file names / slugs — keeps all writes inside site/.
const safeSlug = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/\/{2,}/g, '/');
const safeFile = (s) => path.basename(String(s || '')).replace(/[^\w.\- ]+/g, '_');
const pagePath = (slug) => path.join(SITE, 'pages', `${slug.replace(/\//g, '__')}.json`);

function listMedia() {
  const credits = openverse.readCredits(SITE);
  const dir = path.join(SITE, 'media');
  fs.mkdirSync(dir, { recursive: true });
  return fs
    .readdirSync(dir)
    .filter((f) => IMG_EXT.test(f))
    .sort()
    .map((f) => ({ name: f, path: `media/${f}`, size: fs.statSync(path.join(dir, f)).size, credit: !!credits[f] }));
}

function serveFile(res, file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'Not found', 'text/plain');
  const size = fs.statSync(file).size;
  const headers = {
    'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'Accept-Ranges': 'bytes',
  };
  // Safari only plays video and audio from a server that can send one part of a file ("bytes=0-1", "bytes=500-", "bytes=-500")
  const range = /^bytes=(\d*)-(\d*)$/.exec(res.req.headers.range || '');
  let start = 0,
    end = size - 1,
    status = 200;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` });
      return res.end();
    }
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length'] = end - start + 1;
  res.writeHead(status, headers);
  if (res.req.method === 'HEAD' || !size) return res.end();
  // stream.pipeline closes the file when the browser stops the download (a plain pipe left it open)
  pipeline(fs.createReadStream(file, { start, end }), res, () => {});
}
const within = (base, rel) => {
  const f = path.join(base, decodeURIComponent(rel));
  if (!(f.startsWith(base + path.sep) || f === base)) return null;
  try {
    const real = fs.realpathSync(f),
      root = fs.realpathSync(base);
    return real.startsWith(root + path.sep) || real === root ? f : null;
  } catch {
    // a symlink must not lead out of the folder
    return f;
  }
};

let ICONS_CACHE = null;
const PREVIEW_SCRIPT = `<style id="pb-style">[data-start-hidden]{outline:1px dashed #9aa4b2;outline-offset:-1px;background-image:repeating-linear-gradient(135deg,rgba(154,164,178,.12) 0 6px,transparent 6px 12px)}[data-pb-id]{cursor:default}[data-pb-pick]{cursor:pointer}[data-pb-pick]:hover{outline:2px dashed #1e87f0;outline-offset:-3px}[data-pb-id].pb-hover{outline:1px dashed #1e87f0;outline-offset:-1px}[data-pb-shared].pb-hover{outline:1px dashed #1e87f0;outline-offset:-1px}[data-pb-id].pb-sel,[data-pb-item].pb-sel{outline:2px solid #1e87f0!important;outline-offset:-2px}.pb-hsedit .tm-hs-dot{opacity:.4;cursor:default}.pb-hsedit .tm-hs-dot:active{cursor:grabbing}.pb-hsedit .tm-hs-pop{display:none!important}[data-pb-id].pb-sel>.tm-ed-pop,[data-pb-id]:has(.pb-sel)>.tm-ed-pop{display:flex}
#pb-bar{position:absolute;z-index:99999;display:none;background:#fff;border-radius:4px 4px 0 0;box-shadow:0 1px 6px rgba(0,0,0,.35);font:12px/1 -apple-system,sans-serif;white-space:nowrap;overflow:hidden}
#pb-add{position:absolute;z-index:99998;display:none;width:24px;height:24px;margin:0;padding:0;border:1.5px solid #1e87f0;border-radius:50%;background:#fff;color:#1e87f0;font:400 18px/1 -apple-system,sans-serif;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.3)}#pb-add:hover{background:#1e87f0;color:#fff}
#pb-bar b{display:inline-block;vertical-align:top;padding:7px 8px;background:#1e87f0;color:#fff;font-weight:600}
#pb-bar button{vertical-align:top;border:0;background:#fff;color:#333;cursor:pointer;padding:6px 8px;font-size:14px;line-height:1}
#pb-bar.pb-only-edit button:not([data-a=select]){display:none}#pb-bar button:hover{background:#e8f2fd;color:#1e87f0}
[data-pb-ie]:hover{outline:1px dotted #1e87f0;outline-offset:2px}[data-pb-type=text]:empty{min-height:1.6em}[data-pb-ie]:empty{display:inline-block;min-width:4em;min-height:1.2em;vertical-align:top}
.pb-var{display:inline-block;background:#e6f1fb;color:#0c447c;border-radius:999px;padding:1px 9px;font:500 .8em/1.5 -apple-system,sans-serif;white-space:nowrap;vertical-align:baseline;cursor:default}
.pb-lock{border-left:3px solid #7f77dd;background:#f6f5fe;color:#444;padding:6px 10px;margin:8px 0;font:13px/1.5 -apple-system,sans-serif;cursor:default;white-space:pre-wrap;word-break:break-word}.pb-lock small{display:block;font-size:11px;color:#534ab7;margin-bottom:2px}</style>
<script>
(function(){
  var sel=null,cur=null,bar=document.createElement('div');
  bar.id='pb-bar';bar.innerHTML='<b></b><button data-a="select" title="Edit">\u270E</button><button data-a="dup" title="Duplicate">\u29C9</button><button data-a="replace" title="Replace with another element"><svg viewBox="0 0 20 20" width="14" height="14" style="display:block" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M17.08,11.15C17.09,11.31 17.1,11.47 17.1,11.64C17.1,15.53 13.94,18.69 10.05,18.69C6.16,18.68 3,15.53 3,11.63C3,7.74 6.16,4.58 10.05,4.58C10.9,4.58 11.71,4.73 12.46,5"/><polyline points="9.9 2 12.79 4.89 9.79 7.9"/></svg></button><button data-a="save" title="Save to library">\u2606</button><button data-a="hide" title="Hide / show">\u25C9</button><button data-a="tree" title="Show in tree">\u2316</button><button data-a="del" title="Delete">\u2715</button>';
  document.body.appendChild(bar);
  var add=document.createElement('button');add.id='pb-add';add.type='button';add.textContent='+';add.title='Add an element below';add.setAttribute('aria-label','Add an element below');document.body.appendChild(add);
  new MutationObserver(function(){if(bar.style.display==='none')add.style.display='none'}).observe(bar,{attributes:true,attributeFilter:['style']});
  function inUi(t){return bar.contains(t)||add.contains(t)}
  add.addEventListener('mouseenter',function(){clearTimeout(pt)});
  add.addEventListener('click',function(ev){ev.stopPropagation();if(cur)parent.postMessage({pb:'add',id:cur.getAttribute('data-pb-id')},'*')});
  function mark(id){document.querySelectorAll('.pb-sel').forEach(function(e){e.classList.remove('pb-sel')});sel=id;if(!id)return;var e=document.querySelector('[data-pb-id="'+id+'"]')||document.querySelector('[data-pb-item="'+id+'"]');if(e)e.classList.add('pb-sel');}
  function posAdd(t){var ty=t.getAttribute('data-pb-type');if(!t.hasAttribute('data-pb-id')||!ty||/^(section|row|column)$/.test(ty)){add.style.display='none';return}var r=t.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight){add.style.display='none';return}add.style.display='block';var y=Math.min(r.bottom,innerHeight-24);add.style.left=(r.left+r.width/2-12+scrollX)+'px';add.style.top=(y-12+scrollY)+'px'}
  function place(t){var r=t.getBoundingClientRect(),w=bar.offsetWidth;bar.style.display='block';bar.firstChild.textContent=t.getAttribute('data-pb-label')||'';var lab=(t.getAttribute('data-pb-label')||'element').toLowerCase();bar.querySelector('[data-a=del]').title='Delete this '+lab;bar.querySelector('[data-a=replace]').style.display=/^(section|row|column)$/.test(t.getAttribute('data-pb-type')||'')?'none':'';bar.querySelector('[data-a=replace]').title='Replace this '+lab+' with another element';bar.querySelector('[data-a=dup]').title='Duplicate this '+lab;bar.querySelector('[data-a=select]').title=t.hasAttribute('data-pb-inline')?'Edit here (or double-click)':'Edit in the side panel';var x=Math.max(2,Math.min(r.right-bar.offsetWidth-2,innerWidth-bar.offsetWidth-2));bar.style.left=(x+scrollX)+'px';var bh=bar.offsetHeight,small=r.width<w+24;var ty=r.top-bh+1;if(ty<0)ty=small?r.bottom:Math.max(r.top,0)+2;if(small){x=Math.max(2,Math.min(r.left,innerWidth-w-2));bar.style.left=(x+scrollX)+'px';}bar.style.top=(ty+scrollY)+'px';posAdd(t);}
  bar.addEventListener('click',function(ev){var b=ev.target.closest('button');if(b&&cur&&cur.hasAttribute('data-pb-shared')){ev.stopPropagation();parent.postMessage({pb:'shared',kind:cur.getAttribute('data-pb-shared')},'*');return;}if(b&&cur){ev.stopPropagation();parent.postMessage({pb:'action',act:b.getAttribute('data-a'),id:cur.getAttribute('data-pb-id')},'*');if(b.getAttribute('data-a')==='del')bar.style.display='none';}});
  var LIVE='[uk-switcher]>*,[uk-tab]>*,[uk-accordion] .uk-accordion-title,[uk-toggle],.tm-hs-dot,.tm-hs-pop,[uk-slideshow] [uk-slideshow-item],[uk-slidenav-previous],[uk-slidenav-next],[uk-slider] .uk-slidenav,.uk-dotnav>*,.uk-slider-nav>*,.uk-subnav>*[uk-switcher],.uk-offcanvas-close,.uk-close,[uk-navbar-toggle-icon],.uk-navbar-toggle';
  var follow=false;   // links only take you away when "Follow links" is on in the editor
  document.addEventListener('click',function(ev){
    if(inUi(ev.target))return;
    if(ev.target.closest('[contenteditable]'))return;
    if(ev.target.closest('button[data-pb-popclose]')||ev.target.matches('.tm-ed-pop')){mark(null);bar.style.display=add.style.display='none';parent.postMessage({pb:'deselect'},'*');ev.preventDefault();ev.stopPropagation();return;}
    var ae=ev.target.closest('[data-pb-addinto]');if(ae){parent.postMessage({pb:'addinto',id:ae.getAttribute('data-pb-addinto')},'*');ev.preventDefault();ev.stopPropagation();return;}
    var pk=ev.target.closest('[data-pb-pick]');if(pk){var pe=pk.closest('[data-pb-id]');if(pe){parent.postMessage({pb:'select',id:pe.getAttribute('data-pb-id')},'*');parent.postMessage({pb:'pick',id:pe.getAttribute('data-pb-id'),key:pk.getAttribute('data-pb-pick')},'*');ev.preventDefault();ev.stopPropagation();return;}}
    var t=ev.target.closest('[data-pb-id]'), it=ev.target.closest('[data-pb-item]');
    if(it)parent.postMessage({pb:'select',id:it.getAttribute('data-pb-item')},'*');   // a switcher tab / accordion title selects its item
    else if(t)parent.postMessage({pb:'select',id:t.getAttribute('data-pb-id')},'*');
    // UIkit controls (tabs, accordion titles, toggles, slideshow arrows) keep working so layouts can be tried out.
    if(!document.documentElement.classList.contains('pb-hsedit')&&ev.target.closest(LIVE))return;
    var a=ev.target.closest('a[href]');
    if(a&&follow){
      var href=a.getAttribute('href')||'';
      if(href.indexOf('#pb-nav:')===0)parent.postMessage({pb:'nav',href:href.slice(8)},'*');
      else if(href.charAt(0)==='#'&&href.length>1){var el=document.getElementById(href.slice(1));if(el)el.scrollIntoView({behavior:'smooth'});}
      else if(href!=='#'&&!/^(https?:|mailto:|tel:)/i.test(href))parent.postMessage({pb:'nav',href:href},'*');
    }
    ev.preventDefault();ev.stopPropagation();
  },true);
  document.addEventListener('keydown',function(ev){if(ev.key!=='Escape'||ev.target.closest('[contenteditable]'))return;var x=[].find.call(document.querySelectorAll('button[data-pb-popclose]'),function(b){return b.offsetWidth});if(x)x.click();});
  document.addEventListener('keydown',function(ev){if((ev.key==='Enter'||ev.key===' ')&&ev.target.matches&&ev.target.matches('[data-pb-pick]')){ev.preventDefault();ev.target.click();}});
  var hsd=null;   // Hotspots: while "Edit positions" is on, a marker can be dragged over its picture
  document.addEventListener('pointerdown',function(ev){
    if(!document.documentElement.classList.contains('pb-hsedit'))return;
    var d=ev.target.closest('.tm-hs-dot');if(!d||d.getAttribute('data-pb-item')!==document.documentElement.getAttribute('data-hs-edit'))return;
    hsd={d:d,box:d.closest('.tm-hs'),x:null,y:null};try{d.setPointerCapture(ev.pointerId)}catch(e){}
    ev.preventDefault();
  },true);
  document.addEventListener('pointermove',function(ev){
    if(!hsd)return;var r=hsd.box.getBoundingClientRect();if(!r.width||!r.height)return;
    hsd.x=Math.max(0,Math.min(100,(ev.clientX-r.left)/r.width*100));hsd.y=Math.max(0,Math.min(100,(ev.clientY-r.top)/r.height*100));
    hsd.d.style.left=hsd.x.toFixed(1)+'%';hsd.d.style.top=hsd.y.toFixed(1)+'%';
  },true);
  document.addEventListener('pointerup',function(){
    if(!hsd)return;var h=hsd;hsd=null;
    if(h.x!==null)parent.postMessage({pb:'hspos',id:h.d.getAttribute('data-pb-item'),x:+h.x.toFixed(1),y:+h.y.toFixed(1)},'*');
  },true);
  var pt=0;
  function clr(){document.querySelectorAll('.pb-hover').forEach(function(e){e.classList.remove('pb-hover')})}
  function sw(n,shared){clr();n.classList.add('pb-hover');cur=n;bar.classList.toggle('pb-only-edit',!!shared);place(n);}
  bar.addEventListener('mouseenter',function(){clearTimeout(pt)});
  document.addEventListener('mouseover',function(ev){if(inUi(ev.target))return;var t=ev.target.closest('[data-pb-id]');var sh=!t&&ev.target.closest('[data-pb-shared]');var n=t||sh,shared=!t&&!!sh;clearTimeout(pt);
    var up=cur&&bar.style.display==='block';
    // The bar lets go of an element only after a short pause, so the pointer can travel to it across the parent without the bar (and its delete button) jumping to something else
    if(up&&n!==cur&&!(n&&cur.contains(n))){pt=setTimeout(function(){if(n)sw(n,shared);else{bar.style.display='none';cur=null;clr();}},220);return;}
    if(n)sw(n,shared);else{bar.style.display='none';cur=null;clr();}});
  document.addEventListener('submit',function(e){e.preventDefault()},true);
  document.addEventListener('dblclick',function(ev){var ie=ev.target.closest('[data-pb-ie]');if(ie&&!ev.target.closest('[contenteditable]')){parent.postMessage({pb:'dblclick',ie:ie.getAttribute('data-pb-ie')},'*');return;}var sh=ev.target.closest('[data-pb-shared]');if(sh&&!ev.target.closest('[data-pb-id]')){parent.postMessage({pb:'shared',kind:sh.getAttribute('data-pb-shared')},'*');return;}var t=ev.target.closest('[data-pb-id]');if(t&&!ev.target.closest('[contenteditable]'))parent.postMessage({pb:'dblclick',id:t.getAttribute('data-pb-id')},'*');},true);
  function edit(id,html,ul,line,next){var e=document.querySelector(id.indexOf(':')>0?'[data-pb-ie="'+id+'"]':'[data-pb-id="'+id+'"]');if(!e)return;bar.style.display='none';if(html!=null)e.innerHTML=html;var init=e.innerHTML;e.addEventListener('keydown',function(k){if((k.metaKey||k.ctrlKey)&&!k.shiftKey&&!k.altKey){var c=k.key.toLowerCase();if(c==='b'||c==='i'||c==='u'){k.preventDefault();if(c!=='u'||ul)document.execCommand(c==='b'?'bold':c==='i'?'italic':'underline');}}});e.setAttribute('contenteditable','true');e.addEventListener('input',function(){parent.postMessage({pb:'typing'},'*')},{once:true});e.style.outline='2px solid #1e87f0';e.style.cursor='text';e.focus();var r=document.createRange(),blank=e.children.length===1&&e.firstChild.tagName==='P'&&!e.textContent;r.selectNodeContents(blank?e.firstChild:e);r.collapse(blank);var s=getSelection();s.removeAllRanges();s.addRange(r);
    var done=false,more=false;function fin(save){if(done)return;done=true;e.removeAttribute('contenteditable');e.style.outline='';e.style.cursor='';parent.postMessage({pb:'edited',id:id,next:more,html:save&&e.innerHTML!==init?e.innerHTML:null},'*');}
    // In a list, Return after the last character asks for a new item below
    function atEnd(){var s=getSelection();if(!s.rangeCount||!s.isCollapsed)return false;var rest=s.getRangeAt(0).cloneRange();rest.setEndAfter(e.lastChild||e);return !rest.toString().trim()}
    e.addEventListener('blur',function(){fin(true)});
    e.addEventListener('keydown',function(k){if(k.isComposing)return;if(k.key==='Escape'){e.blur();}else if(next&&k.key==='Enter'&&!k.shiftKey&&!k.metaKey&&!k.ctrlKey){k.preventDefault();more=!!e.textContent.trim()&&atEnd();e.blur();}else if(k.key==='Enter'&&k.shiftKey&&!k.metaKey&&!k.ctrlKey){k.preventDefault();document.execCommand('insertLineBreak');}else if(k.key==='Enter'&&(line||e.tagName==='H1'||/^H[1-6]$/.test(e.tagName)||k.metaKey)){k.preventDefault();e.blur();}});
    e.addEventListener('paste',function(p){p.preventDefault();document.execCommand('insertText',false,(p.clipboardData||window.clipboardData).getData('text/plain'));});
    e.addEventListener('keydown',function(k){if((k.metaKey||k.ctrlKey)&&k.key==='k'){k.preventDefault();var sel=getSelection(),sr=sel.rangeCount?sel.getRangeAt(0).cloneRange():null,an=sr&&(sr.startContainer.nodeType===3?sr.startContainer.parentNode:sr.startContainer).closest('a');parent.postMessage({pb:'linkask',cur:an?an.getAttribute('href'):''},'*');var onset=function(m){if(!m.data||m.data.pb!=='linkset')return;window.removeEventListener('message',onset);if(m.data.url===null)return;e.focus();if(sr){var s2=getSelection();s2.removeAllRanges();s2.addRange(sr);}document.execCommand(m.data.url?'createLink':'unlink',false,m.data.url);};window.addEventListener('message',onset);}});
  }
  document.addEventListener('mouseover',function(ev){if(inUi(ev.target))return;var t=ev.target.closest('[data-pb-id]');if(!t)return;var r=t.getBoundingClientRect();parent.postMessage({pb:'hover',id:t.getAttribute('data-pb-id'),x:r.left,y:r.top,w:r.width,h:r.height,px:ev.clientX,py:ev.clientY},'*');});
  document.addEventListener('mouseleave',function(){parent.postMessage({pb:'hover',id:null},'*');});
  // The preview runs sandboxed (no access to the editor), so the editor asks it to do these things by message.
  function keepSw(frag){document.querySelectorAll('ul.uk-switcher[id]').forEach(function(panel){var idx=-1;[].forEach.call(panel.children,function(c,i){if(idx<0&&c.classList.contains('uk-active'))idx=i;});var np=frag.getElementById(panel.id);if(idx<0||!np||idx>=np.children.length)return;[].forEach.call(np.children,function(c,i){c.classList.toggle('uk-active',i===idx)});var navs=frag.querySelectorAll('[uk-tab],[uk-switcher]');for(var j=0;j<navs.length;j++){var a=navs[j].getAttribute('uk-tab')||navs[j].getAttribute('uk-switcher')||'';if(a.indexOf('connect: #'+panel.id)>-1){[].forEach.call(navs[j].children,function(c,i){c.classList.toggle('uk-active',i===idx)});break;}}});}
  var hold=0;
  var sT=0;window.addEventListener('scroll',function(){if(cur&&bar.style.display!=='none')posAdd(cur);clearTimeout(sT);sT=setTimeout(function(){parent.postMessage({pb:'scroll',y:scrollY},'*')},120)},{passive:true});
  window.addEventListener('message',function(ev){var m=ev.data;if(!m)return;
    if(m.pb==='css'){var st=document.getElementById('kumi-live');if(!st){st=document.createElement('style');st.id='kumi-live';var lk=document.querySelector('link[href*="css/theme.css"]');if(lk)lk.replaceWith(st);else document.head.prepend(st);}st.textContent=m.css;return;}
    if(m.pb==='hsedit'){var de=document.documentElement,hs=document.getElementById('pb-hs');
      if(!hs){hs=document.createElement('style');hs.id='pb-hs';document.head.appendChild(hs);}
      de.classList.toggle('pb-hsedit',!!m.id);
      if(m.id){de.setAttribute('data-hs-edit',m.id);hs.textContent='.tm-hs-dot[data-pb-item="'+String(m.id).replace(/[^\\w-]/g,'')+'"]{opacity:1!important;cursor:grab;touch-action:none;box-shadow:0 0 0 3px #fff,0 0 0 6px #1e87f0,0 2px 10px rgba(0,0,0,.4)!important;z-index:3}';}
      else{de.removeAttribute('data-hs-edit');hs.textContent='';}
      return;}
    if(m.pb==='goto'){var g=document.getElementById(m.hash);if(g)g.scrollIntoView({behavior:m.smooth?'smooth':'auto'});return;}
    if(m.pb==='patch'){var t=document.createElement('template');t.innerHTML=m.html;keepSw(t.content);
      // Entrance animations play on a full load only. Replaying them on every change hides the content and looks like a jump.
      [].forEach.call(t.content.querySelectorAll('[uk-scrollspy]'),function(n){n.removeAttribute('uk-scrollspy')});
      var pc=document.getElementById('kumi-page-css');if(!pc){pc=document.createElement('style');pc.id='kumi-page-css';document.head.appendChild(pc);}pc.textContent=m.css||'';
      // Hold the page's height while its content is swapped, so the view stays where it is while pictures load again
      var at=scrollY;document.body.style.minHeight=document.body.offsetHeight+'px';clearTimeout(hold);hold=setTimeout(function(){document.body.style.minHeight='';if(cur&&cur.isConnected&&bar.style.display!=='none')place(cur);},800);
      setTimeout(function(){scrollTo({top:at,behavior:'instant'})},0);var first=null;[].slice.call(document.body.children).forEach(function(n){if(n.tagName==='SCRIPT'){first=first||n;}else if(n!==bar&&n!==add&&n.id!=='pb-style')n.remove();});[].slice.call(t.content.childNodes).forEach(function(n){document.body.insertBefore(document.importNode(n,true),first);});parent.postMessage({pb:'patched'},'*');return;}
  });
  window.addEventListener('message',function(ev){if(ev.data&&ev.data.pb==='follow'){follow=!!ev.data.on;return;}if(ev.data&&ev.data.pb==='edit'){edit(ev.data.id,ev.data.html,ev.data.ul,ev.data.line,ev.data.next);return;}if(ev.data&&ev.data.pb==='select'){mark(ev.data.id);var e=document.querySelector('[data-pb-id="'+ev.data.id+'"]')||document.querySelector('[data-pb-item="'+ev.data.id+'"]');if(e&&ev.data.scroll){var r=e.getBoundingClientRect(),seen=Math.min(r.bottom,innerHeight)-Math.max(r.top,0);
      // Only move when less than half of what could be shown is on screen. Something taller than the view starts at its top.
      if(seen<Math.min(r.height,innerHeight)/2)e.scrollIntoView({block:r.height>innerHeight?'start':'center',behavior:'smooth'});}}});
  // Back to where you were at once. A smooth scroll here would run down from the top after every reload.
  function back(){var y=window.__pbScroll;if(y)scrollTo({top:y,behavior:'instant'});}
  back();window.addEventListener('load',function(){back();parent.postMessage({pb:'loaded'},'*');});
})();
</script>`;

// Ask the user for a folder: Electron supplies a native dialog. Otherwise macOS's own chooser via AppleScript.
async function pickFolder(prompt = 'Choose a folder') {
  if (globalThis.__kumiPickFolder) return globalThis.__kumiPickFolder(prompt);
  if (process.platform !== 'darwin') return null;
  return new Promise((ok) =>
    execFile(
      'osascript',
      [
        '-e',
        'on run argv',
        '-e',
        'POSIX path of (choose folder with prompt (item 1 of argv))',
        '-e',
        'end run',
        String(prompt).slice(0, 120),
      ],
      (err, out) => ok(err ? null : out.trim().replace(/\/$/, '') || null),
    ),
  );
}

// Ask for a file to open (Electron's own dialog, or macOS's chooser).
async function pickFile(prompt = 'Choose a file') {
  if (globalThis.__kumiPickFile) return globalThis.__kumiPickFile(prompt);
  if (process.platform !== 'darwin') return null;
  return new Promise((ok) =>
    execFile(
      'osascript',
      [
        '-e',
        'on run argv',
        '-e',
        'POSIX path of (choose file with prompt (item 1 of argv) of type {"kumisite", "kumipack", "zip"})',
        '-e',
        'end run',
        String(prompt).slice(0, 120),
      ],
      (err, out) => ok(err ? null : out.trim() || null),
    ),
  );
}

// The editor is the only page allowed to talk to this server. Without these checks any web page open in the user's
// browser could send requests to it (other sites can reach 127.0.0.1, and DNS rebinding can fake the host name).
const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/;
const PREVIEW_HOST = 'preview.localhost'; // browsers treat *.localhost as this computer, and as a different site from 127.0.0.1
const PREVIEW_PATHS = /^\/(__preview\/|fonts\/|css\/|js\/|media\/|vendor\/|dist\/)/;
const EDITOR_CSP = () =>
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self'; frame-src http://${PREVIEW_HOST}:${PORT}; object-src 'none'; base-uri http://${PREVIEW_HOST}:${PORT}; form-action 'self'`;
const previewHost = (req) => String(req.headers.host || '') === `${PREVIEW_HOST}:${PORT}`;
const PREVIEWS = new Map(); // pages waiting to be shown in the preview frame (kept in memory, newest few)
// The editor page puts this in its own address (?k=…). A reload asks for that address again, without a referrer, and shows it
// to the server as proof it is the editor reloading. A page of a site never sees it.
const RELOAD_KEY = crypto.randomBytes(16).toString('hex');
const TOKEN = crypto.randomBytes(24).toString('hex'); // proves a request comes from the editor page this server handed out
const hasToken = (req, url) =>
  req.headers['x-kumi-token'] === TOKEN || (url.pathname === '/kumi.mcpb' && url.searchParams.get('t') === TOKEN);
const sameOrigin = (req) =>
  LOCAL_HOST.test(req.headers.host || '') && (!req.headers.origin || req.headers.origin === `http://${req.headers.host}`);

// A site's own pages and scripts may come from someone else (a shared site, a pack). Everything the server sends apart from
// the editor's own files is sandboxed, so the browser gives it an origin of its own: it cannot call the API or read the
// editor page. Its web fonts are then "cross origin" requests, which is the one thing it is allowed to ask for that way.
const EDITOR_PATHS = /^\/($|editor($|\/)|api\/|plugin-assets\/|vendor\/|template-thumbs\/|kumi\.mcpb$)/;
const SITE_SANDBOX = 'sandbox allow-scripts allow-forms allow-popups allow-modals';
const sandboxFont = (req, url) =>
  req.method === 'GET' &&
  req.headers.origin === 'null' &&
  LOCAL_HOST.test(req.headers.host || '') &&
  !EDITOR_PATHS.test(url.pathname) &&
  /\.(woff2?|ttf|otf)$/i.test(url.pathname);

// The picture of a starter template (made by `npm run thumbs`), or '' when there is none yet.
const templateThumb = (kind, id) =>
  fs.existsSync(path.join(ROOT, 'templates/thumbs', kind, `${id}.jpg`)) ? `/template-thumbs/${kind}/${id}.jpg` : '';

// ---- Google Fonts picker: the family list, and a local copy of a family -----------------------------------------
// A current browser's name: Google sends one file for a whole weight range to browsers that understand variable fonts.
const FONT_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const GF = { list: null, at: 0 };
async function googleCatalog() {
  if (GF.list && Date.now() - GF.at < 6 * 3600e3) return GF.list;
  const cache = path.join(HOME, 'cache', 'googlefonts.json');
  const fresh = () => fs.existsSync(cache) && Date.now() - fs.statSync(cache).mtimeMs < 14 * 86400e3;
  if (!GF.list && fresh()) {
    try {
      GF.list = JSON.parse(fs.readFileSync(cache, 'utf8'));
      GF.at = Date.now();
      return GF.list;
    } catch {
      /* fetch it again */
    }
  }
  try {
    const r = await fetch('https://fonts.google.com/metadata/fonts', {
      signal: AbortSignal.timeout(20000),
      headers: { 'User-Agent': FONT_UA },
    });
    if (!r.ok) throw new Error(`Google answered ${r.status}`);
    GF.list = parseCatalog(await r.text());
    GF.at = Date.now();
    fs.mkdirSync(path.dirname(cache), { recursive: true });
    fs.writeFileSync(cache, JSON.stringify(GF.list));
    return GF.list;
  } catch (e) {
    if (fs.existsSync(cache)) return (GF.list = JSON.parse(fs.readFileSync(cache, 'utf8'))); // out of date is better than nothing
    throw e;
  }
}
const GF_SAMPLES = new Map(); // picker samples, kept while Kumi is open
const fetchBytes = async (url, { max = 3e6, text = false } = {}) => {
  const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': FONT_UA } });
  if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > max) throw new Error('A font file was larger than expected.');
  return text ? buf.toString('utf8') : buf;
};

// Fetch each font service stylesheet and answer with its families and weights
async function readFontServices(res, urls) {
  const out = [];
  for (const url of urls) {
    try {
      const r = await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': FONT_UA, Accept: 'text/css,*/*' },
      });
      if (!r.ok) throw new Error(`${serviceOf(url).name} answered ${r.status}. Check the address or kit.`);
      const families = parseFaces(await r.text());
      if (!families.length) throw new Error('That stylesheet has no fonts in it. Check the kit has fonts added and is published.');
      out.push({ url, name: serviceOf(url).name, families });
    } catch (e) {
      return send(res, 400, {
        error:
          e.cause?.code === 'ENOTFOUND' || e.name === 'TypeError'
            ? 'Couldn’t reach the font service. Check your internet connection.'
            : e.message,
      });
    }
  }
  return send(res, 200, { services: out });
}

// The blocks for the editor's lists: id, name and how many places use each
const blockList = (site) => {
  const { uses } = blockUsage(site);
  return Object.values(site.blocks || {})
    .map((b) => ({ id: b.id, name: b.name, uses: uses.get(b.id) || [] }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

const THUMB = { html: '' };
// Draw the stashed page in a hidden window and return a small JPEG of its top, as a data: URL.
async function captureThumb() {
  const { BrowserWindow } = createRequire(import.meta.url)('electron');
  const win = new BrowserWindow({ show: false, width: 1200, height: 900, webPreferences: { sandbox: true, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  try {
    await win.loadURL(`http://127.0.0.1:${PORT}/live/__thumb`);
    await new Promise((r) => setTimeout(r, 900)); // let fonts and images arrive
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1200, height: 900 });
    return `data:image/jpeg;base64,${img.resize({ width: 420 }).toJPEG(72).toString('base64')}`;
  } finally {
    win.destroy();
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (previewHost(req)) {
      // The preview is served from its own address, so the browser keeps it apart from the editor. It gets the site's files, never the API.
      // (The cleaned-up path is tested, so "/media/../api/state" can't slip through.)
      if (!['GET', 'HEAD'].includes(req.method) || !PREVIEW_PATHS.test(url.pathname) || req.url.includes('..'))
        return send(res, 403, { error: "The preview can only read the site's files." });
    } else if (sandboxFont(req, url)) res.setHeader('Access-Control-Allow-Origin', 'null');
    else if (!sameOrigin(req)) return send(res, 403, { error: 'Requests from other websites are not allowed.' });
    if (!previewHost(req) && !EDITOR_PATHS.test(url.pathname)) res.setHeader('Content-Security-Policy', SITE_SANDBOX);
    let p = url.pathname;
    let m;
    if (!previewHost(req) && (p.startsWith('/api/') || p === '/kumi.mcpb') && !hasToken(req, url))
      return send(res, 403, { error: 'This request did not come from the open editor. Reload the editor window and try again.' });

    // A picture of a layout for the Library and the New page window. Only the desktop app can take it (it needs a window to draw in).
    if (p === '/live/__thumb' && THUMB.html) return send(res, 200, THUMB.html, 'text/html; charset=utf-8');
    if (p === '/api/layout-thumb' && req.method === 'POST') {
      const { layout } = await json(req);
      if (!Array.isArray(layout) || !process.versions.electron) return send(res, 200, { thumb: null });
      try {
        const site = loadSite();
        const page = { title: 'Preview', slug: '__thumb', layout };
        THUMB.html = renderPage(site, page, { editor: false, root: '/live/' }).html;
        return send(res, 200, { thumb: await captureThumb() });
      } catch {
        return send(res, 200, { thumb: null });
      } finally {
        THUMB.html = '';
      }
    }

    // Live site: the saved pages rendered exactly as built (no editor wrapper), fresh on every load
    if (p === '/live' || p.startsWith('/live/')) {
      const sub = p.slice(5) || '/';
      let dec = sub;
      try {
        dec = decodeURIComponent(sub);
      } catch {
        dec = sub; // a malformed escape: match the raw path
      }
      const pm = dec.match(/^\/([^/]*?)(?:\.html)?$/);
      if (pm && !/^\/(css|js|fonts|media|static|content)\//.test(sub) && !/\.[a-z0-9]{2,5}$/i.test(pm[1])) {
        const site = loadSite();
        // The home page may carry a custom file name (settings.homeFile), and it is served as the home page
        const home = homeFileOf(site.settings);
        const slug = !pm[1] || (home && pm[1] === home) ? 'index' : pm[1];
        const page = site.pages.find((x) => x.slug === slug);
        if (!page) return send(res, 404, 'No such page', 'text/plain');
        const out = renderPage(site, page, { editor: false, root: '/live/' });
        return send(res, 200, out.html, 'text/html; charset=utf-8');
      }
      // Only the site's files go on to the routes below. The token was checked against the address as it arrived,
      // so /live must never turn into an API address.
      if (!/^\/(css|js|fonts|media|static)\//.test(sub)) return send(res, 404, 'Not found', 'text/plain');
      p = sub; // assets: /live/css/…, /live/js/… share the normal routes below
    }

    // Every UIkit icon (name + drawing), for the icon picker
    if (p === '/api/icons' && req.method === 'GET') {
      if (!ICONS_CACHE) {
        const dir = path.join(ROOT, 'node_modules/uikit/src/images/icons');
        ICONS_CACHE = fs
          .readdirSync(dir)
          .filter((f) => f.endsWith('.svg'))
          .sort()
          .map((f) => ({
            n: f.slice(0, -4),
            svg: fs
              .readFileSync(path.join(dir, f), 'utf8')
              .replace(/#000\b/gi, 'currentColor')
              .replace(/\s+/g, ' ')
              .trim(),
          }));
      }
      return send(res, 200, { icons: ICONS_CACHE });
    }

    // Sites (the list Kumi manages)
    if (p === '/api/templates' && req.method === 'GET') {
      const sd = path.join(ROOT, 'templates/sites'),
        pd = path.join(ROOT, 'templates/pages');
      const sites = fs.existsSync(sd)
        ? fs
            .readdirSync(sd)
            .filter((d) => fs.existsSync(path.join(sd, d, 'template.json')))
            .map((d) => ({
              ...readJson(path.join(sd, d, 'template.json')),
              thumb: templateThumb('sites', d),
              home: readJson(path.join(sd, d, 'pages/index.json'), { layout: [] }).layout,
            }))
        : [];
      const pages = fs.existsSync(pd)
        ? fs
            .readdirSync(pd)
            .filter((f) => f.endsWith('.json'))
            .map((f) => {
              const t = readJson(path.join(pd, f));
              return {
                id: t.id,
                name: t.name,
                description: t.description,
                type: t.type || '',
                tags: t.tags || [],
                thumb: templateThumb('pages', t.id),
                layout: t.layout,
              };
            })
        : [];
      const sections = readJson(path.join(ROOT, 'templates/sections.json'), []).map((x) => ({
        ...x,
        thumb: templateThumb('sections', x.id),
      }));
      // templates installed from packs (library folder) join the built-in ones; `tabs` are the extra tabs for the chooser
      const mine = packs.userTemplates();
      const builtinTab = (t) => ({ ...t, tab: t.tab || '' });
      const all = {
        sites: [...sites.map(builtinTab), ...mine.sites],
        pages: [...pages.map(builtinTab), ...mine.pages],
        sections: [...sections.map(builtinTab), ...mine.sections],
      };
      return send(res, 200, { ...all, tabs: packs.tabsOf(all.sites, all.pages, all.sections) });
    }
    if (p === '/api/packs/inspect' && req.method === 'POST') {
      try {
        return send(res, 200, await packs.inspectPack((await json(req)).file));
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if (p === '/api/packs/install' && req.method === 'POST') {
      try {
        return send(res, 200, { ok: true, ...(await packs.installPack((await json(req)).file)) });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if ((m = p.match(/^\/api\/packs\/(sites|pages|sections)\/([\w-]+)$/)) && req.method === 'DELETE') {
      try {
        packs.removeTemplate(m[1], m[2]);
        return send(res, 200, { ok: true });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if (p === '/api/sites' && req.method === 'GET') return send(res, 200, { ...listSites(), current: SITE });
    if (p === '/api/sites' && req.method === 'POST') {
      try {
        const s = addSite(await json(req));
        return send(res, 200, { ok: true, site: s, ...listSites() });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if (p === '/api/pick-file' && req.method === 'POST') {
      const { prompt } = await json(req);
      return send(res, 200, { path: await pickFile(prompt) });
    }
    if (p === '/api/kumisite/inspect' && req.method === 'POST') {
      try {
        return send(res, 200, await inspectKumisite((await json(req)).file));
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if (p === '/api/kumisite/import' && req.method === 'POST') {
      try {
        const { file, folder, name } = await json(req);
        const { folder: dest, info } = await unpackKumisite(file, folder, name);
        let site;
        try {
          site = addSite({ name: String(name || info.name).slice(0, 80), source: dest });
        } catch (e) {
          fs.rmSync(dest, { recursive: true, force: true });
          throw e;
        }
        return send(res, 200, { ok: true, site, info, ...listSites() });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if ((m = p.match(/^\/api\/sites\/([\w-]+)\/export$/)) && req.method === 'POST') {
      try {
        const site = getSite(m[1]);
        if (!site) throw new Error('No such site.');
        const r = await exportSite(site, (await json(req)).folder);
        reveal(r.file);
        return send(res, 200, { ok: true, ...r });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if (p === '/api/pick-folder' && req.method === 'POST') {
      const { prompt } = await json(req);
      return send(res, 200, { path: await pickFolder(prompt) });
    }
    if ((m = p.match(/^\/api\/sites\/([\w-]+)\/test-connection$/)) && req.method === 'POST') {
      let fp = '';
      const remember = (ok, note) => {
        try {
          if (fp) updateSite(m[1], { connection: { ok, note: String(note || ''), at: Date.now(), fp } });
        } catch {
          /* remembering is a nicety */
        }
      };
      try {
        const body = await json(req);
        const { publish, password } = body;
        fp = String(body.fp || '');
        if (!publish || !['ftp', 'sftp', 's3', 'netlify'].includes(publish.method))
          throw new Error('Choose FTP, SFTP, S3 or Netlify first.');
        const r = await publisher.testConnection(m[1], publish, password);
        remember(!!r.ok, r.note);
        return send(res, 200, r);
      } catch (e) {
        let msg = String(e.message || e);
        if (/ENOTFOUND|EAI_AGAIN/.test(msg)) msg = `Can't find a server called that. Check the address. (${msg})`;
        else if (/ECONNREFUSED/.test(msg)) msg = `The server refused the connection. Check the port and the Security setting. (${msg})`;
        else if (/ETIMEDOUT|Timed out|timeout/i.test(msg))
          msg = `The server didn't answer in time. Check the address and port, and whether a firewall is in the way. (${msg})`;
        else if (/530|Authentication|All configured authentication methods failed|Login/i.test(msg))
          msg = `The server rejected the user name or password. (${msg})`;
        remember(false, msg);
        return send(res, 200, { ok: false, note: msg });
      }
    }
    if ((m = p.match(/^\/api\/sites\/([\w-]+)\/secret$/))) {
      try {
        if (req.method === 'GET') return send(res, 200, { has: await publisher.hasSecret(m[1], url.searchParams.get('m') || '') });
        if (req.method === 'PUT') {
          const { password, account } = await json(req);
          if (!getSite(m[1])) throw new Error('No such site.');
          const meth = url.searchParams.get('m') || '';
          if (password) await publisher.setSecret(m[1], account, password, meth);
          else await publisher.deleteSecret(m[1], meth);
          return send(res, 200, { ok: true, has: await publisher.hasSecret(m[1], meth) });
        }
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if ((m = p.match(/^\/api\/sites\/([\w-]+)(\/activate)?$/))) {
      try {
        // A build, publish or audit reads "the open site" as it goes: switching, removing or re-pointing a site underneath it
        // would write its results into the wrong site's folder.
        const busy = PUBLISH.running ? 'a publish' : AUDIT.running || LIVE.running ? 'an audit' : BUILDING ? 'a build' : '';
        if (busy && (m[2] || ['PUT', 'DELETE'].includes(req.method)))
          return send(res, 409, { error: `Wait until ${busy} finishes before switching or changing sites.` });
        if (m[2] && req.method === 'POST') {
          activate(m[1]);
          return send(res, 200, { ok: true });
        }
        if (req.method === 'PUT') return send(res, 200, { ok: true, site: updateSite(m[1], await json(req)), ...listSites() });
        if (req.method === 'DELETE') {
          removeSite(m[1]);
          await publisher.deleteSecret(m[1]).catch(() => {}); // a new site with the same name must not inherit the old password
          return send(res, 200, { ok: true, ...listSites() });
        }
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if (p === '/kumi.mcpb' && req.method === 'GET') {
      // the Claude Desktop extension, built on demand
      try {
        const f = await buildExtension();
        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="kumi.mcpb"',
          'Cache-Control': 'no-store',
        });
        // send it, then remove its temporary folder
        return pipeline(fs.createReadStream(f), res, () => fs.rmSync(path.dirname(f), { recursive: true, force: true }));
      } catch (e) {
        return send(res, 500, { error: `Could not build the extension: ${e.message}` });
      }
    }
    if (p === '/api/preview' && req.method === 'POST') {
      // the editor hands over the page to show; the frame then loads it from the preview address
      const { html } = await json(req);
      const id = crypto.randomBytes(8).toString('hex');
      PREVIEWS.set(id, String(html || ''));
      while (PREVIEWS.size > 12) PREVIEWS.delete(PREVIEWS.keys().next().value);
      return send(res, 200, { url: `http://${PREVIEW_HOST}:${PORT}/__preview/${id}` });
    }
    if (p === '/api/menu-preview' && req.method === 'POST') {
      // a strip of the header menu as visitors will see it, drawn with the site's own styles, for the Manage menus window
      const { items, align } = await json(req);
      const site = loadSite();
      const ul = renderMenu({ url: () => '#' }, Array.isArray(items) ? items : [], 'navbar', null);
      const side = align === 'left' ? 'left' : align === 'center' ? 'center' : 'right';
      const root = `http://${PREVIEW_HOST}:${PORT}/`;
      const css = ['css/theme.css', ...listDir('css', /\.css$/i).map((f) => `css/${f}`)];
      const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><base href="${root}">${css.map((c) => `<link rel="stylesheet" href="${c}">`).join('')}<style>html,body{margin:0;overflow:hidden}a{pointer-events:none}</style></head><body${site.settings.mode === 'dark' ? ' class="uk-light"' : ''}><div class="uk-navbar-container tm-header"><div class="uk-container"><nav uk-navbar><div class="uk-navbar-${side}">${ul}</div></nav></div></div><script src="js/uikit.min.js"></script></body></html>`;
      const id = crypto.randomBytes(8).toString('hex');
      PREVIEWS.set(id, html);
      while (PREVIEWS.size > 12) PREVIEWS.delete(PREVIEWS.keys().next().value);
      return send(res, 200, { url: `${root}__preview/${id}` });
    }
    if (p === '/api/looks/preview' && req.method === 'POST') {
      // every navigation style and Look for one kind of element, drawn with the site's own styles, for the Look picker
      const { group, style, look } = await json(req);
      const g = PLAIN[group] ? group : 'switcher';
      const site = loadSite();
      const root = `http://${PREVIEW_HOST}:${PORT}/`;
      const css = ['css/theme.css', ...listDir('css', /\.css$/i).map((f) => `css/${f}`)];
      const card = (base, id, name, note) =>
        `<div class="kk${parseLook(look).id === id && style === base ? ' on' : ''}" role="button" tabindex="0" data-style="${base}" data-look="${id}"><div class="kh"><b>${esc(name)}</b>${note ? `<small>${esc(note)}</small>` : ''}</div><div class="ks">${sampleHtml(base, id)}</div></div>`;
      const plain = PLAIN[g].map(([base, name]) => card(base, '', name, '')).join('');
      const looks = looksFor(g)
        .map((l) => card(l.base, l.id, l.name, l.note))
        .join('');
      const chrome = `html,body{margin:0}body{padding:16px}a{pointer-events:none}h3.kt{margin:18px 0 8px;font:600 12px/1 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;opacity:.65}h3.kt:first-child{margin-top:0}.kg{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px}.kk{box-sizing:border-box;padding:12px 14px 14px;border:2px solid rgba(128,128,128,.28);border-radius:8px;cursor:pointer;background:rgba(128,128,128,.05)}.kk:hover{border-color:rgba(128,128,128,.6)}.kk:focus-visible{outline:3px solid #1e87f0;outline-offset:2px}.kk.on{border-color:#1e87f0;box-shadow:0 0 0 1px #1e87f0}.kh{margin-bottom:10px;font:13px/1.3 system-ui,sans-serif}.kh small{display:block;margin-top:2px;opacity:.7;font-size:11px}.ks{pointer-events:none;overflow:hidden}.ks .uk-subnav,.ks .uk-tab{flex-wrap:nowrap}`;
      const script = `<script>document.addEventListener('click',function(e){var c=e.target.closest('[data-look]');if(c){e.preventDefault();parent.postMessage({kumiLook:{style:c.dataset.style,look:c.dataset.look}},'*')}});document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-look]')){e.preventDefault();e.target.click()}});</script>`;
      const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><base href="${root}">${css.map((c) => `<link rel="stylesheet" href="${c}">`).join('')}<style>${chrome}</style></head><body${site.settings.mode === 'dark' ? ' class="uk-light"' : ''}><h3 class="kt">Plain styles</h3><div class="kg">${plain}</div>${looks ? `<h3 class="kt">Looks (follow your site’s colors and corners)</h3><div class="kg">${looks}</div>` : ''}<script src="js/uikit.min.js"></script>${script}</body></html>`;
      const id = crypto.randomBytes(8).toString('hex');
      PREVIEWS.set(id, html);
      while (PREVIEWS.size > 12) PREVIEWS.delete(PREVIEWS.keys().next().value);
      return send(res, 200, { url: `${root}__preview/${id}`, count: LOOKS.length });
    }
    if (p === '/api/library' && req.method === 'GET') return send(res, 200, library);
    if (p === '/api/library/reload' && req.method === 'POST')
      return send(res, 200, { ...(await loadLibrary()), schema: schemaForClient() });
    if (p === '/api/rev' && req.method === 'GET') return send(res, 200, REV);
    if (p === '/api/connect-info' && req.method === 'GET')
      return send(res, 200, {
        port: PORT,
        node: process.execPath,
        electron: !!process.versions.electron,
        script: path.join(ROOT, 'mcp/kumi-mcp.mjs'),
      });
    if (req.method !== 'GET' && p.startsWith('/api/') && req.headers['x-kumi-source'] === 'mcp') {
      const what = `${req.method} ${p}`;
      res.on('finish', () => {
        if (res.statusCode < 400) REV = { n: REV.n + 1, by: 'claude', what };
      });
    }
    // A window that was opened for another site must never write into the one that is open now.
    if (
      req.method !== 'GET' &&
      req.headers['x-kumi-site'] &&
      p.startsWith('/api/') &&
      !/^\/api\/(sites|pick-folder|render|theme-preview)/.test(p) &&
      req.headers['x-kumi-site'] !== listSites().active
    ) {
      return send(res, 409, { error: 'Kumi switched to another site somewhere else, so nothing was saved.', moved: true });
    }
    if (p.startsWith('/api/') && !SITE && p !== '/api/state')
      return send(res, 409, { error: 'No site is open. Add or choose a site first.' });

    // API
    if (p === '/api/state' && req.method === 'GET') {
      if (!SITE)
        return send(res, 200, {
          noSite: true,
          ...listSites(),
          schema: schemaForClient(),
          themeGroups: THEME_GROUPS,
          styleLayout: STYLE_LAYOUT,
        });
      const site = loadSite();
      return send(res, 200, {
        schema: schemaForClient(),
        settings: site.settings,
        menus: site.menus,
        tags: tagsWithUsed(SITE),
        pages: hooks.run(
          'state.pages',
          site.pages.map((x) => ({
            slug: x.slug,
            title: x.title,
            pageType: x.pageType,
            draft: !!x.draft,
            lang: x.lang || '',
            group: x.group || '',
            noindex: !!x.noindex,
            description: x.description || '',
          })),
          { site },
        ),
        blocks: blockList(site),
        media: listMedia(),
        fonts: listDir('fonts', FONT_EXT),
        presets: {
          site: migratePresets(readJson(path.join(SITE, 'presets.json'), [])),
          global: migratePresets(globalPresets()),
        },
        layouts: readJson(path.join(SITE, 'layouts.json'), []),
        library,
        sitePath: SITE,
        output: DIST,
        sites: listSites(),
        themeGroups: THEME_GROUPS,
        styleLayout: STYLE_LAYOUT,
      });
    }

    // Global blocks: named layouts placed on pages with the Global element
    if (p === '/api/blocks' && req.method === 'POST') {
      const { name } = await json(req);
      const nm = String(name || '').trim();
      let id = blockSlug(nm);
      if (!nm || !id) return send(res, 400, { error: 'Give the block a name.' });
      const taken = loadSite().blocks;
      for (let n = 2; taken[id]; n++) id = `${blockSlug(nm).slice(0, 44)}-${n}`;
      writeBlock(SITE, { id, name: nm, layout: [] });
      return send(res, 200, { ok: true, id, blocks: blockList(loadSite()) });
    }
    if ((m = p.match(/^\/api\/doc\/block\/([a-z0-9-]+)$/)) && BLOCK_ID.test(m[1])) {
      const id = m[1];
      const blockView = (bid, lang) => {
        const b = migrateDoc(readBlock(SITE, bid) || { layout: [] });
        return lang ? variantDoc(b, lang) : b;
      };
      if (req.method === 'GET') {
        const b = readBlock(SITE, id);
        if (!b) return send(res, 404, { error: 'That block does not exist.' });
        return sendDoc(res, blockView(id, langOf(url)));
      }
      if (req.method === 'DELETE' && langOf(url)) {
        const old = readBlock(SITE, id);
        if (old) writeBlock(SITE, withoutVariant(old, langOf(url))); // back to the default version
        return send(res, 200, { ok: true, blocks: blockList(loadSite()) });
      }
      if (req.method === 'PUT') {
        const doc = await json(req);
        const old = readBlock(SITE, id);
        const lang = langOf(url);
        if (old && outdated(req, res, blockView(id, lang))) return;
        const saved = hooks.run('doc.save', doc, saveCtx(req, 'block', id, lang));
        if (loopsIn(loadSite().blocks, id, doc.layout).length)
          return send(res, 400, { error: 'A block can’t contain itself, directly or through another block.' });
        const next = lang
          ? withVariant(old || { id, name: id, layout: [] }, lang, saved)
          : { ...(old || {}), id, name: String(doc.name || old?.name || id).slice(0, 80), layout: doc.layout || [] };
        history.snapshot(
          SITE,
          history.keyFor('block', id, lang),
          path.join(SITE, 'blocks', `${id}.json`),
          byOf(req),
          lang ? JSON.stringify(doc, null, 2) + '\n' : JSON.stringify(next, null, 2) + '\n',
          lang && old?.i18n?.[lang] ? JSON.stringify(variantDoc(old, lang), null, 2) + '\n' : lang ? '' : null,
        );
        writeBlock(SITE, next);
        history.clearDraft(SITE, history.keyFor('block', id, lang));
        return sendDoc(res, blockView(id, lang), { ok: true, blocks: blockList(loadSite()) });
      }
      if (req.method === 'DELETE') {
        const used = blockList(loadSite()).find((b) => b.id === id)?.uses || [];
        if (used.length && url.searchParams.get('force') !== '1')
          return send(res, 409, {
            error: `This block is still used by ${used.slice(0, 3).join(', ')}${used.length > 3 ? ` and ${used.length - 3} more` : ''}.`,
            uses: used,
          });
        deleteBlock(SITE, id);
        return send(res, 200, { ok: true, blocks: blockList(loadSite()) });
      }
    }

    // Page history and unsaved-work recovery (see lib/history.mjs)
    if (p === '/api/history' || p === '/api/history/doc' || p === '/api/draft') {
      let key;
      try {
        key = history.keyFor(url.searchParams.get('kind'), url.searchParams.get('id') || '', langOf(url));
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
      if (p === '/api/history' && req.method === 'GET') return send(res, 200, { items: history.list(SITE, key) });
      if (p === '/api/history/doc' && req.method === 'GET') {
        try {
          return send(res, 200, migrateDoc(history.read(SITE, key, url.searchParams.get('v'))));
        } catch {
          return send(res, 404, { error: 'That version could not be read.' });
        }
      }
      if (p === '/api/draft') {
        if (req.method === 'GET') return send(res, 200, history.readDraft(SITE, key) || {});
        if (req.method === 'PUT') {
          history.saveDraft(SITE, key, await json(req));
          return send(res, 200, { ok: true });
        }
        if (req.method === 'DELETE') {
          history.clearDraft(SITE, key);
          return send(res, 200, { ok: true });
        }
      }
    }

    if ((m = p.match(/^\/api\/doc\/(page|header|footer)(?:\/(.+))?$/))) {
      const [, kind, slugRaw] = m;
      const file = kind === 'page' ? pagePath(safeSlug(decodeURIComponent(slugRaw || ''))) : path.join(SITE, 'partials', `${kind}.json`);
      const lang = kind === 'page' ? '' : langOf(url);
      const view = () => {
        const base = migrateDoc(readJson(file, { layout: [] }));
        return lang ? variantDoc(base, lang) : base;
      };
      if (req.method === 'GET') return sendDoc(res, view());
      if (req.method === 'DELETE' && lang) {
        writeJson(file, withoutVariant(readJson(file, { layout: [] }), lang)); // back to the default version
        return send(res, 200, { ok: true });
      }
      if (req.method === 'PUT') {
        let doc = await json(req);
        if (fs.existsSync(file) && outdated(req, res, view())) return;
        if (lang) {
          doc = hooks.run('doc.save', doc, saveCtx(req, kind, '', lang));
          const was = readJson(file, { layout: [] });
          const stored = withVariant(was, lang, doc);
          if (was.i18n?.[lang])
            history.snapshot(
              SITE,
              history.keyFor(kind, '', lang),
              file,
              byOf(req),
              JSON.stringify(doc, null, 2) + '\n',
              JSON.stringify(variantDoc(was, lang), null, 2) + '\n',
            );
          history.clearDraft(SITE, history.keyFor(kind, '', lang));
          writeJson(file, stored);
          return sendDoc(res, view(), { ok: true });
        }
        if (kind !== 'page') doc = keepVariants(readJson(file, null), doc);
        if (kind === 'page') {
          const urlSlug = safeSlug(decodeURIComponent(slugRaw || ''));
          // a page that doesn't exist yet gets the same address rules as "New page"
          if (!fs.existsSync(file) && badNewAddress(urlSlug)) return send(res, 400, { error: badNewAddress(urlSlug) });
          doc.slug = urlSlug; // the file name and the slug inside must agree. Renaming goes through Manage page addresses
        }
        doc = hooks.run('doc.save', doc, saveCtx(req, kind, kind === 'page' ? doc.slug : '', ''));
        history.snapshot(SITE, history.keyFor(kind, kind === 'page' ? doc.slug : ''), file, byOf(req), JSON.stringify(doc, null, 2) + '\n');
        history.clearDraft(SITE, history.keyFor(kind, kind === 'page' ? doc.slug : ''));
        writeJson(file, doc);
        return sendDoc(res, view(), { ok: true });
      }
      if (req.method === 'DELETE' && kind === 'page') {
        if (file === pagePath('index')) return send(res, 400, { error: 'The home page cannot be deleted.' });
        const slug = safeSlug(decodeURIComponent(slugRaw || ''));
        toTrash(SITE, file);
        history.clearDraft(SITE, history.keyFor('page', slug)); // or a new page at this address would be offered it
        return send(res, 200, { ok: true });
      }
    }

    if (p === '/api/pages' && req.method === 'POST') {
      const { title, slug, template, layout } = await json(req);
      let tpl = null;
      if (template) {
        if (!/^[\w-]+$/.test(template)) return send(res, 400, { error: 'Unknown template.' });
        tpl = packs.pageTemplate(template);
        if (!tpl) return send(res, 400, { error: 'Unknown template.' });
      }
      const s = safeSlug(slug || title);
      if (!s) return send(res, 400, { error: 'Slug required' });
      if (fs.existsSync(pagePath(s))) return send(res, 400, { error: 'A page with that slug exists.' });
      if (badNewAddress(s)) return send(res, 400, { error: badNewAddress(s) });
      const doc = {
        title: title || s,
        slug: s,
        description: tpl?.metaDescription || '',
        layout: Array.isArray(layout) ? layout : tpl?.layout || [], // a saved layout from the Library, or a template's
      };
      if (tpl && tpl.showHeader === false) doc.showHeader = false;
      if (tpl && tpl.showFooter === false) doc.showFooter = false;
      if (tpl && tpl.review) doc.review = true; // a generic starter (e.g. a privacy policy): must be edited before it can be saved
      writeJson(pagePath(s), doc);
      return send(res, 200, { ok: true, slug: s });
    }

    if (p === '/api/markdown' && req.method === 'POST')
      return send(res, 200, { html: renderMarkdown(String((await json(req)).src ?? '')) }); // Markdown → HTML for the editor's Markdown tab
    if (p === '/api/inline-source' && req.method === 'POST') return send(res, 200, inlineSource(await json(req))); // raw text of an element, ready for editing in place
    if (p === '/api/theme-preview' && req.method === 'POST') {
      // compile unsaved style settings for the live preview
      try {
        // The same override colors as css/theme.css, or an element using a site color loses it in the live preview
        return send(res, 200, await compileThemeWithValues(await json(req), [], OVERRIDE_COLOR_VARS()));
      } catch (e) {
        return send(res, 200, { error: `${e.message} (line ${e.line ?? '?'})` });
      }
    }
    if (p === '/api/settings' && req.method === 'PUT') {
      const file = path.join(SITE, 'settings.json');
      const settings = mergeBody(file, await json(req));
      writeJson(file, settings);
      try {
        await compileTheme(settings);
        return send(res, 200, { ok: true, settings });
      } catch (e) {
        return send(res, 200, { ok: true, settings, lessError: `${e.message} (line ${e.line ?? '?'})` });
      }
    }
    if (p === '/api/presets' && req.method === 'PUT') {
      const { site, global } = await json(req);
      writeJson(path.join(SITE, 'presets.json'), site || []);
      fs.mkdirSync(HOME, { recursive: true });
      writeJson(GLOBAL_PRESETS, global || []);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/layouts' && req.method === 'PUT') {
      writeJson(path.join(SITE, 'layouts.json'), (await json(req)) || []);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/data' && req.method === 'GET') return send(res, 200, { tables: listTables(SITE) });
    if ((m = p.match(/^\/api\/data\/([a-z0-9-]+)$/))) {
      try {
        if (req.method === 'GET') return send(res, 200, readTable(SITE, m[1]));
        if (req.method === 'PUT') {
          const b = await json(req);
          const exists = listTables(SITE).some((t) => t.name === m[1]);
          if (exists && url.searchParams.get('new') === '1') return send(res, 409, { error: `A table called “${m[1]}” already exists.` });
          if (exists && url.searchParams.get('replace') === '1') deleteTable(SITE, m[1]); // moves it to the trash folder
          return send(res, 200, { ok: true, warnings: writeTable(SITE, m[1], b) });
        }
        if (req.method === 'DELETE') {
          deleteTable(SITE, m[1]);
          return send(res, 200, { ok: true });
        }
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if (p === '/api/fonts' && req.method === 'POST') {
      const name = safeFile(url.searchParams.get('name'));
      if (!FONT_EXT.test(name)) return send(res, 400, { error: 'Use .woff2, .woff, .ttf or .otf files.' });
      fs.mkdirSync(path.join(SITE, 'fonts'), { recursive: true });
      fs.writeFileSync(path.join(SITE, 'fonts', name), await readBody(req));
      return send(res, 200, { ok: true, fonts: listDir('fonts', FONT_EXT) });
    }
    if (p.startsWith('/api/fonts/') && req.method === 'DELETE') {
      toTrash(SITE, path.join(SITE, 'fonts', safeFile(decodeURIComponent(p.slice(11)))));
      return send(res, 200, { ok: true, fonts: listDir('fonts', FONT_EXT) });
    }

    // Share card previews: the card for the home page and for another page, in each layout asked for, from the settings in the open window
    if (p === '/api/sharecard' && req.method === 'POST') {
      const body = await json(req);
      const site = loadSite();
      site.settings = { ...site.settings, ...(body.settings && typeof body.settings === 'object' ? body.settings : {}) };
      const want = (Array.isArray(body.layouts) ? body.layouts : [site.settings.shareCardLayout || 'left'])
        .filter((l) => CARD_LAYOUTS.some(([id]) => id === l))
        .slice(0, 3);
      const other = site.pages.find((x) => x.slug !== 'index' && x.slug !== '404' && !x.pageType);
      const page = body.pageSlug
        ? { slug: String(body.pageSlug), title: String(body.pageTitle || ''), shareTitle: String(body.pageShareTitle || '') }
        : body.page === 'inner'
          ? { slug: other?.slug || 'about', title: other?.title || 'About us' }
          : { slug: 'index', title: 'Home' };
      const cards = {};
      for (const l of want) cards[l] = 'data:image/png;base64,' + (await renderCard(SITE, site, page, { layout: l })).toString('base64');
      return send(res, 200, { cards });
    }

    // The site's tag list (name + color), and tags on items (see lib/tagsite.mjs)
    if (p === '/api/tags' && req.method === 'PUT') {
      writeTags(SITE, await json(req));
      return send(res, 200, tagsWithUsed(SITE));
    }
    if (p === '/api/tags/usage' && req.method === 'GET') return send(res, 200, tagUsage(SITE));
    if (p === '/api/tags/rewrite' && req.method === 'POST') {
      const { from, to } = await json(req);
      if (!from || typeof from !== 'string') return send(res, 400, { error: 'Which tag?' });
      return send(res, 200, rewriteTag(SITE, from, to ?? null));
    }

    if (p === '/api/menus' && req.method === 'PUT') {
      const file = path.join(SITE, 'menus.json');
      const menus = mergeBody(file, await json(req));
      writeJson(file, menus);
      return send(res, 200, { ok: true, menus });
    }

    if (p === '/api/render' && req.method === 'POST') {
      const { kind, doc, scan, lang: docLang } = await json(req);
      const pvLang = LANG.test(docLang || '') ? docLang : '';
      const site = loadSite();
      let page = doc;
      if (kind === 'header') {
        site.header = doc;
        page = { title: 'Header', slug: '__header', layout: [], lang: pvLang };
      } else if (kind === 'footer') {
        site.footer = doc;
        page = { title: 'Footer', slug: '__footer', layout: [], lang: pvLang };
      } else if (kind === 'block') {
        // a block opened on its own: its content is the page body, inside the site's header and footer
        if (doc.id) site.blocks[doc.id] = doc;
        page = { title: doc.name || 'Block', slug: '__block', layout: doc.layout || [], lang: pvLang };
      }
      const out = renderPage(site, page, { editor: true });
      const scroll = Number(url.searchParams.get('y')) || 0;
      const html = out.html
        .replace('</body>', scan ? '</body>' : `<script>window.__pbScroll=${scroll}</script>${PREVIEW_SCRIPT}\n</body>`)
        .replace('<head>', `<head>\n<base href="http://${PREVIEW_HOST}:${PORT}/">`);
      return send(res, 200, { html, warnings: out.warnings });
    }

    // Publish (the active site)
    if (p === '/api/publish/plan' && req.method === 'POST') {
      try {
        const cur = listSites().active;
        const { force, zipNow } = await json(req);
        {
          // "Make a zip for now": a zip for a site with no publishing method yet (the saved settings are not changed)
          const site = zipNow ? { ...getSite(cur), publish: { method: 'zip' } } : getSite(cur);
          return send(res, 200, { ...(await publisher.plan(site, { force })), deleteRemoved: !!site.publish?.deleteRemoved });
        }
      } catch (e) {
        return send(res, 500, { error: e.message });
      }
    }
    if (p === '/api/publish/run' && req.method === 'POST') {
      const opts0 = await json(req);
      // checked after the request is read, with nothing awaited until the job is marked as running
      if (PUBLISH.running || BUILDING) return send(res, 409, { error: 'A build or publish is already running.' });
      const st0 = getSite(listSites().active);
      const st = opts0.zipNow ? { ...st0, publish: { method: 'zip' } } : st0;
      const opts = { deleteRemoved: !!st?.publish?.deleteRemoved, ...opts0 }; // the Publishing setting is the default
      PUBLISH = { running: true, log: [], done: false, error: null, message: '' };
      const job = PUBLISH;
      (async () => {
        try {
          job.log.push('Building the site…');
          await build();
          // taken before the upload, so anything edited while it runs counts as not published yet
          const hash = publisher.sourceHash(st);
          const r = await publisher.publish(st, opts, (l) => job.log.push(l));
          job.message = r.message;
          if (r.update) updateSite(st.id, { publish: { ...st.publish, ...r.update } }); // e.g. the Netlify site that was just created
          // a zip still has to be uploaded by hand, so it doesn't count as published
          if (st.publish?.method !== 'zip') publisher.recordSource({ ...st, publish: { ...st.publish, ...r.update } }, hash);
        } catch (e) {
          job.error = e.message;
        }
        job.running = false;
        job.done = true;
      })();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/publish/status' && req.method === 'GET') return send(res, 200, PUBLISH);
    if (p.startsWith('/api/stats')) {
      const id = listSites().active;
      const settings = loadSite().settings;
      if (p === '/api/stats/key' && req.method === 'POST') {
        const body = await json(req);
        const code = stats.statsCode({ statsCode: body.code });
        const key = String(body.key || '').trim();
        if (!code) return send(res, 400, { error: 'Type your GoatCounter site code first.' });
        if (!/^[\x21-\x7e]{10,200}$/.test(key)) return send(res, 400, { error: 'Paste the whole API key.' });
        try {
          await stats.checkKey(code, key);
          await publisher.setStatsKey(id, code, key);
        } catch (e) {
          return send(res, 400, { error: e.message });
        }
        statsSeen.clear();
        return send(res, 200, { ok: true });
      }
      if (p === '/api/stats/key' && req.method === 'DELETE') {
        await publisher.deleteSecret(id, 'stats');
        statsSeen.clear();
        return send(res, 200, { ok: true });
      }
      const code = stats.statsCode({ statsCode: url.searchParams.get('code') ?? settings.statsCode });
      const key = await publisher.getStatsKey(id, code);
      if (p === '/api/stats/status') {
        // The button shows once there is a key and the site is live: published from Kumi, or already counting visits
        let show = !!key && publisher.sourceState(getSite(id)) !== 'never';
        if (key && !show) {
          const seen = statsSeen.get(code);
          if (seen && Date.now() - seen.at < 600000) show = seen.yes;
          else {
            show = await stats.hasVisits(code, key).catch(() => false);
            statsSeen.set(code, { yes: show, at: Date.now() });
          }
        }
        return send(res, 200, { hasKey: !!key, show });
      }
      if (p === '/api/stats' && req.method === 'GET') {
        if (!key) return send(res, 400, { error: 'Connect GoatCounter first, in Site settings under Statistics.' });
        const days = [7, 30, 90].includes(+url.searchParams.get('days')) ? +url.searchParams.get('days') : 30;
        try {
          return send(res, 200, { ...(await stats.report(code, key, days)), code });
        } catch (e) {
          return send(res, 502, { error: e.message });
        }
      }
    }
    // Where the Live button goes: the page's public address, only if nothing has changed since the last publish
    if (p === '/api/publish/live' && req.method === 'GET') {
      const site = loadSite();
      const page = site.pages.find((x) => x.slug === url.searchParams.get('page'));
      const address = page ? pageUrl(site, page) : '';
      const state = publisher.sourceState(getSite(listSites().active));
      return send(res, 200, { state, url: state === 'live' ? address : '', hasAddress: !!siteBase(site.settings) });
    }

    if (p === '/api/audit/speed' && req.method === 'POST') {
      if (!process.versions.electron) return send(res, 200, { unavailable: true });
      if (AUDIT.running) return send(res, 200, { ok: true });
      AUDIT = { running: true, done: false, error: null, progress: { done: 0, total: 0, current: '' }, result: null };
      (async () => {
        let token = null;
        let st = null;
        try {
          st = await stage();
          token = crypto.randomBytes(12).toString('hex');
          AUDIT_SITES.set(token, st.dist);
          const pages = st.site.pages
            .map((pg, i) => ({ title: pg.title || pg.slug, slug: pg.slug, path: st.written[i] }))
            .filter((x) => x.path && x.path !== '404.html' && x.slug !== '404');
          AUDIT.result = await runSpeed({
            base: `http://127.0.0.1:${PORT}/audit-site/${token}/`,
            pages,
            measure: (u) => measurePage(u),
            onProgress: (pr) => (AUDIT.progress = pr),
          });
        } catch (e) {
          AUDIT.error = e.message;
        } finally {
          if (token) AUDIT_SITES.delete(token);
          if (st) dropStage(st.dist);
          AUDIT.running = false;
          AUDIT.done = true;
        }
      })();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/audit/speed' && req.method === 'GET') return send(res, 200, AUDIT);

    // Live Site Audit: checks the published site at its own address (never anyone else's)
    if (p === '/api/audit/live' && req.method === 'POST') {
      if (LIVE.running) return send(res, 200, { ok: true });
      const { speed: wantSpeed } = await json(req).catch(() => ({}));
      const settings = readJson(path.join(SITE, 'settings.json'), {}) || {};
      const base = siteBase(settings);
      if (!base) return send(res, 200, { needsAddress: true });
      LIVE_ABORT = new AbortController();
      LIVE = {
        running: true,
        done: false,
        error: null,
        progress: { step: 'Building the site to compare with', done: 0, total: 0 },
        result: null,
      };
      (async () => {
        let st = null;
        try {
          st = await stage();
          const r = await runLiveAudit({
            base,
            dist: st.dist,
            settings: st.site.settings || settings,
            signal: LIVE_ABORT.signal,
            onProgress: (pr) => (LIVE.progress = pr),
          });
          if (r.stopped) {
            LIVE.error = 'Stopped.';
          } else {
            if (wantSpeed && process.versions.electron && !r.blocked) {
              LIVE.progress = { step: 'Measuring the live site’s speed', done: 0, total: 0 };
              const pages = st.site.pages
                .map((pg, i) => ({ title: pg.title || pg.slug, slug: pg.slug, path: st.written[i] }))
                .filter((x) => x.path && x.path !== '404.html' && x.slug !== '404')
                .slice(0, 6)
                .map((x) => ({ ...x, path: fileUrl(x.path) }));
              const live = await runSpeed({
                base: `${base.replace(/\/+$/, '')}/`,
                pages,
                measure: (u) => measurePage(u),
                onProgress: (pr) =>
                  (LIVE.progress = { step: `Measuring ${pr.current || 'the live site'}`, done: pr.done, total: pr.total }),
              });
              const local = AUDIT.result?.results || [];
              const items = [];
              const gap = local.length ? Math.round(AUDIT.result.average - live.average) : null;
              items.push({
                id: 'lspeed',
                level: live.average >= 90 ? 'ok' : live.average >= 50 ? 'warn' : 'bad',
                title: `Live speed score: ${live.average}`,
                detail: `Average across ${live.results.length} page${live.results.length > 1 ? 's' : ''}, on a throttled phone connection.${gap != null ? ` Your local build scored ${AUDIT.result.average}${gap > 5 ? `, so your server and network cost about ${gap} points` : ', so the server isn’t holding it back'}.` : ' Run the speed test on your build to compare.'}`,
              });
              for (const lr of live.results) {
                const lo = local.find((x) => x.slug === lr.slug);
                if (lr.error)
                  items.push({ id: `lspeed-${lr.slug}`, level: 'warn', title: `${lr.title} couldn’t be measured`, detail: lr.error });
                else if (lo && !lo.error && lo.score - lr.score >= 10)
                  items.push({
                    id: `lspeed-${lr.slug}`,
                    level: 'warn',
                    title: `${lr.title} is slower live (${lr.score}, locally ${lo.score})`,
                    detail: `First paint ${Math.round(lr.metrics.fcp)} ms live against ${Math.round(lo.metrics.fcp)} ms locally. Look at your host’s response time and caching.`,
                  });
              }
              r.groups.push({ id: 'lspeed', title: 'Speed on the live site', items });
              r.counts = {
                bad: r.groups.flatMap((g) => g.items).filter((i) => i.level === 'bad').length,
                warn: r.groups.flatMap((g) => g.items).filter((i) => i.level === 'warn').length,
                ok: r.groups.flatMap((g) => g.items).filter((i) => i.level === 'ok').length,
              };
            }
            LIVE.result = r;
          }
        } catch (e) {
          LIVE.error = e.message;
        } finally {
          if (st) dropStage(st.dist);
          LIVE.running = false;
          LIVE.done = true;
        }
      })();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/audit/live' && req.method === 'GET') return send(res, 200, LIVE);
    if (p === '/api/audit/live/stop' && req.method === 'POST') {
      LIVE_ABORT?.abort();
      return send(res, 200, { ok: true });
    }
    // Only when the user clicks "Find my IP address" after the audit was turned away by a firewall
    if (p === '/api/audit/myip' && req.method === 'POST') {
      try {
        const r = await fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(8000) });
        return send(res, 200, { ip: (await r.json()).ip });
      } catch (e) {
        return send(res, 200, { error: e.message });
      }
    }

    // Google Search setup: looks at this site's own published address (never signs in to Google)
    if (p === '/api/google/check' && req.method === 'POST') {
      const { siteUrl, googleVerify, googleDns } = await json(req).catch(() => ({}));
      return send(res, 200, await checkGoogle({ siteUrl, googleVerify, googleDns }));
    }

    // Preflight: checks the site as it would be built, never changes anything
    if (p === '/api/addresses' && req.method === 'POST') {
      try {
        const { changes, redirect, retype } = await json(req);
        return send(res, 200, { ok: true, ...applyChanges(SITE, changes || [], { redirect: redirect !== false, retype: !!retype }) });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    // Read a web font service's stylesheet so the editor can offer its families and weights
    if (p === '/api/fontservice' && req.method === 'POST') {
      const { input } = await json(req);
      const urls = findUrls(input);
      if (!urls.length)
        return send(res, 400, {
          error:
            'That doesn’t look like an Adobe Fonts, Google Fonts or Bunny Fonts link. Paste the <link> tag, the @import line or the address.',
        });
      return readFontServices(res, urls);
    }
    // "Use from Google" in the picker: build the link for a choice, then read it like a pasted one
    if (p === '/api/googlefont/link' && req.method === 'POST') {
      const { family, weights, italic } = await json(req);
      try {
        let variable = null;
        try {
          variable = (await googleCatalog()).find((x) => x.family === family)?.v || null;
        } catch {
          /* no catalog: ask for the weights one by one */
        }
        return readFontServices(res, [googleCssUrl({ family, weights: weights?.length ? weights : ['400'], italic: !!italic, variable })]);
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    // The Google Fonts family list for the picker
    if (p === '/api/googlefonts' && req.method === 'GET') {
      try {
        return send(res, 200, { fonts: await googleCatalog() });
      } catch {
        return send(res, 502, { error: 'Couldn’t reach Google Fonts. Check your internet connection, or paste a link instead.' });
      }
    }
    // A few letters of a Google font, so the picker can show it. Fetched here because the editor page talks only to Kumi.
    if (p === '/api/googlefonts/sample' && req.method === 'GET') {
      const family = url.searchParams.get('family') || '';
      if (!FAMILY_NAME.test(family)) return send(res, 400, { error: 'That doesn’t look like a Google Fonts family name.' });
      try {
        if (!GF_SAMPLES.has(family)) {
          const text = [...new Set(family + ' AaBbCcGg0123')].join('');
          const css = await fetchBytes(
            `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}&text=${encodeURIComponent(text)}`,
            {
              text: true,
            },
          );
          const src = css.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)\s]+)\)/)?.[1];
          if (!src) throw new Error('No sample');
          GF_SAMPLES.set(family, await fetchBytes(src, { max: 3e5 }));
        }
        return send(res, 200, GF_SAMPLES.get(family), 'font/woff2');
      } catch {
        return send(res, 502, { error: 'Couldn’t get a sample from Google Fonts.' });
      }
    }
    // Download a family from Google Fonts into the site's fonts folder, with its license
    if (p === '/api/googlefont/local' && req.method === 'POST') {
      try {
        const { family, weights, italic, all } = await json(req);
        if (!FAMILY_NAME.test(family || '')) return send(res, 400, { error: 'That doesn’t look like a Google Fonts family name.' });
        let variable = null;
        try {
          variable = (await googleCatalog()).find((x) => x.family === family)?.v || null;
        } catch {
          /* no catalog: ask for the weights one by one */
        }
        const css = await fetchBytes(googleCssUrl({ family, weights: weights?.length ? weights : ['400'], italic: !!italic, variable }), {
          text: true,
        });
        const faces = parseGoogleFaces(css).filter((f) => keepSubset(f.subset, !!all));
        if (!faces.length) throw new Error('Google Fonts sent no font files for that choice.');
        fs.mkdirSync(path.join(SITE, 'fonts'), { recursive: true });
        const warnings = [];
        let license = null;
        for (const c of licenseCandidates(family)) {
          try {
            const text = await fetchBytes(c.url, { max: 200000, text: true });
            const file = `${family.replace(/[^A-Za-z0-9]+/g, '-')}-${c.file}`;
            fs.writeFileSync(path.join(SITE, 'fonts', file), text);
            license = { name: c.name, file };
            break;
          } catch {
            /* try the next license folder */
          }
        }
        if (!license)
          warnings.push(
            `Couldn’t fetch the license text for ${family}. Download it from fonts.google.com and keep it in the fonts folder.`,
          );
        const entries = [];
        for (const f of faces) {
          const file = localName(f);
          if (!entries.some((e) => e.file === file)) {
            fs.writeFileSync(path.join(SITE, 'fonts', file), await fetchBytes(f.url));
            entries.push({
              family: f.family,
              weight: f.weight,
              style: f.style,
              file,
              range: f.range,
              source: 'Google Fonts',
              license: license ? license.name : '',
            });
          }
        }
        // Remember the new files in the site's settings right away, so closing the settings window can't leave files without their rules
        const sf = path.join(SITE, 'settings.json');
        const saved = readJson(sf, {}) || {};
        saved.fonts = [
          ...(saved.fonts || []).filter((x) => !entries.some((e) => e.file === x.file)),
          ...entries.map((e) => ({ ...e, preload: false })),
        ];
        writeJson(sf, saved);
        return send(res, 200, { ok: true, entries, license, warnings, fonts: listDir('fonts', FONT_EXT) });
      } catch (e) {
        return send(res, 400, {
          error:
            e.cause?.code === 'ENOTFOUND' || e.name === 'TypeError'
              ? 'Couldn’t reach Google Fonts. Check your internet connection.'
              : e.message,
        });
      }
    }
    if (p === '/api/tokens' && req.method === 'GET') return send(res, 200, scanTokens(loadSite()));
    if (p === '/api/prefs' && req.method === 'GET') return send(res, 200, readPrefs());
    if (p === '/api/prefs' && req.method === 'PUT') return send(res, 200, writePrefs(await json(req)));
    if (p === '/api/preflight' && req.method === 'GET') {
      let st = null;
      try {
        st = await stage({ quick: true });
        const cur = getSite(listSites().active);
        const { ticks = {}, muted = {} } = readJson(path.join(SITE, '.kumi', 'preflight.json'), {}) || {};
        const res2 = await analyze({ ...st, siteDir: SITE, publish: cur && cur.publish, prefs: readPrefs(), muted });
        res2.manual = MANUAL.map(([id, title, detail]) => ({ id, title, detail, done: !!ticks[id] }));
        return send(res, 200, res2);
      } catch (e) {
        return send(res, 500, { error: e.message });
      } finally {
        if (st && st.dist) dropStage(st.dist);
      }
    }
    // "Don't remind me again" on a Preflight reminder
    if (p === '/api/preflight/mute' && req.method === 'PUT') {
      const { key, muted } = await json(req);
      if (typeof key !== 'string' || !/^drafts:/.test(key) || key.length > 2000) return send(res, 400, { error: 'Unknown item.' });
      const f = path.join(SITE, '.kumi', 'preflight.json');
      const d = readJson(f, { ticks: {} }) || { ticks: {} };
      d.muted ||= {};
      if (muted) d.muted[key] = true;
      else delete d.muted[key];
      fs.mkdirSync(path.dirname(f), { recursive: true });
      writeJson(f, d);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/preflight/manual' && req.method === 'PUT') {
      const { id, done } = await json(req);
      if (!MANUAL.some((m) => m[0] === id)) return send(res, 400, { error: 'Unknown item.' });
      const f = path.join(SITE, '.kumi', 'preflight.json');
      let d = { ticks: {} };
      d = readJson(f, { ticks: {} }) || { ticks: {} };
      d.ticks ||= {};
      if (done) d.ticks[id] = true;
      else delete d.ticks[id];
      fs.mkdirSync(path.dirname(f), { recursive: true });
      writeJson(f, d);
      return send(res, 200, { ok: true });
    }

    if (p === '/api/build' && req.method === 'POST') {
      if (PUBLISH.running || BUILDING)
        return send(res, 409, { error: 'A build or publish is already running. Try again when it finishes.' });
      BUILDING++;
      try {
        return send(res, 200, { ok: true, ...(await build()) });
      } catch (e) {
        return send(res, 500, { error: e.message });
      } finally {
        BUILDING--;
      }
    }

    // Show the built site's folder in Finder or Explorer (an index.html inside it, so the folder itself opens)
    if (p === '/api/reveal-output' && req.method === 'POST') {
      if (!fs.existsSync(DIST)) return send(res, 404, { error: 'Nothing has been built yet.' });
      const first = ['index.html'].map((f) => path.join(DIST, f)).find((f) => fs.existsSync(f));
      reveal(first || DIST);
      return send(res, 200, { ok: true, folder: DIST });
    }

    if (p === '/api/media' && req.method === 'POST') {
      const name = safeFile(url.searchParams.get('name')).replace(/ +/g, '-');
      if (!IMG_EXT.test(name)) return send(res, 400, { error: 'Unsupported file type.' });
      fs.mkdirSync(path.join(SITE, 'media'), { recursive: true });
      fs.writeFileSync(path.join(SITE, 'media', name), await readBody(req));
      return send(res, 200, { ok: true, media: listMedia() });
    }
    if (p.startsWith('/api/openverse/')) {
      if (readJson(path.join(SITE, 'settings.json'), {}).freeImages === false)
        return send(res, 403, { error: 'Free image search is turned off in Site settings.' });
      try {
        if (p === '/api/openverse/search' && req.method === 'GET') {
          const q = url.searchParams;
          return send(
            res,
            200,
            await openverse.search({
              q: q.get('q'),
              page: q.get('page'),
              licenses: q.get('lic') || '',
              shape: q.get('shape') || '',
              size: q.get('size') || '',
              svg: q.get('svg') === '1',
            }),
          );
        }
        if (p === '/api/openverse/thumb' && req.method === 'GET') {
          const t = await openverse.thumbnail(String(url.searchParams.get('id') || ''));
          res.writeHead(200, { 'Content-Type': t.type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
          return res.end(t.body);
        }
        if (p === '/api/openverse/import' && req.method === 'POST') {
          const b = await json(req);
          const got = await openverse.importImage(SITE, String(b.id || ''));
          return send(res, 200, { ok: true, ...got, media: listMedia() });
        }
      } catch (e) {
        return send(res, 502, { error: e.message });
      }
    }
    if (p === '/api/about' && req.method === 'GET') {
      const name = url.searchParams.get('license');
      if (name) return send(res, 200, { text: licenseText(name) });
      return send(res, 200, about());
    }
    if (p === '/api/image-estimate' && req.method === 'POST') {
      try {
        const b = await json(req);
        if (b.all) {
          // every picture in media/, at the site's settings
          const dir = path.join(SITE, 'media');
          const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : [];
          let before = 0,
            after = 0,
            n = 0;
          for (const f of names) {
            const r = await estimateOne(SITE, `media/${f}`, { settings: b.settings || {} });
            if (r.ok && !r.off) {
              before += r.orig;
              after += Math.min(r.bytes, r.orig);
              n++;
            }
          }
          return send(res, 200, { ok: true, count: n, before, after });
        }
        const rel = String(b.src || '').replace(/^\//, '');
        if (rel.includes('..')) return send(res, 400, { error: 'Bad path.' });
        return send(
          res,
          200,
          await estimateOne(SITE, rel, { width: Math.round(+b.width || 0), crop: parseCrop(b.crop), settings: b.settings || {} }),
        );
      } catch (e) {
        return send(res, 200, { ok: false, note: e.message });
      }
    }
    if (p.startsWith('/api/media-usage/') && req.method === 'GET')
      return send(res, 200, { used: mediaUsage(SITE, safeFile(decodeURIComponent(p.slice(17)))) });
    if (p.startsWith('/api/media/') && req.method === 'DELETE') {
      toTrash(SITE, path.join(SITE, 'media', safeFile(decodeURIComponent(p.slice(11)))));
      return send(res, 200, { ok: true, media: listMedia() });
    }

    // Static
    if ((m = p.match(/^\/__preview\/([a-f0-9]+)$/)) && previewHost(req))
      return PREVIEWS.has(m[1]) ? send(res, 200, PREVIEWS.get(m[1]), 'text/html; charset=utf-8') : send(res, 404, 'Gone', 'text/plain');
    if (p === '/' || p === '/editor' || p === '/editor/') {
      // The page holds the token, and pages of a site run on this same address. Browsers say how a request started: it is
      // handed out to a navigation the user or the app made, or to the editor reloading or reopening itself (its own address
      // is the referrer), never to a script, a frame or a popup of a site.
      const dest = req.headers['sec-fetch-dest'],
        how = req.headers['sec-fetch-site'];
      let fromEditor = false;
      try {
        const ref = new URL(req.headers.referer || '');
        fromEditor = ref.host === req.headers.host && ['/', '/editor', '/editor/'].includes(ref.pathname);
      } catch {
        /* no referrer */
      }
      // In the desktop app only its own window knows this key, so another program or user account can't ask for the page.
      const appKey = process.env.KUMI_APP_KEY;
      if (
        (appKey && req.headers['x-kumi-app'] !== appKey) ||
        (dest && dest !== 'document') ||
        (how && how !== 'none' && !(how === 'same-origin' && (fromEditor || url.searchParams.get('k') === RELOAD_KEY)))
      )
        return send(res, 403, { error: 'The editor page can only be opened as a page.' });
      const html = fs
        .readFileSync(path.join(ROOT, 'editor/index.html'), 'utf8')
        .replace('</head>', `<meta name="kumi-token" content="${TOKEN}">\n<meta name="kumi-reload" content="${RELOAD_KEY}">\n</head>`);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': EDITOR_CSP(),
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      });
      return res.end(html);
    }
    if (p === '/vendor/axe.js') return serveFile(res, path.join(ROOT, 'node_modules/axe-core/axe.min.js'));
    if ((m = p.match(/^\/template-thumbs\/user\/(sites|pages|sections)\/([\w-]+)\.jpg$/)))
      return serveFile(res, path.join(packs.TEMPLATES_DIR, 'thumbs', m[1], `${m[2]}.jpg`));
    if ((m = p.match(/^\/template-thumbs\/(sites|pages|sections)\/([\w-]+)\.jpg$/)))
      return serveFile(res, path.join(ROOT, 'templates/thumbs', m[1], `${m[2]}.jpg`));
    if (p.startsWith('/editor/')) return serveFile(res, within(path.join(ROOT, 'editor'), p.slice(8)) || '');
    // The editor files of a loaded plugin: its editor.js and anything in its editor/ folder
    if ((m = p.match(/^\/plugin-assets\/([a-z][a-z0-9-]+)\/(editor\.js|editor\/.+)$/)) && pluginDir(m[1]))
      return serveFile(res, within(pluginDir(m[1]), m[2]) || '');
    if (p.startsWith('/css/') && p !== '/css/theme.css') return serveFile(res, within(path.join(SITE, 'css'), p.slice(5)) || '');
    if (p.startsWith('/fonts/')) return serveFile(res, within(path.join(SITE, 'fonts'), p.slice(7)) || '');
    if ((m = p.match(/^\/js\/data-(.+)\.js$/)) && buildDataScripts(SITE)[m[1]])
      return send(res, 200, buildDataScripts(SITE)[m[1]].js, 'application/javascript; charset=utf-8');
    if (p.startsWith('/js/') && !p.startsWith('/js/uikit')) return serveFile(res, within(path.join(SITE, 'js'), p.slice(4)) || '');
    if (p === '/css/theme.css') {
      try {
        return send(res, 200, await compileTheme(undefined, OVERRIDE_COLOR_VARS()), 'text/css; charset=utf-8');
      } catch (e) {
        return send(res, 200, `/* Less error: ${e.message} */`, 'text/css');
      }
    }
    if (p.startsWith('/js/uikit')) return serveFile(res, path.join(ROOT, 'node_modules/uikit/dist/js', path.basename(p)));
    if (p.startsWith('/media/')) return serveFile(res, within(path.join(SITE, 'media'), p.slice(7)) || '');
    if ((m = p.match(/^\/audit-site\/([a-f0-9]+)\/(.*)$/)) && AUDIT_SITES.has(m[1])) {
      const base = AUDIT_SITES.get(m[1]);
      let f = within(base, m[2]) || '';
      if (f && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      return serveFile(res, f);
    }
    if (p.startsWith('/dist/')) {
      let f = within(DIST, p.slice(6)) || '';
      if (f && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      return serveFile(res, f);
    }
    send(res, 404, 'Not found', 'text/plain');
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message });
  }
});

// Start listening. Port 0 picks a free port (used by the desktop app); returns the port actually used.
export async function startServer(port = PORT) {
  await loadLibrary();
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(Number(port), '127.0.0.1', () => {
      PORT = server.address().port;
      // The Claude connector finds the running app through this file.
      try {
        fs.mkdirSync(HOME, { recursive: true });
        fs.writeFileSync(path.join(HOME, 'running.json'), JSON.stringify({ port: PORT, pid: process.pid, token: TOKEN }), { mode: 0o600 });
      } catch {
        /* the connector then falls back to the default port */
      }
      process.on('exit', () => {
        try {
          const f = path.join(HOME, 'running.json');
          if (JSON.parse(fs.readFileSync(f, 'utf8')).pid === process.pid) fs.rmSync(f);
        } catch {
          /* already gone */
        }
      });
      ok(PORT);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : process.env.KUMI_SITE || null;
  initActive(arg);
  startServer().then((port) => console.log(`Kumi → http://localhost:${port}\nSite folder: ${SITE || '(none yet)'}`));
}
