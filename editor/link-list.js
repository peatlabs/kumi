// The list of pages under a link box. Any <input data-pages> gets it; the pages come from the <datalist id="pagelist">.
// (The browser's own list for a datalist cannot be styled and only shows matches for what is already in the box.)
let pop = null,
  box = null,
  items = [],
  at = -1;

const close = () => {
  pop?.remove();
  pop = box = null;
  items = [];
  at = -1;
};

const mark = (i) => {
  at = i;
  items.forEach((el, n) => el.classList.toggle('on', n === i));
  items[i]?.scrollIntoView({ block: 'nearest' });
};

const choose = (value) => {
  const input = box;
  close();
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  close(); // the input event above would have opened the list again
};

function open(input, filter) {
  close();
  const all = [...document.querySelectorAll('#pagelist option')].map((o) => ({ url: o.value, name: o.textContent }));
  const q = filter.trim().toLowerCase();
  const list = all.filter((p) => !q || p.name.toLowerCase().includes(q) || p.url.toLowerCase().includes(q));
  if (!list.length) return;
  box = input;
  pop = document.createElement('div');
  pop.className = 'linklist';
  items = list.map((p) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.innerHTML = '<b></b><span></span>';
    el.firstChild.textContent = p.name;
    el.lastChild.textContent = p.url;
    el.classList.toggle('current', p.url === input.value);
    el.addEventListener('click', () => choose(p.url));
    pop.append(el);
    return el;
  });
  // Pressing in the list must not take the cursor out of the box, or close a popup the box is in
  pop.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  document.body.append(pop);
  const r = input.getBoundingClientRect();
  const below = innerHeight - r.bottom - 8;
  const up = below < Math.min(pop.scrollHeight, 200) && r.top > below;
  pop.style.left = `${r.left}px`;
  pop.style.width = `${r.width}px`;
  pop.style.maxHeight = `${Math.min(320, up ? r.top - 8 : below)}px`;
  pop.style[up ? 'bottom' : 'top'] = `${up ? innerHeight - r.top + 3 : r.bottom + 3}px`;
  items.find((el) => el.classList.contains('current'))?.scrollIntoView({ block: 'nearest' });
}

const isBox = (el) => el instanceof HTMLInputElement && el.hasAttribute('data-pages');

document.addEventListener('click', (e) => {
  if (isBox(e.target)) open(e.target, ''); // a click always shows every page, whatever is in the box
});
document.addEventListener('input', (e) => {
  if (isBox(e.target)) open(e.target, e.target.value);
});
document.addEventListener('focusout', (e) => {
  if (e.target === box) close();
});
document.addEventListener(
  'keydown',
  (e) => {
    if (!isBox(e.target)) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!pop) open(e.target, '');
      if (items.length) mark((at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + items.length) % items.length);
    } else if (pop && e.key === 'Enter' && at >= 0) {
      e.preventDefault();
      e.stopPropagation();
      choose(items[at].lastChild.textContent);
    } else if (pop && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') close();
  },
  true,
);
document.addEventListener(
  'scroll',
  (e) => {
    if (pop && !pop.contains(e.target)) close();
  },
  true,
);
window.addEventListener('resize', close);
