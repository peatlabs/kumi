// Crop dialog. Returns "x,y,w,h,nw,nh" (pixels of the original, plus its size), '' to clear the crop, or null if cancelled.
// The original file is never changed: the build makes the cropped picture.
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const ASPECTS = [
  ['Free', 0],
  ['1:1', 1],
  ['4:3', 4 / 3],
  ['3:2', 3 / 2],
  ['16:9', 16 / 9],
  ['3:4', 3 / 4],
  ['2:3', 2 / 3],
];

export function cropImage(src, current = '', elementRatio = 0) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'ask-wrap';
    const opts = [...ASPECTS, ...(elementRatio ? [['Element shape', elementRatio]] : [])];
    wrap.innerHTML = `<div class="ask crop" role="dialog" aria-modal="true" aria-label="Crop image"><b>Crop image</b>
      <div class="crop-bar"><span>Shape</span>${opts.map(([l, r], i) => `<button type="button" class="btn small${i ? '' : ' primary'}" data-r="${r}">${esc(l)}</button>`).join('')}</div>
      <div class="crop-stage"><img src="/${esc(String(src).replace(/^\//, ''))}" alt="" draggable="false"><div class="crop-sel" hidden><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div>
      <div class="hint crop-info">Drag on the picture to choose the part to keep. Your original file isn't changed.</div>
      <div class="ask-row"><button type="button" class="btn" data-a="clear">Remove crop</button><span class="grow"></span><button type="button" class="btn" data-a="cancel">Cancel</button><button type="button" class="btn primary" data-a="ok">Crop</button></div></div>`;
    document.body.appendChild(wrap);
    const stage = wrap.querySelector('.crop-stage'),
      img = stage.querySelector('img'),
      selEl = stage.querySelector('.crop-sel'),
      info = wrap.querySelector('.crop-info');
    let ratio = 0,
      box = null,
      mode = null,
      start = null; // box in displayed pixels
    const done = (v) => {
      wrap.remove();
      resolve(v);
    };
    const upd = () => {
      if (!box) {
        selEl.hidden = true;
        return;
      }
      selEl.hidden = false;
      Object.assign(selEl.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
      const k = img.naturalWidth / img.clientWidth;
      info.textContent = `${Math.round(box.w * k)} × ${Math.round(box.h * k)} px kept of ${img.naturalWidth} × ${img.naturalHeight}`;
    };
    const fit = (b) => {
      // keep inside the picture and honour the shape
      const W = img.clientWidth,
        H = img.clientHeight;
      b.w = Math.max(20, Math.min(b.w, W));
      b.h = Math.max(20, Math.min(b.h, H));
      if (ratio) {
        if (b.w / b.h > ratio) b.w = b.h * ratio;
        else b.h = b.w / ratio;
      }
      b.x = Math.max(0, Math.min(b.x, W - b.w));
      b.y = Math.max(0, Math.min(b.y, H - b.h));
      return b;
    };
    const pt = (e) => {
      const r = img.getBoundingClientRect();
      return { x: Math.max(0, Math.min(e.clientX - r.left, r.width)), y: Math.max(0, Math.min(e.clientY - r.top, r.height)) };
    };
    img.onload = () => {
      const c = String(current).split(',').map(Number);
      if (c.length === 6 && c.every(Number.isFinite)) {
        const k = img.clientWidth / c[4];
        box = { x: c[0] * k, y: c[1] * k, w: c[2] * k, h: c[3] * k };
      }
      upd();
    };
    stage.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      const p = pt(e),
        h = e.target.dataset?.h;
      if (h && box) {
        mode = h;
        start = { p, b: { ...box } };
      } else if (box && p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h) {
        mode = 'move';
        start = { p, b: { ...box } };
      } else {
        mode = 'new';
        start = { p };
        box = { x: p.x, y: p.y, w: 20, h: 20 };
      }
    });
    stage.addEventListener('pointermove', (e) => {
      if (!mode) return;
      const p = pt(e),
        dx = p.x - start.p.x,
        dy = p.y - start.p.y,
        b0 = start.b;
      if (mode === 'move') box = fit({ x: b0.x + dx, y: b0.y + dy, w: b0.w, h: b0.h });
      else if (mode === 'new') {
        const w = Math.abs(dx),
          h2 = ratio ? w / ratio : Math.abs(dy);
        box = fit({ x: dx < 0 ? start.p.x - w : start.p.x, y: dy < 0 ? start.p.y - h2 : start.p.y, w, h: h2 });
      } else {
        const west = mode.includes('w'),
          north = mode.includes('n');
        let w = Math.max(20, west ? b0.w - dx : b0.w + dx),
          h2 = Math.max(20, north ? b0.h - dy : b0.h + dy);
        if (ratio) h2 = w / ratio;
        box = fit({ x: west ? b0.x + b0.w - w : b0.x, y: north ? b0.y + b0.h - h2 : b0.y, w, h: h2 });
      }
      upd();
    });
    stage.addEventListener('pointerup', () => {
      mode = null;
    });
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap || e.target.closest('[data-a=cancel]')) return done(null);
      if (e.target.closest('[data-a=clear]')) return done('');
      if (e.target.closest('[data-a=ok]')) {
        if (!box) return done('');
        const k = img.naturalWidth / img.clientWidth,
          n = (v) => Math.round(v * k);
        return done(
          [
            n(box.x),
            n(box.y),
            Math.min(n(box.w), img.naturalWidth),
            Math.min(n(box.h), img.naturalHeight),
            img.naturalWidth,
            img.naturalHeight,
          ].join(','),
        );
      }
      const r = e.target.closest('[data-r]');
      if (r) {
        ratio = Number(r.dataset.r);
        wrap.querySelectorAll('[data-r]').forEach((b) => b.classList.toggle('primary', b === r));
        if (ratio) {
          const W = img.clientWidth,
            H = img.clientHeight;
          let w = Math.min(W, H * ratio);
          box = fit({ x: (W - w) / 2, y: (H - w / ratio) / 2, w, h: w / ratio });
          upd();
        }
      }
    });
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done(null);
      }
    });
  });
}
