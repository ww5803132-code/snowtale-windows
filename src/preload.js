'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Map();

function on(channel, handler) {
  const wrapped = (_event, payload) => handler(payload);
  ipcRenderer.on(channel, wrapped);
  listeners.set(handler, { channel, wrapped });
  return () => ipcRenderer.removeListener(channel, wrapped);
}

contextBridge.exposeInMainWorld('snowtale', {
  // 设置
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  onSettings: (handler) => on('settings:changed', handler),
  onInteract: (handler) => on('ui:interact', handler),

  // 面板
  closePanel: () => ipcRenderer.invoke('panel:close'),
  pinPanel: (pinned) => ipcRenderer.invoke('panel:pin', pinned),
  quit: () => ipcRenderer.invoke('app:quit'),
  openAuthorPage: () => ipcRenderer.invoke('author:open'),
  openPorterPage: () => ipcRenderer.invoke('porter:open'),
  authorInfo: () => ipcRenderer.invoke('author:info'),

  // 快捷键
  syncHotkeys: () => ipcRenderer.invoke('hotkeys:sync'),
  defaultHotkeys: () => ipcRenderer.invoke('hotkeys:defaults'),

  // 屏保
  openScreensaver: () => ipcRenderer.invoke('saver:open'),
  closeScreensaver: () => ipcRenderer.invoke('saver:close'),
  onSaverSettings: (handler) => on('saver:settings', handler),

  // 音乐
  listMusic: () => ipcRenderer.invoke('music:list'),
  importMusic: () => ipcRenderer.invoke('music:import'),
  onMusicAutoplay: (handler) => on('music:autoplay', handler),

  // 素材
  assetPath: (rel) => ipcRenderer.invoke('asset:path', rel),

  // 其它窗口矩形（用于窗口顶部积雪）
  onWindowRects: (handler) => on('window:rects', handler),

  toggleOverlay: () => ipcRenderer.invoke('window:toggleOverlay')
});
