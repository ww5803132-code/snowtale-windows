'use strict';
// 验证面板署名与原作者按钮（只读检查，不打开浏览器）
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

app.whenReady().then(async () => {
  app.on('window-all-closed', () => {});
  const win = new BrowserWindow({
    width: 380,
    height: 900,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'capture-preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  await win.loadURL(pathToFileURL(path.join(__dirname, '..', 'src', 'panel', 'index.html')).href);
  await new Promise((r) => setTimeout(r, 1500));
  const info = await win.webContents.executeJavaScript(`(() => ({
    header: document.querySelector('.brand .ver')?.textContent,
    authorButton: document.getElementById('author')?.textContent,
    credit: document.querySelector('.credit')?.textContent.replace(/\\s+/g, ' ').trim(),
    licenseLinks: [...document.querySelectorAll('a')].map(a => a.href)
  }))()`);
  console.log(JSON.stringify(info, null, 2));
  win.destroy();
  app.exit(0);
});
