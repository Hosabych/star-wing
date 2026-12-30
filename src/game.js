// Star Wing vertical fixed-rail arcade shooter engine (60 FPS, DPR <= 2)

import {
  WORLD_W,
  WORLD_H,
  PLAYER_Y,
  PLAYER_MIN_Y,
  PLAYER_MAX_Y,
  CAMPAIGN_MAX_WAVES,
  BONUS_PERFECT_COINS,
  SECTORS,
  getShipById,
  buildWavePlan,
} from './data.js';
import { StarWingRenderer } from './renderer.js';
import { sound } from './audio.js';
import { telegram } from './telegram.js';
import { t } from './i18n.js';

const MAX_PARTICLES = 90;
const MAX_ENEMY_BULLETS = 90;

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
    this.mode = 'campaign'; // 'campaign' | 'endless' | 'daily' | 'event'
    this.activeEventId = '';
    this.activeShipId = 'viper';
    this.upgrades = { damage: 0, firerate: 0, hull: 0, coins: 0, crit: 0 };

    this.wave = 1;
    this.sector = SECTORS[0];
    this.score = 0;
    this.runCoins = 0;
    this.runKills = 0;
    this.combo = 0;
    this.maxComboThisRun = 0;
    this.comboTimer = 0;
    this.wingmen = 0;
    this.overdrive = 0; // 0..100
    this.overdriveTimer = 0; // 7s active
    this.runGraze = 0;
    this.runPerks = {};
    this.wavesClearedThisRun = 0;
    this.bonusTotal = 0;
    this.bonusKilled = 0;
    this.hitstopT = 0;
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
      targetY: PLAYER_Y,
      thrustY: 0,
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

    this.keys = { left: false, right: false, up: false, down: false };
    this.pointerActive = false;
    this.pointerLastX = 0;
    this.pointerLastY = 0;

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

  setMode(mode, eventId = '') {
    this.mode = mode;
    this.activeEventId = mode === 'event' ? eventId : '';
    if (this.state === 'menu') {
      const plan = buildWavePlan(1, mode, this.cb.getDayId(), this.activeEventId);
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
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = true;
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
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = false;
    });

    const getCanvasPos = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const s = Math.max(0.01, this.scale);
      return {
        x: (clientX - rect.left - this.offsetX) / s,
        y: (clientY - rect.top - this.offsetY) / s,
      };
    };

    const onDown = (clientX, clientY) => {
      sound.unlock();
      if (this.state !== 'playing') return;
      this.pointerActive = true;
      const pt = getCanvasPos(clientX, clientY);
      this.pointerLastX = pt.x;
      this.pointerLastY = pt.y;
    };
    const onMove = (clientX, clientY) => {
      if (!this.pointerActive || this.state !== 'playing') return;
      const pt = getCanvasPos(clientX, clientY);
      const dx = pt.x - this.pointerLastX;
      const dy = pt.y - this.pointerLastY;
      this.pointerLastX = pt.x;
      this.pointerLastY = pt.y;
      this.player.targetX = Math.max(26, Math.min(WORLD_W - 26, this.player.targetX + dx * 1.1));
      this.player.targetY = Math.max(PLAYER_MIN_Y, Math.min(PLAYER_MAX_Y, this.player.targetY + dy * 1.1));
    };
    const onUp = () => { this.pointerActive = false; };

    this.canvas.addEventListener('pointerdown', (e) => onDown(e.clientX, e.clientY));
    window.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY));
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') {
        this.pauseGame();
      }
    });
  }

  startRun(startWave = 1, { turboStart = false, eventBoost = false } = {}) {
    sound.unlock();
    this.wave = Math.max(1, startWave);
    this.score = 0;
    this.runCoins = 0;
    this.runKills = 0;
    this.combo = 0;
    this.maxComboThisRun = 0;
    this.comboTimer = 0;
    this.wingmen = eventBoost ? 1 : 0;
    this.overdrive = 0;
    this.overdriveTimer = 0;
    this.runGraze = 0;
    this.runPerks = {};
    this.wavesClearedThisRun = 0;
    this.empCharges = 1;
    this.empAdUsedThisRun = false;
    this.revivedThisRun = false;

    const ship = getShipById(this.activeShipId);
    const hullBonus = Math.floor(Number(this.upgrades.hull) || 0);
    this.player.maxHp = ship.baseHp + Math.floor((hullBonus + 1) / 2);
    this.player.maxShield = ship.baseShield + Math.floor(hullBonus / 2) + (eventBoost ? 1 : 0);
    this.player.hp = this.player.maxHp;
    this.player.shield = this.player.maxShield;
    this.player.x = WORLD_W / 2;
    this.player.y = PLAYER_Y;
    this.player.targetX = WORLD_W / 2;
    this.player.targetY = PLAYER_Y;
    this.player.thrustY = 0;
    this.player.invuln = 1.0;
    this.player.weaponType = ship.weaponStyle;
    this.player.weaponLv = 1;
    this.player.magnetTimer = 0;
    this.player.fireCd = 0.12;

    this.loadWave(this.wave, { turboStart });
  }

  loadWave(waveNum, { turboStart = false } = {}) {
    this.wave = waveNum;
    this.wavePlan = buildWavePlan(waveNum, this.mode, this.cb.getDayId(), this.activeEventId);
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
    this.bonusTotal = this.wavePlan.isBonus ? this.wavePlan.spawns.length : 0;
    this.bonusKilled = 0;
    this.state = 'playing';

    // Shield Regen perk: restore +1 shield every 2 waves
    if (this.runPerks.shield_regen && this.wavesClearedThisRun > 0 && this.wavesClearedThisRun % 2 === 0) {
      this.player.shield = Math.min(this.player.maxShield + 1, this.player.shield + 1);
    }

    if (turboStart) {
      this.applyTurboBoost();
    }
    if (this.wavePlan.isBoss) {
      sound.bossAlarm();
      if (this.cb.onBanner) this.cb.onBanner(t('bossWarning'), 'boss');
      else this.spawnText(WORLD_W / 2, 220, t('bossWarning'), '#f5b93b');
    } else if (this.wavePlan.isBonus) {
      sound.perfect();
      if (this.cb.onBanner) this.cb.onBanner(t('bonusWaveTitle'), 'bonus');
    }
    this.cb.onHudSync(this.getHudState());
  }

  applyPerk(perkId) {
    this.runPerks[perkId] = (this.runPerks[perkId] || 0) + 1;
    sound.perk();
    if (perkId === 'wingman') {
      this.wingmen = Math.min(2, this.wingmen + 1);
      if (this.wingmen >= 2 && this.cb.onMedalEvent) this.cb.onMedalEvent('twin_wingman');
    } else if (perkId === 'emp_overcharge') {
      this.empCharges = Math.min(4, this.empCharges + 1);
    } else if (perkId === 'repair_kit') {
      this.player.maxShield += 1;
      this.player.hp = Math.min(this.player.maxHp + 1, this.player.hp + 1);
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + 1);
    }
    this.cb.onHudSync(this.getHudState());
  }

  addOverdrive(amount) {
    if (this.overdriveTimer > 0) return;
    this.overdrive = Math.min(100, this.overdrive + amount);
    if (this.overdrive >= 100) {
      this.overdrive = 0;
      this.overdriveTimer = 7.0;
      sound.overdrive();
      telegram.hapticNotification('success');
      this.spawnRing(this.player.x, this.player.y, 90, '#f5b93b');
      this.spawnText(this.player.x, this.player.y - 42, t('overdriveReady'), '#f5b93b');
      if (this.cb.onMedalEvent) this.cb.onMedalEvent('overdrive');
    }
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
    this.hitstopT = 0.025;
    this.triggerShake(9, 0.32);
    this.enemyBullets = [];
    this.bossLasers = [];
    this.spawnRing(this.player.x, this.player.y, 320, '#a855f7');
    this.spawnRing(this.player.x, this.player.y, 200, '#38bdf8');
    const perkMul = 1 + (this.runPerks.emp_overcharge || 0) * 0.45;
    const empDmg = Math.round(55 * (1 + (this.upgrades.damage || 0) * 0.15) * perkMul);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      this.damageEnemy(e, e.type === 'boss' ? Math.round(empDmg * 1.4) : empDmg * 2);
    }
    if (triggerSound && this.cb.onMedalEvent) this.cb.onMedalEvent('emp_ace');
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
      wingmen: this.wingmen,
      overdrive: this.overdriveTimer > 0 ? Math.round((this.overdriveTimer / 7.0) * 100) : Math.round(this.overdrive),
      overdriveActive: this.overdriveTimer > 0,
      runGraze: this.runGraze,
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

  pushEnemyBullet(x, y, vx, vy, r = 4.2) {
    if (this.enemyBullets.length >= MAX_ENEMY_BULLETS) return;
    const waveSpd = 1 + Math.min(0.42, (this.wave - 1) * 0.025);
    const evSpd = this.activeEventId === 'bullet_storm' ? 1.3 : 1.0;
    const m = waveSpd * evSpd;
    this.enemyBullets.push({ x, y, vx: vx * m, vy: vy * m, r });
  }

  firePlayerWeapons() {
    const ship = getShipById(this.activeShipId);
    const isOd = this.overdriveTimer > 0;
    const critChance = Math.min(0.5, (this.upgrades.crit || 0) * 0.05);
    const isCrit = critChance > 0 && Math.random() < critChance;
    const pierce = Math.floor(Number(this.runPerks.pierce) || 0);
    const ironBonus = this.activeEventId === 'iron_storm' && (pierce > 0 || this.player.weaponType === 'laser') ? 1.2 : 1.0;
    const dmgBase = 12 * ship.dmgMul * (1 + (this.upgrades.damage || 0) * 0.15) * (isOd ? 1.2 : 1) * (isCrit ? 1.75 : 1) * ironBonus;
    const misMul = this.runPerks.missiles_x2 ? 2.0 : 1.0;
    const lv = this.player.weaponLv;
    const px = this.player.x;
    const py = this.player.y - 20;

    if (this.player.weaponType === 'laser') {
      const offsets = lv === 1 ? [-8, 8] : lv === 2 ? [-11, 0, 11] : lv === 3 ? [-14, -5, 5, 14] : [-16, -6, 6, 16];
      for (const ox of offsets) {
        this.bullets.push({ x: px + ox, y: py, vx: 0, vy: -640, dmg: dmgBase * 0.78, kind: 'laser', pierce, overdrive: isOd });
      }
      if (lv >= 4 || this.runPerks.missiles_x2) {
        this.bullets.push({ x: px - 18, y: py + 6, vx: -70, vy: -420, dmg: dmgBase * 0.9 * misMul, kind: 'missile', pierce: 0, overdrive: isOd });
        this.bullets.push({ x: px + 18, y: py + 6, vx: 70, vy: -420, dmg: dmgBase * 0.9 * misMul, kind: 'missile', pierce: 0, overdrive: isOd });
      }
    } else if (this.player.weaponType === 'missile') {
      this.bullets.push({ x: px - 7, y: py, vx: 0, vy: -580, dmg: dmgBase * 0.85, kind: 'spread', pierce, overdrive: isOd });
      this.bullets.push({ x: px + 7, y: py, vx: 0, vy: -580, dmg: dmgBase * 0.85, kind: 'spread', pierce, overdrive: isOd });
      const mCount = Math.min(4, lv + (this.runPerks.missiles_x2 ? 1 : 0));
      for (let i = 0; i < mCount; i++) {
        const s = (i - (mCount - 1) / 2) * 90;
        this.bullets.push({ x: px + s * 0.15, y: py + 6, vx: s, vy: -390, dmg: dmgBase * 0.95 * misMul, kind: 'missile', pierce: 0, overdrive: isOd });
      }
    } else {
      const extra = ship.id === 'nova' ? 1 : 0;
      const count = Math.min(5, lv + 1 + extra);
      for (let i = 0; i < count; i++) {
        const spreadIdx = i - (count - 1) / 2;
        const vx = spreadIdx * 66;
        this.bullets.push({ x: px + spreadIdx * 5, y: py, vx, vy: -600, dmg: dmgBase * (count >= 4 ? 0.72 : 0.88), kind: 'spread', pierce, overdrive: isOd });
      }
      if (this.runPerks.missiles_x2) {
        this.bullets.push({ x: px, y: py + 4, vx: 0, vy: -410, dmg: dmgBase * 0.9 * misMul, kind: 'missile', pierce: 0, overdrive: isOd });
      }
    }

    // Wingman drones echo shots
    if (this.wingmen > 0) {
      const offsets = this.wingmen >= 2 ? [-36, 36] : [-36];
      for (const ox of offsets) {
        this.bullets.push({ x: px + ox, y: py + 12, vx: 0, vy: -610, dmg: dmgBase * 0.62, kind: 'spread', pierce, overdrive: isOd });
      }
    }
    sound.shoot();
  }

  spawnEnemyFromPlan(sp) {
    if (sp.type === 'bonus') {
      this.enemies.push({
        type: 'bonus',
        x: sp.side < 0 ? -24 : WORLD_W + 24,
        y: sp.laneY,
        vx: sp.side < 0 ? 155 : -155,
        laneY: sp.laneY,
        phase: Math.random() * 6,
        hp: sp.hp,
        maxHp: sp.hp,
        radius: 17,
        hitFlash: 0,
      });
      return;
    }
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
        bossArchetype: sp.bossArchetype || 'dreadnought',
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
        spiralAngle: 0,
        telegraph: null,
        movePhase: 0,
        hitFlash: 0,
      });
      return;
    }
    const startX = sp.entrySide < 0 ? -30 : sp.entrySide > 0 ? WORLD_W + 30 : sp.targetX;
    const startY = sp.entrySide === 0 ? -40 : 40 + Math.random() * 80;
    const ctrlX = WORLD_W * 0.5 + (sp.entrySide || 1) * 90;
    const ctrlY = Math.min(280, sp.targetY + 115);
    this.enemies.push({
      type: sp.type,
      x: startX,
      y: startY,
      startX,
      startY,
      ctrlX,
      ctrlY,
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
      warnT: 0,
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
        this.spawnRing(e.x, e.y, e.type === 'boss' ? 120 : 52, '#f5b93b');
        if (e.type === 'boss') {
          this.hitstopT = 0.025;
          this.spawnRing(e.x - 24, e.y + 12, 74, '#ef4444');
          this.spawnRing(e.x + 26, e.y - 10, 74, '#38bdf8');
          if (this.cb.onMedalEvent) this.cb.onMedalEvent('boss_kill');
        }
        this.triggerShake(e.type === 'boss' ? 10 : 5, e.type === 'boss' ? 0.38 : 0.18);
      }

      if (e.type === 'bonus') {
        this.bonusKilled += 1;
      }

      // Combo, Overdrive charge & score
      this.combo = Math.min(35, this.combo + 1);
      if (this.combo > this.maxComboThisRun) this.maxComboThisRun = this.combo;
      if (this.combo >= 25 && this.cb.onMedalEvent) this.cb.onMedalEvent('combo_25');
      this.comboTimer = 2.6;
      this.addOverdrive(e.type === 'boss' ? 25 : e.type === 'cruiser' ? 10 : 5.5);
      const odMul = this.overdriveTimer > 0 ? 2.0 : 1.0;
      const mult = (1 + Math.min(2.0, (this.combo - 1) * 0.15)) * odMul;
      const basePts = e.type === 'boss' ? 650 : e.type === 'cruiser' ? 120 : e.type === 'bonus' ? 85 : e.type === 'interceptor' ? 65 : 40;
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

      // Tighter 3-4x slower gold economy & rarer survival drops
      this.runKills += 1;
      const ev = this.activeEventId;
      let coinDrops = 0;
      let coinVal = 1;
      if (e.type === 'boss') { coinDrops = 6; coinVal = 4; }
      else if (e.type === 'cruiser') { coinDrops = 2; coinVal = 3; }
      else if (e.type === 'bonus') { if (Math.random() < 0.45) { coinDrops = 1; coinVal = 2; } }
      else if (e.type === 'asteroid') { if (Math.random() < 0.5) { coinDrops = 1; coinVal = 1 + Math.floor(Math.random() * 2); } }
      else if (e.type === 'interceptor') { if (Math.random() < 0.45) { coinDrops = 1; coinVal = 2 + Math.floor(Math.random() * 2); } }
      else { if (Math.random() < 0.28) { coinDrops = 1; coinVal = Math.random() < 0.4 ? 2 : 1; } }

      for (let c = 0; c < coinDrops; c++) {
        this.drops.push({
          kind: 'coin',
          val: coinVal,
          x: e.x + (Math.random() - 0.5) * 24,
          y: e.y + (Math.random() - 0.5) * 16,
          vy: 76 + Math.random() * 34,
        });
      }
      const dropChance = e.type === 'boss' ? 0.85 : e.type === 'cruiser' ? 0.22 : e.type === 'asteroid' ? 0.15 : e.type === 'bonus' ? 0.08 : 0.042;
      if (Math.random() < dropChance) {
        const pool = ev === 'iron_storm'
          ? ['spread', 'laser', 'missile', 'shield', 'magnet', 'wingman']
          : ['spread', 'laser', 'missile', 'shield', 'heal', 'magnet', 'emp', 'wingman'];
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
    } else if (this.wingmen > 0) {
      this.wingmen -= 1;
      this.spawnRing(p.x - 32, p.y + 8, 38, '#f5b93b');
      this.spawnParticles(p.x - 32, p.y + 8, '#38bdf8', 14);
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
          eventId: this.activeEventId,
          wave: this.wave,
          kills: this.runKills,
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
    if (this.hitstopT > 0) {
      this.hitstopT = Math.max(0, this.hitstopT - dt);
      return;
    }

    this.waveElapsed += dt;
    this.activePlaySec += dt;
    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    }

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Full 2D flight (X & Y with normalized diagonal keyboard vector)
    const p = this.player;
    let kx = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    let ky = (this.keys.down ? 1 : 0) - (this.keys.up ? 1 : 0);
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      if (len > 1) { kx /= len; ky /= len; }
      p.targetX = Math.max(26, Math.min(WORLD_W - 26, p.targetX + kx * 330 * dt));
      p.targetY = Math.max(PLAYER_MIN_Y, Math.min(PLAYER_MAX_Y, p.targetY + ky * 310 * dt));
    }
    const prevX = p.x;
    const prevY = p.y;
    p.x += (p.targetX - p.x) * Math.min(1, dt * 18);
    p.y += (p.targetY - p.y) * Math.min(1, dt * 18);
    p.bank = (p.x - prevX) * 0.04;
    const dyFrame = prevY - p.y; // > 0 means flying forward (up)
    p.thrustY += (Math.max(-1, Math.min(1, dyFrame * 0.25)) - p.thrustY) * Math.min(1, dt * 12);
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);

    // Auto-fire (x1.45 fire rate during Overdrive)
    const ship = getShipById(this.activeShipId);
    const odRate = this.overdriveTimer > 0 ? 1.45 : 1.0;
    const fireInterval = Math.max(0.085, 0.25 / (ship.rateMul * (1 + (this.upgrades.firerate || 0) * 0.1) * odRate));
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

      if (e.type === 'bonus') {
        e.x += e.vx * dt;
        e.y = e.laneY + Math.sin(this.time * 4.5 + e.phase) * 26;
        if (e.x < -36 || e.x > WORLD_W + 36) { e.dead = true; continue; }
      } else if (e.type === 'asteroid') {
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
          const arch = e.bossArchetype || 'dreadnought';
          if (e.telegraph) {
            e.telegraph.t += dt;
            if (e.telegraph.t >= e.telegraph.dur) {
              if (e.telegraph.kind === 'laser') {
                this.bossLasers.push({ x: e.x, y: e.y + 24, angle: 0, width: e.phase2 ? 32 : 24, life: 0.45, maxLife: 0.45 });
                this.triggerShake(5, 0.16);
              } else if (e.telegraph.kind === 'prism_beams') {
                const angles = e.phase2 ? [-0.36, 0, 0.36] : [-0.28, 0.28];
                for (const ang of angles) {
                  this.bossLasers.push({ x: e.x, y: e.y + 24, angle: ang, width: 22, life: 0.45, maxLife: 0.45 });
                }
                this.triggerShake(6, 0.2);
              } else {
                const extraFan = this.activeEventId === 'bullet_storm' ? 2 : 0;
                const count = (e.phase2 ? 7 : 5) + extraFan;
                for (let k = 0; k < count; k++) {
                  const ang = Math.PI / 2 + ((k - (count - 1) / 2) * 0.22) + (arch === 'leviathan' ? Math.sin(e.spiralAngle) * 0.22 : 0);
                  this.pushEnemyBullet(e.x, e.y + 24, Math.cos(ang) * 235, Math.sin(ang) * 235, 5);
                }
                e.spiralAngle += 0.9;
              }
              e.telegraph = null;
              e.attackCd = e.phase2 ? 1.5 : 2.05;
            }
          } else {
            e.attackCd -= dt;
            if (e.attackCd <= 0) {
              if (arch === 'hive' && this.enemies.length < 7 && Math.random() < 0.5) {
                for (const ox of [-38, 38]) {
                  this.enemies.push({
                    type: 'scout', x: e.x + ox, y: e.y + 20, startX: e.x + ox, startY: e.y + 20,
                    ctrlX: e.x + ox * 1.5, ctrlY: e.y + 110, targetX: Math.max(48, Math.min(WORLD_W - 48, e.x + ox * 1.8)), targetY: e.y + 92,
                    hp: Math.max(12, Math.round(e.maxHp * 0.055)), maxHp: Math.max(12, Math.round(e.maxHp * 0.055)),
                    shieldHp: 0, maxShieldHp: 0, radius: 15, state: 'enter', t: 0, shootCd: 1.6, diveCd: 2.8, warnT: 0, hitFlash: 0,
                  });
                }
                e.attackCd = e.phase2 ? 1.7 : 2.3;
              } else if (arch === 'prism') {
                const kind = Math.random() < 0.6 ? 'prism_beams' : 'fan';
                e.telegraph = { kind, t: 0, dur: 0.9 };
              } else if (arch === 'leviathan') {
                if (e.phase2 && this.enemies.length < 5 && Math.random() < 0.35) {
                  this.spawnEnemyFromPlan({ type: 'interceptor', targetX: 90 + Math.random() * (WORLD_W - 180), targetY: 185, hp: 32, entrySide: Math.random() < 0.5 ? -1 : 1 });
                }
                e.telegraph = { kind: Math.random() < 0.35 ? 'laser' : 'fan', t: 0, dur: e.phase2 ? 0.78 : 0.92 };
              } else {
                for (const ox of [-34, 34]) {
                  const dx = p.x - (e.x + ox);
                  const dy = p.y - (e.y + 20);
                  const d = Math.hypot(dx, dy) || 1;
                  this.pushEnemyBullet(e.x + ox, e.y + 20, (dx / d) * 230, (dy / d) * 230, 4.5);
                }
                e.telegraph = { kind: Math.random() < 0.42 ? 'laser' : 'fan', t: 0, dur: e.phase2 ? 0.78 : 0.92 };
              }
            }
          }
        }
      } else {
        e.t += dt;
        if (e.state === 'enter') {
          const u = Math.min(1, e.t / 1.1);
          const inv = 1 - u;
          e.x = inv * inv * e.startX + 2 * inv * u * (e.ctrlX ?? e.targetX) + u * u * e.targetX;
          e.y = inv * inv * e.startY + 2 * inv * u * (e.ctrlY ?? e.targetY) + u * u * e.targetY;
          if (u >= 1) { e.state = 'hold'; e.t = 0; }
        } else if (e.state === 'hold') {
          const amp = e.type === 'interceptor' ? 42 : 20;
          e.x = e.targetX + Math.sin(this.time * (e.type === 'interceptor' ? 2.4 : 1.5) + e.targetY) * amp;
          e.y = e.targetY + Math.cos(this.time * 2 + e.targetX) * 8;
          e.shootCd -= dt;
          if (e.shootCd <= 0) {
            const pace = Math.max(0.65, 1 - (this.wave - 1) * 0.02);
            e.shootCd = (e.type === 'cruiser' ? 1.75 : 2.15 + Math.random() * 1.15) * pace;
            if (e.type === 'cruiser') {
              const fan = this.activeEventId === 'bullet_storm' ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.24, 0, 0.24];
              for (const da of fan) {
                this.pushEnemyBullet(e.x, e.y + 18, Math.sin(da) * 205, Math.cos(da) * 205, 4.5);
              }
            } else if (e.type === 'interceptor' && (this.wave >= 3 || this.activeEventId === 'bullet_storm')) {
              const dx = p.x - e.x;
              const dy = p.y - e.y;
              const baseAng = Math.atan2(dy, dx);
              const offsets = this.activeEventId === 'bullet_storm' ? [-0.22, 0, 0.22] : [-0.14, 0.14];
              for (const da of offsets) {
                this.pushEnemyBullet(e.x, e.y + 14, Math.cos(baseAng + da) * 215, Math.sin(baseAng + da) * 215, 4);
              }
            } else {
              const dx = p.x - e.x;
              const dy = p.y - e.y;
              const d = Math.hypot(dx, dy) || 1;
              this.pushEnemyBullet(e.x, e.y + 14, (dx / d) * 215, (dy / d) * 215, 4);
            }
          }
          if (e.type === 'scout') {
            const diveRate = this.activeEventId === 'dive_swarm' ? 1.55 : 1.18;
            e.diveCd -= dt * diveRate;
            if (e.diveCd <= 0) {
              e.state = 'dive_warn';
              e.warnT = 0.36;
            }
          }
        } else if (e.state === 'dive_warn') {
          e.warnT -= dt;
          if (e.warnT <= 0) {
            e.state = 'dive';
            const dx = p.x - e.x;
            const dy = p.y - e.y;
            const d = Math.hypot(dx, dy) || 1;
            const dSpd = this.activeEventId === 'dive_swarm' ? 285 : 250;
            e.vx = (dx / d) * dSpd;
            e.vy = Math.max(205, (dy / d) * (dSpd + 10));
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
        if (e.dead || (b.hitIds && b.hitIds.has(e))) continue;
        if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < (e.radius + (b.overdrive ? 7 : 5)) ** 2) {
          this.damageEnemy(e, b.dmg);
          this.spawnParticles(b.x, b.y, b.overdrive ? '#f5b93b' : '#fef08a', 3);
          if ((b.pierce || 0) > 0) {
            b.pierce -= 1;
            if (!b.hitIds) b.hitIds = new Set();
            b.hitIds.add(e);
          } else {
            hit = true;
            break;
          }
        }
      }
      if (hit) this.bullets.splice(i, 1);
    }

    // Update enemy bullets + Graze near-miss detection
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.y > WORLD_H + 20 || eb.x < -20 || eb.x > WORLD_W + 20) {
        this.enemyBullets.splice(i, 1);
        continue;
      }
      const d2 = (eb.x - p.x) ** 2 + (eb.y - p.y) ** 2;
      const hitR = eb.r + p.r;
      if (d2 < hitR * hitR) {
        this.enemyBullets.splice(i, 1);
        this.hurtPlayer();
      } else if (!eb.grazed && p.invuln <= 0) {
        const grazeR = hitR + 18;
        if (d2 < grazeR * grazeR) {
          eb.grazed = true;
          this.runGraze += 1;
          this.score += this.overdriveTimer > 0 ? 30 : 15;
          const evOdMul = this.activeEventId === 'bullet_storm' ? 2.0 : 1.0;
          const odAdd = (this.runPerks.graze_master ? 18 : 9) * evOdMul;
          this.addOverdrive(odAdd);
          sound.graze();
          this.spawnParticles((p.x + eb.x) * 0.5, (p.y + eb.y) * 0.5, '#fef08a', 4);
          if (this.cb.onMedalEvent) this.cb.onMedalEvent('graze');
        }
      }
    }

    // Update active boss lasers (supports vertical & angled prism beams)
    for (let i = this.bossLasers.length - 1; i >= 0; i--) {
      const lb = this.bossLasers[i];
      lb.life -= dt;
      if (p.y > lb.y) {
        const beamXAtPlayer = lb.x + Math.tan(-(lb.angle || 0)) * (p.y - lb.y);
        if (Math.abs(p.x - beamXAtPlayer) < lb.width * 0.45 + p.r) {
          this.hurtPlayer();
        }
      }
      if (lb.life <= 0) this.bossLasers.splice(i, 1);
    }

    // Update drops (magnet + magnet_coins perk; Coin Magnet now x1.5 for 5s)
    const perkCoinMul = 1 + (this.runPerks.magnet_coins || 0) * 0.2;
    const perkMagMul = 1 + (this.runPerks.magnet_coins || 0) * 0.3;
    const coinMult = (1 + (this.upgrades.coins || 0) * 0.12) * perkCoinMul * (p.magnetTimer > 0 ? 1.5 : 1);
    const magDist = (p.magnetTimer > 0 ? 180 : 72) * perkMagMul;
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
          this.runCoins += Math.max(1, Math.round((d.val || 1) * coinMult));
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
      const perkCoinMul = 1 + (this.runPerks.magnet_coins || 0) * 0.2;
      let reward = Math.round(this.wavePlan.rewardCoins * (1 + (this.upgrades.coins || 0) * 0.12) * perkCoinMul);
      const isPerfectBonus = Boolean(this.wavePlan.isBonus && this.bonusTotal > 0 && this.bonusKilled >= this.bonusTotal);
      if (isPerfectBonus) {
        reward += BONUS_PERFECT_COINS;
        sound.perfect();
        if (this.cb.onBanner) this.cb.onBanner(t('bonusPerfect'), 'bonus');
        if (this.cb.onMedalEvent) this.cb.onMedalEvent('perfect_wave');
      }
      this.runCoins += reward;
      this.score += 150 + this.wave * 25;
      this.wavesClearedThisRun += 1;
      this.state = 'victory';
      if (this.waveElapsed >= 25) this.roundsPlayed += 1;
      sound.victory();
      telegram.hapticNotification('success');
      this.cb.onRunEnd({
        victory: true,
        mode: this.mode,
        eventId: this.activeEventId,
        wave: this.wave,
        kills: this.runKills,
        score: Math.floor(this.score),
        coins: Math.floor(this.runCoins),
        canRevive: false,
        isBoss: Boolean(this.wavePlan.isBoss),
        isPerfectBonus,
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
      if (p.weaponLv >= 4 && this.cb.onMedalEvent) this.cb.onMedalEvent('weapon_lv4');
    } else if (kind === 'wingman') {
      this.wingmen = Math.min(2, this.wingmen + 1);
      if (this.wingmen >= 2 && this.cb.onMedalEvent) this.cb.onMedalEvent('twin_wingman');
    } else if (kind === 'shield') {
      p.shield = Math.min(p.maxShield + 1, p.shield + 1);
    } else if (kind === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + 1);
    } else if (kind === 'magnet') {
      p.magnetTimer = 5.0;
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
