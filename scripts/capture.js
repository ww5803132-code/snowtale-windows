'use strict';
// 生成界面预览图：node_modules/.bin/electron scripts/capture.js
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'preview');

// 让固定高度的容器自然撑开，便于整页截图
const UNFIX_LAYOUT = `
  document.documentElement.style.height = 'auto';
  document.body.style.height = 'auto';
  document.body.style.overflow = 'visible';
  const panel = document.querySelector('.panel');
  if (panel) { panel.style.position = 'relative'; panel.style.inset = '0'; panel.style.height = 'auto'; }
  const scroll = document.querySelector('.scroll');
  if (scroll) { scroll.style.overflow = 'visible'; }
`;

async function shot(page, file, size, prep, query, fullPage) {
  const win = new BrowserWindow({
    width: size.w,
    height: size.h,
    show: false,
    backgroundColor: '#0b1220',
    webPreferences: {
      preload: path.join(__dirname, 'capture-preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  const url = pathToFileURL(page);
  if (query) url.search = query;
  await win.loadURL(url.href);
  if (prep) await win.webContents.executeJavaScript(prep);
  await new Promise((r) => setTimeout(r, 3200));

  const out = path.join(OUT, file);

  if (fullPage) {
    await win.webContents.executeJavaScript(UNFIX_LAYOUT);
    await new Promise((r) => setTimeout(r, 400));
    const dbg = win.webContents.debugger;
    dbg.attach('1.3');
    const metrics = await dbg.sendCommand('Page.getLayoutMetrics');
    const content = metrics.cssContentSize || metrics.contentSize;
    const height = Math.min(4000, Math.ceil(content.height) + 20);
    const res = await dbg.sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: size.w, height, scale: 1 }
    });
    fs.writeFileSync(out, Buffer.from(res.data, 'base64'));
    dbg.detach();
    console.log('wrote', file, `full page ${size.w}x${height}`);
  } else {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(out, img.toPNG());
    console.log('wrote', file, img.getSize());
  }
  win.destroy();
}

app.whenReady().then(async () => {
  app.on('window-all-closed', () => { /* 保持进程存活以便逐个截图 */ });
  fs.mkdirSync(OUT, { recursive: true });
  const desktop =
    "document.body.style.background='linear-gradient(160deg,#12233d 0%,#1d3557 45%,#0c1524 100%)';";

  await shot(path.join(ROOT, 'src', 'overlay', 'index.html'), 'overlay.png', { w: 1280, h: 800 }, desktop);
  await shot(
    path.join(ROOT, 'src', 'panel', 'index.html'),
    'panel.png',
    { w: 380, h: 900 },
    "document.body.style.background='linear-gradient(160deg,#12233d,#0c1524)';",
    null,
    false
  );

  // 面板下半部分（快捷操作 + 系统卡片）
  await shot(
    path.join(ROOT, 'src', 'panel', 'index.html'),
    'panel-bottom.png',
    { w: 380, h: 900 },
    "document.body.style.background='linear-gradient(160deg,#12233d,#0c1524)';document.querySelector('.scroll').scrollTop=9999;",
    null,
    false
  );

  const bgUrl = pathToFileURL(path.join(ROOT, 'assets', 'screensaver_bg.jpg')).href;
  await shot(
    path.join(ROOT, 'src', 'screensaver', 'index.html'),
    'screensaver.png',
    { w: 1280, h: 720 },
    null,
    'bg=' + encodeURIComponent(bgUrl)
  );

  // 交互场景：三球叠成雪人 + 铲雪车 + 圣诞老人
  const scene = `(() => {
    const e = window.__engine;
    const g = e.groundAt(760);
    e.balls.push({ x: 760, y: g - 24, r: 24, vx: 0, vy: 0, landed: true, spin: 0 });
    e.balls.push({ x: 760, y: g - 80, r: 14, vx: 0, vy: 0, landed: false, spin: 0 });
    e.balls.push({ x: 760, y: g - 120, r: 9, vx: 0, vy: 0, landed: false, spin: 0 });
    e.settings.pets = { dog: 1, penguin: 0, deer: 0, gingerbread: 1, bear: 1, elf: 0 };
    e.rebuildPets();
    e.plows.push({ x: 300, y: e.H - 26, dir: 1, speed: 0, color: 'xmas', wheel: 1.2 });
    e.santa = { x: 240, y: 120, t: 0, phase: 0 };
    e.treeGifts = 4;
    e.snowmen.push({ x: 430, y: e.groundAt(430), r: 40, born: performance.now(), scarf: 0 });
  })()`;
  await shot(path.join(ROOT, 'src', 'overlay', 'index.html'), 'overlay-scene.png', { w: 1280, h: 800 },
    desktop + scene);

  // 彩灯亮度对比：30% / 150%
  const lightsOnly = (b) => `(() => {
    const e = window.__engine;
    e.settings.lights.enabled = true;
    e.settings.lights.brightness = ${b};
    e.settings.snow.intensity = 90;
    e.seedFlakes();
    e.settings.tree.enabled = false;
    e.pets = [];
  })()`;
  await shot(path.join(ROOT, 'src', 'overlay', 'index.html'), 'lights-30.png', { w: 1280, h: 420 },
    desktop + lightsOnly(0.3));
  await shot(path.join(ROOT, 'src', 'overlay', 'index.html'), 'lights-150.png', { w: 1280, h: 420 },
    desktop + lightsOnly(1.5));

  app.exit(0);
});
