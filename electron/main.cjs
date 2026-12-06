// Kumi desktop app: runs the editor server inside Electron and shows it in a window.
const { app, BrowserWindow, dialog, shell, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// Keep the list of sites in the app's own data folder (~/Library/Application Support/Kumi).
process.env.KUMI_HOME = process.env.KUMI_HOME || app.getPath('userData');
app.setName('Kumi');

let win = null, port = 0;

async function startEditor() {
  const root = path.join(__dirname, '..');
  const sites = await import(pathToFileURL(path.join(root, 'lib/sites.mjs')).href);
  const server = await import(pathToFileURL(path.join(root, 'server.mjs')).href);
  sites.initActive(null);                                  // reopen the site you used last
  globalThis.__kumiPickFolder = async (prompt) => {         // native folder chooser for the Sites screen
    const r = await dialog.showOpenDialog(win, { title: prompt, properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  };
  port = await server.startServer(0);
}

function createWindow() {
  win = new BrowserWindow({ width: 1500, height: 940, minWidth: 1000, minHeight: 640, title: 'Kumi', backgroundColor: '#20242b', webPreferences: { contextIsolation: true } });
  win.loadURL(`http://127.0.0.1:${port}/`);
  // Links that leave the editor (and the "Live" view) open in your normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`http://127.0.0.1:${port}/`)) { e.preventDefault(); shell.openExternal(url); } });
  win.on('closed', () => { win = null; });
}

app.whenReady().then(async () => {
  await startEditor();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});
app.on('window-all-closed', () => app.quit());
