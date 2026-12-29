// Motion controls (WCAG 2.2.2): anything that moves on its own for more than 5 seconds needs a visible pause button.
// Adds one to every autoplaying slider / slideshow and to autoplaying videos, and starts them paused when the visitor's
// system asks for reduced motion. Inlined into pages that need it.
export const MOTION_JS = `(function(){var U=window.UIkit,doc=document;
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var PAUSE='<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><rect x="2" y="1" width="3.5" height="12"/><rect x="8.5" y="1" width="3.5" height="12"/></svg>';
var PLAY='<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M3 1l9 6-9 6z"/></svg>';
function button(host,what,paused,on,off){var b=doc.createElement('button');b.type='button';b.className='tm-pause';
function paint(p){b.innerHTML=p?PLAY:PAUSE;b.setAttribute('aria-label',(p?'Play ':'Pause ')+what);b._p=p}b.paint=paint;
paint(paused);b.addEventListener('click',function(){var p=!b._p;paint(p);p?off():on()});host.appendChild(b);return b}
function init(){
var els=doc.querySelectorAll('[uk-slideshow*="autoplay: true"],[uk-slider*="autoplay: true"]');
Array.prototype.forEach.call(els,function(el){var ss=el.hasAttribute('uk-slideshow'),inst=U&&(ss?U.slideshow(el):U.slider(el));if(!inst)return;
var host=el.querySelector('.uk-position-relative')||el;
function stop(){inst.autoplay=false;inst.stopAutoplay();if(inst.list)inst.list.setAttribute('aria-live','polite')}
function start(){inst.autoplay=true;inst.startAutoplay();if(inst.list)inst.list.setAttribute('aria-live','off')}
button(host,ss?'slideshow':'carousel',reduce,start,stop);if(reduce)stop()});
Array.prototype.forEach.call(doc.querySelectorAll('video[data-autoplay],video[autoplay]'),function(v){var host=v.parentElement,b;host.classList.add('uk-position-relative');
function stop(){v.pause()}function start(){var p=v.play();if(p&&p.catch)p.catch(function(){b.paint(true)})}
b=button(host,'video',reduce,start,stop);
var again=v.hasAttribute('data-once')&&host.nextElementSibling&&host.nextElementSibling.querySelector('[data-kumi-again]');
if(again){v.addEventListener('ended',function(){b.paint(true);again.style.visibility='visible'});
v.addEventListener('play',function(){b.paint(false);again.style.visibility='hidden'});
again.addEventListener('click',function(){v.currentTime=0;start();b.focus()})}
if(!reduce)start();else if(v.autoplay){v.autoplay=false;v.pause();v.load()}})}
if(U&&U.util&&U.util.ready)U.util.ready(function(){setTimeout(init,0)});else doc.addEventListener('DOMContentLoaded',init)})();`;
