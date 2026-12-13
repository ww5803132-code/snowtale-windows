'use strict';
/*
 * SnowTale for Windows — 渲染引擎
 * 由原 macOS 版（Swift + SpriteKit）的 SnowScene / SnowPhysics /
 * SnowScene+Festive / SnowScene+Buddies 移植为 Canvas 2D 实现。
 */
(function () {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function hexToRgb(hex) {
    const h = String(hex).replace('#', '');
    const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    return {
      r: parseInt(v.slice(0, 2), 16),
      g: parseInt(v.slice(2, 4), 16),
      b: parseInt(v.slice(4, 6), 16)
    };
  }

  const COL_W = 3;          // 地面积雪高度图列宽
  const SHELF_COL_W = 4;    // 窗口顶部积雪列宽
  const PILE_MAX = 52;      // 地面最大积雪厚度

  // ------------------------------------------------------------ sprites
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function makeSoftSprite() {
    const s = 32;
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2, 0, TAU);
    g.fill();
    return c;
  }

  function makeCrystalSprite() {
    const s = 64;
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    const cx = s / 2;
    const cy = s / 2;
    const R = s / 2 - 3;
    g.translate(cx, cy);
    g.strokeStyle = 'rgba(244,250,255,0.96)';
    g.lineCap = 'round';
    g.shadowColor = 'rgba(190,225,255,0.9)';
    g.shadowBlur = 4;
    g.lineWidth = 2.1;
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i * TAU) / 6);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -R);
      // 分支
      for (const t of [0.45, 0.7]) {
        const y = -R * t;
        const b = R * 0.26;
        g.moveTo(0, y);
        g.lineTo(-b, y - b * 0.9);
        g.moveTo(0, y);
        g.lineTo(b, y - b * 0.9);
      }
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(0, 0, 2.4, 0, TAU);
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.fill();
    return c;
  }

  // ------------------------------------------------------------ helpers
  function airParticle(x, y, vx, vy, life, size, color) {
    return { x, y, vx, vy, life, max: life, size, color };
  }

  // ------------------------------------------------------------ engine
  class SnowEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.W = 0;
      this.H = 0;
      this.groundY = 0;

      this.settings = {
        snow: { intensity: 320, size: 1, wind: 0.15, pile: 1 },
        windowSnow: { enabled: false },
        pets: { dog: 1, penguin: 0, deer: 0, gingerbread: 0, bear: 0, elf: 0 },
        snowplow: { enabled: true, color: 'classic', speed: 1, timer: 3 },
        lights: { enabled: true, palette: 0 },
        tree: { enabled: true },
        santa: { enabled: true },
        ui: { interact: false, powerSave: false }
      };

      this.soft = makeSoftSprite();
      this.crystal = makeCrystalSprite();

      this.flakes = [];
      this.balls = [];
      this.snowmen = [];
      this.pets = [];
      this.plows = [];
      this.gifts = [];
      this.particles = [];
      this.shelves = new Map();

      this.interact = false;
      this.dragBall = null;
      this.dragPet = null;
      this.pointer = { x: 0, y: 0, down: false, vx: 0, vy: 0, px: 0, py: 0 };

      this.plowTimer = 0;
      this.nextPlow = rand(4, 8);
      this.santaTimer = 0;
      this.nextSanta = rand(18, 34);
      this.santa = null;
      this.treeGifts = 0;
      this.treeShake = 0;

      this.lastT = 0;
      this.frameAcc = 0;
      this.resize();
    }

    resize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      this.W = w;
      this.H = h;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cols = Math.ceil(w / COL_W) + 2;
      const old = this.pile;
      this.pile = new Float32Array(cols);
      if (old && old.length) {
        const n = Math.min(old.length, cols);
        for (let i = 0; i < n; i++) this.pile[i] = old[i];
      } else {
        // 初次启动给一层已经有厚度的起伏积雪（原版长期运行后的观感）
        for (let i = 0; i < cols; i++) {
          this.pile[i] = 11 + Math.sin(i * 0.07) * 3.4 + Math.sin(i * 0.23 + 1.7) * 2.1 + Math.random() * 2;
        }
      }
      this.groundY = h;
      this.seedFlakes();
      this.rebuildPets();
    }

    setSettings(s) {
      const prevPets = JSON.stringify(this.settings.pets);
      this.settings = s;
      this.interact = !!(s.ui && s.ui.interact);
      this.seedFlakes();
      if (prevPets !== JSON.stringify(s.pets)) this.rebuildPets();
      if (!s.snowplow.enabled) this.plows.length = 0;
    }

    // -------------------------------------------------- pile helpers
    groundAt(x) {
      const i = clamp(Math.floor(x / COL_W), 0, this.pile.length - 1);
      return this.H - this.pile[i];
    }

    addToPile(x, amount) {
      const i = clamp(Math.floor(x / COL_W), 0, this.pile.length - 1);
      const cap = PILE_MAX * clamp(this.settings.snow.pile, 0.1, 2.2);
      const add = (idx, v) => {
        if (idx < 0 || idx >= this.pile.length) return;
        this.pile[idx] = Math.min(cap, this.pile[idx] + v);
      };
      add(i, amount);
      add(i - 1, amount * 0.45);
      add(i + 1, amount * 0.45);
    }

    removeFromPile(x, amount, radius) {
      const i0 = clamp(Math.floor((x - radius) / COL_W), 0, this.pile.length - 1);
      const i1 = clamp(Math.floor((x + radius) / COL_W), 0, this.pile.length - 1);
      for (let i = i0; i <= i1; i++) {
        this.pile[i] = Math.max(0, this.pile[i] - amount);
      }
    }

    // -------------------------------------------------- flakes
    layerCount() {
      const base = clamp(this.settings.snow.intensity, 0, 950);
      const factor = this.settings.ui.powerSave ? 0.45 : 1;
      return Math.round(base * factor);
    }

    makeFlake(initial) {
      const W = this.W;
      const sizeMul = clamp(this.settings.snow.size, 0.35, 2.4);
      const z = Math.random(); // 0 远 ~ 1 近
      const scale = 0.35 + z * 0.95;
      const crystal = Math.random() < (z > 0.55 ? 0.35 : 0.14);
      const r = (crystal ? rand(5, 10) : rand(1.0, 3.0)) * scale * sizeMul;
      return {
        x: rand(-20, W + 20),
        y: initial ? rand(-this.H, this.H) : rand(-80, -12),
        r,
        z,
        crystal,
        vy: (crystal ? rand(16, 34) : rand(24, 62)) * (0.6 + z * 0.9),
        vx: rand(-6, 6),
        phase: rand(0, TAU),
        amp: rand(6, 22) * (0.4 + z),
        rot: rand(0, TAU),
        vr: rand(-0.7, 0.7),
        alpha: 0.45 + z * 0.5,
        twinkle: rand(0, TAU)
      };
    }

    seedFlakes() {
      const want = this.layerCount();
      const arr = this.flakes;
      if (arr.length > want) arr.length = want;
      while (arr.length < want) arr.push(this.makeFlake(true));
    }

    // -------------------------------------------------- pets
    petDefaults() {
      return {
        dog: { w: 44, h: 32, speed: 44 },
        penguin: { w: 30, h: 40, speed: 28 },
        deer: { w: 52, h: 46, speed: 58 },
        gingerbread: { w: 34, h: 40, speed: 36 },
        bear: { w: 46, h: 38, speed: 30 },
        elf: { w: 30, h: 42, speed: 52 }
      };
    }

    rebuildPets() {
      const meta = this.petDefaults();
      const want = [];
      for (const [kind, count] of Object.entries(this.settings.pets || {})) {
        const n = clamp(Number(count) || 0, 0, 3);
        for (let i = 0; i < n; i++) want.push(kind);
      }
      const existing = new Map();
      for (const p of this.pets) {
        if (!existing.has(p.kind)) existing.set(p.kind, []);
        existing.get(p.kind).push(p);
      }
      const next = [];
      const used = new Set();
      const slots = Math.max(1, want.length);
      for (let wi = 0; wi < want.length; wi++) {
        const kind = want[wi];
        const bucket = existing.get(kind) || [];
        const found = bucket.find((p) => !used.has(p));
        if (found) {
          used.add(found);
          next.push(found);
        } else if (meta[kind]) {
          const slotX = this.W * ((wi + 0.5) / slots);
          next.push({
            kind,
            x: clamp(slotX + rand(-50, 50), 50, Math.max(60, this.W - 50)),
            y: this.H - 6,
            vx: rand(-1, 1) > 0 ? meta[kind].speed : -meta[kind].speed,
            dir: 1,
            jelly: 0,
            phase: rand(0, TAU),
            targetTimer: rand(1, 4),
            dragging: false,
            vy: 0,
            groundOffset: 0,
            hop: 0,
            blink: rand(1, 5)
          });
        }
      }
      this.pets = next;
    }

    // -------------------------------------------------- window shelves
    setWindowRects(rects) {
      const now = performance.now();
      const seen = new Set();
      for (const r of rects || []) {
        if (!r || r.w < 180 || r.h < 100) continue;
        const key = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)}`;
        seen.add(key);
        let sh = this.shelves.get(key);
        if (!sh) {
          const cols = Math.ceil(r.w / SHELF_COL_W) + 1;
          sh = { x: r.x, y: r.y, w: r.w, heights: new Float32Array(cols), last: now };
          this.shelves.set(key, sh);
        }
        sh.x = r.x;
        sh.y = r.y;
        sh.last = now;
      }
      for (const [key, sh] of [...this.shelves.entries()]) {
        if (!seen.has(key) || now - sh.last > 6000) {
          this.collapseShelf(sh);
          this.shelves.delete(key);
        }
      }
    }

    collapseShelf(sh) {
      let total = 0;
      for (let i = 0; i < sh.heights.length; i++) total += sh.heights[i];
      if (total < 2) return;
      const count = Math.min(90, Math.round(total * 3));
      for (let i = 0; i < count; i++) {
        this.particles.push(airParticle(
          sh.x + rand(0, sh.w),
          sh.y - rand(0, 8),
          rand(-40, 40),
          rand(-20, 30),
          rand(0.8, 1.8),
          rand(1.2, 3),
          'rgba(255,255,255,0.9)'
        ));
      }
    }

    shelfTopAt(x, y) {
      for (const sh of this.shelves.values()) {
        if (x >= sh.x && x <= sh.x + sh.w) {
          if (y < sh.y + 4 && y > sh.y - 34) {
            const i = clamp(Math.floor((x - sh.x) / SHELF_COL_W), 0, sh.heights.length - 1);
            return { shelf: sh, idx: i, surface: sh.y - sh.heights[i] };
          }
        }
      }
      return null;
    }

    // -------------------------------------------------- update
    update(dt) {
      const s = this.settings;
      this.updateFlakes(dt);
      this.updateBalls(dt);
      this.updateSnowmen(dt);
      this.updatePets(dt);
      this.updatePlows(dt);
      this.updateGifts(dt);
      this.updateParticles(dt);
      this.updateSanta(dt);
      if (s.tree && s.tree.enabled) this.updateTree(dt);

      // 定时铲雪车
      if (s.snowplow.enabled) {
        this.plowTimer += dt;
        if (this.plowTimer > this.nextPlow && this.plows.length === 0) {
          this.spawnPlow();
          this.plowTimer = 0;
          const base = [1, 3, 5, 10][clamp(Number(s.snowplow.timer) ?? 1, 0, 3)];
          this.nextPlow = base * 60 * 0.55 + rand(2, 6);
        }
      }

      // 定时圣诞老人
      if (s.santa.enabled) {
        this.santaTimer += dt;
        if (!this.santa && this.santaTimer > this.nextSanta) {
          this.santa = { x: -260, y: rand(60, Math.max(90, this.H * 0.22)), t: 0, phase: rand(0, TAU) };
          this.santaTimer = 0;
          this.nextSanta = rand(40, 95);
        }
      }
    }

    updateFlakes(dt) {
      const wind = clamp(this.settings.snow.wind, -1, 1);
      const arr = this.flakes;
      const H = this.H;
      for (let i = 0; i < arr.length; i++) {
        const f = arr[i];
        f.phase += dt * (0.6 + f.z);
        f.rot += f.vr * dt;
        f.x += (f.vx + wind * (18 + f.z * 46) + Math.cos(f.phase) * f.amp) * dt;
        f.y += f.vy * dt;
        f.twinkle += dt * 3;

        // 窗口顶积雪
        if (this.settings.windowSnow.enabled && this.shelves.size) {
          const hit = this.shelfTopAt(f.x, f.y);
          if (hit && f.y >= hit.surface) {
            hit.shelf.heights[hit.idx] = Math.min(22, hit.shelf.heights[hit.idx] + 0.55);
            if (hit.idx > 0) hit.shelf.heights[hit.idx - 1] = Math.min(22, hit.shelf.heights[hit.idx - 1] + 0.22);
            if (hit.idx + 1 < hit.shelf.heights.length) hit.shelf.heights[hit.idx + 1] = Math.min(22, hit.shelf.heights[hit.idx + 1] + 0.22);
            arr[i] = this.makeFlake(false);
            continue;
          }
        }

        const ground = this.groundAt(f.x);
        if (f.y + f.r >= ground) {
          this.addToPile(f.x, 0.4 + f.r * 0.09);
          // 落地暖金微闪
          if (Math.random() < 0.25) {
            this.particles.push(airParticle(f.x, ground - 1, rand(-8, 8), rand(-14, -4), rand(0.3, 0.7), rand(0.8, 1.6), 'rgba(255,226,180,0.9)'));
          }
          arr[i] = this.makeFlake(false);
          continue;
        }

        if (f.x < -40) f.x = this.W + 30;
        if (f.x > this.W + 40) f.x = -30;
        if (f.y > H + 40) arr[i] = this.makeFlake(false);
      }

      // 积雪缓慢自然压实/不超过上限
      const cap = PILE_MAX * clamp(this.settings.snow.pile, 0.1, 2.2);
      if ((performance.now() | 0) % 8 === 0) {
        for (let i = 0; i < this.pile.length; i++) if (this.pile[i] > cap) this.pile[i] = cap;
      }
    }

    // 某个球在 (x,y) 处可落脚的支撑面：地面或其它球的顶部
    solidTop(x, y, r, ignore) {
      let top = this.groundAt(x);
      let owner = null;
      for (const o of this.balls) {
        if (o === ignore || o.remove || o === this.dragBall) continue;
        if (o.y < y + 2) continue;                       // 只考虑在下方（屏幕 y 更大＝更靠下）的球
        if (Math.abs(o.x - x) > (o.r + r) * 0.78) continue;
        const t = o.y - o.r;
        if (t < top) { top = t; owner = o; }
      }
      return { top, owner };
    }

    updateBalls(dt) {
      for (const b of this.balls) {
        if (b === this.dragBall) continue;
        if (!b.landed) {
          b.vy += 980 * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          const { top, owner } = this.solidTop(b.x, b.y, b.r, b);
          if (b.y + b.r >= top) {
            if (Math.abs(b.vy) > 340) {
              // 重摔碎裂
              this.burst(b.x, top, b.r, true);
              b.remove = true;
              continue;
            }
            b.y = top - b.r;
            b.vy = 0;
            b.vx *= 0.5;
            b.landed = true;
            b.stacked = owner;
            this.removeFromPile(b.x, b.r * 0.1, b.r * 0.7);
          }
        } else if (b.stacked && !b.stacked.remove) {
          const o = b.stacked;
          b.x = o.x;
          b.y = o.y - o.r - b.r;
        } else {
          b.stacked = null;
          b.x += b.vx * dt;
          b.vx *= 0.96;
          b.y = this.groundAt(b.x) - b.r;
        }
      }

      // 三球成雪人：沿 stacked 支撑链计数
      const alive = this.balls.filter((b) => !b.remove);
      const consumed = new Set();
      for (const b of alive) {
        if (consumed.has(b)) continue;
        const chain = [b];
        let cur = b;
        const guard = new Set([b]);
        while (cur.stacked && !guard.has(cur.stacked) && !consumed.has(cur.stacked)) {
          cur = cur.stacked;
          guard.add(cur);
          chain.push(cur);
        }
        if (chain.length >= 3) {
          const parts = chain.slice(0, 3);
          const bottom = parts[parts.length - 1];
          const total = parts.reduce((a, p) => a + p.r, 0);
          this.snowmen.push({
            x: bottom.x,
            y: bottom.y + bottom.r,
            r: Math.max(19, total / 2.1),
            born: performance.now(),
            scarf: randInt(0, 3)
          });
          for (const p of parts) { p.remove = true; consumed.add(p); }
        }
      }

      this.balls = this.balls.filter((b) => !b.remove);
      if (this.balls.length > 40) this.balls.splice(0, this.balls.length - 40);
    }

    burst(x, y, r, soft) {
      const n = soft ? 26 : 14;
      for (let i = 0; i < n; i++) {
        this.particles.push(airParticle(
          x + rand(-r, r), y + rand(-r, r),
          rand(-140, 140), rand(-260, -40),
          rand(0.4, 1.1), rand(1, 2.6) * (r / 14),
          'rgba(255,255,255,0.94)'
        ));
      }
    }

    updateSnowmen(dt) {
      const life = 26000;
      for (const sm of this.snowmen) {
        sm.y = this.groundAt(sm.x);
        const age = performance.now() - sm.born;
        if (age > life) sm.alpha = Math.max(0, 1 - (age - life) / 2500);
      }
      this.snowmen = this.snowmen.filter((s) => s.alpha !== 0).slice(-6);
    }

    updatePets(dt) {
      const groundFor = (p) => this.groundAt(p.x) - p.groundOffset;
      for (const p of this.pets) {
        p.phase += dt * 3.2;
        p.jelly = Math.sin(p.phase) * 0.06;
        p.blink -= dt;
        if (p.blink < 0) p.blink = rand(2, 6);

        if (p.dragging) {
          const tx = this.pointer.x;
          const ty = this.pointer.y;
          p.x += (tx - p.x) * Math.min(1, dt * 14);
          p.y += (ty - p.y) * Math.min(1, dt * 14);
          p.vx = (tx - p.x) * 4;
          continue;
        }

        p.vy += 900 * dt;
        p.y += p.vy * dt;
        const gy = groundFor(p);
        if (p.y >= gy) {
          p.y = gy;
          if (p.vy > 260) {
            p.hop = 0.18;
            this.burst(p.x, p.y, 8, false);
          }
          p.vy = 0;
        }

        p.targetTimer -= dt;
        if (p.targetTimer < 0) {
          p.targetTimer = rand(1.2, 4.5);
          p.vx = rand(-1, 1) > 0 ? rand(20, 70) : rand(-70, -20);
          if (Math.random() < 0.2) p.vy = -rand(180, 320);
        }
        const meta = this.petDefaults()[p.kind];
        const speedCap = (meta ? meta.speed : 40) * 1.35;
        p.vx = clamp(p.vx, -speedCap, speedCap);
        p.x += p.vx * dt;
        p.dir = p.vx >= 0 ? 1 : -1;

        const margin = 30;
        if (p.x < margin) { p.x = margin; p.vx = Math.abs(p.vx); }
        if (p.x > this.W - margin) { p.x = this.W - margin; p.vx = -Math.abs(p.vx); }

        if (p.hop > 0) p.hop = Math.max(0, p.hop - dt);
      }
    }

    spawnPlow() {
      const s = this.settings.snowplow;
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.plows.push({
        x: dir === 1 ? -170 : this.W + 170,
        y: this.H - 26,
        dir,
        speed: (145 + rand(0, 40)) * clamp(Number(s.speed) || 1, 0.2, 3),
        color: s.color || 'classic',
        wheel: 0
      });
    }

    updatePlows(dt) {
      const cap = PILE_MAX * clamp(this.settings.snow.pile, 0.1, 2.2);
      const pushed = [];
      for (const pl of this.plows) {
        pl.wheel += dt * 9;
        pl.x += pl.dir * pl.speed * dt;
        // 清雪
        const halfW = 78;
        const i0 = clamp(Math.floor((pl.x - halfW) / COL_W), 0, this.pile.length - 1);
        const i1 = clamp(Math.floor((pl.x + halfW) / COL_W), 0, this.pile.length - 1);
        for (let i = i0; i <= i1; i++) {
          if (this.pile[i] <= 0) continue;
          const snowAmt = this.pile[i];
          this.pile[i] = Math.max(0, this.pile[i] - snowAmt * Math.min(1, dt * 7));
          if (Math.random() < 0.3) {
            this.particles.push(airParticle(
              i * COL_W + rand(-3, 3), this.H - snowAmt,
              pl.dir * rand(40, 170), rand(-220, -60),
              rand(0.5, 1.2), rand(1, 2.8),
              'rgba(255,255,255,0.9)'
            ));
          }
        }
        // 越过边缘 → 抛雪坠落
        if ((pl.dir === 1 && pl.x > this.W + 180) || (pl.dir === -1 && pl.x < -180)) pushed.push(pl);
      }
      if (pushed.length) this.plows = this.plows.filter((p) => !pushed.includes(p));
    }

    updateGifts(dt) {
      for (const g of this.gifts) {
        g.vy += 620 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.rot += g.vr * dt;
        if (g.y > this.groundAt(g.x) - 6) {
          g.y = this.groundAt(g.x) - 6;
          g.vy *= -0.36;
          g.vx *= 0.7;
          if (Math.abs(g.vy) < 40) { g.rest = true; g.vy = 0; g.vx = 0; }
        }
      }
      this.gifts = this.gifts.filter((g) => !g.rest || performance.now() - (g.landedAt || (g.landedAt = performance.now())) < 9000);
    }

    updateParticles(dt) {
      for (const p of this.particles) {
        p.life -= dt;
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > this.H) p.life = 0;
      }
      if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
      this.particles = this.particles.filter((p) => p.life > 0);
    }

    updateSanta(dt) {
      if (!this.santa) return;
      const st = this.santa;
      st.t += dt;
      st.x += 165 * dt;
      st.y += Math.sin(st.t * 1.6 + st.phase) * 14 * dt;
      if (Math.random() < 0.35) {
        this.gifts.push({
          x: st.x - 30, y: st.y + 18,
          vx: rand(-40, 40), vy: rand(20, 70),
          rot: rand(0, TAU), vr: rand(-2, 2),
          size: rand(8, 14),
          color: pick(['#d93a3a', '#2f8f56', '#e5b23a', '#3a6fd9', '#c95bb0'])
        });
      }
      if (st.x > this.W + 320) this.santa = null;
    }

    updateTree(dt) {
      if (this.treeShake > 0) {
        this.treeShake = Math.max(0, this.treeShake - dt);
        if (this.treeShake <= 0 && this.treeGifts > 0) {
          this.treeGifts = 0;
          for (let i = 0; i < 6; i++) {
            this.gifts.push({
              x: this.W * 0.08 + rand(-20, 20), y: this.H - 120,
              vx: rand(-90, 90), vy: rand(-120, -30),
              rot: rand(0, TAU), vr: rand(-3, 3), size: rand(7, 12),
              color: pick(['#d93a3a', '#2f8f56', '#e5b23a', '#3a6fd9'])
            });
          }
        }
      }
      if (this.treeGifts >= 6 && this.treeShake === 0) this.treeShake = 0.8;
    }

    // -------------------------------------------------- interaction
    onPointerDown(x, y) {
      if (!this.interact) return;
      const ground = this.groundAt(x);
      // 先看宠物
      for (const p of this.pets) {
        const meta = this.petDefaults()[p.kind];
        if (Math.abs(x - p.x) < meta.w * 0.6 && Math.abs(y - p.y) < meta.h * 0.8) {
          p.dragging = true;
          this.dragPet = p;
          document.body.classList.add('grabbing');
          return;
        }
      }
      // 再看雪球
      for (const b of this.balls) {
        if (Math.hypot(x - b.x, y - b.y) < b.r + 10) {
          this.dragBall = b;
          b.landed = false;
          b.stacked = null;
          document.body.classList.add('grabbing');
          return;
        }
      }
      // 在雪面附近滚动新雪球
      if (Math.abs(y - ground) < 55 && ground < this.H) {
        const b = { x, y: ground - 10, r: 9, vx: 0, vy: 0, landed: false, spin: 0 };
        this.balls.push(b);
        this.dragBall = b;
        document.body.classList.add('grabbing');
      }
    }

    onPointerMove(x, y) {
      const p = this.pointer;
      p.vx = x - p.x;
      p.vy = y - p.y;
      p.x = x;
      p.y = y;

      if (this.dragBall) {
        const b = this.dragBall;
        const dx = x - b.x;
        b.x = x;
        const ground = this.groundAt(x);
        if (y < ground - b.r) {
          b.y = y;
          b.landed = false;
        } else {
          b.y = ground - b.r;
          b.landed = true;
          // 滚动吸收积雪，雪球变大
          const grow = Math.min(0.35, Math.abs(dx) * 0.02);
          b.r = Math.min(28, b.r + grow * 0.25);
          this.removeFromPile(x, Math.abs(dx) * 0.02, b.r * 0.6);
          b.spin = (b.spin || 0) + dx * 0.06;
        }
      }

      if (this.dragPet) {
        this.dragPet.x = x;
        this.dragPet.y = y;
      }

      if (this.interact) {
        // 鼠标横向划过积雪 → 滚出小雪球
        if (!this.dragBall && !this.dragPet && Math.random() < 0.08) {
          const ground = this.groundAt(x);
          if (Math.abs(y - ground) < 12 && this.pile[clamp(Math.floor(x / COL_W), 0, this.pile.length - 1)] > 3) {
            this.removeFromPile(x, 0.8, 6);
          }
        }
      }
    }

    onPointerUp() {
      document.body.classList.remove('grabbing');
      if (this.dragBall) {
        const b = this.dragBall;
        b.landed = false;
        b.vx = clamp(this.pointer.vx * 26, -900, 900);
        b.vy = clamp(this.pointer.vy * 26, -900, 300);
        this.dragBall = null;
      }
      if (this.dragPet) {
        const p = this.dragPet;
        p.dragging = false;
        p.vx = clamp(this.pointer.vx * 18, -500, 500);
        p.vy = clamp(this.pointer.vy * 18, -600, 200);
        this.dragPet = null;
      }
    }

    // -------------------------------------------------- draw
    drawBackgroundLayer() {
      const ctx = this.ctx;
      const s = this.settings;

      if (s.tree && s.tree.enabled) this.drawTree(ctx);

      if (s.windowSnow.enabled) {
        for (const sh of this.shelves.values()) {
          ctx.save();
          ctx.fillStyle = 'rgba(250,252,255,0.92)';
          ctx.beginPath();
          const y0 = sh.y;
          ctx.moveTo(sh.x, y0);
          for (let i = 0; i < sh.heights.length; i++) {
            const px = sh.x + i * SHELF_COL_W;
            ctx.lineTo(px, y0 - sh.heights[i]);
          }
          ctx.lineTo(sh.x + sh.w, y0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      this.drawPile(ctx);
    }

    drawPile(ctx) {
      const pile = this.pile;
      const W = this.W;
      const H = this.H;
      let maxH = 1;
      for (let i = 0; i < pile.length; i++) if (pile[i] > maxH) maxH = pile[i];
      ctx.save();
      const grd = ctx.createLinearGradient(0, H - maxH - 2, 0, H);
      grd.addColorStop(0, 'rgba(255,255,255,0.98)');
      grd.addColorStop(0.55, 'rgba(240,246,255,0.96)');
      grd.addColorStop(1, 'rgba(222,234,250,0.94)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(0, H + 2);
      for (let i = 0; i < pile.length; i++) {
        const x = i * COL_W;
        const y = H - pile[i];
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W + 2, H + 2);
      ctx.closePath();
      ctx.fill();

      // 雪面高光
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < pile.length; i++) {
        const x = i * COL_W;
        const y = H - pile[i];
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawSnowmen(ctx) {
      for (const sm of this.snowmen) {
        const alpha = sm.alpha == null ? 1 : sm.alpha;
        if (alpha <= 0) continue;
        const r = sm.r;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(sm.x, sm.y);
        const scarfColors = ['#d93a3a', '#2f8f56', '#3a6fd9', '#c95bb0'];
        const scarf = scarfColors[sm.scarf % scarfColors.length];
        // 影
        ctx.fillStyle = 'rgba(120,150,190,0.22)';
        ctx.beginPath();
        ctx.ellipse(0, 2, r * 1.5, r * 0.3, 0, 0, TAU);
        ctx.fill();
        // 三球
        const balls = [
          { dx: 0, dy: -r * 0.6, rr: r * 0.72 },
          { dx: 0, dy: -r * 1.55, rr: r * 0.55 },
          { dx: 0, dy: -r * 2.25, rr: r * 0.4 }
        ];
        for (const b of balls) {
          const g = ctx.createRadialGradient(b.dx - b.rr * 0.35, b.dy - b.rr * 0.4, b.rr * 0.15, b.dx, b.dy, b.rr);
          g.addColorStop(0, 'rgba(255,255,255,1)');
          g.addColorStop(1, 'rgba(214,228,244,1)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(b.dx, b.dy, b.rr, 0, TAU);
          ctx.fill();
        }
        // 围巾
        ctx.fillStyle = scarf;
        ctx.beginPath();
        ctx.ellipse(0, -r * 1.95, r * 0.52, r * 0.14, 0, 0, TAU);
        ctx.fill();
        ctx.fillRect(r * 0.28, -r * 1.95, r * 0.16, r * 0.75);
        // 眼睛 & 胡萝卜鼻
        ctx.fillStyle = '#2b2b33';
        ctx.beginPath();
        ctx.arc(-r * 0.14, -r * 2.36, r * 0.062, 0, TAU);
        ctx.arc(r * 0.14, -r * 2.36, r * 0.062, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#f08a24';
        ctx.beginPath();
        ctx.moveTo(0, -r * 2.28);
        ctx.lineTo(r * 0.42, -r * 2.2);
        ctx.lineTo(0, -r * 2.14);
        ctx.closePath();
        ctx.fill();
        // 纽扣
        ctx.fillStyle = '#3a3a45';
        for (const dy of [-r * 1.62, -r * 1.4, -r * 0.72]) {
          ctx.beginPath();
          ctx.arc(0, dy, r * 0.055, 0, TAU);
          ctx.fill();
        }
        // 树枝手臂
        ctx.strokeStyle = '#7a5a3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 1.6);
        ctx.lineTo(-r * 1.25, -r * 2.1);
        ctx.moveTo(r * 0.5, -r * 1.6);
        ctx.lineTo(r * 1.25, -r * 2.05);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawBalls(ctx) {
      for (const b of this.balls) {
        const g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.15, b.x, b.y, b.r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.7, '#f2f7ff');
        g.addColorStop(1, '#c9d9ee');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // 颗粒感
        ctx.fillStyle = 'rgba(180,200,225,0.35)';
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + (b.spin || 0);
          ctx.beginPath();
          ctx.arc(b.x + Math.cos(a) * b.r * 0.5, b.y + Math.sin(a) * b.r * 0.5, b.r * 0.09, 0, TAU);
          ctx.fill();
        }
      }
    }

    drawPets(ctx) {
      for (const p of this.pets) {
        const meta = this.petDefaults()[p.kind];
        const w = meta.w;
        const h = meta.h;
        const squash = 1 + (p.hop || 0) * 0.6 + (p.dragging ? 0.08 : 0);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(p.dir * (1 / squash) * 1.04, squash);
        ctx.translate(0, 0);
        // 影子
        if (!p.dragging) {
          ctx.fillStyle = 'rgba(110,140,180,0.2)';
          ctx.beginPath();
          ctx.ellipse(0, 1, w * 0.42, 4.5, 0, 0, TAU);
          ctx.fill();
        }
        ctx.translate(0, -h / 2);
        this['drawPet_' + p.kind](ctx, w, h, p);
        ctx.restore();
      }
    }

    drawPet_dog(ctx, w, h, p) {
      const body = '#c98a5a';
      const light = '#e6b98c';
      // 身体
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 2, w * 0.4, h * 0.36, 0, 0, TAU);
      ctx.fill();
      // 腿
      ctx.fillStyle = '#a86e46';
      const legSwing = Math.sin(p.phase * 1.6) * 3;
      ctx.fillRect(-w * 0.26, h * 0.2, 5, 8 + legSwing);
      ctx.fillRect(w * 0.18, h * 0.2, 5, 8 - legSwing);
      // 头
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(w * 0.28, -h * 0.2, h * 0.28, 0, TAU);
      ctx.fill();
      // 耳朵
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(w * 0.18, -h * 0.42, 5, 9, -0.4, 0, TAU);
      ctx.fill();
      // 鼻子 & 眼睛
      ctx.fillStyle = '#2b2b33';
      ctx.beginPath();
      ctx.arc(w * 0.52, -h * 0.16, 2.4, 0, TAU);
      ctx.fill();
      if (p.blink > 0.15) {
        ctx.beginPath();
        ctx.arc(w * 0.36, -h * 0.26, 1.9, 0, TAU);
        ctx.fill();
      }
      // 尾巴
      ctx.strokeStyle = body;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-w * 0.38, -h * 0.05);
      ctx.quadraticCurveTo(-w * 0.55, -h * 0.35 + Math.sin(p.phase * 3) * 5, -w * 0.46, -h * 0.5);
      ctx.stroke();
      // 圣诞帽
      ctx.fillStyle = '#d93a3a';
      ctx.beginPath();
      ctx.moveTo(w * 0.08, -h * 0.44);
      ctx.lineTo(w * 0.5, -h * 0.44);
      ctx.lineTo(w * 0.3, -h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(w * 0.3, -h * 0.74, 3.2, 0, TAU);
      ctx.fill();
    }

    drawPet_penguin(ctx, w, h, p) {
      ctx.fillStyle = '#2b3140';
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.42, h * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f4f7fb';
      ctx.beginPath();
      ctx.ellipse(w * 0.04, h * 0.06, w * 0.28, h * 0.3, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2b3140';
      ctx.beginPath();
      ctx.arc(w * 0.04, -h * 0.3, w * 0.3, 0, TAU);
      ctx.fill();
      // 眼睛
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(w * 0.16, -h * 0.33, 3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(w * 0.17, -h * 0.33, 1.6, 0, TAU);
      ctx.fill();
      // 喙
      ctx.fillStyle = '#f0a12a';
      ctx.beginPath();
      ctx.moveTo(w * 0.3, -h * 0.28);
      ctx.lineTo(w * 0.46, -h * 0.24);
      ctx.lineTo(w * 0.3, -h * 0.2);
      ctx.closePath();
      ctx.fill();
      // 翅
      ctx.fillStyle = '#22283a';
      ctx.beginPath();
      ctx.ellipse(-w * 0.32, h * 0.04, 5, h * 0.25, 0.3, 0, TAU);
      ctx.fill();
      // 围巾
      ctx.fillStyle = '#2f8f56';
      ctx.fillRect(-w * 0.22, -h * 0.16, w * 0.5, 5);
    }

    drawPet_deer(ctx, w, h, p) {
      ctx.fillStyle = '#a9793f';
      ctx.beginPath();
      ctx.ellipse(-w * 0.05, h * 0.08, w * 0.36, h * 0.28, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8c5f2d';
      const swing = Math.sin(p.phase * 1.8) * 3;
      ctx.fillRect(-w * 0.28, h * 0.22, 5, 9 + swing);
      ctx.fillRect(w * 0.06, h * 0.22, 5, 9 - swing);
      ctx.fillRect(w * 0.24, h * 0.2, 5, 9 - swing);
      // 头
      ctx.fillStyle = '#b98a4c';
      ctx.beginPath();
      ctx.arc(w * 0.32, -h * 0.16, h * 0.22, 0, TAU);
      ctx.fill();
      // 鹿角
      ctx.strokeStyle = '#6d4a22';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(w * 0.3, -h * 0.34);
      ctx.lineTo(w * 0.24, -h * 0.58);
      ctx.moveTo(w * 0.26, -h * 0.46);
      ctx.lineTo(w * 0.16, -h * 0.52);
      ctx.moveTo(w * 0.36, -h * 0.34);
      ctx.lineTo(w * 0.44, -h * 0.58);
      ctx.moveTo(w * 0.4, -h * 0.46);
      ctx.lineTo(w * 0.5, -h * 0.5);
      ctx.stroke();
      // 红鼻子
      ctx.fillStyle = '#e8452f';
      ctx.beginPath();
      ctx.arc(w * 0.5, -h * 0.14, 3, 0, TAU);
      ctx.fill();
      // 铃铛项圈
      ctx.strokeStyle = '#d9b23a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w * 0.32, -h * 0.02, 7, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }

    drawPet_gingerbread(ctx, w, h, p) {
      ctx.fillStyle = '#b6752c';
      // 头
      ctx.beginPath();
      ctx.arc(0, -h * 0.28, w * 0.3, 0, TAU);
      ctx.fill();
      // 身体
      ctx.beginPath();
      ctx.roundRect(-w * 0.26, -h * 0.06, w * 0.52, h * 0.4, 5);
      ctx.fill();
      // 手脚
      ctx.beginPath();
      ctx.roundRect(-w * 0.44, -h * 0.02, w * 0.18, h * 0.1, 4);
      ctx.roundRect(w * 0.26, -h * 0.02, w * 0.18, h * 0.1, 4);
      ctx.roundRect(-w * 0.2, h * 0.3, w * 0.14, h * 0.12, 4);
      ctx.roundRect(w * 0.06, h * 0.3, w * 0.14, h * 0.12, 4);
      ctx.fill();
      // 糖霜
      ctx.fillStyle = '#fff6e6';
      ctx.beginPath();
      ctx.arc(-w * 0.1, -h * 0.3, 1.7, 0, TAU);
      ctx.arc(w * 0.1, -h * 0.3, 1.7, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#fff6e6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -h * 0.4, w * 0.26, 0.25, Math.PI - 0.25);
      ctx.stroke();
      // 纽扣
      ctx.fillStyle = '#d93a3a';
      for (const dy of [0.06, 0.16, 0.26]) {
        ctx.beginPath();
        ctx.arc(0, h * dy, 1.8, 0, TAU);
        ctx.fill();
      }
    }

    drawPet_bear(ctx, w, h, p) {
      ctx.fillStyle = '#f0f4f9';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.04, w * 0.4, h * 0.34, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w * 0.24, -h * 0.24, h * 0.26, 0, TAU);
      ctx.fill();
      // 耳
      ctx.beginPath();
      ctx.arc(w * 0.1, -h * 0.44, h * 0.11, 0, TAU);
      ctx.arc(w * 0.4, -h * 0.42, h * 0.11, 0, TAU);
      ctx.fill();
      // 眼鼻
      ctx.fillStyle = '#2b2b33';
      ctx.beginPath();
      ctx.arc(w * 0.18, -h * 0.28, 1.9, 0, TAU);
      ctx.arc(w * 0.34, -h * 0.28, 1.9, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w * 0.28, -h * 0.16, 2.4, 0, TAU);
      ctx.fill();
      // 蓝围巾
      ctx.fillStyle = '#3a6fd9';
      ctx.fillRect(w * 0.02, -h * 0.06, w * 0.44, 5);
      ctx.fillRect(w * 0.1, 0, 5, h * 0.2);
      // 腿
      ctx.fillStyle = '#e3ebf5';
      ctx.beginPath();
      ctx.ellipse(-w * 0.2, h * 0.32, w * 0.12, h * 0.07, 0, 0, TAU);
      ctx.ellipse(w * 0.2, h * 0.32, w * 0.12, h * 0.07, 0, 0, TAU);
      ctx.fill();
    }

    drawPet_elf(ctx, w, h, p) {
      // 斗篷
      ctx.fillStyle = '#2f8f56';
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.1);
      ctx.lineTo(-w * 0.4, h * 0.4);
      ctx.lineTo(w * 0.4, h * 0.4);
      ctx.closePath();
      ctx.fill();
      // 头
      ctx.fillStyle = '#f3c9a6';
      ctx.beginPath();
      ctx.arc(0, -h * 0.28, w * 0.26, 0, TAU);
      ctx.fill();
      // 帽子
      ctx.fillStyle = '#d93a3a';
      ctx.beginPath();
      ctx.moveTo(-w * 0.26, -h * 0.34);
      ctx.lineTo(w * 0.26, -h * 0.34);
      ctx.lineTo(w * 0.05, -h * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(w * 0.05, -h * 0.81, 3, 0, TAU);
      ctx.fill();
      // 眼
      ctx.fillStyle = '#2b2b33';
      ctx.beginPath();
      ctx.arc(-w * 0.09, -h * 0.28, 1.5, 0, TAU);
      ctx.arc(w * 0.09, -h * 0.28, 1.5, 0, TAU);
      ctx.fill();
      // 腰带
      ctx.fillStyle = '#d9b23a';
      ctx.fillRect(-w * 0.3, h * 0.14, w * 0.6, 4);
    }

    drawPlows(ctx) {
      const palettes = {
        classic: { body: '#f2c53d', trim: '#c98f16', cab: '#3a4658' },
        xmas: { body: '#c8322f', trim: '#2f8f56', cab: '#3a4658' },
        gingerbread: { body: '#a9713d', trim: '#f0d6b0', cab: '#6b4a2a' },
        ice: { body: '#8fd6ee', trim: '#e9f8ff', cab: '#3a6fd9' }
      };
      for (const pl of this.plows) {
        const c = palettes[pl.color] || palettes.classic;
        ctx.save();
        ctx.translate(pl.x, pl.y);
        if (pl.dir < 0) ctx.scale(-1, 1);
        // 影子
        ctx.fillStyle = 'rgba(90,120,160,0.22)';
        ctx.beginPath();
        ctx.ellipse(0, 22, 74, 7, 0, 0, TAU);
        ctx.fill();
        // 车体
        const g = ctx.createLinearGradient(0, -30, 0, 16);
        g.addColorStop(0, '#ffffff55');
        g.addColorStop(0.15, c.body);
        g.addColorStop(1, c.trim);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(-62, -26, 118, 36, 8);
        ctx.fill();
        // 驾驶室
        ctx.fillStyle = c.cab;
        ctx.beginPath();
        ctx.roundRect(18, -50, 38, 30, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(180,225,255,0.85)';
        ctx.beginPath();
        ctx.roundRect(24, -45, 26, 18, 4);
        ctx.fill();
        // 铲刀
        ctx.fillStyle = '#dfe8f4';
        ctx.beginPath();
        ctx.moveTo(-62, 4);
        ctx.lineTo(-96, 16);
        ctx.lineTo(-96, -6);
        ctx.lineTo(-62, -14);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#aebfd2';
        ctx.lineWidth = 2;
        ctx.stroke();
        // 彩灯
        if (this.settings.lights.enabled) {
          const cols = ['#ff5b5b', '#ffe066', '#5bd6ff', '#7dffa8'];
          for (let i = 0; i < 5; i++) {
            ctx.fillStyle = cols[i % 4];
            ctx.beginPath();
            ctx.arc(-50 + i * 22, -28, 2.6, 0, TAU);
            ctx.fill();
          }
        }
        // 轮子
        ctx.fillStyle = '#2c3340';
        for (const wx of [-42, 26]) {
          ctx.beginPath();
          ctx.arc(wx, 14, 12, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = '#8899ad';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let k = 0; k < 4; k++) {
            const a = pl.wheel + (k * Math.PI) / 2;
            ctx.moveTo(wx, 14);
            ctx.lineTo(wx + Math.cos(a) * 9, 14 + Math.sin(a) * 9);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawTree(ctx) {
      const baseX = this.W * 0.075;
      const baseY = this.H - 12;
      const grow = 1 + Math.min(1, this.treeGifts / 6) * 0.18;
      const h = 118 * grow;
      const w = 62 * grow;
      const shake = this.treeShake > 0 ? Math.sin(performance.now() / 45) * 3 : 0;
      ctx.save();
      ctx.translate(baseX + shake, baseY);
      // 树影
      ctx.fillStyle = 'rgba(90,120,160,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 6, w * 0.75, 7, 0, 0, TAU);
      ctx.fill();
      // 树干
      ctx.fillStyle = '#7a5636';
      ctx.fillRect(-6, -14, 12, 16);
      // 三层树冠
      for (let i = 0; i < 3; i++) {
        const t = i / 3;
        const cw = w * (1 - t * 0.34);
        const chH = h * 0.46;
        const cy = -h * 0.16 - i * h * 0.27;
        const grd = ctx.createLinearGradient(-cw, cy, cw, cy - chH);
        grd.addColorStop(0, '#1f6b45');
        grd.addColorStop(1, '#2f8f56');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(-cw, cy);
        ctx.lineTo(0, cy - chH);
        ctx.lineTo(cw, cy);
        ctx.closePath();
        ctx.fill();
        // 挂饰
        const cols = ['#ff5b5b', '#ffe066', '#5bd6ff', '#ffb3e6'];
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = cols[(i + k) % 4];
          ctx.beginPath();
          ctx.arc(-cw * 0.45 + k * cw * 0.45, cy - chH * 0.28 - k * 4, 2.6, 0, TAU);
          ctx.fill();
        }
      }
      // 树顶星
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 9 : 4;
        const x = Math.cos(a) * r;
        const y = -h * 1.02 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      // 挂上的礼物
      for (let i = 0; i < Math.min(this.treeGifts, 6); i++) {
        const ang = (i / 6) * Math.PI * 2;
        const rr = w * 0.5;
        ctx.save();
        ctx.translate(Math.cos(ang) * rr * 0.7, -h * 0.4 + Math.sin(ang) * 12);
        ctx.fillStyle = pick(['#d93a3a', '#2f8f56', '#e5b23a', '#3a6fd9']);
        ctx.beginPath();
        ctx.roundRect(-5, -5, 10, 10, 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    drawLights(ctx) {
      const palettes = [
        ['#ff5b5b', '#ffe066', '#5bd6ff', '#7dffa8'],
        ['#ff8a5b', '#ffd166', '#f4a8ff', '#9be7ff'],
        ['#ff5470', '#ffffff', '#54d1ff', '#ffe066'],
        ['#c8ff54', '#54ffb5', '#54b5ff', '#ff54c8']
      ];
      const ls = this.settings.lights;
      const cols = palettes[clamp(Number(ls.palette) || 0, 0, 3)];
      // 亮度 0 ~ 1.5：0 = 熄灯（只剩灯壳），1 = 默认，>1 = 更亮更晕
      const B = clamp(Number(ls.brightness ?? 1), 0, 1.5);
      // 闪烁频率 0 ~ 3 倍速：0 = 常亮不闪，1 = 原设计
      const blinkSpeed = clamp(Number(ls.blink ?? 1), 0, 3);
      const cap = Math.min(1, B);
      const step = 46;
      const y0 = 6;
      const sag = 16;

      ctx.save();
      // 挂线
      ctx.strokeStyle = `rgba(60,80,60,${0.25 + 0.32 * cap})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = -step; x <= this.W + step; x += step) {
        const t = ((x / step) % 2 + 2) % 2;
        const yy = y0 + Math.sin(t * Math.PI) * sag;
        if (x === -step) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();

      const now = performance.now() / 1000;
      const off = B <= 0.02;
      let i = 0;
      for (let x = -step; x <= this.W + step; x += step) {
        const t = ((x / step) % 2 + 2) % 2;
        const yy = y0 + Math.sin(t * Math.PI) * sag;
        const c = cols[i % cols.length];
        const rgb = hexToRgb(c);
        const breathe = blinkSpeed <= 0.001
          ? 1
          : 0.58 + 0.42 * Math.sin(now * 2.2 * blinkSpeed + i * 0.7);

        if (off) {
          // 熄灯：只留暗色灯泡外壳
          ctx.fillStyle = 'rgba(38,46,58,0.55)';
          ctx.beginPath();
          ctx.ellipse(x, yy + 3, 3.6, 5.4, 0, 0, TAU);
          ctx.fill();
          i++;
          continue;
        }

        // 外发光（半径和强度随亮度上升）
        const glowR = 8 + 17 * B;
        const glow = ctx.createRadialGradient(x, yy + 3, 0, x, yy + 3, glowR);
        glow.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.16 + 0.34 * B) * breathe})`);
        glow.addColorStop(0.45, `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.08 + 0.16 * B) * breathe})`);
        glow.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, yy + 3, glowR, 0, TAU);
        ctx.fill();

        // 灯泡本体：亮度低时颜色压暗，高时保持原色并叠高光
        const k = 0.32 + 0.68 * cap;
        ctx.globalAlpha = Math.min(1, 0.28 + 0.78 * B) * (0.72 + 0.28 * breathe);
        ctx.shadowColor = c;
        ctx.shadowBlur = 3 + 15 * B;
        ctx.fillStyle = `rgb(${Math.round(rgb.r * k)},${Math.round(rgb.g * k)},${Math.round(rgb.b * k)})`;
        ctx.beginPath();
        ctx.ellipse(x, yy + 3, 3.4 + 1.1 * cap, 5.2 + 1.5 * cap, 0, 0, TAU);
        ctx.fill();

        // 灯芯高光
        ctx.globalAlpha = Math.min(1, 0.15 + 0.55 * B);
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.ellipse(x, yy + 1.2, 1.1 + 0.6 * cap, 1.7 + 0.8 * cap, 0, 0, TAU);
        ctx.fill();

        ctx.globalAlpha = 1;
        i++;
      }
      ctx.restore();
    }

    drawSanta(ctx) {
      const st = this.santa;
      if (!st) return;
      ctx.save();
      ctx.translate(st.x, st.y);
      // 雪橇
      ctx.fillStyle = '#b5342f';
      ctx.beginPath();
      ctx.moveTo(-46, 6);
      ctx.quadraticCurveTo(-10, 20, 34, 10);
      ctx.lineTo(34, 0);
      ctx.lineTo(-46, -4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e8c04a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-48, 10);
      ctx.quadraticCurveTo(-6, 26, 38, 12);
      ctx.stroke();
      // 圣诞老人
      ctx.fillStyle = '#d93a3a';
      ctx.beginPath();
      ctx.ellipse(-14, -8, 11, 9, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f3c9a6';
      ctx.beginPath();
      ctx.arc(-14, -18, 6.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(-19, -14, 4, 0, TAU);
      ctx.fill();
      // 帽子
      ctx.fillStyle = '#d93a3a';
      ctx.beginPath();
      ctx.moveTo(-20, -22);
      ctx.lineTo(-8, -22);
      ctx.lineTo(-24, -32);
      ctx.closePath();
      ctx.fill();
      // 礼物袋
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.ellipse(4, -6, 8, 10, 0.2, 0, TAU);
      ctx.fill();
      // 驯鹿
      for (let i = 0; i < 4; i++) {
        const dx = 46 + i * 34;
        const dy = Math.sin(performance.now() / 320 + i) * 4;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.fillStyle = '#8c5f2d';
        ctx.beginPath();
        ctx.ellipse(0, 0, 13, 7, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(12, -6, 4.6, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#6d4a22';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(10, -9); ctx.lineTo(8, -16);
        ctx.moveTo(8, -13); ctx.lineTo(4, -15);
        ctx.moveTo(14, -9); ctx.lineTo(17, -16);
        ctx.stroke();
        // 腿
        ctx.strokeStyle = '#7a4f24';
        ctx.lineWidth = 2;
        const s = Math.sin(performance.now() / 140 + i * 2) * 3;
        ctx.beginPath();
        ctx.moveTo(-7, 5); ctx.lineTo(-9 + s, 14);
        ctx.moveTo(7, 5); ctx.lineTo(9 - s, 14);
        ctx.stroke();
        // 红鼻子
        ctx.fillStyle = '#ff3b30';
        ctx.beginPath();
        ctx.arc(17, -6, 2.2, 0, TAU);
        ctx.fill();
        // 缰绳
        ctx.strokeStyle = 'rgba(240,220,160,0.7)';
        ctx.beginPath();
        ctx.moveTo(-34 + (i === 0 ? 0 : 0), 2);
        ctx.lineTo(dx - 14, 0);
        ctx.stroke();
        ctx.restore();
      }
      // 拖尾雪花
      ctx.restore();
    }

    drawGifts(ctx) {
      for (const g of this.gifts) {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.rot);
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.roundRect(-g.size / 2, -g.size / 2, g.size, g.size, 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -g.size / 2);
        ctx.lineTo(0, g.size / 2);
        ctx.moveTo(-g.size / 2, 0);
        ctx.lineTo(g.size / 2, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawFlakes(ctx) {
      for (const f of this.flakes) {
        ctx.globalAlpha = f.alpha;
        if (f.crystal) {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rot);
          const s = (f.r * 2) / this.crystal.width;
          ctx.scale(s, s);
          ctx.drawImage(this.crystal, -this.crystal.width / 2, -this.crystal.height / 2);
          ctx.restore();
        } else {
          const size = f.r * 4;
          ctx.drawImage(this.soft, f.x - size / 2, f.y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
    }

    drawParticles(ctx) {
      for (const p of this.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    draw() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.W, this.H);

      this.drawBackgroundLayer();
      this.drawParticles(ctx);
      this.drawSnowmen(ctx);
      this.drawBalls(ctx);
      this.drawPets(ctx);
      this.drawPlows(ctx);
      this.drawGifts(ctx);
      this.drawFlakes(ctx);
      if (this.settings.lights.enabled) this.drawLights(ctx);
      this.drawSanta(ctx);
    }

    frame(ts) {
      if (!this.lastT) this.lastT = ts;
      let dt = (ts - this.lastT) / 1000;
      this.lastT = ts;
      if (dt > 0.1) dt = 0.1;
      if (this.settings.ui.powerSave) {
        this.frameAcc += dt;
        if (this.frameAcc < 1 / 30) {
          this.draw();
          requestAnimationFrame((t) => this.frame(t));
          return;
        }
        dt = this.frameAcc;
        this.frameAcc = 0;
      }
      this.update(dt);
      this.draw();
      requestAnimationFrame((t) => this.frame(t));
    }
  }

  window.SnowEngine = SnowEngine;
})();
