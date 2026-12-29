// AdsGram Rewarded & Soft Interstitial integration for Star Wing (NO Telegram Stars)
import { recordHubAdWatch } from './supabase.js';

// Easy-to-swap AdsGram block IDs
export const REWARD_BLOCK_ID = '65092';
export const INTERSTITIAL_BLOCK_ID = 'int-65548';

const controllerCache = new Map();
let adBusy = false;
let lastInterstitialAt = 0;

export function isAdBusy() {
  return adBusy;
}

function hasTelegramLaunchParams() {
  try {
    if (typeof window === 'undefined') return false;
    const hash = String(window.location.hash || '');
    if (/tgWebApp(?:Data|Version|Platform)=/i.test(hash)) return true;
    try {
      const raw = sessionStorage.getItem('__telegram__initParams');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.tgWebAppData || parsed.tgWebAppVersion || parsed.tgWebAppPlatform)) {
          return true;
        }
      }
    } catch { /* ignore */ }
    if (window.Telegram?.WebApp?.initData) return true;
  } catch { /* ignore */ }
  return false;
}

function attachSilentHandlers(ctrl, id) {
  if (!ctrl || typeof ctrl.addEventListener !== 'function') return;
  for (const evt of ['onBannerNotFound', 'onNonStopShow', 'onTooLongSession']) {
    try {
      ctrl.addEventListener(evt, (info) => {
        console.warn(`[AdsGram:${id}] ${evt}`, info || '');
      });
    } catch { /* ignore */ }
  }
}

function getController(blockId) {
  const id = String(blockId || '').trim();
  if (!id) return null;
  if (!hasTelegramLaunchParams()) return null;
  if (typeof window === 'undefined' || !window.Adsgram || typeof window.Adsgram.init !== 'function') return null;
  if (controllerCache.has(id)) return controllerCache.get(id);
  try {
    const ctrl = window.Adsgram.init({ blockId: id, debug: false });
    attachSilentHandlers(ctrl, id);
    controllerCache.set(id, ctrl);
    return ctrl;
  } catch (err) {
    console.warn('AdsGram init failed:', err);
    return null;
  }
}

export async function showRewardedAd(blockId = REWARD_BLOCK_ID) {
  if (adBusy) return { done: false, reason: 'busy' };
  adBusy = true;
  try {
    const ctrl = getController(blockId);
    if (!ctrl) return { done: false, reason: 'sdk_unavailable' };
    const res = await Promise.race([
      ctrl.show(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AD_TIMEOUT')), 45000)),
    ]);
    const ok = Boolean(res && res.done !== false);
    if (ok) {
      lastInterstitialAt = Date.now();
      recordHubAdWatch();
    }
    return { done: ok, raw: res };
  } catch (err) {
    console.warn('AdsGram reward error:', err);
    return { done: false, reason: 'unavailable' };
  } finally {
    adBusy = false;
  }
}

export async function showInterstitialIfReady({
  wave = 1,
  activePlaySec = 0,
  roundsPlayed = 0,
  rewardWatchedThisScreen = false,
  minCooldownMs = 90000,
} = {}) {
  try {
    if (adBusy || rewardWatchedThisScreen) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (Number(wave) < 3) return false;
    if (Number(activePlaySec) < 60 && Number(roundsPlayed) < 3) return false;
    const now = Date.now();
    if (lastInterstitialAt > 0 && now - lastInterstitialAt < minCooldownMs) return false;

    const ctrl = getController(INTERSTITIAL_BLOCK_ID);
    if (!ctrl) return false;

    adBusy = true;
    try {
      await Promise.race([
        ctrl.show(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('INT_TIMEOUT')), 25000)),
      ]);
      lastInterstitialAt = Date.now();
      return true;
    } catch (err) {
      console.warn('AdsGram interstitial skipped:', err);
      lastInterstitialAt = Date.now();
      return false;
    } finally {
      adBusy = false;
    }
  } catch {
    return false;
  }
}
