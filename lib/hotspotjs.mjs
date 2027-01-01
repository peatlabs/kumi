// Hotspot cards: the close button, and the arrows that move from one point to the next.
// One listener on the document, so it also works on markers the editor preview adds later.
export const HOTSPOT_JS = `(function(){
function go(pop,to,focus){var U=window.UIkit;if(!U)return;U.drop(pop).hide(false);if(!to){var d=pop.previousElementSibling;if(d&&d.focus)d.focus({preventScroll:true});return}var dot=document.querySelector('[data-hs-dot="'+to.id+'"]');if(dot)dot.scrollIntoView({block:'nearest',inline:'nearest'});U.drop(to).show(dot||undefined);var f=to.querySelector(focus);if(f)setTimeout(function(){f.focus({preventScroll:true})},60)}
function step(pop,n,focus){var to=document.getElementById(pop.getAttribute(n>0?'data-hs-next':'data-hs-prev'));if(to)go(pop,to,focus)}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-hs-step],[data-hs-close]');if(!b)return;var pop=b.closest('.tm-hs-pop');if(!pop)return;e.preventDefault();if(b.hasAttribute('data-hs-close'))go(pop,null);else{var n=+b.getAttribute('data-hs-step');step(pop,n,'[data-hs-step="'+n+'"]')}},true);
document.addEventListener('keydown',function(e){if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;var pop=e.target.closest&&e.target.closest('.tm-hs-pop[data-hs-next]');if(!pop)return;e.preventDefault();var n=e.key==='ArrowRight'?1:-1;step(pop,n,'[data-hs-step="'+n+'"]')});
})();`;
