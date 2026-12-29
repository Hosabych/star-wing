// Telegram WebApp bridge, safe-area manager, #tgWebApp hash preservation & Hub navigation

const HASH_CACHE_KEY = '__starwing_tg_launch_hash';
const DEFAULT_HUB_URL = 'https://3d-mini-games-hub.vercel.app';
const BOT_INVITE_URL = 'https://t.me/BONK3Dbot';

export function getTelegramLaunchHash(tg) {
  try {
    const rawHash = typeof window !== 'undefined' ? String(window.location.hash || '') : '';
    if (rawHash && /tgWebApp(?:Data|Version|Platform|ThemeParams)=/i.test(rawHash)) {
      try { sessionStorage.setItem(HASH_CACHE_KEY, rawHash); } catch { /* ignore */ }
      return rawHash;
    }
    try {
      const cached = sessionStorage.getItem(HASH_CACHE_KEY) || '';
      if (cached && /tgWebApp(?:Data|Version|Platform|ThemeParams)=/i.test(cached)) return cached;
    } catch { /* ignore */ }
    try {
      const initRaw = sessionStorage.getItem('__telegram__initParams');
      if (initRaw) {
        const parsed = JSON.parse(initRaw);
        if (parsed && typeof parsed === 'object') {
          const sp = new URLSearchParams();
          for (const [k, v] of Object.entries(parsed)) {
            if (k.startsWith('tgWebApp') && v != null && v !== '') sp.set(k, String(v));
          }
          const rebuilt = sp.toString();
          if (rebuilt) return '#' + rebuilt;
        }
      }
    } catch { /* ignore */ }
    if (tg && tg.initData) {
      const sp = new URLSearchParams();
      sp.set('tgWebAppData', tg.initData);
      if (tg.version) sp.set('tgWebAppVersion', String(tg.version));
      if (tg.platform) sp.set('tgWebAppPlatform', String(tg.platform));
      return '#' + sp.toString();
    }
  } catch { /* ignore */ }
  return '';
}

export function appendTelegramHash(url, tg) {
  const hash = getTelegramLaunchHash(tg);
  if (!hash || !url || url.includes('#tgWebApp')) return url;
  return `${url.split('#')[0]}${hash}`;
}

class TelegramBridge {
  constructor() {
    this.tg = typeof window !== 'undefined' && window.Telegram ? window.Telegram.WebApp : null;
    this.params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
    this.fromHub = this.params.get('from') === 'hub';
    this.hubUrl = this.params.get('hub_url') || this.params.get('hub') || DEFAULT_HUB_URL;
    this.launchHash = getTelegramLaunchHash(this.tg);
  }

  init() {
    this.applySafeArea();
    this.lockViewportGestures();
    window.addEventListener('resize', () => this.applySafeArea());

    if (!this.tg) return;
    try {
      // NEVER call requestFullscreen() automatically
      this.tg.ready();
      this.tg.expand();
      if (typeof this.tg.disableVerticalSwipes === 'function') {
        try { this.tg.disableVerticalSwipes(); } catch { /* ignore */ }
      }
      const supportsColor = typeof this.tg.isVersionAtLeast !== 'function' || this.tg.isVersionAtLeast('6.1');
      if (supportsColor) {
        if (typeof this.tg.setHeaderColor === 'function') {
          try { this.tg.setHeaderColor('#111318'); } catch { /* ignore */ }
        }
        if (typeof this.tg.setBackgroundColor === 'function') {
          try { this.tg.setBackgroundColor('#111318'); } catch { /* ignore */ }
        }
      }
      this.applySafeArea();
      setTimeout(() => this.applySafeArea(), 150);
      setTimeout(() => this.applySafeArea(), 500);
      if (typeof this.tg.onEvent === 'function') {
        this.tg.onEvent('safeAreaChanged', () => this.applySafeArea());
        this.tg.onEvent('contentSafeAreaChanged', () => this.applySafeArea());
        this.tg.onEvent('fullscreenChanged', () => this.applySafeArea());
        this.tg.onEvent('viewportChanged', () => this.applySafeArea());
      }
    } catch { /* ignore outside Telegram */ }
  }

  applySafeArea() {
    const root = document.documentElement;
    const safeTop = Math.max(Number(this.tg?.safeAreaInset?.top) || 0, 0);
    const contentTop = Math.max(Number(this.tg?.contentSafeAreaInset?.top) || 0, 0);
    const safeBottom = Math.max(Number(this.tg?.safeAreaInset?.bottom) || 0, 0);
    const contentBottom = Math.max(Number(this.tg?.contentSafeAreaInset?.bottom) || 0, 0);
    const isFs = Boolean(this.tg?.isFullscreen);
    const isIos = /ios/i.test(String(this.tg?.platform || '')) || /iPhone|iPad|iPod/i.test(navigator.userAgent || '');

    const totalTop = safeTop + contentTop;
    const topVal = totalTop > 0
      ? `${Math.round(totalTop)}px`
      : (isFs && isIos ? 'max(96px, env(safe-area-inset-top, 0px))' : 'env(safe-area-inset-top, 0px)');
    const bottomInset = safeBottom + contentBottom;

    root.style.setProperty('--app-top-inset', topVal);
    root.style.setProperty('--tg-safe-top', `${Math.round(totalTop)}px`);
    root.style.setProperty('--tg-safe-bottom', `${Math.round(bottomInset)}px`);
  }

  lockViewportGestures() {
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });
    document.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length > 1) e.preventDefault();
      },
      { passive: false }
    );
  }

  hapticImpact(style = 'medium') {
    try { this.tg?.HapticFeedback?.impactOccurred(style); } catch { /* ignore */ }
  }

  hapticNotification(type = 'success') {
    try { this.tg?.HapticFeedback?.notificationOccurred(type); } catch { /* ignore */ }
  }

  hapticSelection() {
    try { this.tg?.HapticFeedback?.selectionChanged(); } catch { /* ignore */ }
  }

  goBackToHub() {
    this.hapticImpact('light');
    const target = this.hubUrl || DEFAULT_HUB_URL;
    window.location.href = appendTelegramHash(target, this.tg);
    return true;
  }

  shareInvite(shareText, onCopied) {
    this.hapticImpact('light');
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(BOT_INVITE_URL)}&text=${encodeURIComponent(shareText)}`;
    try {
      if (this.tg && typeof this.tg.openTelegramLink === 'function') {
        this.tg.openTelegramLink(shareUrl);
        return;
      }
    } catch { /* fallback below */ }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(`${shareText} ${BOT_INVITE_URL}`).then(() => {
          if (typeof onCopied === 'function') onCopied();
        }).catch(() => {
          window.open(shareUrl, '_blank', 'noopener');
        });
        return;
      }
    } catch { /* ignore */ }
    window.open(shareUrl, '_blank', 'noopener');
  }
}

export const telegram = new TelegramBridge();
