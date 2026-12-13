'use strict';
// 仅用于生成界面预览图的 stub preload（不参与打包）
const { contextBridge, ipcRenderer } = require('electron');

const settings = {
  snow: { intensity: 320, size: 1, wind: 0.15, pile: 1 },
  windowSnow: { enabled: false },
  pets: { dog: 1, penguin: 1, deer: 0, gingerbread: 1, bear: 0, elf: 1 },
  snowplow: { enabled: true, color: 'classic', speed: 1, timer: 3 },
  lights: { enabled: true, palette: 0, brightness: 1, blink: 1 },
  tree: { enabled: true },
  santa: { enabled: true },
  music: { enabled: false, track: 0, volume: 0.55, playlists: [] },
  hotkeys: {
    interact: 'Ctrl+Alt+Shift+S',
    panel: 'Ctrl+Alt+Shift+P',
    snow: 'Ctrl+Alt+Shift+N',
    screensaver: 'Ctrl+Alt+Shift+K',
    music: 'Ctrl+Alt+Shift+M'
  },
  ui: { interact: false, powerSave: false },
  autostart: false
};

const tracks = [
  { name: 'Dance Of The Sugar Plum Fairies', file: 'x.mp3', builtin: true },
  { name: 'Deck the Halls B', file: 'x.mp3', builtin: true },
  { name: 'Jingle Bells', file: 'x.mp3', builtin: true },
  { name: 'Silent Night', file: 'x.mp3', builtin: true },
  { name: 'We Wish You', file: 'x.mp3', builtin: true }
];

contextBridge.exposeInMainWorld('snowtale', {
  getSettings: async () => settings,
  setSettings: async (patch) => settings,
  onSettings: () => () => {},
  onInteract: () => () => {},
  closePanel: async () => {},
  pinPanel: async () => {},
  quit: async () => {},
  openAuthorPage: async () => {},
  openPorterPage: async () => {},
  syncHotkeys: async () => [],
  defaultHotkeys: async () => settings.hotkeys,
  authorInfo: async () => ({
    name: 'zeyu-snowtale',
    url: 'https://github.com/zeyu-snowtale',
    porter: 'AirFox',
    porterUrl: 'https://github.com/ww5803132-code'
  }),
  openScreensaver: async () => {},
  closeScreensaver: async () => {},
  onSaverSettings: () => () => {},
  listMusic: async () => tracks,
  importMusic: async () => [],
  onMusicAutoplay: () => () => {},
  assetPath: async (rel) => require('node:path').join(__dirname, '..', 'assets', rel),
  onWindowRects: () => () => {},
  toggleOverlay: async () => true
});

// 供预览脚本读取
contextBridge.exposeInMainWorld('__stub', { ipcRenderer });
