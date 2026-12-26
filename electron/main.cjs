// Kumi desktop app: runs the editor server inside Electron and shows it in a window.
const { app, BrowserWindow, dialog, shell, Menu, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { addContextMenu } = require('./context-menu.cjs');

// Keep the list of sites in the app's own data folder (~/Library/Application Support/Kumi).
process.env.KUMI_HOME = process.env.KUMI_HOME || app.getPath('userData');
app.setName('Kumi');
// Proves to the server that a request for the editor page comes from this app's window.
process.env.KUMI_APP_KEY = require('node:crypto').randomBytes(24).toString('hex');

let win = null,
  port = 0;

// One Kumi at a time: two would write the same files over each other. Opening it again brings the first one forward.
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

async function startEditor() {
  const root = path.join(__dirname, '..');
  const sites = await import(pathToFileURL(path.join(root, 'lib/sites.mjs')).href);
  const server = await import(pathToFileURL(path.join(root, 'server.mjs')).href);
  sites.initActive(null); // reopen the site you used last
  globalThis.__kumiPickFolder = async (prompt) => {
    // native folder chooser for the Sites screen
    const r = await dialog.showOpenDialog(win, { title: prompt, properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  };
  globalThis.__kumiReveal = (file) => shell.showItemInFolder(file);
  globalThis.__kumiPickFile = async (prompt) => {
    // native file chooser for opening a shared site
    const r = await dialog.showOpenDialog(win, {
      title: prompt,
      properties: ['openFile'],
      filters: [{ name: 'Kumi site or template pack', extensions: ['kumisite', 'kumipack', 'zip'] }],
    });
    return r.canceled ? null : r.filePaths[0];
  };
  port = await server.startServer(0);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1000,
    minHeight: 640,
    title: 'Kumi',
    backgroundColor: '#20242b',
    webPreferences: { contextIsolation: true, sandbox: true, webviewTag: false },
  });
  const editorId = win.webContents.id;
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['http://127.0.0.1/*'] }, (details, cb) => {
    const own = details.webContentsId === editorId && details.url.startsWith(`http://127.0.0.1:${port}/`);
    cb({ requestHeaders: own ? { ...details.requestHeaders, 'X-Kumi-App': process.env.KUMI_APP_KEY } : details.requestHeaders });
  });
  win.loadURL(`http://127.0.0.1:${port}/`);
  addContextMenu(win, Menu);
  // Links that leave the editor (and the "Live" view) open in your normal browser.
  const openOutside = (url) => {
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
  };
  win.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}/`)) {
      e.preventDefault();
      openOutside(url);
    }
  });
  // The editor warns about unsaved changes when the window closes or reloads. Ask in a normal dialog, with a way out.
  win.webContents.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Keep editing', 'Discard changes'],
      defaultId: 0,
      cancelId: 0,
      message: 'You have unsaved changes.',
      detail: 'Quit or reload anyway and lose them?',
    });
    if (choice === 1) e.preventDefault(); // preventDefault here lets the window close
  });
  win.on('closed', () => {
    win = null;
  });
}

// Menu items that open panels inside the editor page (Preferences, About, Claude)
const ask = (fn) => {
  if (win && !win.isDestroyed()) win.webContents.executeJavaScript(`window.${fn} && window.${fn}()`).catch(() => {});
};

app.whenReady().then(async () => {
  // Nothing in the editor or in a previewed site needs camera, location, notifications and the like: say no to all of it.
  // Nothing is granted except writing text to the clipboard, which the Copy buttons need.
  const allowed = (perm) => perm === 'clipboard-sanitized-write';
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed(perm));
  await startEditor();
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      process.platform === 'darwin'
        ? {
            label: app.name,
            submenu: [
              { label: 'About Kumi', click: () => ask('kumiAbout') },
              { type: 'separator' },
              { label: 'Preferences…', accelerator: 'CmdOrCtrl+,', click: () => ask('kumiPrefs') },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          }
        : {
            label: 'File',
            submenu: [
              { label: 'Preferences…', accelerator: 'CmdOrCtrl+,', click: () => ask('kumiPrefs') },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          { role: 'reload' },
          { role: 'toggleDevTools' },
          { type: 'separator' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { role: 'togglefullscreen' },
        ],
      },
      { role: 'windowMenu' },
      {
        role: 'help',
        submenu: [
          { label: 'Using Kumi with Claude…', click: () => ask('kumiClaude') },
          ...(process.platform === 'darwin' ? [] : [{ label: 'About Kumi', click: () => ask('kumiAbout') }]),
        ],
      },
    ]),
  );
  // Downloads (the Claude extension file) go to Downloads and are shown in the file manager.
  session.defaultSession.on('will-download', (e, item, contents) => {
    if (contents !== win?.webContents) return e.preventDefault(); // only the editor may save files
    const dest = path.join(app.getPath('downloads'), item.getFilename());
    item.setSavePath(dest);
    item.once('done', (_ev, state) => {
      if (state === 'completed') shell.showItemInFolder(dest);
    });
  });
  createWindow();
  app.on('activate', () => {
    if (!win) createWindow();
  });
});
app.on('window-all-closed', () => app.quit());
