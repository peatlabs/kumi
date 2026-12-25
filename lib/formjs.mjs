// The small script every page with a Form gets (never in the editor preview). Plain browser JavaScript, kept as a string.
// Without it a form still works: it validates with the browser's own rules and posts normally.
export const FORM_JS = `(function(){
document.querySelectorAll('form[data-kumi-form]').forEach(function(f){
  f.noValidate=true;
  var t0=Date.now();
  var status=f.querySelector('[data-kumi-status]');
  function say(t,bad){if(!status)return;status.textContent=t||'';status.className='uk-margin '+(bad?'uk-text-danger':'');}
  function fieldOf(el){return el.closest('[data-kumi-field]')||el.parentNode;}
  function clearErr(el){var w=fieldOf(el),e=w.querySelector('[data-kumi-err]');if(e)e.remove();el.removeAttribute('aria-invalid');
    var ids=(el.getAttribute('aria-describedby')||'').split(' ').filter(function(x){return x&&x!==el.id+'-e'});
    if(ids.length)el.setAttribute('aria-describedby',ids.join(' '));else el.removeAttribute('aria-describedby');}
  function showErr(el,text){clearErr(el);var w=fieldOf(el),e=document.createElement('div');
    e.className='uk-text-danger uk-text-small uk-margin-small-top';e.setAttribute('data-kumi-err','');e.id=(el.id||'f')+'-e';e.textContent=text;w.appendChild(e);
    el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby',((el.getAttribute('aria-describedby')||'')+' '+e.id).trim());}
  function check(){
    var bad=[];
    [].forEach.call(f.elements,function(el){
      if(el.disabled||!el.willValidate||el.classList.contains('tm-hp')||el.closest('.tm-hp'))return;
      if(el.closest('[data-kumi-group]'))return;
      if(!el.checkValidity()){showErr(el,el.validationMessage);bad.push(el);}else clearErr(el);
    });
    var q=f.querySelector('[data-kumi-answer]');
    if(q&&q.value&&q.value.trim().toLowerCase()!==q.getAttribute('data-kumi-answer')){showErr(q,'That is not the right answer. Please try again.');bad.push(q);}
    f.querySelectorAll('[data-kumi-group]').forEach(function(g){
      var boxes=g.querySelectorAll('input'),first=boxes[0];
      if(first&&first.type==='radio'){if(!first.checkValidity()){showErr(first,first.validationMessage);bad.push(first);}else clearErr(first);return;}
      var any=[].some.call(boxes,function(b){return b.checked});
      if(g.hasAttribute('data-required')&&!any){showErr(first,g.getAttribute('data-required'));bad.push(first);}else if(first)clearErr(first);
    });
    var c=f.querySelector('.h-captcha');
    if(c){var tok=f.querySelector('[name=h-captcha-response]');
      if(!tok||!tok.value){showErr(c,'Please complete the captcha.');bad.push(c);}else clearErr(c);}
    return bad;
  }
  var cap=f.querySelector('.h-captcha');
  if(cap){
    var load=function(){if(window.kumiCaptcha)return;window.kumiCaptcha=1;var s=document.createElement('script');s.src='https://web3forms.com/client/script.js';s.async=true;document.body.appendChild(s);};
    if(window.IntersectionObserver){var io=new IntersectionObserver(function(en){if(en.some(function(x){return x.isIntersecting})){io.disconnect();load();}},{rootMargin:'300px'});io.observe(f);}else load();
  }
  f.addEventListener('input',function(e){if(e.target.hasAttribute&&e.target.hasAttribute('aria-invalid'))clearErr(e.target);});
  f.addEventListener('change',function(e){if(e.target.closest&&e.target.closest('[data-kumi-group]')){var b=e.target.closest('[data-kumi-group]').querySelector('input');if(b)clearErr(b);}});
  f.addEventListener('submit',function(e){
    var bad=check();
    if(bad.length){e.preventDefault();bad[0].focus();say(bad.length===1?'Please check the highlighted field.':'Please check the '+bad.length+' highlighted fields.',true);return;}
    var min=+f.getAttribute('data-kumi-min')||0;
    if(min&&Date.now()-t0<min*1000){e.preventDefault();say('That was very quick. Please check your answers and press send again.',true);return;}
    if(f.getAttribute('data-kumi-form')!=='ajax')return;
    e.preventDefault();
    var btn=f.querySelector('[type=submit]');if(btn)btn.disabled=true;say('Sending…');
    fetch(f.action,{method:'POST',body:new FormData(f),headers:{Accept:'application/json'}}).then(function(r){
      if(!r.ok)throw new Error('send');
      var next=f.getAttribute('data-next');
      if(next){location.href=next;return;}
      [].forEach.call(f.children,function(c){if(c!==status)c.hidden=true;});
      say(f.getAttribute('data-ok')||'Thank you. Your message has been sent.');
      if(status){status.setAttribute('tabindex','-1');status.focus();}
    }).catch(function(){
      if(btn)btn.disabled=false;
      var frame=cap&&cap.querySelector('iframe');if(frame&&window.hcaptcha)window.hcaptcha.reset(frame.getAttribute('data-hcaptcha-widget-id'));
      say(f.getAttribute('data-err')||'Something went wrong. Please try again.',true);
    });
  });
});
})();`;
