// Star Wing data definitions: sectors, ships, upgrades, wave & daily generators

export const WORLD_W = 420;
export const WORLD_H = 740;
export const PLAYER_Y = 636;
export const CAMPAIGN_MAX_WAVES = 20;
export const DAILY_REWARD_COINS = 120;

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
    cost: 350,
    adsNeed: 0,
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
    cost: 850,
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
  { id: 'damage', maxLv: 6, baseCost: 60, stepCost: 55 },
  { id: 'firerate', maxLv: 6, baseCost: 65, stepCost: 60 },
  { id: 'hull', maxLv: 4, baseCost: 90, stepCost: 95 },
  { id: 'coins', maxLv: 6, baseCost: 55, stepCost: 50 },
];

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
  { id: 'perfect_wave', reward: 80 },
  { id: 'combo_25', reward: 90 },
  { id: 'graze_100', reward: 100 },
  { id: 'all_sectors', reward: 150 },
  { id: 'boss_slayer_3', reward: 110 },
  { id: 'twin_wingman', reward: 85 },
  { id: 'weapon_lv4', reward: 75 },
  { id: 'overdrive_5', reward: 90 },
  { id: 'endless_10', reward: 120 },
  { id: 'daily_hero', reward: 80 },
  { id: 'emp_ace', reward: 70 },
  { id: 'ship_collector', reward: 140 },
];

export function getUpgradeCost(def, lv) {
  return Math.round(def.baseCost + lv * def.stepCost + lv * lv * 18);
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

export function buildWavePlan(waveNum, mode = 'campaign', dayId = '') {
  const isDaily = mode === 'daily';
  const isBoss = isDaily ? true : waveNum % 5 === 0;
  const isBonus = !isDaily && !isBoss && waveNum % 5 === 4;
  const seed = isDaily ? hashString(`star_wing_daily_${dayId}`) : (waveNum * 7919 + (mode === 'endless' ? 991 : 31));
  const rng = mulberry32(seed);
  const sector = isDaily ? SECTORS[seed % SECTORS.length] : getSectorForWave(waveNum);
  const scale = isDaily ? 1.55 : 1 + (waveNum - 1) * 0.16;

  const spawns = [];
  const totalCols = 5;
  const startX = 68;
  const colStep = (WORLD_W - 136) / (totalCols - 1);

  if (isBonus) {
    // Bonus Wave ("Star Fever"): 15 fast golden targets in sweeping curves that don't shoot back!
    for (let i = 0; i < 15; i++) {
      const row = Math.floor(i / 5);
      const side = row % 2 === 0 ? -1 : 1;
      spawns.push({
        delay: 0.35 + row * 1.6 + (i % 5) * 0.22,
        type: 'bonus',
        side,
        laneY: 110 + row * 72,
        hp: Math.round(14 * Math.min(2.2, scale)),
      });
    }
  } else if (isBoss) {
    const bossIndex = isDaily ? (seed % 4) : (Math.floor((waveNum - 1) / 5) % 4);
    const bossArchetype = BOSS_ARCHETYPES[bossIndex];
    for (let i = 0; i < 6; i++) {
      spawns.push({
        delay: 0.4 + i * 0.24,
        type: i % 2 === 0 ? 'scout' : 'interceptor',
        targetX: startX + (i % totalCols) * colStep,
        targetY: 112 + Math.floor(i / totalCols) * 52,
        hp: Math.round((i % 2 === 0 ? 22 : 30) * scale),
        entrySide: i % 2 === 0 ? -1 : 1,
      });
    }
    spawns.push({
      delay: 2.3,
      type: 'boss',
      bossArchetype,
      sectorIdx: bossIndex,
      targetX: WORLD_W / 2,
      targetY: 126,
      hp: Math.round((310 + waveNum * 54) * (isDaily ? 1.1 : 1)),
    });
  } else {
    const scoutCount = 5 + Math.min(7, Math.floor(waveNum * 0.6));
    const interCount = waveNum >= 2 ? 2 + Math.min(5, Math.floor(waveNum * 0.45)) : 0;
    const cruiserCount = waveNum >= 3 ? 1 + Math.min(3, Math.floor((waveNum - 1) / 4)) : 0;
    const asteroidCount = 2 + Math.min(5, Math.floor(waveNum * 0.35));

    let t = 0.25;
    for (let i = 0; i < scoutCount; i++) {
      const col = i % totalCols;
      const row = Math.floor(i / totalCols);
      spawns.push({
        delay: t,
        type: 'scout',
        targetX: startX + col * colStep,
        targetY: 96 + row * 46,
        hp: Math.round(18 * scale),
        entrySide: row % 2 === 0 ? -1 : 1,
      });
      t += 0.22;
    }
    for (let i = 0; i < interCount; i++) {
      const col = (i * 2) % totalCols;
      spawns.push({
        delay: 1.0 + i * 0.35,
        type: 'interceptor',
        targetX: startX + col * colStep,
        targetY: 150 + Math.floor(i / 3) * 48,
        hp: Math.round(28 * scale),
        entrySide: i % 2 === 0 ? 1 : -1,
      });
    }
    for (let i = 0; i < cruiserCount; i++) {
      const tx = 105 + (i / Math.max(1, cruiserCount - 1 || 1)) * (WORLD_W - 210);
      spawns.push({
        delay: 2.0 + i * 0.7,
        type: 'cruiser',
        targetX: cruiserCount === 1 ? WORLD_W / 2 : tx,
        targetY: 108,
        hp: Math.round(58 * scale),
        shieldHp: Math.round(24 * scale),
        entrySide: 0,
      });
    }
    for (let i = 0; i < asteroidCount; i++) {
      spawns.push({
        delay: 1.4 + rng() * 4.5,
        type: 'asteroid',
        x: 42 + rng() * (WORLD_W - 84),
        hp: Math.round(26 * scale),
        radius: 19 + rng() * 6,
      });
    }
  }

  return {
    wave: waveNum,
    mode,
    isBoss,
    isBonus,
    sector,
    spawns,
    rewardCoins: isDaily ? DAILY_REWARD_COINS : Math.round((28 + waveNum * 12) * (isBoss ? 1.85 : isBonus ? 1.25 : 1)),
  };
}
