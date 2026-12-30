import './style.css';
import confetti from 'canvas-confetti';
import { telegram } from './telegram.js';
import { sound } from './audio.js';
import { getLang, setLang, t } from './i18n.js';
import {
  SHIPS,
  UPGRADE_DEFS,
  PERK_DEFS,
  MEDAL_DEFS,
  WEEKLY_MILESTONES,
  CAMPAIGN_MAX_WAVES,
  AD_UPGRADE_DAILY_CAP,
  getUpgradeCost,
  getAdStepsForUpgrade,
  getShipById,
  getSectorForWave,
  getActiveWeeklyEvent,
  getTimeUntilSundayReset,
} from './data.js';
import { StarWingGame } from './game.js';
import { showRewardedAd, showInterstitialIfReady, isAdBusy } from './adsgram.js';
import {
  getUtcDayId,
  getHubPlayerId,
  logHubPlayOncePerDay,
  submitStarWingScore,
  fetchStarWingLeaderboard,
  saveStarWingCloudState,
  loadStarWingCloudState,
  mergeCloudProgress,
} from './supabase.js';

const SAVE_KEY = 'star_wing_progress_v1';
const $ = (id) => document.getElementById(id);

function maybeInitErudaDebug() {
  try {
    const qs = new URLSearchParams(window.location.search);
    const tgStart = String(window.Telegram?.WebApp?.initDataUnsafe?.start_param || '');
    const startApp = String(qs.get('startapp') || '');
    if (qs.get('debug') === '1' || /debug/i.test(startApp) || /debug/i.test(tgStart)) {
      import('eruda')
        .then((m) => {
          const eruda = m && (m.default || m);
          if (eruda && typeof eruda.init === 'function') eruda.init();
        })
        .catch(() => {});
    }
  } catch { /* ignore */ }
}

function fireConfetti(count = 48) {
  try {
    if (document.hidden) return;
    confetti({
      particleCount: count,
      spread: 68,
      startVelocity: 30,
      origin: { y: 0.62 },
      colors: ['#f5b93b', '#38bdf8', '#4ade80', '#fb7185', '#fef3c7'],
      disableForReducedMotion: true,
    });
  } catch { /* ignore */ }
}

function registerServiceWorker() {
  try {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  } catch { /* ignore */ }
}

function defaultProgress() {
  return {
    maxWave: 1,
    endlessBestWave: 0,
    bestScore: 0,
    coins: 0,
    upgrades: { damage: 0, firerate: 0, hull: 0, coins: 0, crit: 0 },
    ships: ['viper'],
    activeShip: 'viper',
    adShipProgress: 0,
    adShipTwinProgress: 0,
    adUpgradeProgress: {},
    adUpgradeDay: '',
    adUpgradeDailyUsed: 0,
    dailyLastDay: '',
    dailyCompleted: 0,
    weeklyEventId: '',
    weeklyEventKills: 0,
    weeklyEventBestWave: 0,
    weeklyEventClaims: [],
    medals: [],
    totalGraze: 0,
    bossesKilled: 0,
    overdrivesTriggered: 0,
    updatedAt: 0,
  };
}

function loadLocalProgress() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultProgress();
    const p = JSON.parse(raw);
    return mergeCloudProgress(defaultProgress(), p);
  } catch {
    return defaultProgress();
  }
}

let progress = loadLocalProgress();
let selectedMode = 'campaign';
let lastRunSummary = null;
let doubledThisResult = false;
let cloudSaveTimer = null;
let toastTimer = null;
let bannerTimer = null;
let perkRerollUsed = false;
let currentPerkChoices = [];

function showStageBanner(text, kind = 'bonus') {
  const el = $('stage-banner');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('hidden', 'boss');
  if (kind === 'boss') el.classList.add('boss');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

function awardMedal(medalId) {
  if (!Array.isArray(progress.medals)) progress.medals = [];
  if (progress.medals.includes(medalId)) return false;
  const def = MEDAL_DEFS.find((m) => m.id === medalId);
  if (!def) return false;
  progress.medals.push(medalId);
  progress.coins += def.reward;
  const info = t(`medals.${medalId}`);
  showToast(`🏅 ${t('medalUnlocked')}: ${info.name} (+${def.reward} 🪙)`);
  fireConfetti(40);
  persistProgress(true);
  return true;
}

function handleMedalEvent(evt) {
  if (evt === 'graze') {
    progress.totalGraze = (progress.totalGraze || 0) + 1;
    if (progress.totalGraze >= 100) awardMedal('graze_100');
  } else if (evt === 'boss_kill') {
    progress.bossesKilled = (progress.bossesKilled || 0) + 1;
    if (progress.bossesKilled >= 3) awardMedal('boss_slayer_3');
  } else if (evt === 'overdrive') {
    progress.overdrivesTriggered = (progress.overdrivesTriggered || 0) + 1;
    if (progress.overdrivesTriggered >= 5) awardMedal('overdrive_5');
  } else {
    awardMedal(evt);
  }
}

function persistProgress(syncCloud = false) {
  progress.updatedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch { /* ignore */ }
  if (syncCloud) {
    clearTimeout(cloudSaveTimer);
    cloudSaveTimer = setTimeout(() => {
      saveStarWingCloudState(progress);
      submitStarWingScore(progress);
    }, 350);
  }
}

function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}

// Init platform
maybeInitErudaDebug();
telegram.init();
registerServiceWorker();
document.documentElement.lang = getLang();

if (telegram.fromHub) {
  $('btn-back')?.classList.remove('hidden');
}

const game = new StarWingGame($('game-canvas'), {
  getDayId: () => getUtcDayId(),
  onHudSync: (hud) => renderHud(hud),
  onPauseChange: (paused) => {
    $('modal-pause')?.classList.toggle('hidden', !paused);
  },
  onBanner: (text, kind) => showStageBanner(text, kind),
  onMedalEvent: (evt) => handleMedalEvent(evt),
  onRunEnd: (summary) => handleRunEnd(summary),
});
game.setMeta({ activeShipId: progress.activeShip, upgrades: progress.upgrades });

function renderHud(hud) {
  $('hud-wave').textContent = `${t('wave')} ${hud.wave}`;
  $('hud-score').textContent = hud.score.toLocaleString();
  $('hud-coins').textContent = (progress.coins + (hud.state === 'playing' ? hud.runCoins : 0)).toLocaleString();

  const comboEl = $('hud-combo');
  if (hud.combo >= 2 && hud.state === 'playing') {
    comboEl.textContent = `x${hud.combo}`;
    comboEl.classList.remove('hidden');
  } else {
    comboEl.classList.add('hidden');
  }

  const hpRow = $('hud-hp-row');
  let pips = '';
  for (let i = 0; i < hud.maxHp; i++) {
    pips += `<span class="hp-pip ${i < hud.hp ? 'hull' : ''}"></span>`;
  }
  for (let i = 0; i < Math.max(hud.maxShield, hud.shield); i++) {
    pips += `<span class="hp-pip ${i < hud.shield ? 'shield' : ''}"></span>`;
  }
  hpRow.innerHTML = pips;

  const isPlaying = hud.state === 'playing';
  const odTrack = $('overdrive-track');
  const odFill = $('overdrive-fill');
  if (odTrack && odFill) {
    odTrack.classList.toggle('hidden', !isPlaying);
    odFill.style.width = `${Math.max(0, Math.min(100, hud.overdrive || 0))}%`;
    odFill.classList.toggle('active', Boolean(hud.overdriveActive));
  }
  $('btn-pause').classList.toggle('hidden', !isPlaying);
  $('combat-controls').classList.toggle('hidden', !isPlaying);
  $('btn-turbo-ingame').classList.toggle('hidden', !hud.showTurboIngame);

  $('emp-count').textContent = String(hud.empCharges);
  $('btn-emp').disabled = hud.empCharges <= 0;
  $('btn-emp-ad').classList.toggle('hidden', !hud.canEmpAd);

  const bossBar = $('boss-bar');
  if (hud.boss && isPlaying) {
    bossBar.classList.remove('hidden');
    const names = t('bossNames');
    $('boss-name').textContent = names[hud.boss.sectorIdx % names.length] || 'Boss';
    $('boss-phase-tag').classList.toggle('hidden', !hud.boss.phase2);
    $('boss-phase-tag').textContent = t('bossPhase2');
    const pct = hud.boss.maxHp > 0 ? Math.max(0, Math.min(100, (hud.boss.hp / hud.boss.maxHp) * 100)) : 0;
    $('boss-fill').style.width = `${pct}%`;
  } else {
    bossBar.classList.add('hidden');
  }
}

function syncWeeklyEventRollover() {
  const active = getActiveWeeklyEvent();
  if (progress.weeklyEventId !== active.weekId) {
    progress.weeklyEventId = active.weekId;
    progress.weeklyEventKills = 0;
    progress.weeklyEventBestWave = 0;
    progress.weeklyEventClaims = [];
  }
  return active;
}

function getTodayAdUpgradeUsed() {
  const today = getUtcDayId();
  if (progress.adUpgradeDay !== today) {
    progress.adUpgradeDay = today;
    progress.adUpgradeDailyUsed = 0;
  }
  return Math.max(0, Math.floor(Number(progress.adUpgradeDailyUsed) || 0));
}

function renderMenu() {
  const ev = syncWeeklyEventRollover();
  const evInfo = t(`events.${ev.id}`);
  $('lbl-ev-banner-tag').textContent = `${ev.ico} ${t('eventBannerTag')}`;
  $('menu-ev-name').textContent = evInfo.name;
  $('menu-ev-timer').textContent = getTimeUntilSundayReset();

  const sector = getSectorForWave(selectedMode === 'campaign' ? progress.maxWave : 1);
  const sectorNames = t('sectors');
  $('menu-sector-badge').textContent = `${t('sector')} ${sector.id + 1} · ${sectorNames[sector.id] || ''}`;
  $('menu-sub').textContent = selectedMode === 'daily' && progress.dailyLastDay === getUtcDayId()
    ? t('dailyDoneHint')
    : t('menuSub');

  if (selectedMode === 'endless') {
    $('menu-best-wave').textContent = `${progress.endlessBestWave || 0}`;
  } else if (selectedMode === 'daily') {
    $('menu-best-wave').textContent = `${progress.dailyCompleted || 0}`;
  } else {
    $('menu-best-wave').textContent = `${Math.min(progress.maxWave, CAMPAIGN_MAX_WAVES)}/${CAMPAIGN_MAX_WAVES}`;
  }
  $('menu-best-score').textContent = (progress.bestScore || 0).toLocaleString();
  $('menu-active-ship').textContent = getShipById(progress.activeShip).id === 'twinfang'
    ? 'Twin-Fang'
    : getShipById(progress.activeShip).id === 'nova'
      ? 'Nova'
      : 'Viper';
  $('hud-coins').textContent = (progress.coins || 0).toLocaleString();
}

function applyTranslations() {
  $('lbl-hub').textContent = t('hub');
  $('tab-campaign').textContent = t('tabCampaign');
  $('tab-endless').textContent = t('tabEndless');
  $('tab-daily').textContent = t('tabDaily');
  $('lbl-best-wave').textContent = t('bestWave');
  $('lbl-best-score').textContent = t('bestScore');
  $('lbl-active-ship').textContent = t('activeShip');
  $('btn-play').textContent = t('play');
  $('lbl-turbo-menu').textContent = t('turboMenu');
  $('lbl-turbo-ingame').textContent = t('turboIngame');
  $('lbl-hangar').textContent = t('hangar');
  $('lbl-invite').textContent = t('invite');
  $('lbl-controls-hint').textContent = t('controlsHint');
  $('lbl-pause-title').textContent = t('pauseTitle');
  $('btn-resume').textContent = t('resume');
  $('btn-pause-restart').textContent = t('restart');
  $('btn-pause-menu').textContent = t('toMenu');
  $('lbl-res-wave').textContent = t('resWave');
  $('lbl-res-score').textContent = t('resScore');
  $('lbl-res-coins').textContent = t('resCoins');
  $('btn-revive-ad').textContent = t('reviveAd');
  $('btn-double-ad').textContent = t('doubleAd');
  $('btn-result-menu').textContent = t('hangarMenu');
  $('lbl-emp-ad').textContent = t('empAd');
  $('lbl-hangar-title').textContent = t('hangarTitle');
  $('htab-ships').textContent = t('shipsTab');
  $('htab-upgrades').textContent = t('upgradesTab');
  $('htab-medals').textContent = `${t('medalsTab')} (${(progress.medals || []).length}/${MEDAL_DEFS.length})`;
  $('lbl-perk-title').textContent = t('perkTitle');
  $('lbl-perk-sub').textContent = t('perkSub');
  $('btn-perk-reroll').textContent = t('perkRerollAd');
  $('btn-event-play').textContent = t('eventPlayBtn');
  $('btn-event-boost-ad').textContent = t('eventBoostAdBtn');
  $('lbl-lb-title').textContent = t('lbTitle');
  $('lbl-settings-title').textContent = t('settingsTitle');
  $('lbl-sound-setting').textContent = t('soundSetting');
  $('lbl-lang-setting').textContent = t('langSetting');
  $('lbl-settings-note').textContent = t('settingsNote');
  $('btn-sound-toggle').textContent = sound.enabled ? t('soundOn') : t('soundOff');
  $('btn-sound-toggle').classList.toggle('active', sound.enabled);
  $('btn-lang-uk').classList.toggle('active', getLang() === 'uk');
  $('btn-lang-en').classList.toggle('active', getLang() === 'en');
  renderMenu();
}

function handleRunEnd(summary) {
  lastRunSummary = summary;
  doubledThisResult = false;
  let celebrate = false;

  progress.coins += summary.coins;
  if (summary.score > (progress.bestScore || 0)) {
    progress.bestScore = summary.score;
    celebrate = true;
  }

  if (summary.mode === 'event') {
    syncWeeklyEventRollover();
    progress.weeklyEventKills = (progress.weeklyEventKills || 0) + Math.max(0, Math.floor(Number(summary.kills) || 0));
    const clearedW = summary.victory ? summary.wave : Math.max(0, summary.wave - 1);
    if (clearedW > (progress.weeklyEventBestWave || 0)) {
      progress.weeklyEventBestWave = clearedW;
    }
    if (summary.victory && summary.isBoss) celebrate = true;
  } else if (summary.victory) {
    if (summary.mode === 'campaign') {
      const nextUnlock = Math.min(CAMPAIGN_MAX_WAVES, summary.wave + 1);
      if (nextUnlock > progress.maxWave) progress.maxWave = nextUnlock;
      if (summary.isCampaignEnd) awardMedal('all_sectors');
      if (summary.isBoss || summary.isCampaignEnd || summary.isPerfectBonus) celebrate = true;
    } else if (summary.mode === 'endless') {
      if (summary.wave > (progress.endlessBestWave || 0)) {
        progress.endlessBestWave = summary.wave;
        celebrate = true;
      }
      if (summary.wave >= 10) awardMedal('endless_10');
    } else if (summary.mode === 'daily') {
      const today = getUtcDayId();
      if (progress.dailyLastDay !== today) {
        progress.dailyLastDay = today;
        progress.dailyCompleted = (progress.dailyCompleted || 0) + 1;
        celebrate = true;
      }
      awardMedal('daily_hero');
    }
  }

  if (celebrate) fireConfetti(54);
  persistProgress(true);
  renderMenu();

  // Populate Result Modal
  $('result-badge').textContent = summary.victory
    ? (summary.mode === 'daily'
        ? t('dailyComplete')
        : summary.isCampaignEnd
          ? t('campaignComplete')
          : summary.isBoss
            ? t('bossDefeated')
            : t('waveCleared'))
    : t('defeat');
  $('result-title').textContent = summary.victory ? t('victory') : t('defeat');
  $('res-wave').textContent = String(summary.wave);
  $('res-score').textContent = summary.score.toLocaleString();
  $('res-coins').textContent = `+${summary.coins}`;

  $('btn-revive-ad').classList.toggle('hidden', !summary.canRevive);
  $('btn-double-ad').classList.toggle('hidden', summary.coins <= 0);
  $('btn-double-ad').disabled = false;
  $('btn-result-next').textContent = summary.victory && summary.mode !== 'daily' && !summary.isCampaignEnd
    ? t('nextWave')
    : t('tryAgain');

  $('modal-result').classList.remove('hidden');
}

function launchPlay({ turboStart = false, modeOverride = null, eventBoost = false } = {}) {
  $('overlay-menu').classList.add('hidden');
  $('modal-result').classList.add('hidden');
  $('modal-pause').classList.add('hidden');
  $('modal-event').classList.add('hidden');
  logHubPlayOncePerDay();
  const mode = modeOverride || selectedMode;
  const ev = mode === 'event' ? syncWeeklyEventRollover() : null;
  const startWave = mode === 'campaign' ? Math.min(progress.maxWave, CAMPAIGN_MAX_WAVES) : 1;
  game.setMeta({ activeShipId: progress.activeShip, upgrades: progress.upgrades });
  game.setMode(mode, ev ? ev.id : '');
  game.startRun(startWave, { turboStart, eventBoost });
}

/* ================= Hangar Modal ================= */
function renderHangar() {
  $('hangar-coins').textContent = (progress.coins || 0).toLocaleString();

  // Ships list
  const shipsBox = $('hangar-ships-list');
  shipsBox.innerHTML = '';
  for (const sh of SHIPS) {
    const owned = progress.ships.includes(sh.id);
    const active = progress.activeShip === sh.id;
    const info = t(`ships.${sh.id}`);
    const row = document.createElement('div');
    row.className = `hangar-item${active ? ' active-ship' : ''}`;

    const left = document.createElement('div');
    left.className = 'hi-info';
    left.innerHTML = `<div class="hi-title">${info.name}</div><div class="hi-desc">${info.desc}</div>`;

    const acts = document.createElement('div');
    acts.className = 'hi-actions';

    if (owned) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-cta${active ? ' gold' : ''}`;
      btn.textContent = active ? t('selected') : t('select');
      btn.disabled = active;
      btn.addEventListener('click', () => {
        sound.unlock(); sound.click();
        progress.activeShip = sh.id;
        game.setMeta({ activeShipId: sh.id });
        persistProgress(true);
        renderHangar();
        renderMenu();
      });
      acts.appendChild(btn);
    } else {
      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'mini-cta gold';
      buyBtn.textContent = `${sh.cost} 🪙`;
      buyBtn.addEventListener('click', () => {
        sound.unlock(); sound.click();
        if (progress.coins < sh.cost) { showToast(t('notEnoughCoins')); return; }
        progress.coins -= sh.cost;
        if (!progress.ships.includes(sh.id)) progress.ships.push(sh.id);
        if (progress.ships.length >= SHIPS.length) awardMedal('ship_collector');
        progress.activeShip = sh.id;
        game.setMeta({ activeShipId: sh.id });
        fireConfetti(56);
        persistProgress(true);
        renderHangar();
        renderMenu();
      });
      acts.appendChild(buyBtn);

      if (sh.adsNeed > 0) {
        const progKey = sh.id === 'twinfang' ? 'adShipTwinProgress' : 'adShipProgress';
        const adBtn = document.createElement('button');
        adBtn.type = 'button';
        adBtn.className = 'mini-cta ad';
        adBtn.textContent = `${t('unlockAd')} ${progress[progKey] || 0}/${sh.adsNeed}`;
        adBtn.addEventListener('click', async () => {
          if (isAdBusy()) return;
          sound.unlock(); sound.click();
          adBtn.disabled = true;
          try {
            const res = await showRewardedAd();
            if (!res.done) { showToast(t('adUnavailable')); return; }
            progress[progKey] = Math.min(sh.adsNeed, (progress[progKey] || 0) + 1);
            if (progress[progKey] >= sh.adsNeed) {
              if (!progress.ships.includes(sh.id)) progress.ships.push(sh.id);
              if (progress.ships.length >= SHIPS.length) awardMedal('ship_collector');
              progress.activeShip = sh.id;
              game.setMeta({ activeShipId: sh.id });
              fireConfetti(60);
            }
            persistProgress(true);
            renderHangar();
            renderMenu();
          } finally {
            adBtn.disabled = false;
          }
        });
        acts.appendChild(adBtn);
      }
    }

    row.appendChild(left);
    row.appendChild(acts);
    shipsBox.appendChild(row);
  }

  // Upgrades list (5 upgrades: Gold OR AD · X/Y with daily cap 6/day)
  const usedToday = getTodayAdUpgradeUsed();
  const adCapEl = $('hangar-ad-cap');
  if (adCapEl) adCapEl.textContent = t('hangarAdDaily')(usedToday, AD_UPGRADE_DAILY_CAP);

  const upBox = $('hangar-upgrades-list');
  upBox.innerHTML = '';
  for (const def of UPGRADE_DEFS) {
    const lv = Math.floor(Number(progress.upgrades[def.id]) || 0);
    const isMax = lv >= def.maxLv;
    const cost = getUpgradeCost(def, lv);
    const stepsNeed = getAdStepsForUpgrade(lv);
    const stepsCur = Math.min(stepsNeed - 1, Math.floor(Number(progress.adUpgradeProgress?.[def.id]) || 0));
    const info = t(`upgrades.${def.id}`);
    const row = document.createElement('div');
    row.className = 'hangar-item';
    row.innerHTML = `
      <div class="hi-info">
        <div class="hi-title">${info.name} · Lv.${lv}/${def.maxLv}</div>
        <div class="hi-desc">${info.desc}</div>
      </div>
    `;
    const acts = document.createElement('div');
    acts.className = 'hi-actions-row';

    const goldBtn = document.createElement('button');
    goldBtn.type = 'button';
    goldBtn.className = `mini-cta${!isMax ? ' gold' : ''}`;
    goldBtn.textContent = isMax ? t('maxed') : `🪙 ${cost}`;
    goldBtn.disabled = isMax;
    goldBtn.addEventListener('click', () => {
      sound.unlock(); sound.click();
      if (isMax) return;
      if (progress.coins < cost) { showToast(t('notEnoughCoins')); return; }
      progress.coins -= cost;
      progress.upgrades[def.id] = lv + 1;
      if (progress.adUpgradeProgress) progress.adUpgradeProgress[def.id] = 0;
      game.setMeta({ upgrades: progress.upgrades });
      sound.pickup();
      persistProgress(true);
      renderHangar();
      renderMenu();
    });
    acts.appendChild(goldBtn);

    if (!isMax) {
      const adBtn = document.createElement('button');
      adBtn.type = 'button';
      adBtn.className = 'mini-cta ad';
      adBtn.textContent = `AD · ${stepsCur}/${stepsNeed}`;
      adBtn.disabled = usedToday >= AD_UPGRADE_DAILY_CAP;
      adBtn.addEventListener('click', async () => {
        if (isAdBusy()) return;
        if (getTodayAdUpgradeUsed() >= AD_UPGRADE_DAILY_CAP) {
          showToast(t('hangarAdLimitReached'));
          return;
        }
        sound.unlock(); sound.click();
        adBtn.disabled = true;
        try {
          const res = await showRewardedAd();
          if (!res.done) { showToast(t('adUnavailable')); return; }
          progress.adUpgradeDay = getUtcDayId();
          progress.adUpgradeDailyUsed = getTodayAdUpgradeUsed() + 1;
          if (!progress.adUpgradeProgress || typeof progress.adUpgradeProgress !== 'object') progress.adUpgradeProgress = {};
          const nextCur = (Math.floor(Number(progress.adUpgradeProgress[def.id]) || 0)) + 1;
          if (nextCur >= stepsNeed) {
            progress.adUpgradeProgress[def.id] = 0;
            progress.upgrades[def.id] = lv + 1;
            game.setMeta({ upgrades: progress.upgrades });
            sound.pickup();
          } else {
            progress.adUpgradeProgress[def.id] = nextCur;
          }
          persistProgress(true);
          renderHangar();
          renderMenu();
        } finally {
          adBtn.disabled = getTodayAdUpgradeUsed() >= AD_UPGRADE_DAILY_CAP;
        }
      });
      acts.appendChild(adBtn);
    }

    row.appendChild(acts);
    upBox.appendChild(row);
  }

  // 12 Pilot Medals list
  const medalsBox = $('hangar-medals-list');
  if (medalsBox) {
    const ownedMedals = new Set(progress.medals || []);
    $('htab-medals').textContent = `${t('medalsTab')} (${ownedMedals.size}/${MEDAL_DEFS.length})`;
    medalsBox.innerHTML = '';
    for (const def of MEDAL_DEFS) {
      const unlocked = ownedMedals.has(def.id);
      const info = t(`medals.${def.id}`);
      const row = document.createElement('div');
      row.className = `medal-item${unlocked ? ' unlocked' : ''}`;
      row.innerHTML = `
        <div class="hi-info">
          <div class="hi-title">${info.name}</div>
          <div class="hi-desc">${info.cond}</div>
        </div>
        <span class="medal-tag">${unlocked ? '✓' : `+${def.reward} 🪙`}</span>
      `;
      medalsBox.appendChild(row);
    }
  }
}

/* ================= Post-Boss Roguelike Perk Modal ================= */
function rollThreePerks() {
  const pool = [...PERK_DEFS].sort(() => Math.random() - 0.5);
  return pool.slice(0, 3);
}

function openPerkModal() {
  perkRerollUsed = false;
  currentPerkChoices = rollThreePerks();
  renderPerkModal();
  $('modal-perks').classList.remove('hidden');
}

function renderPerkModal() {
  const box = $('perk-cards-list');
  box.innerHTML = '';
  for (const p of currentPerkChoices) {
    const info = t(`perks.${p.id}`);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'perk-card';
    btn.innerHTML = `
      <span class="perk-badge">${p.badge}</span>
      <span class="perk-info">
        <div class="perk-name">${info.name}</div>
        <div class="perk-desc">${info.desc}</div>
      </span>
    `;
    btn.addEventListener('click', () => {
      sound.unlock();
      game.applyPerk(p.id);
      $('modal-perks').classList.add('hidden');
      game.loadWave(game.wave + 1);
    });
    box.appendChild(btn);
  }
  const rerollBtn = $('btn-perk-reroll');
  rerollBtn.disabled = perkRerollUsed;
  rerollBtn.classList.toggle('hidden', perkRerollUsed);
}

function openWeeklyEventModal() {
  const ev = syncWeeklyEventRollover();
  const evInfo = t(`events.${ev.id}`);
  $('ev-modal-week').textContent = `${ev.ico} ${ev.weekId}`;
  $('ev-modal-title').textContent = evInfo.name;
  $('ev-modal-desc').textContent = evInfo.desc;
  $('ev-modal-stats').textContent = t('eventStats')(progress.weeklyEventKills || 0, progress.weeklyEventBestWave || 0);
  $('ev-modal-timer').textContent = t('eventResetIn')(getTimeUntilSundayReset());

  const list = $('ev-milestones-list');
  list.innerHTML = '';
  const claimedSet = new Set(progress.weeklyEventClaims || []);
  for (const ms of WEEKLY_MILESTONES) {
    const reached = (progress.weeklyEventKills || 0) >= ms.kills || (progress.weeklyEventBestWave || 0) >= ms.wave;
    const claimed = claimedSet.has(ms.id);
    const row = document.createElement('div');
    row.className = `milestone-row${claimed ? ' claimed' : reached ? ' ready' : ''}`;
    row.innerHTML = `
      <div class="hi-info">
        <div class="hi-title">+${ms.reward} 🪙</div>
        <div class="hi-desc">${t('eventMilestoneCond')(ms.kills, ms.wave)}</div>
      </div>
    `;
    const btns = document.createElement('div');
    btns.className = 'ms-btns';
    if (claimed) {
      const done = document.createElement('span');
      done.className = 'medal-tag';
      done.textContent = t('eventClaimed');
      btns.appendChild(done);
    } else if (reached) {
      const cBtn = document.createElement('button');
      cBtn.type = 'button';
      cBtn.className = 'mini-cta gold';
      cBtn.textContent = t('eventClaim');
      cBtn.addEventListener('click', () => {
        sound.unlock(); sound.pickup();
        if (!Array.isArray(progress.weeklyEventClaims)) progress.weeklyEventClaims = [];
        if (progress.weeklyEventClaims.includes(ms.id)) return;
        progress.weeklyEventClaims.push(ms.id);
        progress.coins += ms.reward;
        fireConfetti(48);
        persistProgress(true);
        openWeeklyEventModal();
        renderMenu();
      });
      btns.appendChild(cBtn);

      const x2Btn = document.createElement('button');
      x2Btn.type = 'button';
      x2Btn.className = 'mini-cta ad';
      x2Btn.textContent = t('eventClaimX2');
      x2Btn.addEventListener('click', async () => {
        if (isAdBusy()) return;
        sound.unlock(); sound.click();
        x2Btn.disabled = true;
        try {
          const res = await showRewardedAd();
          if (!res.done) { showToast(t('adUnavailable')); return; }
          if (!Array.isArray(progress.weeklyEventClaims)) progress.weeklyEventClaims = [];
          if (progress.weeklyEventClaims.includes(ms.id)) return;
          progress.weeklyEventClaims.push(ms.id);
          progress.coins += ms.reward * 2;
          fireConfetti(60);
          sound.coin();
          persistProgress(true);
          openWeeklyEventModal();
          renderMenu();
        } finally {
          x2Btn.disabled = false;
        }
      });
      btns.appendChild(x2Btn);
    } else {
      const lock = document.createElement('span');
      lock.className = 'medal-tag';
      lock.textContent = `${Math.min(progress.weeklyEventKills || 0, ms.kills)}/${ms.kills}`;
      btns.appendChild(lock);
    }
    row.appendChild(btns);
    list.appendChild(row);
  }
  $('modal-event').classList.remove('hidden');
}

/* ================= Leaderboard Modal ================= */
async function openLeaderboard() {
  $('modal-leaderboard').classList.remove('hidden');
  const box = $('lb-list');
  box.innerHTML = `<div class="lb-empty">${t('lbLoading')}</div>`;
  const res = await fetchStarWingLeaderboard(50);
  if (!res.ok) {
    box.innerHTML = `<div class="lb-empty">${t('lbOffline')}</div>`;
    return;
  }
  if (!res.rows.length) {
    box.innerHTML = `<div class="lb-empty">${t('lbEmpty')}</div>`;
    return;
  }
  const myId = getHubPlayerId();
  box.innerHTML = '';
  res.rows.forEach((r, idx) => {
    const isMe = String(r.player_id || '') === myId;
    const div = document.createElement('div');
    div.className = `lb-row${isMe ? ' me' : ''}`;
    const name = String(r.display_name || 'Pilot').slice(0, 22);
    const sc = Math.floor(Number(r.score ?? r.best_score ?? 0) || 0);
    div.innerHTML = `
      <span class="lb-rank">#${idx + 1}</span>
      <span class="lb-name"></span>
      <span class="lb-score">${sc} ${t('lbWaveShort')}</span>
    `;
    div.querySelector('.lb-name').textContent = name;
    box.appendChild(div);
  });
}

/* ================= Event Wiring ================= */
$('btn-back')?.addEventListener('click', () => telegram.goBackToHub());

$('mode-switch')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.mode-tab');
  if (!btn || !btn.dataset.mode) return;
  sound.unlock(); sound.click();
  selectedMode = btn.dataset.mode;
  document.querySelectorAll('.mode-tab').forEach((el) => el.classList.toggle('active', el === btn));
  game.setMode(selectedMode);
  renderMenu();
});

$('btn-play')?.addEventListener('click', () => {
  sound.unlock(); sound.click();
  launchPlay({ turboStart: false });
});

$('btn-weekly-event')?.addEventListener('click', () => {
  sound.unlock(); sound.click();
  openWeeklyEventModal();
});
$('btn-event-close')?.addEventListener('click', () => {
  sound.click();
  $('modal-event').classList.add('hidden');
});
$('btn-event-play')?.addEventListener('click', () => {
  sound.unlock(); sound.click();
  launchPlay({ turboStart: false, modeOverride: 'event', eventBoost: false });
});
$('btn-event-boost-ad')?.addEventListener('click', async () => {
  if (isAdBusy()) return;
  sound.unlock(); sound.click();
  const btn = $('btn-event-boost-ad');
  btn.disabled = true;
  try {
    const res = await showRewardedAd();
    if (!res.done) { showToast(t('adUnavailable')); return; }
    launchPlay({ turboStart: false, modeOverride: 'event', eventBoost: true });
  } finally {
    btn.disabled = false;
  }
});

$('btn-turbo-menu')?.addEventListener('click', async () => {
  if (isAdBusy()) return;
  sound.unlock(); sound.click();
  const btn = $('btn-turbo-menu');
  btn.disabled = true;
  try {
    const res = await showRewardedAd();
    if (!res.done) { showToast(t('adUnavailable')); return; }
    launchPlay({ turboStart: true });
  } finally {
    btn.disabled = false;
  }
});

$('btn-turbo-ingame')?.addEventListener('click', async () => {
  if (isAdBusy() || game.state !== 'playing') return;
  sound.unlock(); sound.click();
  const btn = $('btn-turbo-ingame');
  btn.disabled = true;
  game.pauseGame();
  try {
    const res = await showRewardedAd();
    game.resumeGame();
    if (!res.done) { showToast(t('adUnavailable')); return; }
    game.applyTurboBoost();
  } finally {
    btn.disabled = false;
  }
});

$('btn-emp')?.addEventListener('click', () => {
  sound.unlock();
  game.triggerEmp();
});

$('btn-emp-ad')?.addEventListener('click', async () => {
  if (isAdBusy() || game.state !== 'playing') return;
  sound.unlock(); sound.click();
  const btn = $('btn-emp-ad');
  btn.disabled = true;
  game.pauseGame();
  try {
    const res = await showRewardedAd();
    game.resumeGame();
    if (!res.done) { showToast(t('adUnavailable')); return; }
    game.addEmpChargeFromAd();
  } finally {
    btn.disabled = false;
  }
});

$('btn-pause')?.addEventListener('click', () => { sound.click(); game.pauseGame(); });
$('btn-resume')?.addEventListener('click', () => { sound.click(); game.resumeGame(); });
$('btn-pause-restart')?.addEventListener('click', () => { sound.click(); launchPlay({ turboStart: false }); });
$('btn-pause-menu')?.addEventListener('click', () => {
  sound.click();
  $('modal-pause').classList.add('hidden');
  game.returnToMenu();
  $('overlay-menu').classList.remove('hidden');
  renderMenu();
});

$('btn-revive-ad')?.addEventListener('click', async () => {
  if (isAdBusy() || !lastRunSummary?.canRevive) return;
  sound.unlock(); sound.click();
  const btn = $('btn-revive-ad');
  btn.disabled = true;
  try {
    const res = await showRewardedAd();
    if (!res.done) { showToast(t('adUnavailable')); return; }
    $('modal-result').classList.add('hidden');
    game.revivePlayer();
  } finally {
    btn.disabled = false;
  }
});

$('btn-double-ad')?.addEventListener('click', async () => {
  if (isAdBusy() || doubledThisResult || !lastRunSummary || lastRunSummary.coins <= 0) return;
  sound.unlock(); sound.click();
  const btn = $('btn-double-ad');
  btn.disabled = true;
  try {
    const res = await showRewardedAd();
    if (!res.done) { showToast(t('adUnavailable')); btn.disabled = false; return; }
    doubledThisResult = true;
    game.rewardWatchedThisScreen = true;
    progress.coins += lastRunSummary.coins;
    $('res-coins').textContent = `+${lastRunSummary.coins * 2}`;
    btn.classList.add('hidden');
    persistProgress(true);
    renderMenu();
    sound.coin();
  } catch {
    btn.disabled = false;
  }
});

$('btn-result-next')?.addEventListener('click', async () => {
  sound.unlock(); sound.click();
  await showInterstitialIfReady({
    wave: game.wave,
    activePlaySec: game.activePlaySec,
    roundsPlayed: game.roundsPlayed,
    rewardWatchedThisScreen: game.rewardWatchedThisScreen || doubledThisResult,
  });
  $('modal-result').classList.add('hidden');
  if (lastRunSummary?.victory && selectedMode !== 'daily' && !lastRunSummary.isCampaignEnd) {
    if (lastRunSummary.isBoss) {
      openPerkModal();
    } else {
      game.loadWave(game.wave + 1);
    }
  } else {
    launchPlay({ turboStart: false });
  }
});

$('btn-perk-reroll')?.addEventListener('click', async () => {
  if (isAdBusy() || perkRerollUsed) return;
  sound.unlock(); sound.click();
  const btn = $('btn-perk-reroll');
  btn.disabled = true;
  try {
    const res = await showRewardedAd();
    if (!res.done) { showToast(t('adUnavailable')); btn.disabled = false; return; }
    perkRerollUsed = true;
    currentPerkChoices = rollThreePerks();
    renderPerkModal();
  } catch {
    btn.disabled = false;
  }
});

$('btn-result-menu')?.addEventListener('click', () => {
  sound.click();
  $('modal-result').classList.add('hidden');
  game.returnToMenu();
  $('overlay-menu').classList.remove('hidden');
  renderMenu();
});

$('btn-hangar')?.addEventListener('click', () => {
  sound.unlock(); sound.click();
  renderHangar();
  $('modal-hangar').classList.remove('hidden');
});
$('btn-hangar-close')?.addEventListener('click', () => {
  sound.click();
  $('modal-hangar').classList.add('hidden');
});
$('htab-ships')?.addEventListener('click', () => {
  sound.click();
  $('htab-ships').classList.add('active');
  $('htab-upgrades').classList.remove('active');
  $('htab-medals').classList.remove('active');
  $('hangar-ships-list').classList.remove('hidden');
  $('hangar-upgrades-wrap').classList.add('hidden');
  $('hangar-medals-list').classList.add('hidden');
});
$('htab-upgrades')?.addEventListener('click', () => {
  sound.click();
  $('htab-upgrades').classList.add('active');
  $('htab-ships').classList.remove('active');
  $('htab-medals').classList.remove('active');
  $('hangar-upgrades-wrap').classList.remove('hidden');
  $('hangar-ships-list').classList.add('hidden');
  $('hangar-medals-list').classList.add('hidden');
});
$('htab-medals')?.addEventListener('click', () => {
  sound.click();
  $('htab-medals').classList.add('active');
  $('htab-ships').classList.remove('active');
  $('htab-upgrades').classList.remove('active');
  $('hangar-medals-list').classList.remove('hidden');
  $('hangar-ships-list').classList.add('hidden');
  $('hangar-upgrades-wrap').classList.add('hidden');
});

$('btn-leaderboard')?.addEventListener('click', () => { sound.unlock(); sound.click(); openLeaderboard(); });
$('btn-lb-refresh')?.addEventListener('click', () => { sound.click(); openLeaderboard(); });
$('btn-lb-close')?.addEventListener('click', () => { sound.click(); $('modal-leaderboard').classList.add('hidden'); });

$('btn-settings')?.addEventListener('click', () => { sound.unlock(); sound.click(); $('modal-settings').classList.remove('hidden'); });
$('btn-settings-close')?.addEventListener('click', () => { sound.click(); $('modal-settings').classList.add('hidden'); });
$('btn-sound-toggle')?.addEventListener('click', () => {
  sound.unlock();
  sound.setEnabled(!sound.enabled);
  sound.click();
  applyTranslations();
});
$('btn-lang-uk')?.addEventListener('click', () => { sound.click(); setLang('uk'); applyTranslations(); });
$('btn-lang-en')?.addEventListener('click', () => { sound.click(); setLang('en'); applyTranslations(); });

$('btn-invite')?.addEventListener('click', () => {
  sound.unlock(); sound.click();
  const bestW = Math.max(progress.maxWave || 1, progress.endlessBestWave || 0);
  telegram.shareInvite(t('inviteShareText')(bestW), () => showToast(t('inviteCopied')));
});

// Close modals on backdrop click
['modal-hangar', 'modal-leaderboard', 'modal-settings', 'modal-event'].forEach((id) => {
  $(id)?.addEventListener('click', (e) => {
    if (e.target === $(id)) $(id).classList.add('hidden');
  });
});

// Initial render + cloud merge
applyTranslations();
renderHud(game.getHudState());
window.__starWingBootOk = true;

loadStarWingCloudState()
  .then((cloud) => {
    if (!cloud) return;
    progress = mergeCloudProgress(progress, cloud);
    game.setMeta({ activeShipId: progress.activeShip, upgrades: progress.upgrades });
    persistProgress(false);
    renderMenu();
    renderHud(game.getHudState());
  })
  .catch(() => {});
