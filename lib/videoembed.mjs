// YouTube / Vimeo embeds. Nothing from the video host loads until the visitor clicks: the page shows a picture
// with a play button on top, and the click swaps in the real player (so no cookies, no tracking, faster pages).
import { esc } from './h.mjs';

const YT = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{6,})/;
const VM = /vimeo\.com\/(?:video\/)?(\d+)/;

// "1:30", "1m30s" and "90" all mean 90 seconds.
export function seconds(v) {
  const s = String(v ?? '')
    .trim()
    .toLowerCase();
  if (!s) return 0;
  if (/^\d+$/.test(s)) return Number(s);
  if (s.includes(':')) return s.split(':').reduce((a, n) => a * 60 + (Number(n) || 0), 0);
  const m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  return m ? (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0) : 0;
}

export function parseVideo(src = '') {
  const y = src.match(YT);
  if (y) {
    const t = src.match(/[?&](?:t|start)=([\w:]+)/);
    return { kind: 'youtube', id: y[1], start: t ? seconds(t[1]) : 0 };
  }
  const v = src.match(VM);
  if (v) return { kind: 'vimeo', id: v[1], start: 0 };
  return null;
}

const RATIOS = { '16:9': '16 / 9', '4:3': '4 / 3', '21:9': '21 / 9', '1:1': '1 / 1', '9:16': '9 / 16' };
const PLAY =
  '<svg viewBox="0 0 68 48" width="68" height="48" aria-hidden="true" focusable="false"><rect width="68" height="48" rx="12" fill="currentColor" opacity=".88"/><path d="M27 14l22 10-22 10z" fill="#fff"/></svg>';

function embedUrl(v, p) {
  const q = [];
  const on = (k, val = 1) => q.push(`${k}=${val}`);
  if (v.kind === 'youtube') {
    const start = seconds(p.start) || v.start;
    on('autoplay');
    on('playsinline');
    if (p.related !== false) on('rel', 0);
    if (start) on('start', start);
    if (p.mute) on('mute');
    if (p.loop) {
      on('loop');
      on('playlist', v.id);
    }
    if (p.captions) on('cc_load_policy');
    if (p.controls === false) on('controls', 0);
    const end = seconds(p.end);
    if (end) on('end', end);
    if (p.annotations === false) on('iv_load_policy', 3); // hides annotations and info cards drawn over the video
    if (p.fullscreen === false) on('fs', 0);
    if (p.keyboard === false) on('disablekb');
    if (p.color === 'white') on('color', 'white');
    if (/^[a-z]{2}(-[a-z]{2,4})?$/i.test(p.lang || '')) on('hl', p.lang);
    if (/^[a-z]{2}(-[a-z]{2,4})?$/i.test(p.caption_lang || '')) on('cc_lang_pref', p.caption_lang);
    const host = p.privacy === false ? 'www.youtube.com' : 'www.youtube-nocookie.com';
    return `https://${host}/embed/${v.id}?${q.join('&')}`;
  }
  on('autoplay');
  if (p.privacy !== false) on('dnt');
  if (p.mute) on('muted');
  if (p.loop) on('loop');
  if (p.controls === false) on('controls', 0);
  if (p.overlays === false) {
    on('title', 0);
    on('byline', 0);
    on('portrait', 0);
  } // the title / author / avatar shown over the video
  if (p.color && /^[0-9a-f]{6}$/i.test(p.color.replace('#', ''))) on('color', p.color.replace('#', ''));
  const start = seconds(p.start);
  return `https://player.vimeo.com/video/${v.id}?${q.join('&')}${start ? `#t=${start}s` : ''}`;
}

// The picture with the play button. Without JavaScript it is a normal link to the video.
export function facade(p, ctx, v) {
  const title = p.title || 'Video';
  const href = v.kind === 'youtube' ? `https://www.youtube.com/watch?v=${v.id}` : `https://vimeo.com/${v.id}`;
  const pic = p.poster ? ctx.url(p.poster) : v.kind === 'youtube' && p.thumb ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : '';
  const img = pic ? `<img src="${esc(pic)}" alt="" loading="lazy" class="tm-vid-pic">` : '';
  ctx.hasVideoFacade = true;
  return `<div class="tm-vid" style="aspect-ratio:${RATIOS[p.ratio] || RATIOS['16:9']}" data-embed="${esc(embedUrl(v, p))}" data-title="${esc(title)}"><a class="tm-vid-btn" href="${esc(href)}" aria-label="Play video: ${esc(title)}">${img}<span class="tm-vid-play">${PLAY}</span></a></div>`;
}

export const VIDEO_JS = `(function(){document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('.tm-vid-btn');if(!a)return;var h=a.parentNode;if(!h||!h.getAttribute('data-embed'))return;e.preventDefault();
var f=document.createElement('iframe');f.src=h.getAttribute('data-embed');f.title=h.getAttribute('data-title')||'Video';f.allow='autoplay; fullscreen; encrypted-media; picture-in-picture';f.setAttribute('allowfullscreen','');f.className='tm-vid-frame';
h.innerHTML='';h.appendChild(f);f.focus()})})();`;
