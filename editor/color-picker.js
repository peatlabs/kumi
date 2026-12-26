// Kumi's color picker: the popover behind every color swatch in the Style panel.
// Main colors on top (click one to link to it), a color area, hue, an opacity slider, a hex/keyword field,
// an eyedropper and "Reset to default". Opaque colors are written as #rrggbb, see-through ones as rgba().

const PAD = 8;
let pop = null;
let closer = null;

const hex2 = (n) =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Any CSS color → { r, g, b, a } (the browser does the parsing, so names, hsl() and 3-digit hex all work)
export function parseCssColor(css) {
  const raw = String(css ?? '').trim();
  if (!raw || /^transparent$/i.test(raw)) return { r: 0, g: 0, b: 0, a: 0 };
  const c = document.createElement('canvas').getContext('2d');
  c.fillStyle = '#000';
  c.fillStyle = raw;
  const v = c.fillStyle;
  if (v[0] === '#') return { r: parseInt(v.slice(1, 3), 16), g: parseInt(v.slice(3, 5), 16), b: parseInt(v.slice(5, 7), 16), a: 1 };
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (!m) return { r: 0, g: 0, b: 0, a: 1 };
  const [r, g, b, a = 1] = m[1].split(',').map((x) => parseFloat(x));
  return { r, g, b, a };
}

const toHsv = ({ r, g, b }) => {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b),
    d = mx - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: mx ? d / mx : 0, v: mx };
};

const toRgb = (h, s, v) => {
  const c = v * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
};

// What gets saved
export function colorString({ r, g, b }, a) {
  if (a >= 1) return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
  if (a <= 0 && !r && !g && !b) return 'transparent';
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.round(a * 100) / 100})`;
}

// What the hex box shows: #rrggbb, or #rrggbbaa when see-through
const hexText = ({ r, g, b }, a) => `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`;

export function closeColorPicker() {
  if (!pop) return;
  pop.remove();
  pop = null;
  closer?.();
  closer = null;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// anchor: the swatch element. css: the color it shows now. mains: [{ name, varName, css }]. linked: varName it follows, or ''.
// onChange(value, linkedVar) is called as you drag. onReset() puts the setting back to its default.
export function openColorPicker({ anchor, css, mains = [], linked = '', resetLabel = 'Reset to default', onChange, onReset }) {
  closeColorPicker();
  const c0 = parseCssColor(css);
  const st = { ...toHsv(c0), a: c0.a, linked };
  pop = document.createElement('div');
  pop.className = 'cpick';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Choose a color');
  pop.innerHTML = `<div class="cp-head"><span>Color</span><button type="button" class="cp-x" aria-label="Close color picker"><svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg></button></div>${
    mains.length
      ? `<div class="cp-main"><span class="cp-t">Site colors</span>${mains
          .map(
            (m) =>
              `<button type="button" class="cp-chip" data-main="${esc(m.varName)}" title="${esc(m.name)}" aria-label="${esc(m.name)}"><i style="background:${esc(m.css)}"></i></button>`,
          )
          .join('')}</div>`
      : ''
  }
    <div class="cp-area" tabindex="0" role="slider" aria-label="Shade"><div class="cp-sat"></div><div class="cp-val"></div><div class="cp-knob"></div></div>
    <div class="cp-bar cp-hue" tabindex="0" role="slider" aria-label="Hue" aria-valuemin="0" aria-valuemax="360"><div class="cp-knob"></div></div>
    <div class="cp-bar cp-alpha" tabindex="0" role="slider" aria-label="Opacity" aria-valuemin="0" aria-valuemax="100"><i></i><div class="cp-knob"></div></div>
    <div class="cp-pct"></div>
    <div class="cp-fields"><span class="cp-prev"><i></i></span><input class="cp-hex" aria-label="Hex or color keyword" spellcheck="false" autocomplete="off"><button type="button" class="cp-eye" title="Pick a color from the screen" aria-label="Pick a color from the screen"${window.EyeDropper ? '' : ' hidden'}><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 2.5l3 3-2 2-3-3zM8.5 4.5l-5.5 5.5-.5 3.5 3.5-.5 5.5-5.5"/></svg></button></div>
    <button type="button" class="cp-reset">${esc(resetLabel)}</button>`;
  document.body.appendChild(pop);

  const q = (s) => pop.querySelector(s);
  const area = q('.cp-area'),
    hue = q('.cp-hue'),
    alpha = q('.cp-alpha'),
    hexIn = q('.cp-hex');

  const paint = (keepHex) => {
    const rgb = toRgb(st.h, st.s, st.v);
    area.style.background = `hsl(${st.h},100%,50%)`;
    q('.cp-area .cp-knob').style.cssText = `left:${st.s * 100}%;top:${(1 - st.v) * 100}%`;
    q('.cp-hue .cp-knob').style.left = `${(st.h / 360) * 100}%`;
    q('.cp-alpha .cp-knob').style.left = `${st.a * 100}%`;
    q('.cp-alpha i').style.background = `linear-gradient(to right,rgba(${rgb.r},${rgb.g},${rgb.b},0),rgb(${rgb.r},${rgb.g},${rgb.b}))`;
    {
      const col = `rgba(${rgb.r},${rgb.g},${rgb.b},${st.a})`,
        pv = q('.cp-prev');
      pv.classList.toggle('tr', st.a < 1);
      pv.style.setProperty('--cp-col', col);
      q('.cp-prev i').style.background = st.a < 1 ? '' : col;
    }
    q('.cp-pct').textContent = `Opacity ${Math.round(st.a * 100)}%`;
    hue.setAttribute('aria-valuenow', Math.round(st.h));
    alpha.setAttribute('aria-valuenow', Math.round(st.a * 100));
    if (!keepHex) hexIn.value = hexText(rgb, st.a);
    pop.querySelectorAll('[data-main]').forEach((b) => b.classList.toggle('on', !!st.linked && b.dataset.main === st.linked));
    return rgb;
  };
  const emit = () => {
    const rgb = paint();
    st.linked = '';
    pop.querySelectorAll('[data-main]').forEach((b) => b.classList.remove('on'));
    onChange?.(colorString(rgb, st.a), '');
  };
  const set = (c) => Object.assign(st, toHsv(c), { a: c.a });

  const drag = (el, fn) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.focus();
      fn(e);
      const move = (ev) => fn(ev);
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
    });
  };
  drag(area, (e) => {
    const r = area.getBoundingClientRect();
    st.s = clamp01((e.clientX - r.left) / r.width);
    st.v = 1 - clamp01((e.clientY - r.top) / r.height);
    emit();
  });
  drag(hue, (e) => {
    const r = hue.getBoundingClientRect();
    st.h = clamp01((e.clientX - r.left) / r.width) * 360;
    emit();
  });
  drag(alpha, (e) => {
    const r = alpha.getBoundingClientRect();
    st.a = Math.round(clamp01((e.clientX - r.left) / r.width) * 100) / 100;
    emit();
  });
  // keyboard: arrows move in small steps (shift = bigger steps)
  area.addEventListener('keydown', (e) => {
    const d = e.shiftKey ? 0.1 : 0.02;
    const k = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
    if (!k) return;
    e.preventDefault();
    st.s = clamp01(st.s + k[0]);
    st.v = clamp01(st.v + k[1]);
    emit();
  });
  const slide = (el, key, step, max, wrap) =>
    el.addEventListener('keydown', (e) => {
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      st[key] = Math.max(0, Math.min(max, st[key] + dir * step * (e.shiftKey ? 5 : 1)));
      if (wrap) st[key] = Math.round(st[key] * 100) / 100;
      emit();
    });
  slide(hue, 'h', 3, 360);
  slide(alpha, 'a', 0.02, 1, true);

  hexIn.addEventListener('change', () => {
    set(parseCssColor(hexIn.value));
    emit();
    hexIn.value = hexText(toRgb(st.h, st.s, st.v), st.a);
  });
  hexIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') hexIn.dispatchEvent(new Event('change'));
  });
  pop.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-main]');
    if (m) {
      const main = mains.find((x) => x.varName === m.dataset.main);
      if (!main) return;
      set(parseCssColor(main.css));
      st.linked = main.varName;
      paint();
      onChange?.(main.varName, main.varName);
      return;
    }
    if (e.target.closest('.cp-x')) {
      closeColorPicker();
      return;
    }
    if (e.target.closest('.cp-reset')) {
      closeColorPicker();
      onReset?.();
      return;
    }
    if (e.target.closest('.cp-eye') && window.EyeDropper) {
      try {
        const r = await new window.EyeDropper().open();
        set(parseCssColor(r.sRGBHex));
        emit();
      } catch {
        /* canceled */
      }
    }
  });

  paint();
  // place it under the swatch, kept inside the window (flips above when there is no room below)
  const ar = anchor.getBoundingClientRect(),
    w = pop.offsetWidth,
    h = pop.offsetHeight;
  const left = Math.max(PAD, Math.min(ar.right - w, window.innerWidth - w - PAD));
  const top = ar.bottom + 8 + h > window.innerHeight - PAD ? Math.max(PAD, ar.top - h - 8) : ar.bottom + 8;
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  pop.setAttribute('data-for', anchor.dataset.pick || '');

  const out = (e) => {
    if (!pop?.contains(e.target) && !anchor.contains(e.target)) closeColorPicker();
  };
  const esck = (e) => {
    if (e.key === 'Escape') {
      closeColorPicker();
      anchor.focus();
    }
  };
  const scr = () => closeColorPicker();
  document.addEventListener('mousedown', out, true);
  document.addEventListener('keydown', esck, true);
  window.addEventListener('resize', scr);
  anchor.closest('#tree')?.addEventListener('scroll', scr, { passive: true });
  const tree = anchor.closest('#tree');
  closer = () => {
    document.removeEventListener('mousedown', out, true);
    document.removeEventListener('keydown', esck, true);
    window.removeEventListener('resize', scr);
    tree?.removeEventListener('scroll', scr);
  };
}
