'use strict';
(function () {
  const api = window.snowtale;
  const $ = (id) => document.getElementById(id);

  const PET_KINDS = [
    { key: 'dog', label: '🐶 小狗' },
    { key: 'penguin', label: '🐧 企鹅' },
    { key: 'deer', label: '🦌 麋鹿' },
    { key: 'gingerbread', label: '🍪 姜饼人' },
    { key: 'bear', label: '🐻‍❄️ 北极熊' },
    { key: 'elf', label: '🧝 小精灵' }
  ];

  const HOTKEY_ITEMS = [
    { key: 'interact', label: '交互模式（滚雪球 / 拖伙伴）' },
    { key: 'panel', label: '打开控制面板' },
    { key: 'snow', label: '下雪开 / 关' },
    { key: 'screensaver', label: '圣诞木屋屏保' },
    { key: 'music', label: '音乐播放 / 暂停' }
  ];

  const DEFAULT_HOTKEYS = {
    interact: 'Ctrl+Alt+Shift+S',
    panel: 'Ctrl+Alt+Shift+P',
    snow: 'Ctrl+Alt+Shift+N',
    screensaver: 'Ctrl+Alt+Shift+K',
    music: 'Ctrl+Alt+Shift+M'
  };

  let settings = null;
  let suppress = false;
  let recording = null; // { key, btn }

  function fmt(v, unit, digits) {
    const n = Number(v);
    return (digits ? n.toFixed(digits) : Math.round(n)) + unit;
  }

  function paint() {
    if (!settings) return;
    suppress = true;

    const snow = settings.snow;
    $('s-intensity').value = snow.intensity;
    $('o-intensity').textContent = Math.round(snow.intensity);
    $('s-size').value = snow.size;
    $('o-size').textContent = fmt(snow.size, '×', 2);
    $('s-wind').value = snow.wind;
    $('o-wind').textContent = Number(snow.wind).toFixed(2);
    $('s-pile').value = snow.pile;
    $('o-pile').textContent = fmt(snow.pile, '×', 2);

    $('c-lights').checked = !!settings.lights.enabled;
    const lightB = Math.round((Number(settings.lights.brightness ?? 1)) * 100);
    $('s-lightb').value = String(lightB);
    $('o-lightb').textContent = lightB + '%';
    const blink = Number(settings.lights.blink ?? 1);
    $('s-blink').value = String(blink);
    $('o-blink').textContent = blink <= 0.001 ? '常亮' : blink.toFixed(2) + '×';
    $('s-palette').value = String(settings.lights.palette || 0);
    $('c-tree').checked = !!settings.tree.enabled;
    $('c-santa').checked = !!settings.santa.enabled;
    $('c-windowSnow').checked = !!settings.windowSnow.enabled;

    $('c-plow').checked = !!settings.snowplow.enabled;
    $('s-plowspeed').value = settings.snowplow.speed;
    $('o-plowspeed').textContent = fmt(settings.snowplow.speed, '×', 2);
    $('s-plowcolor').value = settings.snowplow.color || 'classic';
    for (const b of $('plow-timer').querySelectorAll('button')) {
      b.classList.toggle('active', Number(b.dataset.v) === Number(settings.snowplow.timer));
    }

    $('c-music').checked = !!settings.music.enabled;
    $('s-volume').value = settings.music.volume;
    $('o-volume').textContent = Math.round(Number(settings.music.volume) * 100) + '%';

    $('c-interact').checked = !!settings.ui.interact;
    $('c-powersave').checked = !!settings.ui.powerSave;
    $('c-autostart').checked = !!settings.autostart;

    renderHotkeys();

    suppress = false;
  }

  function renderHotkeys() {
    const box = $('hotkeys');
    if (!box) return;
    const hk = (settings && settings.hotkeys) || DEFAULT_HOTKEYS;
    box.innerHTML = '';
    for (const item of HOTKEY_ITEMS) {
      const row = document.createElement('div');
      row.className = 'hk-row';
      const label = document.createElement('span');
      label.className = 'hk-label';
      label.textContent = item.label;
      const btn = document.createElement('button');
      btn.className = 'keycap' + (hk[item.key] ? '' : ' dim');
      btn.dataset.key = item.key;
      btn.textContent = hk[item.key] || '未设置';
      btn.addEventListener('click', () => startRecord(item.key, btn));
      row.appendChild(label);
      row.appendChild(btn);
      box.appendChild(row);
    }
  }

  function tip(msg, kind) {
    const el = $('hotkey-tip');
    if (!el) return;
    el.textContent = msg;
    el.className = 'hint' + (kind ? ' ' + kind : '');
  }

  function startRecord(key, btn) {
    if (recording && recording.btn) {
      recording.btn.classList.remove('recording');
    }
    recording = { key, btn };
    btn.classList.add('recording');
    btn.textContent = '请按键…';
    tip('正在录制，按 Esc 取消。');
  }

  function cancelRecord() {
    if (!recording) return;
    if (recording.btn) recording.btn.classList.remove('recording');
    recording = null;
    renderHotkeys();
    tip('点击右侧按键框，再按下新的组合键（需含 Ctrl / Alt / Shift / Win，主键为字母、数字或 F1–F12）。');
  }

  function formatAccel(e) {
    const mods = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Super');
    const k = e.key;
    const isLetter = /^[a-zA-Z]$/.test(k);
    const isDigit = /^[0-9]$/.test(k);
    const isF = /^F([1-9]|1[0-2])$/.test(k);
    if (!isLetter && !isDigit && !isF) return null;
    if (!mods.length) return null;
    return [...mods, k.toUpperCase()].join('+');
  }

  async function applyHotkey(accel) {
    const key = recording.key;
    const btn = recording.btn;
    recording = null;
    btn.classList.remove('recording');

    const hk = (settings && settings.hotkeys) || DEFAULT_HOTKEYS;
    const dup = Object.keys(hk).find((k) => k !== key && hk[k] === accel);
    if (dup) {
      const dupLabel = (HOTKEY_ITEMS.find((i) => i.key === dup) || {}).label || dup;
      renderHotkeys();
      tip(`「${accel}」已被「${dupLabel}」占用，请换一个组合。`, 'bad');
      return;
    }

    const patch = { hotkeys: {} };
    patch.hotkeys[key] = accel;
    settings = await api.setSettings(patch);
    const fails = await api.syncHotkeys();
    paint();

    const bad = (fails || []).find((f) => f.name === key);
    if (bad) {
      tip(`「${accel}」被系统或其它程序占用，未能生效，请换一个组合。`, 'bad');
      const el = $('hotkeys').querySelector(`[data-key="${key}"]`);
      if (el) el.classList.add('failed');
    } else {
      tip(`已设为 ${accel}`, 'ok');
    }
  }

  function renderPets() {
    const box = $('pets');
    box.innerHTML = '';
    for (const k of PET_KINDS) {
      const n = Number((settings.pets || {})[k.key] || 0);
      const row = document.createElement('div');
      row.className = 'pet';
      row.innerHTML = `<span class="name">${k.label}</span>
        <span class="count">
          <button data-act="dec" data-kind="${k.key}">−</button>
          <span class="n" id="n-${k.key}">${n}</span>
          <button data-act="inc" data-kind="${k.key}">+</button>
        </span>`;
      box.appendChild(row);
    }
    box.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        const kind = b.dataset.kind;
        const cur = Number((settings.pets || {})[kind] || 0);
        const next = Math.max(0, Math.min(3, cur + (b.dataset.act === 'inc' ? 1 : -1)));
        const patch = { pets: {} };
        patch.pets[kind] = next;
        api.setSettings(patch).then((s) => { settings = s; paint(); renderPets(); });
      });
    });
  }

  async function renderTracks() {
    const sel = $('s-track');
    sel.innerHTML = '';
    let list = [];
    try {
      list = await api.listMusic();
    } catch { /* ignore */ }
    if (!list.length) {
      const o = document.createElement('option');
      o.textContent = '（未找到音频文件）';
      sel.appendChild(o);
      return;
    }
    list.forEach((item, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = item.builtin ? item.name : `${item.name}（本地）`;
      sel.appendChild(o);
    });
    sel.value = String(Math.min(list.length - 1, Number(settings.music.track) || 0));
  }

  function bind() {
    const set = (patch) => api.setSettings(patch).then((s) => { settings = s; paint(); }).catch(() => {});

    $('s-intensity').addEventListener('input', (e) => {
      $('o-intensity').textContent = e.target.value;
    });
    $('s-intensity').addEventListener('change', (e) => set({ snow: { intensity: Number(e.target.value) } }));

    $('s-size').addEventListener('input', (e) => {
      $('o-size').textContent = Number(e.target.value).toFixed(2) + '×';
    });
    $('s-size').addEventListener('change', (e) => set({ snow: { size: Number(e.target.value) } }));

    $('s-wind').addEventListener('input', (e) => {
      $('o-wind').textContent = Number(e.target.value).toFixed(2);
    });
    $('s-wind').addEventListener('change', (e) => set({ snow: { wind: Number(e.target.value) } }));

    $('s-pile').addEventListener('input', (e) => {
      $('o-pile').textContent = Number(e.target.value).toFixed(2) + '×';
    });
    $('s-pile').addEventListener('change', (e) => set({ snow: { pile: Number(e.target.value) } }));

    $('c-lights').addEventListener('change', (e) => set({ lights: { enabled: e.target.checked } }));
    $('s-lightb').addEventListener('input', (e) => {
      $('o-lightb').textContent = e.target.value + '%';
    });
    $('s-lightb').addEventListener('change', (e) => set({ lights: { brightness: Number(e.target.value) / 100 } }));
    $('s-blink').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('o-blink').textContent = v <= 0.001 ? '常亮' : v.toFixed(2) + '×';
    });
    $('s-blink').addEventListener('change', (e) => set({ lights: { blink: Number(e.target.value) } }));
    $('s-palette').addEventListener('change', (e) => set({ lights: { palette: Number(e.target.value) } }));
    $('c-tree').addEventListener('change', (e) => set({ tree: { enabled: e.target.checked } }));
    $('c-santa').addEventListener('change', (e) => set({ santa: { enabled: e.target.checked } }));
    $('c-windowSnow').addEventListener('change', (e) => set({ windowSnow: { enabled: e.target.checked } }));

    $('c-plow').addEventListener('change', (e) => set({ snowplow: { enabled: e.target.checked } }));
    $('s-plowspeed').addEventListener('input', (e) => {
      $('o-plowspeed').textContent = Number(e.target.value).toFixed(2) + '×';
    });
    $('s-plowspeed').addEventListener('change', (e) => set({ snowplow: { speed: Number(e.target.value) } }));
    $('s-plowcolor').addEventListener('change', (e) => set({ snowplow: { color: e.target.value } }));
    for (const b of $('plow-timer').querySelectorAll('button')) {
      b.addEventListener('click', () => set({ snowplow: { timer: Number(b.dataset.v) } }));
    }

    $('c-music').addEventListener('change', (e) => set({ music: { enabled: e.target.checked } }));
    $('s-track').addEventListener('change', (e) => set({ music: { track: Number(e.target.value), enabled: true } }));
    $('s-volume').addEventListener('input', (e) => {
      $('o-volume').textContent = Math.round(Number(e.target.value) * 100) + '%';
    });
    $('s-volume').addEventListener('change', (e) => set({ music: { volume: Number(e.target.value) } }));
    $('import').addEventListener('click', async () => {
      await api.importMusic();
      await renderTracks();
    });

    $('c-interact').addEventListener('change', (e) => set({ ui: { interact: e.target.checked } }));
    $('c-powersave').addEventListener('change', (e) => set({ ui: { powerSave: e.target.checked } }));
    $('c-autostart').addEventListener('change', (e) => set({ autostart: e.target.checked }));

    $('saver').addEventListener('click', () => api.openScreensaver());
    $('author').addEventListener('click', () => api.openAuthorPage());
    $('porter').addEventListener('click', () => api.openPorterPage());
    $('credit-author').addEventListener('click', () => api.openAuthorPage());
    $('credit-porter').addEventListener('click', () => api.openPorterPage());
    $('quit').addEventListener('click', () => api.quit());

    $('close').addEventListener('click', () => api.closePanel());
    $('pin').addEventListener('click', async () => {
      const pinned = !$('pin').classList.contains('on');
      await api.pinPanel(pinned);
      $('pin').classList.toggle('on', pinned);
    });

    $('hotkey-reset').addEventListener('click', async () => {
      settings = await api.setSettings({ hotkeys: { ...DEFAULT_HOTKEYS } });
      const fails = await api.syncHotkeys();
      paint();
      tip(fails && fails.length
        ? '已恢复默认，但部分组合被系统占用：' + fails.map((f) => f.accel).join('、')
        : '已恢复默认快捷键', fails && fails.length ? 'bad' : 'ok');
    });

    document.addEventListener('keydown', (e) => {
      if (recording) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          cancelRecord();
          return;
        }
        const accel = formatAccel(e);
        if (!accel) {
          tip('组合键需包含 Ctrl / Alt / Shift / Win，且主键为字母、数字或 F1–F12。', 'bad');
          return;
        }
        applyHotkey(accel);
        return;
      }
      if (e.key === 'Escape') api.closePanel();
    });

    api.onSettings((s) => {
      settings = s;
      paint();
      renderPets();
    });
  }

  async function boot() {
    settings = await api.getSettings();
    paint();
    renderPets();
    await renderTracks();
    bind();
  }

  boot().catch((e) => console.error('[panel] boot failed', e));
})();
