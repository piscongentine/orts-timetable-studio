// Renders build/icon.svg to src/renderer/assets/icon.png (512) and build/icon.ico (16–256, PNG frames).
// Run: node_modules\electron\dist\electron.exe build\make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');

async function render(win, size) {
  const html = `<html><body style="margin:0;background:transparent">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 150));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size });
  return img.resize({ width: size, height: size, quality: 'best' }).toPNG();
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 600, height: 600, transparent: true, frame: false, webPreferences: { offscreen: true } });
  const sizes = [256, 128, 64, 48, 32, 24, 16];
  const pngs = {};
  for (const s of [512, ...sizes]) pngs[s] = await render(win, s);
  fs.mkdirSync(path.join(root, 'src', 'renderer', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src', 'renderer', 'assets', 'icon.png'), pngs[512]);
  fs.writeFileSync(path.join(__dirname, 'icon.png'), pngs[512]);
  // ICO with PNG-compressed frames
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  const dir = []; const data = []; let off = 6 + 16 * sizes.length;
  for (const s of sizes) {
    const e = Buffer.alloc(16);
    e.writeUInt8(s >= 256 ? 0 : s, 0); e.writeUInt8(s >= 256 ? 0 : s, 1); e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(pngs[s].length, 8); e.writeUInt32LE(off, 12);
    dir.push(e); data.push(pngs[s]); off += pngs[s].length;
  }
  fs.writeFileSync(path.join(__dirname, 'icon.ico'), Buffer.concat([head, ...dir, ...data]));
  console.log('icon written');
  app.quit();
});
