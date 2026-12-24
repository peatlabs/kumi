// Right-click menu for text: spelling suggestions, then Cut, Copy, Paste. Electron shows no menu of its own.

// The menu entries for one right-click. `params` is what Electron reports about the spot that was clicked.
function menuItems(params, { replace, addWord }) {
  const items = [];
  const word = params.isEditable ? params.misspelledWord : '';
  if (word) {
    const guesses = (params.dictionarySuggestions || []).slice(0, 6);
    if (guesses.length) items.push(...guesses.map((g) => ({ label: g, click: () => replace(g) })));
    else items.push({ label: 'No spelling suggestions', enabled: false });
    items.push({ type: 'separator' }, { label: `Add “${word}” to dictionary`, click: () => addWord(word) }, { type: 'separator' });
  }
  const can = params.editFlags || {};
  if (params.isEditable)
    items.push(
      { role: 'cut', enabled: !!can.canCut },
      { role: 'copy', enabled: !!can.canCopy },
      { role: 'paste', enabled: !!can.canPaste },
      { type: 'separator' },
      { role: 'selectAll' },
    );
  else if (String(params.selectionText || '').trim()) items.push({ role: 'copy' });
  return items;
}

// Show that menu in a window, for the editor and the preview inside it
function addContextMenu(win, Menu) {
  const wc = win.webContents;
  wc.on('context-menu', (_e, params) => {
    const items = menuItems(params, {
      replace: (w) => wc.replaceMisspelling(w),
      addWord: (w) => wc.session.addWordToSpellCheckerDictionary(w),
    });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win, frame: params.frame || undefined });
  });
}

module.exports = { addContextMenu, menuItems };
