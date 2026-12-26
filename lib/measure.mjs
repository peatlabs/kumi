// Loads one page in a hidden window the way a mid-range phone on a slow connection would, and reports what the browser measured.
// Desktop app only (it needs Electron's browser). Everything stays on this computer: the page comes from Kumi's own local server.
import { createRequire } from 'node:module';

// Roughly "Slow 4G on a phone": 150 ms round trip, 1.6 Mbit/s down, a processor four times slower than this computer.
const NETWORK = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };
const CPU_SLOWDOWN = 4;

// Runs in the page before anything else: records paint, layout shifts, the largest element and busy time.
const OBSERVER = `(() => {
  const km = (window.__km = { fcp: 0, lcp: 0, cls: 0, tbt: 0, lcpEl: '' });
  const po = (type, fn) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch (e) {} };
  po('paint', (e) => { if (e.name === 'first-contentful-paint') km.fcp = e.startTime; });
  po('largest-contentful-paint', (e) => {
    km.lcp = e.startTime;
    const el = e.element;
    km.lcpEl = el ? (el.tagName.toLowerCase() + (el.currentSrc ? ' ' + el.currentSrc.split('/').pop() : '')) : '';
  });
  po('layout-shift', (e) => { if (!e.hadRecentInput) km.cls += e.value; });
  po('longtask', (e) => { if (e.startTime + e.duration > km.fcp && km.fcp) km.tbt += Math.max(0, e.duration - 50); });
})();`;

// One run of one page. A hard time limit wraps the whole thing (see measurePage), so a stuck window can never stall the audit.
async function run(url, hold) {
  const electron = createRequire(import.meta.url)('electron');
  if (!electron || !electron.BrowserWindow) throw new Error('Speed measurements need the Kumi desktop app.');
  const { BrowserWindow } = electron;
  const win = new BrowserWindow({
    show: false,
    width: 412,
    height: 823,
    webPreferences: {
      sandbox: true,
      backgroundThrottling: false,
      partition: `kumi-audit-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    },
  });
  hold(win);
  win.webContents.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); // the measured page is site content
  const dbg = win.webContents.debugger;
  const reqs = new Map();
  try {
    await win.loadURL('about:blank'); // the debugger only answers once the window has a page
    dbg.attach('1.3');
    dbg.on('message', (_e, method, p) => {
      if (method === 'Network.requestWillBeSent')
        reqs.set(p.requestId, { url: p.request.url, type: p.type || 'Other', bytes: 0, status: 0 });
      else if (method === 'Network.responseReceived') {
        const r = reqs.get(p.requestId);
        if (r) {
          r.type = p.type || r.type;
          r.status = p.response.status;
        }
      } else if (method === 'Network.loadingFinished') {
        const r = reqs.get(p.requestId);
        if (r) r.bytes = p.encodedDataLength || 0;
      }
    });
    const send = (m, a) => dbg.sendCommand(m, a);
    await send('Network.enable');
    await send('Page.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Network.emulateNetworkConditions', NETWORK);
    await send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
    await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 823, deviceScaleFactor: 2, mobile: true });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVER });
    await win.loadURL(url);
    await new Promise((r) => setTimeout(r, 2500)); // let late pictures, fonts and layout shifts arrive
    const km = await win.webContents.executeJavaScript(
      `({ ...window.__km, dom: document.getElementsByTagName('*').length, title: document.title })`,
    );
    const requests = [...reqs.values()].filter((r) => r.status || r.bytes);
    return {
      fcp: km.fcp,
      lcp: km.lcp,
      cls: km.cls,
      tbt: km.tbt,
      lcpElement: km.lcpEl ? `The largest item is ${km.lcpEl}` : '',
      dom: km.dom,
      bytes: requests.reduce((n, r) => n + r.bytes, 0),
      requests,
    };
  } finally {
    try {
      dbg.detach();
    } catch {
      /* already gone */
    }
    win.destroy();
  }
}

export function measurePage(url, { timeout = 45000 } = {}) {
  return new Promise((resolve, reject) => {
    let win = null;
    const t = setTimeout(() => {
      try {
        win?.destroy();
      } catch {
        /* already gone */
      }
      reject(new Error('The page took too long to load.'));
    }, timeout);
    run(url, (w) => (win = w))
      .then(resolve, reject)
      .finally(() => clearTimeout(t));
  });
}
