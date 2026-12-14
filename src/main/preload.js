'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tts', {
  roots: () => ipcRenderer.invoke('roots'),
  setRoots: (r) => ipcRenderer.invoke('setRoots', r),
  pickFolder: () => ipcRenderer.invoke('pickFolder'),
  engine: (op, args, tag) => ipcRenderer.invoke('engine', op, args, tag),
  onProgress: (cb) => ipcRenderer.on('progress', (e, p) => cb(p)),
  reveal: (p) => ipcRenderer.invoke('reveal', p),
  openExternal: (u) => ipcRenderer.invoke('openExternal', u),
  logError: (w, m) => ipcRenderer.invoke('logError', w, m),
  appInfo: () => ipcRenderer.invoke('appInfo'),
  getSetting: (k) => ipcRenderer.invoke('getSetting', k),
  setSetting: (k, v) => ipcRenderer.invoke('setSetting', k, v),
  startup: () => ipcRenderer.invoke('startup'),
  pickOrts: () => ipcRenderer.invoke('pickOrts'),
  exportFile: (o) => ipcRenderer.invoke('export', o),
  shot: (n) => ipcRenderer.invoke('shot', n),
  tourDone: (r) => ipcRenderer.invoke('tourDone', r),
  checkUpdate: () => ipcRenderer.invoke('checkUpdate'),
  installUpdate: (url, name) => ipcRenderer.invoke('installUpdate', url, name),
});
