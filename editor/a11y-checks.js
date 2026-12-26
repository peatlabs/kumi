// Quick accessibility checks that run on the layout tree itself (no rendering): returns Map(nodeId → [message, …]).
// The full scan (axe-core) catches much more, but these show up right away while you build.
const VAGUE = /^(click here|here|read more|more|learn more|link|this|go)$/i;

export function checkTree(layout, kind = 'page') {
  const out = new Map();
  const add = (n, msg) => {
    if (!out.has(n.id)) out.set(n.id, []);
    out.get(n.id).push(msg);
  };
  let prev = 0,
    h1 = 0,
    first = null;
  let parentAdd = () => {};
  const walk = (list, parent) => {
    for (const n of list || []) {
      const p = n.props || {};
      if (p.hidden) continue;
      parentAdd = (m) => parent && add(parent, m);
      if (n.type === 'image' && p.src && !p.decorative && !String(p.alt || '').trim())
        add(n, 'Image has no alt text. Describe it, or check "Decorative image".');
      if (n.type === 'image' && p.alt && /\.(jpe?g|png|gif|webp|svg)$/i.test(p.alt.trim()))
        add(n, 'Alt text looks like a file name. Describe what the image shows.');
      if (n.type === 'icon' && p.link && !String(p.label || '').trim()) add(n, 'A linked icon needs an accessible label.');
      if (n.type === 'grid') {
        const bad = (n.children || []).filter((c) => c.props?.image && !c.props.decorative && !String(c.props.alt || '').trim()).length;
        if (bad) add(n, `${bad} grid item image${bad > 1 ? 's have' : ' has'} no alt text.`);
      }
      if (n.type === 'button_item') {
        // items aren't rows in the tree: the note goes on the Button element
        const add = (_, m) => parentAdd(m);
        const txt = String(p.content || '')
          .replace(/<[^>]*>/g, '')
          .trim();
        if (!txt) add(n, 'Button has no text.');
        else if (VAGUE.test(txt)) add(n, `"${txt}" doesn't say where the link goes.`);
        if (!p.link || p.link === '#') add(n, 'Button has no link yet.');
      }
      if (n.type === 'headline' && kind === 'page') {
        const lv = /^h([1-6])$/.test(p.title_element || 'h2') ? +(p.title_element || 'h2')[1] : 0;
        if (
          !String(p.title || '')
            .replace(/<[^>]*>/g, '')
            .trim()
        )
          add(n, 'Heading is empty.');
        if (!first) first = n;
        if (lv) {
          if (lv === 1 && ++h1 > 1) add(n, 'A page should have only one H1.');
          if (prev && lv > prev + 1) add(n, `Heading level jumps from H${prev} to H${lv}. Don't skip levels.`);
          prev = lv;
        }
      }
      walk(n.children, n);
    }
  };
  walk(layout);
  if (kind === 'page' && first && !h1) add(first, 'This page has no H1. Make its main heading an H1 (HTML element, in Settings).');
  return out;
}
