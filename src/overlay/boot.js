'use strict';
(function () {
  const api = window.snowtale;

  function toFileUrl(p) {
    if (!p) return '';
    const norm = p.replace(/\\/g, '/');
    return 'file:///' + encodeURI(norm).replace(/#/g, '%23');
  }

  // ------------------------------------------------------------ 音乐盒
  const MusicBox = {
    audio: new Audio(),
    list: [],
    index: 0,
    ready: false,

    async init(settings) {
      try {
        this.list = await api.listMusic();
      } catch {
        this.list = [];
      }
      this.ready = true;
      this.audio.volume = clamp01(settings.music.volume);
      this.audio.addEventListener('ended', () => this.next());
      this.apply(settings.music);
    },

    async refresh() {
      try {
        this.list = await api.listMusic();
      } catch { /* ignore */ }
      if (this.index >= this.list.length) this.index = 0;
    },

    apply(m) {
      this.audio.volume = clamp01(m.volume);
      if (!m.enabled || this.list.length === 0) {
        this.audio.pause();
        return;
      }
      const idx = Math.max(0, Math.min(this.list.length - 1, Number(m.track) || 0));
      if (idx !== this.index || !this.audio.src) {
        this.index = idx;
        this.play();
      } else if (this.audio.paused) {
        this.play();
      }
    },

    play() {
      const item = this.list[this.index];
      if (!item) return;
      this.audio.src = toFileUrl(item.file);
      this.audio.play().catch((e) => console.warn('music play failed', e.message));
    },

    next() {
      if (!this.list.length) return;
      this.index = (this.index + 1) % this.list.length;
      this.play();
    }
  };

  function clamp01(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0.55;
    return Math.max(0, Math.min(1, n));
  }

  // ------------------------------------------------------------ 启动
  async function boot() {
    const canvas = document.getElementById('scene');
    const engine = new window.SnowEngine(canvas);
    window.__engine = engine;

    let settings = await api.getSettings();
    engine.setSettings(settings);
    document.body.classList.toggle('interactive', !!(settings.ui && settings.ui.interact));

    api.onSettings((s) => {
      settings = s;
      engine.setSettings(s);
      document.body.classList.toggle('interactive', !!(s.ui && s.ui.interact));
      MusicBox.apply(s.music);
    });

    api.onInteract((v) => {
      document.body.classList.toggle('interactive', !!v);
      engine.interact = !!v;
    });

    api.onWindowRects((rects) => engine.setWindowRects(rects));

    canvas.addEventListener('pointermove', (e) => engine.onPointerMove(e.clientX, e.clientY));
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      engine.onPointerDown(e.clientX, e.clientY);
    });
    window.addEventListener('pointerup', () => engine.onPointerUp());
    window.addEventListener('pointercancel', () => engine.onPointerUp());
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => engine.resize(), 120);
    });

    await MusicBox.init(settings);
    api.onMusicAutoplay(() => MusicBox.apply(settings.music));

    requestAnimationFrame((t) => engine.frame(t));
  }

  boot().catch((e) => console.error('[overlay] boot failed', e));
})();
