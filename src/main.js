'use strict';
const { app, BrowserWindow, ipcMain, Tray, Menu, screen, nativeImage, dialog, shell, session, globalShortcut } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const ROOT = path.join(__dirname, '..');
// 打包后素材放在 resources/assets（asar 外的真实目录），开发时用工程内 assets
const ASSETS = app.isPackaged
  ? path.join(process.resourcesPath, 'assets')
  : path.join(ROOT, 'assets');
const PRELOAD = path.join(__dirname, 'preload.js');

// 原作者与移植者信息
const AUTHOR_NAME = 'zeyu-snowtale';
const AUTHOR_URL = 'https://github.com/zeyu-snowtale';
const PORTER_NAME = 'AirFox';
const PORTER_URL = 'https://github.com/ww5803132-code';

// ---------------------------------------------------------------- settings
const DEFAULTS = {
  snow: { intensity: 320, size: 1.0, wind: 0.15, pile: 1.0 },
  windowSnow: { enabled: false },
  pets: { dog: 1, penguin: 0, deer: 0, gingerbread: 0, bear: 0, elf: 0 },
  snowplow: { enabled: true, color: 'classic', speed: 1.0, timer: 3 },
  lights: { enabled: true, palette: 0, brightness: 1.0, blink: 1.0 },
  tree: { enabled: true },
  santa: { enabled: true },
  music: { enabled: false, track: 0, volume: 0.55, playlists: [] },
  screensaver: { idle: 0 },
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

function deepMerge(base, patch) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof base[k] === 'object' && base[k] !== null) {
      out[k] = deepMerge(base[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = deepMerge(DEFAULTS, {});

function loadSettings() {
  try {
    const raw = fs.readFileSync(settingsFile(), 'utf8');
    settings = deepMerge(DEFAULTS, JSON.parse(raw));
  } catch {
    settings = deepMerge(DEFAULTS, {});
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
  } catch (e) {
    console.error('save settings failed', e);
  }
}

function broadcast(channel, payload) {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, payload);
  }
}

// ---------------------------------------------------------------- windows
let overlay = null;
let panel = null;
let screensaver = null;
let tray = null;
let quitting = false;

function createOverlay() {
  const display = screen.getPrimaryDisplay();
  const { x, y, width, height } = display.bounds;

  overlay = new BrowserWindow({
    x, y, width, height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setIgnoreMouseEvents(!settings.ui.interact, { forward: true });
  overlay.loadFile(path.join(__dirname, 'overlay', 'index.html'));
  overlay.once('ready-to-show', () => overlay.show());
  overlay.on('closed', () => { overlay = null; });
}

function createPanel() {
  if (panel && !panel.isDestroyed()) {
    panel.show();
    panel.focus();
    return;
  }
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const w = 380;
  const h = 620;
  let x = cursor.x + 16;
  let y = cursor.y - 40;
  const b = display.workArea;
  x = Math.min(Math.max(b.x + 8, x), b.x + b.width - w - 8);
  y = Math.min(Math.max(b.y + 8, y), b.y + b.height - h - 8);

  panel = new BrowserWindow({
    x, y, width: w, height: h,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  panel.setAlwaysOnTop(true, 'floating');
  panel.loadFile(path.join(__dirname, 'panel', 'index.html'));
  panel.on('blur', () => {
    if (panel && !panel.isDestroyed() && !settings.ui.panelPinned) panel.hide();
  });
  panel.on('closed', () => { panel = null; });
}

function createScreensaver() {
  if (screensaver && !screensaver.isDestroyed()) return;
  const display = screen.getPrimaryDisplay();
  const { x, y, width, height } = display.bounds;
  screensaver = new BrowserWindow({
    x, y, width, height,
    frame: false,
    fullscreen: true,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#05070f',
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false }
  });
  screensaver.setAlwaysOnTop(true, 'screen-saver');
  const { pathToFileURL } = require('node:url');
  const bgUrl = pathToFileURL(path.join(ASSETS, 'screensaver_bg.jpg')).href;
  screensaver.loadFile(path.join(__dirname, 'screensaver', 'index.html'), {
    search: 'bg=' + encodeURIComponent(bgUrl)
  });
  screensaver.on('closed', () => { screensaver = null; });
  screensaver.webContents.once('did-finish-load', () => {
    screensaver.webContents.send('saver:settings', settings);
  });
}

function applyInteractivity(on) {
  settings.ui.interact = !!on;
  if (overlay && !overlay.isDestroyed()) overlay.setIgnoreMouseEvents(!on, { forward: true });
  broadcast('ui:interact', settings.ui.interact);
  rebuildTrayMenu();
  saveSettings();
}

// ---------------------------------------------------------------- global hotkeys
// 返回注册失败的快捷键名（多半被其它程序占用），供面板提示
function syncHotkeys() {
  const fails = [];
  try {
    globalShortcut.unregisterAll();
  } catch { /* ignore */ }
  const hk = settings.hotkeys || {};
  const reg = (accel, fn, name) => {
    if (!accel) return;
    try {
      if (!globalShortcut.register(accel, fn)) fails.push({ name, accel });
    } catch {
      fails.push({ name, accel });
    }
  };

  reg(hk.interact, () => applyInteractivity(!settings.ui.interact), 'interact');
  reg(hk.panel, () => createPanel(), 'panel');
  reg(hk.snow, () => {
    settings.snow.intensity = settings.snow.intensity > 0 ? 0 : 320;
    pushSettings();
  }, 'snow');
  reg(hk.screensaver, () => createScreensaver(), 'screensaver');
  reg(hk.music, () => {
    settings.music.enabled = !settings.music.enabled;
    pushSettings();
  }, 'music');

  if (fails.length) {
    console.warn('[hotkeys] 注册失败（可能被其它程序占用）:', fails.map((f) => `${f.name}=${f.accel}`).join(', '));
  }
  return fails;
}

// ---------------------------------------------------------------- tray
function trayIcon() {
  const candidates = ['icon-32.png', 'icon-16.png'];
  for (const name of candidates) {
    const p = path.join(ASSETS, 'icons', name);
    if (fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img.resize({ width: 16, height: 16 });
    }
  }
  return nativeImage.createEmpty();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const hk = settings.hotkeys || {};
  const hint = (accel) => (accel ? `  [${accel}]` : '');
  const template = [
    { label: `❄︎ SnowTale 控制面板${hint(hk.panel)}`, click: () => createPanel() },
    { type: 'separator' },
    {
      label: `交互模式（滚雪球 / 拖拽伙伴）${hint(hk.interact)}`,
      type: 'checkbox',
      checked: settings.ui.interact,
      click: (item) => applyInteractivity(item.checked)
    },
    {
      label: `下雪${hint(hk.snow)}`,
      type: 'checkbox',
      checked: settings.snow.intensity > 0,
      click: (item) => {
        settings.snow.intensity = item.checked ? 320 : 0;
        pushSettings();
      }
    },
    {
      label: '省电模式',
      type: 'checkbox',
      checked: settings.ui.powerSave,
      click: (item) => { settings.ui.powerSave = item.checked; pushSettings(); }
    },
    { type: 'separator' },
    { label: `圣诞木屋屏保${hint(hk.screensaver)}`, click: () => createScreensaver() },
    { label: '打开音乐目录', click: () => shell.openPath(path.join(ASSETS, 'music')) },
    { type: 'separator' },
    {
      label: '开机自启',
      type: 'checkbox',
      checked: settings.autostart,
      click: (item) => setAutostart(item.checked)
    },
    { label: `❄︎ 原作者 GitHub（@${AUTHOR_NAME}）`, click: () => openAuthorPage() },
    { label: `🦊 移植者 GitHub（${PORTER_NAME}）`, click: () => openPorterPage() },
    { label: '关于 SnowTale（Windows 版）', click: showAbout },
    { type: 'separator' },
    { label: '退出', click: () => { quitting = true; app.quit(); } }
  ];
  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function showAbout() {
  const choice = dialog.showMessageBoxSync({
    type: 'info',
    title: '关于 SnowTale',
    message: 'SnowTale 1.6.0 — Windows 版',
    detail: [
      `原作者：${AUTHOR_NAME}（SnowTale for macOS，Swift + SpriteKit）`,
      `  ${AUTHOR_URL}`,
      `Windows 移植：${PORTER_NAME}`,
      `  ${PORTER_URL}`,
      '',
      '许可证：MIT License —— 安装目录内保留原 LICENSE 与版权声明',
      '内置音乐：Kevin MacLeod（incompetech.com），CC BY 4.0',
      '',
      `素材目录：${ASSETS}`,
      `配置目录：${app.getPath('userData')}`
    ].join('\n'),
    buttons: ['打开原作者 GitHub', '打开移植者 GitHub', '好'],
    defaultId: 2,
    cancelId: 2,
    noLink: true
  });
  if (choice === 0) openAuthorPage();
  else if (choice === 1) openPorterPage();
}

function openAuthorPage() {
  if (process.env.SNOWTALE_SELFTEST) {
    // 自检模式不真的拉起浏览器
    console.log('[selftest] openAuthorPage ->', AUTHOR_URL);
    return Promise.resolve();
  }
  return shell.openExternal(AUTHOR_URL);
}

function openPorterPage() {
  if (process.env.SNOWTALE_SELFTEST) {
    console.log('[selftest] openPorterPage ->', PORTER_URL);
    return Promise.resolve();
  }
  return shell.openExternal(PORTER_URL);
}

function setAutostart(on) {
  settings.autostart = !!on;
  try {
    app.setLoginItemSettings({
      openAtLogin: !!on,
      path: process.execPath,
      args: ['--autostart']
    });
  } catch (e) {
    console.error('setLoginItemSettings failed', e);
  }
  pushSettings();
}

function pushSettings() {
  saveSettings();
  broadcast('settings:changed', settings);
  rebuildTrayMenu();
  if (screensaver && !screensaver.isDestroyed()) screensaver.webContents.send('saver:settings', settings);
}

ipcMain.handle('hotkeys:sync', () => syncHotkeys());
ipcMain.handle('hotkeys:defaults', () => DEFAULTS.hotkeys);

// ---------------------------------------------------------------- window snow sampling (Win32 via PowerShell)
let winSampler = null;
let winSampleTimer = null;

function startWindowSampler() {
  if (process.platform !== 'win32' || winSampleTimer) return;
  const tick = () => {
    if (!settings.windowSnow.enabled || !overlay || overlay.isDestroyed()) return;
    if (winSampler) return;
    const { execFile } = require('node:child_process');
    winSampler = execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'win-windows.ps1')],
      { timeout: 4000, windowsHide: true },
      (err, stdout) => {
        winSampler = null;
        if (err || !stdout) return;
        try {
          const rects = JSON.parse(stdout);
          if (overlay && !overlay.isDestroyed()) overlay.webContents.send('window:rects', rects);
        } catch { /* ignore */ }
      }
    );
  };
  winSampleTimer = setInterval(tick, 2500);
  tick();
}

// ---------------------------------------------------------------- ipc
ipcMain.handle('settings:get', () => settings);

ipcMain.handle('settings:set', (_e, patch) => {
  const before = settings.ui.interact;
  const hotkeysBefore = JSON.stringify(settings.hotkeys);
  settings = deepMerge(settings, patch);
  saveSettings();
  broadcast('settings:changed', settings);
  rebuildTrayMenu();
  if (before !== settings.ui.interact && overlay && !overlay.isDestroyed()) {
    overlay.setIgnoreMouseEvents(!settings.ui.interact, { forward: true });
  }
  if (screensaver && !screensaver.isDestroyed()) screensaver.webContents.send('saver:settings', settings);
  if (hotkeysBefore !== JSON.stringify(settings.hotkeys)) syncHotkeys();
  return settings;
});

ipcMain.handle('panel:close', () => { if (panel && !panel.isDestroyed()) panel.hide(); });
ipcMain.handle('panel:pin', (_e, pinned) => {
  settings.ui.panelPinned = !!pinned;
  saveSettings();
  return settings.ui.panelPinned;
});

ipcMain.handle('app:quit', () => { quitting = true; app.quit(); });

ipcMain.handle('saver:open', () => createScreensaver());
ipcMain.handle('saver:close', () => { if (screensaver && !screensaver.isDestroyed()) screensaver.close(); });

ipcMain.handle('music:list', () => {
  const builtinDir = path.join(ASSETS, 'music');
  let builtin = [];
  try {
    builtin = fs.readdirSync(builtinDir)
      .filter((f) => /\.(mp3|m4a|wav|ogg|flac)$/i.test(f))
      .sort()
      .map((f) => ({ name: path.parse(f).name, file: path.join(builtinDir, f), builtin: true }));
  } catch { /* ignore */ }
  const extra = (settings.music.playlists || [])
    .filter((f) => fs.existsSync(f))
    .map((f) => ({ name: path.parse(f).name, file: f, builtin: false }));
  return [...builtin, ...extra];
});

ipcMain.handle('music:import', async () => {
  const res = await dialog.showOpenDialog({
    title: '导入本地圣诞音乐',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: '音频', extensions: ['mp3', 'm4a', 'wav', 'ogg', 'flac'] }]
  });
  if (res.canceled) return settings.music.playlists;
  const list = new Set(settings.music.playlists || []);
  for (const f of res.filePaths) list.add(f);
  settings.music.playlists = [...list];
  saveSettings();
  broadcast('settings:changed', settings);
  return settings.music.playlists;
});

ipcMain.handle('asset:path', (_e, rel) => path.join(ASSETS, rel));
ipcMain.handle('author:open', () => openAuthorPage());
ipcMain.handle('porter:open', () => openPorterPage());
ipcMain.handle('author:info', () => ({
  name: AUTHOR_NAME,
  url: AUTHOR_URL,
  porter: PORTER_NAME,
  porterUrl: PORTER_URL
}));

ipcMain.handle('window:toggleOverlay', () => {
  if (!overlay) return false;
  if (overlay.isVisible()) overlay.hide();
  else overlay.show();
  return overlay.isVisible();
});

// ---------------------------------------------------------------- self test
function runSelfTest() {
  const lines = [];
  const log = (s) => { lines.push(s); console.log('[selftest]', s); };
  app.on('render-process-gone', (_e, wc, details) => log(`renderer gone: ${details.reason}`));
  setTimeout(async () => {
    try {
      if (!overlay || overlay.isDestroyed()) {
        log('overlay window missing');
      } else {
        const stats = await overlay.webContents.executeJavaScript(
          '(() => { const e = window.__engine; return e ? { w: e.W, h: e.H, flakes: e.flakes.length, pets: e.pets.length, pile: e.pile.length } : null; })()'
        );
        log('overlay stats: ' + JSON.stringify(stats));
      }
      createPanel();
      await new Promise((r) => setTimeout(r, 1500));
      const panelOk = panel && !panel.isDestroyed();
      log('panel window: ' + (panelOk ? 'ok' : 'missing'));
      if (panelOk) {
        const panelStats = await panel.webContents.executeJavaScript(
          '(() => ({ pets: document.querySelectorAll(".pet").length, tracks: document.getElementById("s-track")?.options.length || 0 }))()'
        );
        log('panel dom: ' + JSON.stringify(panelStats));
      }
      log('tray: ' + (tray ? 'ok' : 'missing'));
      const hkFails = syncHotkeys();
      log('hotkeys registered: ' + (5 - hkFails.length) + '/5' + (hkFails.length ? ' fails=' + JSON.stringify(hkFails) : ''));
      await openAuthorPage();
      log('author url wired: ' + AUTHOR_URL);
      await openPorterPage();
      log('porter url wired: ' + PORTER_URL);
      log('license in resources: ' + fs.existsSync(path.join(process.resourcesPath, 'LICENSE')));
      log('assets dir exists: ' + fs.existsSync(ASSETS));
      log('lights settings: ' + JSON.stringify(settings.lights));
      log('music files: ' + (fs.existsSync(path.join(ASSETS, 'music')) ? fs.readdirSync(path.join(ASSETS, 'music')).length : 0));
      log('self test finished');
    } catch (e) {
      log('self test error: ' + e.message);
    } finally {
      setTimeout(() => { quitting = true; app.exit(0); }, 300);
    }
  }, 4000);
}

// ---------------------------------------------------------------- app lifecycle
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => createPanel());

  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
  app.commandLine.appendSwitch('enable-transparent-visuals');

  app.whenReady().then(() => {
    loadSettings();
    // 应用完全离线，不请求任何 Web 权限（摄像头/麦克风/通知/地理位置等一律拒绝）
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, cb) => cb(false));
    createOverlay();
    tray = new Tray(trayIcon());
    tray.setToolTip('SnowTale ❄︎ 点击打开控制面板');
    tray.on('click', () => createPanel());
    rebuildTrayMenu();
    startWindowSampler();
    const hkFails = syncHotkeys();
    if (hkFails.length) console.warn('[hotkeys] 部分快捷键未能注册:', JSON.stringify(hkFails));
    if (settings.music.enabled) broadcast('music:autoplay', settings.music);
    if (process.env.SNOWTALE_SELFTEST) runSelfTest();
  });

  app.on('window-all-closed', () => {
    if (quitting) app.quit();
  });
  app.on('before-quit', () => { quitting = true; saveSettings(); });
  app.on('will-quit', () => {
    if (winSampleTimer) clearInterval(winSampleTimer);
    try { globalShortcut.unregisterAll(); } catch { /* ignore */ }
  });

  process.on('uncaughtException', (e) => console.error('[main] uncaught', e));
}
