// UA / EN localization for Star Wing

const LANG_KEY = 'star_wing_lang_v1';

function detectInitialLang() {
  try {
    const qs = new URLSearchParams(window.location.search);
    const qLang = (qs.get('lang') || '').toLowerCase();
    if (qLang === 'en' || qLang === 'uk') return qLang;
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'uk') return saved;
    const tgLang = String(window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code || '').toLowerCase();
    if (tgLang.startsWith('uk') || tgLang.startsWith('ru')) return 'uk';
    if (tgLang) return 'en';
  } catch { /* ignore */ }
  return 'uk';
}

let currentLang = detectInitialLang();

export function getLang() {
  return currentLang;
}

export function setLang(next) {
  currentLang = next === 'en' ? 'en' : 'uk';
  try { localStorage.setItem(LANG_KEY, currentLang); } catch { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = currentLang;
  return currentLang;
}

const DICT = {
  uk: {
    hub: 'Хаб',
    wave: 'Хвиля',
    sector: 'Сектор',
    sectors: ['Орбіта', 'Астероїдний пояс', 'Туманність Оріона', 'Червоний гігант'],
    menuSub: 'Знищуй ворожі формації та тримай орбіту',
    tabCampaign: 'Кампанія',
    tabEndless: '∞ Виживання',
    tabDaily: 'День',
    bestWave: 'Хвиля',
    bestScore: 'Рекорд',
    activeShip: 'Корабель',
    play: 'В бій',
    turboMenu: 'Турбо-старт (AD): Зброя Рів.2 + Щит',
    turboIngame: 'Турбо-старт (AD)',
    hangar: 'Ангар',
    invite: 'Запросити',
    controlsHint: 'Тягни палець вліво-вправо · ПК: ←/→ або A/D, Space — EMP',
    pauseTitle: 'Пауза',
    resume: 'Продовжити',
    restart: 'Почати заново',
    toMenu: 'В меню',
    victory: 'Перемога',
    defeat: 'Корабель знищено',
    waveCleared: 'Хвилю пройдено',
    bossDefeated: 'Боса знищено',
    dailyComplete: 'Випробування дня виконано',
    campaignComplete: 'Усі 20 хвиль пройдено!',
    resWave: 'Хвиля',
    resScore: 'Очки',
    resCoins: 'Монети',
    reviveAd: 'Друге життя (AD): +2 HP + EMP',
    doubleAd: '×2 монет (AD)',
    nextWave: 'Далі',
    tryAgain: 'Ще раз',
    hangarMenu: 'Ангар / Меню',
    empAd: '+1 EMP (AD)',
    hangarTitle: 'Ангар',
    shipsTab: 'Кораблі (3)',
    upgradesTab: 'Покращення',
    selected: 'Обрано',
    select: 'Обрати',
    buy: 'Купити',
    unlockAd: 'AD',
    maxed: 'Макс',
    lbTitle: 'Рейтинг Star Wing',
    lbLoading: 'Завантаження рейтингу…',
    lbEmpty: 'Поки порожньо — стань першим пілотом!',
    lbOffline: 'Немає зв’язку з сервером рейтингу.',
    lbWaveShort: 'хв.',
    settingsTitle: 'Налаштування',
    soundSetting: 'Звук (ZzFX)',
    soundOn: 'Увімк',
    soundOff: 'Вимк',
    langSetting: 'Мова',
    settingsNote: 'Прогрес автоматично зберігається в хмарі Хабу.',
    bossPhase2: 'Фаза 2',
    bossWarning: 'Увага: Бос сектора!',
    bossNames: ['Орбитальний Страж', 'Астероїдний Титан', 'Привид Оріона', 'Ядро Гіганта'],
    adUnavailable: 'Реклама зараз недоступна, спробуй пізніше',
    notEnoughCoins: 'Недостатньо монет',
    inviteCopied: 'Посилання-запрошення скопійовано!',
    inviteShareText: (w) => `🚀 Я дійшов до хвилі ${w} у Star Wing! Спробуй побити мій рекорд у 3D Mini Games Hub:`,
    dailyDoneHint: 'Сьогоднішнє випробування вже виконано — можна тренуватись',
    powerups: {
      spread: 'Зброя +1',
      laser: 'Подвійний лазер',
      missile: 'Міні-ракети',
      shield: 'Енергощит',
      heal: 'Ремонт +1 HP',
      magnet: 'Магніт ×2',
      emp: '+1 EMP',
    },
    ships: {
      viper: { name: 'Viper', desc: 'Маневрений перехоплювач, збалансований залп' },
      twinfang: { name: 'Twin-Fang', desc: 'Подвійні лазери, високий темп вогню' },
      nova: { name: 'Nova Cruiser', desc: 'Широкий залп 3 промені + посилений щит' },
    },
    upgrades: {
      damage: { name: 'Урон гармат', desc: '+15% урону кожного пострілу' },
      firerate: { name: 'Скорострільність', desc: '+10% темпу стрільби' },
      hull: { name: 'Міцність / Щит', desc: '+1 макс. HP корпусу або щита' },
      coins: { name: 'Бонус монет', desc: '+15% монет за хвилі та дроп' },
    },
  },
  en: {
    hub: 'Hub',
    wave: 'Wave',
    sector: 'Sector',
    sectors: ['Orbit', 'Asteroid Belt', 'Orion Nebula', 'Red Giant'],
    menuSub: 'Clear enemy formations and defend the orbit',
    tabCampaign: 'Campaign',
    tabEndless: '∞ Endless',
    tabDaily: 'Daily',
    bestWave: 'Wave',
    bestScore: 'Best',
    activeShip: 'Ship',
    play: 'Launch',
    turboMenu: 'Turbo Start (AD): Weapon Lv.2 + Shield',
    turboIngame: 'Turbo Start (AD)',
    hangar: 'Hangar',
    invite: 'Invite',
    controlsHint: 'Drag left-right · PC: ←/→ or A/D, Space — EMP',
    pauseTitle: 'Paused',
    resume: 'Resume',
    restart: 'Restart',
    toMenu: 'Main Menu',
    victory: 'Victory',
    defeat: 'Ship Destroyed',
    waveCleared: 'Wave Cleared',
    bossDefeated: 'Boss Defeated',
    dailyComplete: 'Daily Wave Complete',
    campaignComplete: 'All 20 waves cleared!',
    resWave: 'Wave',
    resScore: 'Score',
    resCoins: 'Coins',
    reviveAd: 'Second Chance (AD): +2 HP + EMP',
    doubleAd: '×2 Coins (AD)',
    nextWave: 'Next Wave',
    tryAgain: 'Try Again',
    hangarMenu: 'Hangar / Menu',
    empAd: '+1 EMP (AD)',
    hangarTitle: 'Hangar',
    shipsTab: 'Ships (3)',
    upgradesTab: 'Upgrades',
    selected: 'Equipped',
    select: 'Equip',
    buy: 'Buy',
    unlockAd: 'AD',
    maxed: 'Max',
    lbTitle: 'Star Wing Leaderboard',
    lbLoading: 'Loading leaderboard…',
    lbEmpty: 'No pilots yet — claim the #1 spot!',
    lbOffline: 'Leaderboard server unreachable.',
    lbWaveShort: 'w.',
    settingsTitle: 'Settings',
    soundSetting: 'Sound (ZzFX)',
    soundOn: 'On',
    soundOff: 'Off',
    langSetting: 'Language',
    settingsNote: 'Progress syncs automatically with Hub cloud.',
    bossPhase2: 'Phase 2',
    bossWarning: 'Warning: Sector Boss!',
    bossNames: ['Orbital Warden', 'Asteroid Titan', 'Orion Phantom', 'Giant Core'],
    adUnavailable: 'Ad unavailable right now, try later',
    notEnoughCoins: 'Not enough coins',
    inviteCopied: 'Invite link copied!',
    inviteShareText: (w) => `🚀 I reached Wave ${w} in Star Wing! Try to beat my score in 3D Mini Games Hub:`,
    dailyDoneHint: 'Today’s challenge cleared — replay for practice',
    powerups: {
      spread: 'Weapon +1',
      laser: 'Twin Laser',
      missile: 'Homing Missiles',
      shield: 'Energy Shield',
      heal: 'Repair +1 HP',
      magnet: 'Coin Magnet ×2',
      emp: '+1 EMP',
    },
    ships: {
      viper: { name: 'Viper', desc: 'Agile interceptor, balanced firepower' },
      twinfang: { name: 'Twin-Fang', desc: 'Twin lasers, rapid fire rate' },
      nova: { name: 'Nova Cruiser', desc: 'Wide 3-bolt spread + reinforced shield' },
    },
    upgrades: {
      damage: { name: 'Weapon Power', desc: '+15% shot damage per level' },
      firerate: { name: 'Fire Rate', desc: '+10% firing speed per level' },
      hull: { name: 'Hull / Shield', desc: '+1 max hull or shield hit' },
      coins: { name: 'Coin Bonus', desc: '+15% coins from waves & drops' },
    },
  },
};

export function t(key) {
  const dict = DICT[currentLang] || DICT.uk;
  const parts = String(key).split('.');
  let cur = dict;
  for (const p of parts) {
    if (cur && Object.prototype.hasOwnProperty.call(cur, p)) cur = cur[p];
    else return key;
  }
  return cur;
}
