// Shared Supabase Hub RPC integration for Star Wing (public URL + publishable anon key only)

export const SUPABASE_URL = 'https://znesdqltxrosmqatdsrb.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_uaxl694NBvr4-1ZQwHoZYA_xmwJudki';
export const GAME_ID = 'star_wing';

const GUEST_ID_KEY = 'bonk_arena_guest_id_v1';
const HUB_LOGGED_KEY = 'star_wing_hub_logged_day_v1';

export function getUtcDayId() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function getHubPlayerId() {
  try {
    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    if (tgUser && tgUser.id) return String(tgUser.id);
    let gid = localStorage.getItem(GUEST_ID_KEY);
    if (!gid || !/^-?\d+$/.test(gid)) {
      gid = String(-Math.floor(100000000 + Math.random() * 899999999));
      localStorage.setItem(GUEST_ID_KEY, gid);
    }
    return gid;
  } catch {
    return '-1';
  }
}

export function getHubDisplayName() {
  try {
    const u = window.Telegram?.WebApp?.initDataUnsafe?.user;
    if (u) {
      const full = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
      return (full || (u.username ? `@${u.username}` : '') || 'Pilot').slice(0, 24);
    }
  } catch { /* ignore */ }
  const id = getHubPlayerId();
  return `Pilot #${String(Math.abs(Number(id) || 0)).slice(-4)}`;
}

function headers() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
  };
}

async function rpcPost(fnName, primaryBody, fallbackBody = null) {
  try {
    let res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(primaryBody),
    });
    if (!res.ok && fallbackBody) {
      res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(fallbackBody),
      });
    }
    if (!res.ok) return { ok: false, data: null };
    const text = await res.text();
    return { ok: true, data: text ? JSON.parse(text) : null };
  } catch {
    return { ok: false, data: null };
  }
}

export async function logHubPlayOncePerDay() {
  try {
    const dayId = getUtcDayId();
    try {
      if (localStorage.getItem(HUB_LOGGED_KEY) === dayId) return;
    } catch { /* ignore */ }
    const playerId = getHubPlayerId();
    const res = await rpcPost(
      'log_hub_play',
      { p_day_id_utc: dayId, p_player_id: playerId, p_game_id: GAME_ID },
      { day_id_utc: dayId, player_id: playerId, game_id: GAME_ID }
    );
    if (res.ok) {
      try { localStorage.setItem(HUB_LOGGED_KEY, dayId); } catch { /* ignore */ }
    }
  } catch { /* non-blocking */ }
}

export function computeCupMetrics(progress) {
  const maxWave = Math.max(0, Math.floor(Number(progress.maxWave) || 0));
  const endlessBestWave = Math.max(0, Math.floor(Number(progress.endlessBestWave) || 0));
  const dailyCompleted = Math.max(0, Math.floor(Number(progress.dailyCompleted) || 0));
  const bestScore = Math.max(0, Math.floor(Number(progress.bestScore) || 0));
  const compositeWave = Math.max(maxWave, endlessBestWave);
  const cupPoints = maxWave * 10 + endlessBestWave * 8 + dailyCompleted * 5 + Math.min(Math.floor(bestScore / 500), 120);
  return { compositeWave, cupPoints };
}

export async function submitStarWingScore(progress) {
  try {
    const { compositeWave, cupPoints } = computeCupMetrics(progress);
    if (compositeWave <= 0 && cupPoints <= 0) return;
    const playerId = getHubPlayerId();
    const displayName = getHubDisplayName();
    await rpcPost(
      'submit_hub_game_score',
      {
        p_player_id: playerId,
        p_game_id: GAME_ID,
        p_display_name: displayName,
        p_score: compositeWave,
        p_cup_points: cupPoints,
      },
      {
        player_id: playerId,
        game_id: GAME_ID,
        display_name: displayName,
        score: compositeWave,
        cup_points: cupPoints,
      }
    );
  } catch { /* non-blocking */ }
}

export async function fetchStarWingLeaderboard(limit = 50) {
  const res = await rpcPost(
    'get_hub_game_leaderboard',
    { p_game_id: GAME_ID, p_limit: limit },
    { game_id: GAME_ID, limit_count: limit }
  );
  if (!res.ok || !Array.isArray(res.data)) return { ok: false, rows: [] };
  return { ok: true, rows: res.data };
}

export async function recordHubAdWatch() {
  try {
    const playerId = getHubPlayerId();
    await rpcPost(
      'record_hub_ad_watch',
      { p_player_id: playerId, p_game_id: GAME_ID },
      { player_id: playerId, game_id: GAME_ID }
    );
  } catch { /* non-blocking */ }
}

export async function saveStarWingCloudState(progress) {
  try {
    const playerId = getHubPlayerId();
    const payload = {
      maxWave: Math.max(0, Math.floor(Number(progress.maxWave) || 0)),
      endlessBestWave: Math.max(0, Math.floor(Number(progress.endlessBestWave) || 0)),
      bestScore: Math.max(0, Math.floor(Number(progress.bestScore) || 0)),
      coins: Math.max(0, Math.floor(Number(progress.coins) || 0)),
      upgrades: progress.upgrades || {},
      ships: Array.isArray(progress.ships) ? progress.ships : ['viper'],
      activeShip: progress.activeShip || 'viper',
      adShipProgress: Math.max(0, Math.floor(Number(progress.adShipProgress) || 0)),
      adShipTwinProgress: Math.max(0, Math.floor(Number(progress.adShipTwinProgress) || 0)),
      adUpgradeProgress: progress.adUpgradeProgress || {},
      adUpgradeDay: String(progress.adUpgradeDay || ''),
      adUpgradeDailyUsed: Math.max(0, Math.floor(Number(progress.adUpgradeDailyUsed) || 0)),
      dailyLastDay: String(progress.dailyLastDay || ''),
      dailyCompleted: Math.max(0, Math.floor(Number(progress.dailyCompleted) || 0)),
      weeklyEventId: String(progress.weeklyEventId || ''),
      weeklyEventKills: Math.max(0, Math.floor(Number(progress.weeklyEventKills) || 0)),
      weeklyEventBestWave: Math.max(0, Math.floor(Number(progress.weeklyEventBestWave) || 0)),
      weeklyEventClaims: Array.isArray(progress.weeklyEventClaims) ? progress.weeklyEventClaims.slice(0, 6) : [],
      medals: Array.isArray(progress.medals) ? progress.medals.slice(0, 24) : [],
      totalGraze: Math.max(0, Math.floor(Number(progress.totalGraze) || 0)),
      bossesKilled: Math.max(0, Math.floor(Number(progress.bossesKilled) || 0)),
      overdrivesTriggered: Math.max(0, Math.floor(Number(progress.overdrivesTriggered) || 0)),
      updatedAt: Date.now(),
    };
    const serialized = JSON.stringify(payload);
    if (serialized.length > 14000) return;
    await rpcPost(
      'save_hub_game_state',
      { p_player_id: playerId, p_game_id: GAME_ID, p_payload: payload },
      { player_id: playerId, game_id: GAME_ID, payload }
    );
  } catch { /* non-blocking */ }
}

export async function loadStarWingCloudState() {
  const playerId = getHubPlayerId();
  const res = await rpcPost(
    'load_hub_game_state',
    { p_player_id: playerId, p_game_id: GAME_ID },
    { player_id: playerId, game_id: GAME_ID }
  );
  if (!res.ok || !res.data) return null;
  if (typeof res.data === 'object' && res.data.payload && typeof res.data.payload === 'object') {
    return res.data.payload;
  }
  return typeof res.data === 'object' ? res.data : null;
}

export function mergeCloudProgress(local, cloud) {
  if (!cloud || typeof cloud !== 'object') return local;
  const mergedUpgrades = { ...(local.upgrades || {}) };
  if (cloud.upgrades && typeof cloud.upgrades === 'object') {
    for (const k of ['damage', 'firerate', 'hull', 'coins', 'crit']) {
      mergedUpgrades[k] = Math.max(
        Math.floor(Number(mergedUpgrades[k]) || 0),
        Math.floor(Number(cloud.upgrades[k]) || 0)
      );
    }
  }
  const shipSet = new Set(['viper', ...(Array.isArray(local.ships) ? local.ships : []), ...(Array.isArray(cloud.ships) ? cloud.ships : [])]);
  const adShipProgress = Math.max(
    Math.floor(Number(local.adShipProgress) || 0),
    Math.floor(Number(cloud.adShipProgress) || 0)
  );
  const adShipTwinProgress = Math.max(
    Math.floor(Number(local.adShipTwinProgress) || 0),
    Math.floor(Number(cloud.adShipTwinProgress) || 0)
  );
  if (adShipTwinProgress >= 3) shipSet.add('twinfang');
  if (adShipProgress >= 5) shipSet.add('nova');

  const mergedAdUp = { ...(local.adUpgradeProgress || {}) };
  if (cloud.adUpgradeProgress && typeof cloud.adUpgradeProgress === 'object') {
    for (const k of ['damage', 'firerate', 'hull', 'coins', 'crit']) {
      mergedAdUp[k] = Math.max(
        Math.floor(Number(mergedAdUp[k]) || 0),
        Math.floor(Number(cloud.adUpgradeProgress[k]) || 0)
      );
    }
  }
  const today = getUtcDayId();
  const lAdDay = String(local.adUpgradeDay || '');
  const cAdDay = String(cloud.adUpgradeDay || '');
  const adUpgradeDailyUsed = Math.max(
    lAdDay === today ? Math.floor(Number(local.adUpgradeDailyUsed) || 0) : 0,
    cAdDay === today ? Math.floor(Number(cloud.adUpgradeDailyUsed) || 0) : 0
  );

  // Weekly event safe merge (same weekId merges with Math.max + union; newer weekId wins)
  const lWid = String(local.weeklyEventId || '');
  const cWid = String(cloud.weeklyEventId || '');
  let weeklyEventId = lWid >= cWid ? lWid : cWid;
  let weeklyEventKills = 0;
  let weeklyEventBestWave = 0;
  let weeklyEventClaims = [];
  if (weeklyEventId && lWid === weeklyEventId && cWid === weeklyEventId) {
    weeklyEventKills = Math.max(Math.floor(Number(local.weeklyEventKills) || 0), Math.floor(Number(cloud.weeklyEventKills) || 0));
    weeklyEventBestWave = Math.max(Math.floor(Number(local.weeklyEventBestWave) || 0), Math.floor(Number(cloud.weeklyEventBestWave) || 0));
    weeklyEventClaims = Array.from(new Set([...(local.weeklyEventClaims || []), ...(cloud.weeklyEventClaims || [])]));
  } else if (weeklyEventId && lWid === weeklyEventId) {
    weeklyEventKills = Math.floor(Number(local.weeklyEventKills) || 0);
    weeklyEventBestWave = Math.floor(Number(local.weeklyEventBestWave) || 0);
    weeklyEventClaims = Array.isArray(local.weeklyEventClaims) ? [...local.weeklyEventClaims] : [];
  } else if (weeklyEventId && cWid === weeklyEventId) {
    weeklyEventKills = Math.floor(Number(cloud.weeklyEventKills) || 0);
    weeklyEventBestWave = Math.floor(Number(cloud.weeklyEventBestWave) || 0);
    weeklyEventClaims = Array.isArray(cloud.weeklyEventClaims) ? [...cloud.weeklyEventClaims] : [];
  }
  const maxWave = Math.max(Math.floor(Number(local.maxWave) || 0), Math.floor(Number(cloud.maxWave) || 0));
  const endlessBestWave = Math.max(Math.floor(Number(local.endlessBestWave) || 0), Math.floor(Number(cloud.endlessBestWave) || 0));
  const bestScore = Math.max(Math.floor(Number(local.bestScore) || 0), Math.floor(Number(cloud.bestScore) || 0));
  const dailyCompleted = Math.max(Math.floor(Number(local.dailyCompleted) || 0), Math.floor(Number(cloud.dailyCompleted) || 0));
  const dailyLastDay = String(cloud.dailyLastDay || '') > String(local.dailyLastDay || '')
    ? String(cloud.dailyLastDay)
    : String(local.dailyLastDay || '');
  const coins = (Number(cloud.updatedAt) || 0) > (Number(local.updatedAt) || 0)
    ? Math.max(Math.floor(Number(local.coins) || 0), Math.floor(Number(cloud.coins) || 0))
    : Math.max(Math.floor(Number(local.coins) || 0), Math.floor(Number(cloud.coins) || 0));

  const ships = Array.from(shipSet);
  const activeShip = ships.includes(local.activeShip) ? local.activeShip : (ships.includes(cloud.activeShip) ? cloud.activeShip : 'viper');
  const medalSet = new Set([
    ...(Array.isArray(local.medals) ? local.medals : []),
    ...(Array.isArray(cloud.medals) ? cloud.medals : []),
  ]);

  return {
    ...local,
    maxWave,
    endlessBestWave,
    bestScore,
    coins,
    upgrades: mergedUpgrades,
    ships,
    activeShip,
    adShipProgress,
    adShipTwinProgress,
    adUpgradeProgress: mergedAdUp,
    adUpgradeDay: today,
    adUpgradeDailyUsed,
    dailyLastDay,
    dailyCompleted,
    weeklyEventId,
    weeklyEventKills,
    weeklyEventBestWave,
    weeklyEventClaims,
    medals: Array.from(medalSet),
    totalGraze: Math.max(Math.floor(Number(local.totalGraze) || 0), Math.floor(Number(cloud.totalGraze) || 0)),
    bossesKilled: Math.max(Math.floor(Number(local.bossesKilled) || 0), Math.floor(Number(cloud.bossesKilled) || 0)),
    overdrivesTriggered: Math.max(Math.floor(Number(local.overdrivesTriggered) || 0), Math.floor(Number(cloud.overdrivesTriggered) || 0)),
    updatedAt: Math.max(Number(local.updatedAt) || 0, Number(cloud.updatedAt) || 0),
  };
}
