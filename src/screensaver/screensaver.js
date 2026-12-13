'use strict';
(function () {
  const api = window.snowtale;
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const bg = document.getElementById('bg');

  let W = 0;
  let H = 0;
  let dpr = 1;
  let flakes = [];
  let settings = null;
  let lastT = 0;

  const rand = (a, b) => a + Math.random() * (b - a);

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function seed() {
    const count = Math.round(W * H / 12000);
    flakes = [];
    for (let i = 0; i < count; i++) {
      const z = Math.random();
      flakes.push({
        x: rand(0, W),
        y: rand(0, H),
        r: rand(1, 3.6) * (0.5 + z),
        z,
        vy: rand(18, 62) * (0.5 + z),
        vx: rand(-8, 8),
        phase: rand(0, Math.PI * 2),
        amp: rand(4, 26),
        a: 0.25 + z * 0.7
      });
    }
  }

  async function drawBackground() {
    const params = new URLSearchParams(location.search);
    let url = params.get('bg') || '';
    if (!url && api) {
      try {
        const p = await api.assetPath('screensaver_bg.jpg');
        url = 'file:///' + encodeURI(p.replace(/\\/g, '/'));
      } catch (e) {
        console.error('[saver] assetPath failed', e);
      }
    }
    if (url) {
      bg.onerror = () => {
        console.error('[saver] background load failed', url);
      };
      bg.src = url;
    } else {
      bg.style.background = 'linear-gradient(180deg,#0a1428,#1b2740 60%,#0f1a2c)';
    }
  }

  function tick(ts) {
    if (!lastT) lastT = ts;
    let dt = (ts - lastT) / 1000;
    lastT = ts;
    if (dt > 0.1) dt = 0.1;

    const wind = settings && settings.snow ? Number(settings.snow.wind) || 0 : 0;
    ctx.clearRect(0, 0, W, H);

    for (const f of flakes) {
      f.phase += dt * (0.5 + f.z);
      f.x += (f.vx + wind * (14 + f.z * 40) + Math.cos(f.phase) * f.amp) * dt;
      f.y += f.vy * dt;
      if (f.y > H + 10) { f.y = -10; f.x = rand(0, W); }
      if (f.x < -20) f.x = W + 10;
      if (f.x > W + 20) f.x = -10;

      ctx.globalAlpha = f.a;
      const size = f.r * 3.4;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, size);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }

  function updateClock() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    document.getElementById('clock').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    document.getElementById('date').textContent = `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  }

  function close() {
    if (api) api.closeScreensaver();
    else window.close();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') close();
  });
  window.addEventListener('mousedown', close);
  window.addEventListener('wheel', close, { passive: true });

  if (api) {
    api.onSaverSettings((s) => { settings = s; });
    api.getSettings().then((s) => { settings = s; }).catch(() => {});
  }

  drawBackground();
  resize();
  updateClock();
  setInterval(updateClock, 1000);
  requestAnimationFrame(tick);
})();
