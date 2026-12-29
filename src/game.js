// Star Wing vertical fixed-rail arcade shooter engine (60 FPS, DPR <= 2)

import {
  WORLD_W,
  WORLD_H,
  PLAYER_Y,
  CAMPAIGN_MAX_WAVES,
  SECTORS,
  getShipById,
  buildWavePlan,
} from './data.js';
import { StarWingRenderer } from './renderer.js';
import { sound } from './audio.js';
import { telegram } from './telegram.js';
import { t } from './i18n.js';

const MAX_PARTICLES = 90;

export class StarWingGame {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = callbacks;
    this.renderer = new StarWingRenderer();

    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;

    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'victory' | 'defeat'
    this.mode = 'campaign'; // 'campaign' | 'endless' | 'daily'
    this.activeShipId = 'viper';
    this.upgrades = { damage: 0, firerate: 0, hull: 0, coins: 0 };

    this.wave = 1;
    this.sector = SECTORS[0];
    this.score = 0;
    this.runCoins = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.empCharges = 1;
    this.empAdUsedThisRun = false;
    this.revivedThisRun = false;
    this.turboUsedThisWave = false;
    this.rewardWatchedThisScreen = false;
    this.waveElapsed = 0;
    this.activePlaySec = 0;
    this.roundsPlayed = 0;

    this.player = {
      x: WORLD_W / 2,
      y: PLAYER_Y,
      targetX: WORLD_W / 2,
      r: 10, // fair smaller hitbox than visual wings
      hp: 2,
      maxHp: 2,
      shield: 1,
      maxShield: 1,
      invuln: 0,
      weaponType: 'spread',
      weaponLv: 1,
      magnetTimer: 0,
      fireCd: 0,
      bank: 0,
    };

    this.enemies = [];
    this.pendingSpawns = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.bossLasers = [];
    this.drops = [];
    this.rings = [];
    this.floatingTexts = [];
    this.particlePool = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.3, size: 3, color: '#fff',
    }));
    this.particleCursor = 0;

    this.shakeTime = 0;
    this.shakeDuration = 0.2;
    this.shakeMag = 0;

    this.keys = { left: false, right: false };
    this.pointerActive = false;
    this.pointerLastX = 0;

    this.time = 0;
    this.lastTs = performance.now();
    this.bindInput();
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  setMeta({ activeShipId, upgrades }) {
    if (activeShipId) this.activeShipId = activeShipId;
    if (upgrades) this.upgrades = { ...this.upgrades, ...upgrades };
  }

  setMode(mode) {
    this.mode = mode;
    if (this.state === 'menu') {
      const plan = buildWavePlan(1, mode, this.cb.getDayId());
      this.sector = plan.sector;
    }
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = (parent ? parent.clientWidth : window.innerWidth) || 360;
    const h = (parent ? parent.clientHeight : window.innerHeight) || 640;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(w * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(h * this.dpr));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    this.scale = Math.min(w / WORLD_W, h / WORLD_H);
    this.offsetX = (w - WORLD_W * this.scale) * 0.5;
    this.offsetY = (h - WORLD_H * this.scale) * 0.5;
  }

  bindInput() {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
      if ((e.code === 'Space' || e.code === 'KeyE') && this.state === 'playing') {
        e.preventDefault();
        this.triggerEmp();
      }
      if (e.code === 'Escape' && (this.state === 'playing' || this.state === 'paused')) {
        this.togglePause();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
    });

    const getCanvasX = (clientX) => {
      const rect = this.canvas.getBoundingClientRect();
      return (clientX - rect.left - this.offsetX) / Math.max(0.01, this.scale);
    };

    const onDown = (clientX) => {
      sound.unlock();
      if (this.state !== 'playing') return;
      this.pointerActive = true;
      this.pointerLastX = getCanvasX(clientX);
    };
    const onMove = (clientX) => {
      if (!this.pointerActive || this.state !== 'playing') return;
      const nx = getCanvasX(clientX);
      const dx = nx - this.pointerLastX;
      this.pointerLastX = nx;
      this.player.targetX = Math.max(24, Math.min(WORLD_W - 24, this.player.targetX + dx * 1.12));
    };
    const onUp = () => { this.pointerActive = false; };

    this.canvas.addEventListener('pointerdown', (e) => onDown(e.clientX));
    window.addEventListener('pointermove', (e) => onMove(e.clientX));
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') {
        this.pauseGame();
      }
    });
  }

  startRun(startWave = 1, { turboStart = false } = {}) {
    sound.unlock();
    this.wave = Math.max(1, startWave);
    this.score = 0;
    this.runCoins = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.empCharges = 1;
    this.empAdUsedThisRun = false;
    this.revivedThisRun = false;

    const ship = getShipById(this.activeShipId);
    const hullBonus = Math.floor(Number(this.upgrades.hull) || 0);
    this.player.maxHp = ship.baseHp + Math.floor((hullBonus + 1) / 2);
    this.player.maxShield = ship.baseShield + Math.floor(hullBonus / 2);
    this.player.hp = this.player.maxHp;
    this.player.shield = this.player.maxShield;
    this.player.x = WORLD_W / 2;
    this.player.targetX = WORLD_W / 2;
    this.player.invuln = 1.0;
    this.player.weaponType = ship.weaponStyle;
    this.player.weaponLv = 1;
    this.player.magnetTimer = 0;
    this.player.fireCd = 0.12;

    this.loadWave(this.wave, { turboStart });
  }

  loadWave(waveNum, { turboStart = false } = {}) {
    this.wave = waveNum;
    this.wavePlan = buildWavePlan(waveNum, this.mode, this.cb.getDayId());
    this.sector = this.wavePlan.sector;
    this.pendingSpawns = this.wavePlan.spawns.map((s) => ({ ...s }));
    this.enemies = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.bossLasers = [];
    this.drops = [];
    this.rings = [];
    this.floatingTexts = [];
    this.waveElapsed = 0;
    this.turboUsedThisWave = false;
    this.rewardWatchedThisScreen = false;
    this.state = 'playing';

    if (turboStart) {
      this.applyTurboBoost();
    }
    if (this.wavePlan.isBoss) {
      sound.bossAlarm();
      this.spawnText(WORLD_W / 2, 220, t('bossWarning'), '#f5b93b');
    }
    this.cb.onHudSync(this.getHudState());
  }

  applyTurboBoost() {
    this.turboUsedThisWave = true;
    this.rewardWatchedThisScreen = true;
    this.player.weaponLv = Math.max(2, Math.min(4, this.player.weaponLv + 1));
    this.player.shield = Math.max(this.player.shield, this.player.maxShield + 1);
    this.spawnRing(this.player.x, this.player.y, 64, '#f5b93b');
    this.spawnText(this.player.x, this.player.y - 36, t('powerups.spread'), '#f5b93b');
    sound.pickup();
    telegram.hapticNotification('success');
    this.cb.onHudSync(this.getHudState());
  }

  revivePlayer() {
    if (this.revivedThisRun) return;
    this.revivedThisRun = true;
    this.rewardWatchedThisScreen = true;
    this.player.hp = Math.min(this.player.maxHp, 2);
    this.player.shield = Math.max(1, this.player.maxShield);
    this.player.invuln = 2.5;
    this.state = 'playing';
    this.fireEmpWave(false);
    this.cb.onHudSync(this.getHudState());
  }

  addEmpChargeFromAd() {
    if (this.empAdUsedThisRun) return false;
    this.empAdUsedThisRun = true;
    this.empCharges += 1;
    sound.pickup();
    this.spawnText(this.player.x, this.player.y - 34, t('powerups.emp'), '#a855f7');
    this.cb.onHudSync(this.getHudState());
    return true;
  }

  triggerEmp() {
    if (this.state !== 'playing' || this.empCharges <= 0) return false;
    this.empCharges -= 1;
    this.fireEmpWave(true);
    this.cb.onHudSync(this.getHudState());
    return true;
  }

  fireEmpWave(triggerSound = true) {
    if (triggerSound) sound.emp();
    telegram.hapticImpact('heavy');
    this.triggerShake(9, 0.32);
    this.enemyBullets = [];
    this.bossLasers = [];
    this.spawnRing(this.player.x, this.player.y, 320, '#a855f7');
    this.spawnRing(this.player.x, this.player.y, 200, '#38bdf8');
    const empDmg = Math.round(55 * (1 + (this.upgrades.damage || 0) * 0.15));
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      this.damageEnemy(e, e.type === 'boss' ? Math.round(empDmg * 1.4) : empDmg * 2);
    }
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.pointerActive = false;
    this.cb.onPauseChange(true);
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.lastTs = performance.now();
    this.cb.onPauseChange(false);
  }

  togglePause() {
    if (this.state === 'playing') this.pauseGame();
    else if (this.state === 'paused') this.resumeGame();
  }

  returnToMenu() {
    this.state = 'menu';
    this.pointerActive = false;
    this.enemies = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.bossLasers = [];
    this.drops = [];
    this.cb.onHudSync(this.getHudState());
  }

  triggerShake(mag, dur) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, dur);
    this.shakeDuration = Math.max(this.shakeDuration, dur);
  }

  spawnParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const pt = this.particlePool[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(ang) * spd;
      pt.vy = Math.sin(ang) * spd;
      pt.maxLife = 0.24 + Math.random() * 0.24;
      pt.life = pt.maxLife;
      pt.size = 2.5 + Math.random() * 3.5;
      pt.color = color;
    }
  }

  spawnRing(x, y, radius, color) {
    this.rings.push({ x, y, radius, color, life: 0.34, maxLife: 0.34 });
  }

  spawnText(x, y, text, color = '#ffffff') {
    if (this.floatingTexts.length >= 20) this.floatingTexts.shift();
    this.floatingTexts.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  }

  getHudState() {
    const boss = this.enemies.find((e) => e.type === 'boss') || null;
    return {
      state: this.state,
      mode: this.mode,
      wave: this.wave,
      sectorId: this.sector.id,
      score: Math.floor(this.score),
      runCoins: Math.floor(this.runCoins),
      combo: this.combo,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      shield: this.player.shield,
      maxShield: this.player.maxShield,
      empCharges: this.empCharges,
      canEmpAd: this.empCharges === 0 && !this.empAdUsedThisRun && this.state === 'playing',
      showTurboIngame: this.state === 'playing' && !this.turboUsedThisWave && this.waveElapsed <= 6.0,
      boss: boss ? {
        hp: Math.max(0, boss.hp),
        maxHp: boss.maxHp,
        phase2: boss.phase2,
        sectorIdx: boss.sectorIdx,
      } : null,
    };
  }

  firePlayerWeapons() {
    const ship = getShipById(this.activeShipId);
    const dmgBase = 12 * ship.dmgMul * (1 + (this.upgrades.damage || 0) * 0.15);
    const lv = this.player.weaponLv;
    const px = this.player.x;
    const py = this.player.y - 20;

    if (this.player.weaponType === 'laser') {
      const offsets = lv === 1 ? [-8, 8] : lv === 2 ? [-11, 0, 11] : lv === 3 ? [-14, -5, 5, 14] : [-16, -6, 6, 16];
      for (const ox of offsets) {
        this.bullets.push({ x: px + ox, y: py, vx: 0, vy: -640, dmg: dmgBase * 0.78, kind: 'laser' });
      }
      if (lv >= 4) {
        this.bullets.push({ x: px - 18, y: py + 6, vx: -70, vy: -420, dmg: dmgBase * 0.9, kind: 'missile' });
        this.bullets.push({ x: px + 18, y: py + 6, vx: 70, vy: -420, dmg: dmgBase * 0.9, kind: 'missile' });
      }
    } else if (this.player.weaponType === 'missile') {
      this.bullets.push({ x: px - 7, y: py, vx: 0, vy: -580, dmg: dmgBase * 0.85, kind: 'spread' });
      this.bullets.push({ x: px + 7, y: py, vx: 0, vy: -580, dmg: dmgBase * 0.85, kind: 'spread' });
      const mCount = Math.min(3, lv);
      for (let i = 0; i < mCount; i++) {
        const s = (i - (mCount - 1) / 2) * 90;
        this.bullets.push({ x: px + s * 0.15, y: py + 6, vx: s, vy: -390, dmg: dmgBase * 0.95, kind: 'missile' });
      }
    } else {
      // Spread: Nova Cruiser starts wide; levels 1 -> 4 expand up to 5 bolts
      const extra = ship.id === 'nova' ? 1 : 0;
      const count = Math.min(5, lv + 1 + extra);
      for (let i = 0; i < count; i++) {
        const spreadIdx = i - (count - 1) / 2;
        const vx = spreadIdx * 66;
        this.bullets.push({ x: px + spreadIdx * 5, y: py, vx, vy: -600, dmg: dmgBase * (count >= 4 ? 0.72 : 0.88), kind: 'spread' });
      }
    }
    sound.shoot();
  }

  spawnEnemyFromPlan(sp) {
    if (sp.type === 'asteroid') {
      this.enemies.push({
        type: 'asteroid',
        x: sp.x,
        y: -30,
        vx: (Math.random() - 0.5) * 32,
        vy: 82 + Math.random() * 44,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 2.5,
        hp: sp.hp,
        maxHp: sp.hp,
        radius: sp.radius || 20,
        hitFlash: 0,
      });
      return;
    }
    if (sp.type === 'boss') {
      this.enemies.push({
        type: 'boss',
        sectorIdx: sp.sectorIdx || 0,
        x: WORLD_W / 2,
        y: -70,
        targetX: sp.targetX,
        targetY: sp.targetY,
        hp: sp.hp,
        maxHp: sp.hp,
        radius: 44,
        phase2: false,
        state: 'enter',
        attackCd: 2.0,
        telegraph: null,
        movePhase: 0,
        hitFlash: 0,
      });
      return;
    }
    const startX = sp.entrySide < 0 ? -30 : sp.entrySide > 0 ? WORLD_W + 30 : sp.targetX;
    const startY = sp.entrySide === 0 ? -40 : 40 + Math.random() * 80;
    this.enemies.push({
      type: sp.type,
      x: startX,
      y: startY,
      startX,
      startY,
      targetX: sp.targetX,
      targetY: sp.targetY,
      hp: sp.hp,
      maxHp: sp.hp,
      shieldHp: sp.shieldHp || 0,
      maxShieldHp: sp.shieldHp || 0,
      radius: sp.type === 'cruiser' ? 24 : 18,
      state: 'enter',
      t: 0,
      shootCd: 1.4 + Math.random() * 2.0,
      diveCd: 3.2 + Math.random() * 4.0,
      hitFlash: 0,
    });
  }

  damageEnemy(e, rawDmg) {
    if (e.dead) return;
    let dmg = Math.max(1, Math.round(rawDmg));
    e.hitFlash = 0.065; // ~65ms crisp white flash
    if (e.shieldHp > 0) {
      const absorb = Math.min(e.shieldHp, dmg);
      e.shieldHp -= absorb;
      dmg -= absorb;
    }
    if (dmg > 0) e.hp -= dmg;
    sound.hit();

    if (e.type === 'boss' && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.phase2 = true;
      sound.bossAlarm();
      this.triggerShake(7, 0.25);
      this.spawnRing(e.x, e.y, 90, '#ef4444');
      this.spawnText(e.x, e.y - 36, t('bossPhase2'), '#ef4444');
    }

    if (e.hp <= 0) {
      e.dead = true;
      const isBig = e.type === 'boss' || e.type === 'cruiser';
      sound.explode(isBig);
      this.spawnParticles(e.x, e.y, e.type === 'boss' ? '#f5b93b' : '#fb7185', isBig ? 24 : 11);
      if (isBig) {
        this.spawnRing(e.x, e.y, e.type === 'boss' ? 110 : 52, '#f5b93b');
        this.triggerShake(e.type === 'boss' ? 10 : 5, e.type === 'boss' ? 0.38 : 0.18);
      }

      // Combo & score
      this.combo = Math.min(20, this.combo + 1);
      this.comboTimer = 2.6;
      const mult = 1 + Math.min(2.0, (this.combo - 1) * 0.15);
      const basePts = e.type === 'boss' ? 600 : e.type === 'cruiser' ? 120 : e.type === 'interceptor' ? 65 : 40;
      this.score += Math.round(basePts * mult);

      // Asteroid splits into 2 mini rocks once
      if (e.type === 'asteroid' && !e.isSplit && e.radius >= 17) {
        for (const dir of [-1, 1]) {
          this.enemies.push({
            type: 'asteroid',
            isSplit: true,
            x: e.x + dir * 10,
            y: e.y,
            vx: dir * (45 + Math.random() * 25),
            vy: 110 + Math.random() * 30,
            rot: Math.random() * 6,
            vrot: dir * 3.2,
            hp: Math.max(8, Math.round(e.maxHp * 0.4)),
            maxHp: Math.max(8, Math.round(e.maxHp * 0.4)),
            radius: 12,
            hitFlash: 0,
          });
        }
      }

      // Drops: coins + powerups
      const coinCount = e.type === 'boss' ? 8 : e.type === 'cruiser' ? 3 : e.type === 'asteroid' ? 2 : 1;
      for (let c = 0; c < coinCount; c++) {
        this.drops.push({
          kind: 'coin',
          x: e.x + (Math.random() - 0.5) * 24,
          y: e.y + (Math.random() - 0.5) * 16,
          vy: 76 + Math.random() * 34,
        });
      }
      const dropChance = e.type === 'boss' ? 1.0 : e.type === 'asteroid' ? 0.28 : e.type === 'cruiser' ? 0.35 : 0.08;
      if (Math.random() < dropChance) {
        const pool = ['spread', 'laser', 'missile', 'shield', 'heal', 'magnet', 'emp'];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        this.drops.push({ kind: pick, x: e.x, y: e.y, vy: 82 });
      }
    }
  }

  hurtPlayer() {
    const p = this.player;
    if (p.invuln > 0 || this.state !== 'playing') return;
    sound.hurt();
    telegram.hapticImpact('heavy');
    this.triggerShake(7, 0.24);
    this.combo = 0;
    p.invuln = 1.5;

    if (p.shield > 0) {
      p.shield -= 1;
      this.spawnRing(p.x, p.y, 44, '#38bdf8');
      this.spawnParticles(p.x, p.y, '#7dd3fc', 12);
    } else {
      p.hp -= 1;
      this.spawnParticles(p.x, p.y, '#ef4444', 16);
      if (p.hp <= 0) {
        this.state = 'defeat';
        sound.defeat();
        this.roundsPlayed += 1;
        this.cb.onRunEnd({
          victory: false,
          mode: this.mode,
          wave: this.wave,
          score: Math.floor(this.score),
          coins: Math.floor(this.runCoins),
          canRevive: !this.revivedThisRun,
          isBoss: Boolean(this.wavePlan?.isBoss),
        });
      }
    }
    this.cb.onHudSync(this.getHudState());
  }

  update(dt) {
    this.time += dt;
    this.renderer.updateStars(dt, this.state === 'playing' ? 1.0 : 0.45);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

    if (this.state !== 'playing') return;

    this.waveElapsed += dt;
    this.activePlaySec += dt;

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Player horizontal rail movement
    const p = this.player;
    const keyDir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (keyDir !== 0) {
      p.targetX = Math.max(24, Math.min(WORLD_W - 24, p.targetX + keyDir * 330 * dt));
    }
    const prevX = p.x;
    p.x += (p.targetX - p.x) * Math.min(1, dt * 18);
    p.bank = (p.x - prevX) * 0.04;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);

    // Auto-fire
    const ship = getShipById(this.activeShipId);
    const fireInterval = Math.max(0.11, 0.25 / (ship.rateMul * (1 + (this.upgrades.firerate || 0) * 0.1)));
    p.fireCd -= dt;
    if (p.fireCd <= 0) {
      p.fireCd = fireInterval;
      this.firePlayerWeapons();
    }

    // Pending enemy spawns
    for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
      if (this.waveElapsed >= this.pendingSpawns[i].delay) {
        this.spawnEnemyFromPlan(this.pendingSpawns[i]);
        this.pendingSpawns.splice(i, 1);
      }
    }

    // Update enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) { this.enemies.splice(i, 1); continue; }
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.type === 'asteroid') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.rot += e.vrot * dt;
        if (e.x < 16 || e.x > WORLD_W - 16) e.vx = -e.vx;
        if (e.y > WORLD_H + 36) { e.dead = true; continue; }
      } else if (e.type === 'boss') {
        if (e.state === 'enter') {
          e.y += (e.targetY - e.y) * Math.min(1, dt * 2.4);
          if (Math.abs(e.y - e.targetY) < 2) e.state = 'fight';
        } else {
          e.movePhase += dt * (e.phase2 ? 1.35 : 0.9);
          e.x = WORLD_W / 2 + Math.sin(e.movePhase) * 110;
          if (e.telegraph) {
            e.telegraph.t += dt;
            if (e.telegraph.t >= e.telegraph.dur) {
              if (e.telegraph.kind === 'laser') {
                this.bossLasers.push({ x: e.x, y: e.y + 24, width: e.phase2 ? 32 : 24, life: 0.45, maxLife: 0.45 });
                this.triggerShake(5, 0.16);
              } else {
                const count = e.phase2 ? 7 : 5;
                for (let k = 0; k < count; k++) {
                  const ang = Math.PI / 2 + ((k - (count - 1) / 2) * 0.24);
                  this.enemyBullets.push({ x: e.x, y: e.y + 24, vx: Math.cos(ang) * 235, vy: Math.sin(ang) * 235, r: 5 });
                }
              }
              e.telegraph = null;
              e.attackCd = e.phase2 ? 1.55 : 2.1;
            }
          } else {
            e.attackCd -= dt;
            if (e.attackCd <= 0) {
              const kind = Math.random() < 0.45 ? 'laser' : 'fan';
              e.telegraph = { kind, t: 0, dur: e.phase2 ? 0.78 : 0.95 };
            }
          }
        }
      } else {
        e.t += dt;
        if (e.state === 'enter') {
          const u = Math.min(1, e.t / 1.15);
          const ease = 1 - Math.pow(1 - u, 3);
          e.x = e.startX + (e.targetX - e.startX) * ease + Math.sin(u * Math.PI) * 32 * (e.startX < WORLD_W / 2 ? 1 : -1);
          e.y = e.startY + (e.targetY - e.startY) * ease;
          if (u >= 1) { e.state = 'hold'; e.t = 0; }
        } else if (e.state === 'hold') {
          const amp = e.type === 'interceptor' ? 42 : 20;
          e.x = e.targetX + Math.sin(this.time * (e.type === 'interceptor' ? 2.4 : 1.5) + e.targetY) * amp;
          e.y = e.targetY + Math.cos(this.time * 2 + e.targetX) * 8;
          e.shootCd -= dt;
          if (e.shootCd <= 0) {
            e.shootCd = e.type === 'cruiser' ? 2.1 : 2.6 + Math.random() * 1.4;
            if (e.type === 'cruiser') {
              for (const da of [-0.22, 0, 0.22]) {
                this.enemyBullets.push({ x: e.x, y: e.y + 18, vx: Math.sin(da) * 195, vy: Math.cos(da) * 195, r: 4.5 });
              }
            } else {
              const dx = p.x - e.x;
              const dy = p.y - e.y;
              const d = Math.hypot(dx, dy) || 1;
              this.enemyBullets.push({ x: e.x, y: e.y + 14, vx: (dx / d) * 205, vy: (dy / d) * 205, r: 4 });
            }
          }
          if (e.type === 'scout') {
            e.diveCd -= dt;
            if (e.diveCd <= 0) {
              e.state = 'dive';
              const dx = p.x - e.x;
              const dy = p.y - e.y;
              const d = Math.hypot(dx, dy) || 1;
              e.vx = (dx / d) * 230;
              e.vy = Math.max(185, (dy / d) * 240);
            }
          }
        } else if (e.state === 'dive') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.y > WORLD_H + 30) {
            e.y = -24;
            e.x = e.targetX;
            e.state = 'enter';
            e.startX = e.x;
            e.startY = e.y;
            e.t = 0;
            e.diveCd = 4.0 + Math.random() * 3.0;
          }
        }
      }

      // Collision with player
      const hitDist = e.radius * 0.78 + p.r;
      if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < hitDist * hitDist) {
        this.hurtPlayer();
        if (e.type !== 'boss') this.damageEnemy(e, 45);
      }
    }

    // Update player bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (b.kind === 'missile' && this.enemies.length > 0) {
        let best = null;
        let bestD = Infinity;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          const dx = best.x - b.x;
          const dy = best.y - b.y;
          const d = Math.hypot(dx, dy) || 1;
          b.vx += (dx / d) * 680 * dt;
          b.vy += (dy / d) * 680 * dt;
          const sp = Math.hypot(b.vx, b.vy) || 1;
          b.vx = (b.vx / sp) * 440;
          b.vy = (b.vy / sp) * 440;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -24 || b.x < -24 || b.x > WORLD_W + 24) {
        this.bullets.splice(i, 1);
        continue;
      }
      let hit = false;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < (e.radius + 5) ** 2) {
          this.damageEnemy(e, b.dmg);
          this.spawnParticles(b.x, b.y, '#fef08a', 3);
          hit = true;
          break;
        }
      }
      if (hit) this.bullets.splice(i, 1);
    }

    // Update enemy bullets
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.y > WORLD_H + 20 || eb.x < -20 || eb.x > WORLD_W + 20) {
        this.enemyBullets.splice(i, 1);
        continue;
      }
      if ((eb.x - p.x) ** 2 + (eb.y - p.y) ** 2 < (eb.r + p.r) ** 2) {
        this.enemyBullets.splice(i, 1);
        this.hurtPlayer();
      }
    }

    // Update active boss lasers
    for (let i = this.bossLasers.length - 1; i >= 0; i--) {
      const lb = this.bossLasers[i];
      lb.life -= dt;
      if (Math.abs(p.x - lb.x) < lb.width * 0.45 + p.r && p.y > lb.y) {
        this.hurtPlayer();
      }
      if (lb.life <= 0) this.bossLasers.splice(i, 1);
    }

    // Update drops (gentle magnet toward ship)
    const coinMult = (1 + (this.upgrades.coins || 0) * 0.15) * (p.magnetTimer > 0 ? 2 : 1);
    const magDist = p.magnetTimer > 0 ? 190 : 72;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < magDist) {
        d.x += (dx / dist) * 290 * dt;
        d.y += (dy / dist) * 290 * dt;
      } else {
        d.y += d.vy * dt;
      }
      if (dist < 24) {
        if (d.kind === 'coin') {
          this.runCoins += Math.max(1, Math.round(4 * coinMult));
          sound.coin();
        } else {
          this.applyDrop(d.kind);
        }
        this.drops.splice(i, 1);
        continue;
      }
      if (d.y > WORLD_H + 24) this.drops.splice(i, 1);
    }

    // Update pooled particles, rings, floating texts
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const pt = this.particlePool[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) { pt.active = false; continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt;
      if (this.rings[i].life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 34 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Wave clear check
    if (this.pendingSpawns.length === 0 && this.enemies.length === 0 && this.state === 'playing') {
      const reward = Math.round(this.wavePlan.rewardCoins * (1 + (this.upgrades.coins || 0) * 0.15));
      this.runCoins += reward;
      this.score += 150 + this.wave * 25;
      this.state = 'victory';
      if (this.waveElapsed >= 25) this.roundsPlayed += 1;
      sound.victory();
      telegram.hapticNotification('success');
      this.cb.onRunEnd({
        victory: true,
        mode: this.mode,
        wave: this.wave,
        score: Math.floor(this.score),
        coins: Math.floor(this.runCoins),
        canRevive: false,
        isBoss: Boolean(this.wavePlan.isBoss),
        isCampaignEnd: this.mode === 'campaign' && this.wave >= CAMPAIGN_MAX_WAVES,
      });
    }

    this.cb.onHudSync(this.getHudState());
  }

  applyDrop(kind) {
    const p = this.player;
    sound.pickup();
    telegram.hapticSelection();
    if (kind === 'spread' || kind === 'laser' || kind === 'missile') {
      p.weaponType = kind;
      p.weaponLv = Math.min(4, p.weaponLv + 1);
    } else if (kind === 'shield') {
      p.shield = Math.min(p.maxShield + 1, p.shield + 1);
    } else if (kind === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + 1);
    } else if (kind === 'magnet') {
      p.magnetTimer = 8.0;
    } else if (kind === 'emp') {
      this.empCharges = Math.min(3, this.empCharges + 1);
    }
    this.spawnText(p.x, p.y - 32, t(`powerups.${kind}`), '#f5b93b');
  }

  draw() {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, this.canvas.width / this.dpr, this.canvas.height / this.dpr);

    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_W, WORLD_H);
    ctx.clip();

    this.renderer.render(ctx, this, this.time);
    ctx.restore();
  }

  loop(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.update(dt);
    this.draw();
    requestAnimationFrame(this.loop);
  }
}
