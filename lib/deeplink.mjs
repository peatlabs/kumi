// Deep links for tabs (switcher) and accordion items: every item gets a stable #anchor.
// Clicking an item puts its anchor in the address bar. Opening a link with the anchor opens the item
// (and the tabs / accordion items around it) and scrolls to it. UIkit has nothing like this built in.

const elementAnchors = (nodes, out = []) => {
  for (const n of nodes || []) {
    if (n.props?.anchor && !String(n.type).endsWith('_item')) out.push(String(n.props.anchor).toLowerCase());
    elementAnchors(n.children, out);
  }
  return out;
};

// An anchor made from a title: "Shipping & returns" → "shipping-returns". Unique within the page.
export function anchorFor(ctx, item, fallback = 'item') {
  // "main" and the anchors given to elements are already ids on the page
  const used = (ctx.dlUsed ||= new Set(['main', ...elementAnchors(ctx.page?.layout)]));
  const strip = (s) =>
    String(s ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z#0-9]+;/gi, ' ')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const base = strip(item.anchor) || strip(item.title) || fallback;
  let id = base,
    n = 2;
  while (used.has(id)) id = `${base}-${n++}`;
  used.add(id);
  ctx.hasDeepLinks = true;
  return id;
}

// Small, dependency-free (needs UIkit). Inlined into pages that have tabs or accordions.
export const DEEPLINK_JS = `(function(){var U=window.UIkit;if(!U||!document.querySelector('[data-dl]'))return;
var touched=false,doc=document;
function idx(el){return Array.prototype.indexOf.call(el.parentNode.children,el)}
function navFor(ul){var q='[uk-tab],[uk-switcher]',n=doc.querySelectorAll(q);for(var i=0;i<n.length;i++){var a=n[i].getAttribute('uk-tab')||n[i].getAttribute('uk-switcher')||'';if(a.indexOf('connect: #'+ul.id)>-1)return n[i]}}
function inst(nav){return U.tab(nav)||U.switcher(nav)}
// open everything around (and including) el, outermost first
function openChain(el){var chain=[];for(var n=el;n&&n!==doc.body;n=n.parentElement)chain.unshift(n);
chain.forEach(function(n){var p=n.parentElement;if(!p)return;
if(p.classList.contains('uk-switcher')){var nav=navFor(p);var s=nav&&inst(nav);if(s&&s.index()!==idx(n))s.show(idx(n))}
else if(n.hasAttribute('data-dl')&&p.hasAttribute('uk-accordion')&&!n.classList.contains('uk-open')){var a=U.accordion(p);a&&a.toggle(idx(n),false)}
else if(n.hasAttribute('data-dl')&&(p.hasAttribute('uk-tab')||p.hasAttribute('uk-switcher'))&&!n.classList.contains('uk-active')){var s2=inst(p);s2&&s2.show(idx(n))}})}
function go(){var h=decodeURIComponent(location.hash.slice(1));if(!h)return;var el=doc.getElementById(h);if(!el||!el.hasAttribute('data-dl'))return;
openChain(el);setTimeout(function(){el.scrollIntoView({block:'start'});var f=el.querySelector('a,button');f&&f.focus({preventScroll:true})},380)}
function setHash(id){if(!touched)return;if(location.hash!=='#'+id)history.replaceState(null,'',location.pathname+location.search+'#'+id)}
function clearHash(id){if(touched&&location.hash==='#'+id)history.replaceState(null,'',location.pathname+location.search)}
function after(e){touched=true;var a=e.target.closest&&e.target.closest('a');if(!a)return;var li=a.closest('li[data-dl]');if(!li)return;
var acc=a.classList.contains('uk-accordion-title'),tab=!acc&&a.parentElement===li&&li.parentElement&&(li.parentElement.hasAttribute('uk-tab')||li.parentElement.hasAttribute('uk-switcher'));
if(!acc&&!tab)return;setTimeout(function(){if(acc)(li.classList.contains('uk-open')?setHash:clearHash)(li.id);else if(li.classList.contains('uk-active'))setHash(li.id)},40)}
doc.addEventListener('click',after,true);doc.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Enter')after(e);else touched=true},true);
addEventListener('hashchange',go);
U.util.ready(function(){setTimeout(go,60)})})();`;

// Switcher drop-down for small screens: the list drives the (hidden) navigation, and follows it when the tab changes.
export const SWITCHER_SELECT_JS = `(function(){var d=document;function go(s){var nav=d.getElementById(s.getAttribute('data-kumi-sw'));if(!nav)return;
s.addEventListener('change',function(){var li=nav.children[+s.value];var a=li&&li.querySelector('a');if(a)a.click()});
function sync(){for(var i=0;i<nav.children.length;i++)if(nav.children[i].classList.contains('uk-active')){s.value=i;return}}
nav.addEventListener('click',function(){setTimeout(sync,0)});d.addEventListener('shown',sync,true);sync()}
Array.prototype.forEach.call(d.querySelectorAll('select[data-kumi-sw]'),go)})()`;
