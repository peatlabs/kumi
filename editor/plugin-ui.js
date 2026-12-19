// Where plugins add to the editor. A plugin with an editor.js gets it loaded when the editor starts:
//   export default (kumi) => { kumi.settingsSection({...}); kumi.pageFields({...}); }
// Plugins are listed in the library status (/api/library); only ones that loaded and have an editor.js are imported.
export const EXT = { sections: [], pageFields: [], pageTools: [], docFields: [], bars: [] };

export async function loadPluginUi(plugins, kit) {
  EXT.sections.length = EXT.pageFields.length = EXT.pageTools.length = EXT.docFields.length = EXT.bars.length = 0;
  const problems = [];
  for (const p of plugins) {
    if (!p.ui || !p.enabled) continue;
    try {
      const mod = await import(`/plugin-assets/${p.id}/editor.js?v=${encodeURIComponent(p.version || '0')}`);
      if (typeof mod.default !== 'function') continue;
      mod.default({
        id: p.id,
        ...kit,
        // A section in Site settings. render(ctx) returns HTML; bind(body, ctx) wires it up after it is drawn.
        // Plain inputs with data-s="key" (text, select) and data-sc="key" (switch) save to the site's settings with no code.
        settingsSection: (def) => EXT.sections.push({ plugin: p.id, icon: 'globe', ...def }),
        // HTML added to the Page tab of the page settings. Inputs with data-page="key" save to the page.
        pageFields: (def) => EXT.pageFields.push({ plugin: p.id, ...def }),
        // HTML added to the panel of the header, footer or a global block: render({ S, h, kind, lang, doc })
        docFields: (def) => EXT.docFields.push({ plugin: p.id, ...def }),
        // A strip above the preview: render({ S, h, kind, lang, doc }) returns HTML (or '' for nothing); bind(barElement) wires it once
        pageBar: (def) => EXT.bars.push({ plugin: p.id, ...def }),
        // Wire up buttons in those fields after the panel is drawn: bind(panelElement)
        pageTools: (def) => EXT.pageTools.push({ plugin: p.id, ...def }),
      });
    } catch (e) {
      problems.push(`${p.name || p.id}: ${e.message}`);
    }
  }
  return problems;
}
