// Star Wing data definitions: sectors, ships, upgrades, wave & daily generators

export const WORLD_W = 420;
export const WORLD_H = 740;
export const PLAYER_Y = 636;
export const PLAYER_MIN_Y = 165; // ~22% from top (below HUD & boss zone)
export const PLAYER_MAX_Y = 665; // above safe bottom & EMP button
export const CAMPAIGN_MAX_WAVES = 20;
export const DAILY_REWARD_COINS = 38;
export const BONUS_PERFECT_COINS = 25;
export const AD_UPGRADE_DAILY_CAP = 6;

export const SECTORS = [
  {
    id: 0,
    bgTop: '#0b1020',
    bgBot: '#131d36',
    nebulaA: [45, 110, 190],
    nebulaB: [36, 178, 172],
    starTint: '#e2e8f0',
    seed: 1011,
  },
  {
    id: 1,
    bgTop: '#161214',
    bgBot: '#241c1a',
    nebulaA: [168, 108, 52],
    nebulaB: [110, 82, 64],
    starTint: '#fef3c7',
    seed: 2022,
  },
  {
    id: 2,
    bgTop: '#130e24',
    bgBot: '#23153b',
    nebulaA: [132, 68, 196],
    nebulaB: [58, 130, 212],
    starTint: '#e9d5ff',
    seed: 3033,
  },
  {
    id: 3,
    bgTop: '#1f0d12',
    bgBot: '#331518',
    nebulaA: [198, 62, 54],
    nebulaB: [224, 138, 42],
    starTint: '#fde68a',
    seed: 4044,
  },
];

export const SHIPS = [
  {
    id: 'viper',
    cost: 0,
    adsNeed: 0,
    baseHp: 2,
    baseShield: 1,
    weaponStyle: 'spread',
    dmgMul: 1.0,
    rateMul: 1.0,
    primary: '#38bdf8',
    secondary: '#0ea5e9',
    accent: '#f5b93b',
  },
  {
    id: 'twinfang',
    cost: 650,
    adsNeed: 3,
    baseHp: 2,
    baseShield: 1,
    weaponStyle: 'laser',
    dmgMul: 1.15,
    rateMul: 1.16,
    primary: '#4ade80',
    secondary: '#16a34a',
    accent: '#fef08a',
  },
  {
    id: 'nova',
    cost: 1800,
    adsNeed: 5,
    baseHp: 3,
    baseShield: 2,
    weaponStyle: 'spread',
    dmgMul: 1.25,
    rateMul: 1.08,
    primary: '#f5b93b',
    secondary: '#d97706',
    accent: '#7dd3fc',
  },
];

export const UPGRADE_DEFS = [
  { id: 'damage', maxLv: 12, baseCost: 85, growth: 1.62 },
  { id: 'firerate', maxLv: 10, baseCost: 95, growth: 1.64 },
  { id: 'hull', maxLv: 8, baseCost: 120, growth: 1.68 },
  { id: 'coins', maxLv: 10, baseCost: 80, growth: 1.60 },
  { id: 'crit', maxLv: 10, baseCost: 90, growth: 1.62 },
];

export const WEEKLY_EVENTS = [
  { id: 'dive_swarm', ico: '⚡' },
  { id: 'iron_storm', ico: '🛡️' },
  { id: 'boss_rush', ico: '☠️' },
  { id: 'bullet_storm', ico: '☄️' },
];

export const WEEKLY_MILESTONES = [
  { id: 'm1', kills: 80, wave: 3, reward: 55 },
  { id: 'm2', kills: 250, wave: 6, reward: 125 },
  { id: 'm3', kills: 600, wave: 10, reward: 260 },
];

export function getIsoWeekId(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getActiveWeeklyEvent(date = new Date()) {
  const weekId = getIsoWeekId(date);
  const weekNum = Math.max(1, parseInt(weekId.split('-W')[1], 10) || 1);
  const ev = WEEKLY_EVENTS[(weekNum - 1) % WEEKLY_EVENTS.length];
  return { ...ev, weekId };
}

export function getTimeUntilSundayReset(now = new Date()) {
  const day = now.getUTCDay(); // 0=Sun..6=Sat
  const daysToSun = day === 0 ? 0 : 7 - day;
  const target = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysToSun, 23, 59, 59);
  const diffSec = Math.max(0, Math.floor((target - now.getTime()) / 1000));
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : `${h}h ${m}m`;
}

export function getAdStepsForUpgrade(lv) {
  if (lv < 3) return 1;
  if (lv < 6) return 2;
  if (lv < 9) return 3;
  return 4;
}

export const BOSS_ARCHETYPES = ['dreadnought', 'hive', 'prism', 'leviathan'];

export const PERK_DEFS = [
  { id: 'wingman', badge: 'W+' },
  { id: 'pierce', badge: 'P+' },
  { id: 'missiles_x2', badge: 'M2' },
  { id: 'magnet_coins', badge: '🪙' },
  { id: 'shield_regen', badge: '🛡️' },
  { id: 'emp_overcharge', badge: '⚡' },
  { id: 'graze_master', badge: '✨' },
  { id: 'repair_kit', badge: '+' },
];

export const MEDAL_DEFS = [
  { id: 'perfect_wave', reward: 25 },
  { id: 'combo_25', reward: 28 },
  { id: 'graze_100', reward: 32 },
  { id: 'all_sectors', reward: 48 },
  { id: 'boss_slayer_3', reward: 35 },
  { id: 'twin_wingman', reward: 26 },
  { id: 'weapon_lv4', reward: 22 },
  { id: 'overdrive_5', reward: 28 },
  { id: 'endless_10', reward: 38 },
  { id: 'daily_hero', reward: 24 },
  { id: 'emp_ace', reward: 20 },
  { id: 'ship_collector', reward: 45 },
];

export function getUpgradeCost(def, lv) {
  return Math.round(def.baseCost * Math.pow(def.growth || 1.62, lv));
}

export function getShipById(id) {
  return SHIPS.find((s) => s.id === id) || SHIPS[0];
}

export function getSectorForWave(wave) {
  const idx = Math.floor((Math.max(1, wave) - 1) / 5) % SECTORS.length;
  return SECTORS[idx];
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildWavePlan(waveNum, mode = 'campaign', dayId = '', eventId = '') {
  const isDaily = mode === 'daily';
  const isEvent = mode === 'event';
  const ev = isEvent ? eventId : '';
  const isBoss = isDaily
    ? true
    : ev === 'boss_rush'
      ? waveNum % 3 === 0
      : waveNum % 5 === 0;
  const isBonus = !isDaily && !isBoss && !isEvent && waveNum % 5 === 4;
  const seed = isDaily
    ? hashString(`star_wing_daily_${dayId}`)
    : (waveNum * 7919 + (mode === 'endless' ? 991 : isEvent ? 443 : 31));
  const rng = mulberry32(seed);
  const sector = isDaily ? SECTORS[seed % SECTORS.length] : getSectorForWave(waveNum);
  // Steeper HP curve in Sectors 2-4 & Endless so Hangar upgrades genuinely matter
  const sectorBoost = waveNum > 5 ? (waveNum - 5) * 0.08 : 0;
  const scale = isDaily ? 1.85 : 1 + (waveNum - 1) * 0.24 + sectorBoost;

  const spawns = [];
  const totalCols = 6;
  const startX = 52;
  const colStep = (WORLD_W - 104) / (totalCols - 1);

  if (isBonus) {
    for (let i = 0; i < 16; i++) {
      const row = Math.floor(i / 4);
      const side = row % 2 === 0 ? -1 : 1;
      spawns.push({
        delay: 0.3 + row * 1.45 + (i % 4) * 0.2,
        type: 'bonus',
        side,
        laneY: 102 + row * 68,
        hp: Math.round(16 * Math.min(2.6, scale)),
      });
    }
  } else if (isBoss) {
    const bossIndex = isDaily ? (seed % 4) : (Math.floor((waveNum - 1) / (ev === 'boss_rush' ? 3 : 5)) % 4);
    const bossArchetype = BOSS_ARCHETYPES[bossIndex];
    const escortCount = ev === 'boss_rush' ? 8 : 9;
    for (let i = 0; i < escortCount; i++) {
      spawns.push({
        delay: 0.3 + i * 0.2,
        type: i % 3 === 0 ? 'cruiser' : i % 2 === 0 ? 'scout' : 'interceptor',
        targetX: startX + (i % totalCols) * colStep,
        targetY: 94 + Math.floor(i / totalCols) * 48,
        hp: Math.round((i % 3 === 0 ? 52 : i % 2 === 0 ? 24 : 34) * scale),
        shieldHp: i % 3 === 0 ? Math.round(24 * scale) : 0,
        entrySide: i % 2 === 0 ? -1 : 1,
      });
    }
    const bossHpMul = (isDaily ? 1.15 : 1) * (ev === 'boss_rush' ? 1.25 : 1);
    spawns.push({
      delay: ev === 'boss_rush' ? 1.6 : 2.2,
      type: 'boss',
      bossArchetype,
      sectorIdx: bossIndex,
      targetX: WORLD_W / 2,
      targetY: 118,
      hp: Math.round((420 + waveNum * 86 + Math.max(0, waveNum - 5) * 45) * bossHpMul),
    });
  } else {
    // +50-80% denser formations + 1-2 reinforcement subwaves!
    let scoutCount = 9 + Math.min(11, Math.floor(waveNum * 0.9));
    let interCount = 3 + Math.min(8, Math.floor(waveNum * 0.65));
    let cruiserCount = waveNum >= 2 ? 1 + Math.min(5, Math.floor(waveNum * 0.4)) : 0;
    let asteroidCount = 2 + Math.min(6, Math.floor(waveNum * 0.4));

    if (ev === 'dive_swarm') {
      scoutCount = Math.round(scoutCount * 1.45);
      asteroidCount = Math.max(1, Math.floor(asteroidCount * 0.4));
    } else if (ev === 'iron_storm') {
      cruiserCount = Math.max(2, cruiserCount + 2);
    }

    // Subwave 1 (immediate main formation)
    let t = 0.2;
    for (let i = 0; i < scoutCount; i++) {
      const col = i % totalCols;
      const row = Math.floor(i / totalCols);
      const isReinf = i >= Math.ceil(scoutCount * 0.6);
      spawns.push({
        delay: isReinf ? 3.5 + (i - Math.ceil(scoutCount * 0.6)) * 0.2 : t,
        type: 'scout',
        targetX: startX + col * colStep,
        targetY: 84 + (row % 3) * 42,
        hp: Math.round(21 * scale),
        entrySide: row % 2 === 0 ? -1 : 1,
      });
      if (!isReinf) t += 0.16;
    }
    for (let i = 0; i < interCount; i++) {
      const col = (i * 2 + 1) % totalCols;
      const isReinf = i >= Math.ceil(interCount * 0.55);
      spawns.push({
        delay: isReinf ? 4.4 + (i - Math.ceil(interCount * 0.55)) * 0.26 : 0.9 + i * 0.28,
        type: 'interceptor',
        targetX: startX + col * colStep,
        targetY: 136 + (i % 2) * 44,
        hp: Math.round(32 * scale),
        entrySide: i % 2 === 0 ? 1 : -1,
      });
    }
    const shieldMul = ev === 'iron_storm' ? 1.45 : 1.0;
    for (let i = 0; i < cruiserCount; i++) {
      const tx = 86 + (i / Math.max(1, cruiserCount - 1 || 1)) * (WORLD_W - 172);
      const isReinf = i >= 2;
      spawns.push({
        delay: isReinf ? 5.2 + (i - 2) * 0.6 : 1.7 + i * 0.55,
        type: 'cruiser',
        targetX: cruiserCount === 1 ? WORLD_W / 2 : tx,
        targetY: 102 + (i % 2) * 34,
        hp: Math.round(72 * scale),
        shieldHp: Math.round(34 * scale * shieldMul),
        entrySide: 0,
      });
    }
    for (let i = 0; i < asteroidCount; i++) {
      spawns.push({
        delay: 1.2 + rng() * 5.2,
        type: 'asteroid',
        x: 38 + rng() * (WORLD_W - 76),
        hp: Math.round(30 * scale),
        radius: 19 + rng() * 6,
      });
    }
  }

  // 3-4x tighter wave completion coin reward
  const rewardCoins = isDaily
    ? DAILY_REWARD_COINS
    : Math.round((8 + waveNum * 3.4) * (isBoss ? 1.9 : isBonus ? 1.2 : 1));

  return {
    wave: waveNum,
    mode,
    eventId: ev,
    isBoss,
    isBonus,
    sector,
    spawns,
    rewardCoins,
  };
}
