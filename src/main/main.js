'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { Worker } = require('worker_threads');
const { execFileSync } = require('child_process');

const APP_NAME = 'ORTS Timetable Studio';
app.setName(APP_NAME);
const dataDir = path.join(process.env.LOCALAPPDATA || app.getPath('userData'), APP_NAME);
fs.mkdirSync(dataDir, { recursive: true });
const settingsFile = path.join(dataDir, 'settings.json');
const logFile = path.join(dataDir, 'error.log');

function log(what, err) {
  try { fs.appendFileSync(logFile, new Date().toISOString() + '  ' + what + '  ' + (err && err.stack ? err.stack : err) + '\r\n'); } catch (e) { /* ignore */ }
}
process.on('uncaughtException', (e) => log('main', e));

function readSettings() { try { return JSON.parse(fs.readFileSync(settingsFile, 'utf8')); } catch (e) { return {}; } }
function writeSettings(s) { fs.writeFileSync(settingsFile, JSON.stringify(s, null, 2)); }

function arg(name) {
  const p = '--' + name + '=';
  const a = process.argv.find((x) => x.startsWith(p));
  return a ? a.slice(p.length) : null;
}

// Content folders: settings, Open Rails registry folders, C:\OR
function detectRoots() {
  const roots = [];
  const add = (p) => {
    if (!p) return;
    try {
      if (!fs.existsSync(p)) return;
      const has = fs.readdirSync(p).some((e) => /^(routes|trains)$/i.test(e));
      if (has && !roots.some((r) => r.toLowerCase() === p.toLowerCase())) roots.push(p);
    } catch (e) { /* unreadable */ }
  };
  const cli = arg('root'); if (cli) add(cli);
  const s = readSettings();
  (s.roots || []).forEach(add);
  for (const key of ['HKCU\\Software\\OpenRails\\ORTS\\Folders', 'HKCU\\Software\\OpenRails\\ORTS INDIA\\Folders']) {
    try {
      const out = execFileSync('reg', ['query', key], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      for (const line of out.split(/\r?\n/)) {
        const m = /^\s+(.+?)\s+REG_SZ\s+(.+)$/.exec(line);
        if (m) add(m[2].trim());
      }
    } catch (e) { /* key missing */ }
  }
  // INI-style settings next to Open Rails installs
  add('C:\\OR');
  return roots;
}

let worker = null;
let seq = 0;
const pending = new Map();
function startWorker() {
  worker = new Worker(path.join(__dirname, 'worker.js'));
  worker.on('message', (m) => {
    const p = pending.get(m.id);
    if (!p) return;
    if (m.progress) { if (p.sender && !p.sender.isDestroyed()) p.sender.send('progress', { id: p.tag, ...m.progress }); return; }
    pending.delete(m.id);
    if (m.ok) p.resolve(m.result); else { log('engine ' + p.op, m.stack || m.error); p.reject(new Error(m.error)); }
  });
  worker.on('error', (e) => { log('worker', e); for (const p of pending.values()) p.reject(e); pending.clear(); startWorker(); });
}
function call(op, args, sender, tag) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, sender, tag, op });
    worker.postMessage({ id, op, args });
  });
}

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 920, minWidth: 1100, minHeight: 700,
    backgroundColor: '#030712',
    title: APP_NAME,
    icon: path.join(__dirname, '..', 'renderer', 'assets', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#9be7c4', height: 42 },
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => { if (!arg('shots')) win.show(); });
  win.webContents.on('render-process-gone', (e, d) => log('renderer gone', JSON.stringify(d)));
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) log('renderer console', e.message); });
  if (arg('shots')) runShots(arg('shots'));
}

ipcMain.handle('roots', () => detectRoots());
ipcMain.handle('setRoots', (e, roots) => { const s = readSettings(); s.roots = roots; writeSettings(s); return detectRoots(); });
ipcMain.handle('pickFolder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose the Open Rails content folder (it contains ROUTES and TRAINS)', properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('engine', (e, op, args, tag) => call(op, args, e.sender, tag));
ipcMain.handle('reveal', (e, p) => { shell.showItemInFolder(p); });
ipcMain.handle('openExternal', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle('logError', (e, what, msg) => log('renderer ' + what, msg));
ipcMain.handle('appInfo', () => ({ version: app.getVersion(), dataDir, logFile, test: !!arg('shots') }));
// Opened by ORTS INDIA (Tools → Timetable Editor) or by double-clicking a timetable:
//   "ORTS Timetable Studio.exe" [file.timetable-or] [--route-dir=<route folder>]
ipcMain.handle('startup', () => {
  const file = process.argv.slice(1).find((a) => /\.timetable[-_]or$/i.test(a) && fs.existsSync(a));
  return { file: file ? path.resolve(file) : null, routeDir: arg('route-dir') };
});
ipcMain.handle('pickOrts', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose the ORTS INDIA (or Open Rails) program folder, the one with RunActivity.exe', properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

// Export: kind = pdf | png | xlsx. html is a full printable page (pdf/png); sheets for xlsx.
// In test mode (--shots) the file goes to the shots folder without a dialog.
ipcMain.handle('export', async (e, { kind, name, html, sheets }) => {
  const ext = { pdf: 'pdf', png: 'png', xlsx: 'xlsx' }[kind];
  if (!ext) throw new Error('Unknown export ' + kind);
  let file;
  const safe = String(name || 'timetable').replace(/[\\/:*?"<>|]/g, '_');
  if (arg('shots')) file = path.join(arg('shots'), 'export-' + safe + '.' + ext);
  else {
    const s = readSettings();
    const r = await dialog.showSaveDialog(win, {
      title: 'Export timetable', defaultPath: path.join(s.exportDir || app.getPath('documents'), safe + '.' + ext),
      filters: [{ name: { pdf: 'PDF', png: 'PNG picture', xlsx: 'Excel workbook' }[kind], extensions: [ext] }],
    });
    if (r.canceled || !r.filePath) return null;
    file = r.filePath; s.exportDir = path.dirname(file); writeSettings(s);
  }
  if (kind === 'xlsx') { await call('xlsx', { file, sheets }); return file; }
  const w = new BrowserWindow({ show: false, width: 1600, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, javascript: true, offscreen: kind === 'png' } });
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    if (kind === 'pdf') {
      const buf = await w.webContents.printToPDF({ landscape: true, pageSize: 'A4', printBackground: true, margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 } });
      fs.writeFileSync(file, buf);
    } else {
      const size = await w.webContents.executeJavaScript('({w: Math.ceil(document.documentElement.scrollWidth), h: Math.ceil(document.documentElement.scrollHeight)})');
      w.setContentSize(Math.min(Math.max(size.w, 800), 8000), Math.min(size.h, 16000));
      await new Promise((r) => setTimeout(r, 250));
      const img = await w.webContents.capturePage();
      fs.writeFileSync(file, img.toPNG());
    }
  } finally { w.destroy(); }
  return file;
});
// ---- updates: latest GitHub release of the Studio; the setup is downloaded and run on request
const UPDATE_REPO = 'piscongentine/orts-timetable-studio';
function newer(a, b) {
  const p = (v) => String(v || '').replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const x = p(a); const y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}
ipcMain.handle('checkUpdate', async () => {
  const { net } = require('electron');
  const res = await net.fetch('https://api.github.com/repos/' + UPDATE_REPO + '/releases/latest', { headers: { 'User-Agent': 'ORTS-Timetable-Studio', Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error('GitHub answered ' + res.status);
  const rel = await res.json();
  const asset = (rel.assets || []).find((a) => /setup.*\.exe$/i.test(a.name)) || (rel.assets || []).find((a) => /\.exe$/i.test(a.name));
  return { current: app.getVersion(), latest: String(rel.tag_name || '').replace(/^v/i, ''), newer: newer(rel.tag_name, app.getVersion()), page: rel.html_url, notes: rel.body || '', asset: asset ? { name: asset.name, url: asset.browser_download_url, size: asset.size } : null };
});
ipcMain.handle('installUpdate', async (e, url, name) => {
  if (!/^https:\/\/github\.com\/piscongentine\/orts-timetable-studio\/releases\/download\//.test(url)) throw new Error('Not a Studio release download');
  const { net } = require('electron');
  const res = await net.fetch(url, { headers: { 'User-Agent': 'ORTS-Timetable-Studio' } });
  if (!res.ok) throw new Error('Download failed: ' + res.status);
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tts-update-'));
  const file = path.join(dir, path.basename(name || 'ORTS-Timetable-Studio-Setup.exe'));
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  require('child_process').spawn(file, [], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.quit(), 800);
  return file;
});
ipcMain.handle('getSetting', (e, k) => readSettings()[k]);
ipcMain.handle('setSetting', (e, k, v) => { const s = readSettings(); s[k] = v; writeSettings(s); });

// Test mode: --shots=<dir>. The renderer runs its own scripted tour (window.__tour) and asks for pictures.
function runShots(dir) {
  fs.mkdirSync(dir, { recursive: true });
  ipcMain.handle('shot', async (e, name) => {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, name + '.png'), img.toPNG());
    return true;
  });
  ipcMain.handle('tourDone', (e, report) => {
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));
    setTimeout(() => app.quit(), 300);
  });
  win.webContents.once('did-finish-load', () => {
    const sz = String(arg('size') || '1480x920').split('x').map(Number);
    win.setMinimumSize(800, 560);
    win.setBounds({ width: sz[0] || 1480, height: sz[1] || 920 });
    win.showInactive();
    win.webContents.executeJavaScript('window.__startTour && window.__startTour(' + JSON.stringify({ route: arg('route'), path: arg('path'), consist: arg('consist'), timetable: arg('timetable') }) + ')');
  });
}

app.whenReady().then(() => { startWorker(); createWindow(); });
app.on('window-all-closed', () => app.quit());
