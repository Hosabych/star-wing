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
    medalsTab: 'Медалі',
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
    bossWarning: 'УВАГА: БОС!',
    bonusWaveTitle: 'Зіркова лихоманка!',
    bonusPerfect: 'ІДЕАЛЬНО! +80 🪙',
    overdriveReady: 'ФОРСАЖ ×2!',
    grazeLabel: 'Graze',
    perkTitle: 'Обери перк забігу',
    perkSub: 'Бонус діє до кінця поточного польоту',
    perkRerollAd: 'Реролл (AD)',
    medalUnlocked: 'Медаль відкрито',
    bossNames: ['Дредноут', 'Матка-Вулик', 'Призмове Ядро Оріона', 'Багряний Левіафан'],
    perks: {
      wingman: { name: '+1 Дрон-напарник', desc: 'Летить поруч, повторює залпи й приймає 1 удар' },
      pierce: { name: 'Пробивна плазма', desc: 'Кулі пробивають +1 ворога наскрізь' },
      missiles_x2: { name: 'Ракети ×2', desc: 'Подвійний урон і частіші самонавідні ракети' },
      magnet_coins: { name: 'Золотий магніт', desc: '+30% радіус магніту й +20% монет' },
      shield_regen: { name: 'Регенерація щита', desc: 'Відновлює +1 енергощит кожні 2 хвилі' },
      emp_overcharge: { name: 'EMP-перезаряд', desc: '+1 заряд EMP і сильніша ударна хвиля' },
      graze_master: { name: 'Майстер Graze', desc: 'Подвійний заряд Форсажу від ухилень' },
      repair_kit: { name: 'Ремкомплект', desc: '+1 HP корпусу та +1 макс. енергощит' },
    },
    medals: {
      perfect_wave: { name: 'Ідеальна хвиля', cond: 'Знищ 100% цілей у Зірковій лихоманці' },
      combo_25: { name: 'Комбо ×25', cond: 'Набери комбо ×25 за один забіг' },
      graze_100: { name: 'Недоторканий', cond: '100 близьких ухилень (Graze) сумарно' },
      all_sectors: { name: 'Підкорювач галактики', cond: 'Пройди всі 20 хвиль (4 сектори)' },
      boss_slayer_3: { name: 'Мисливець на босів', cond: 'Знищ 3 босів сумарно' },
      twin_wingman: { name: 'Повна ескадрилья', cond: 'Май 2 дронів-напарників одночасно' },
      weapon_lv4: { name: 'Максимальна міць', cond: 'Прокачай зброю в бою до Рів.4' },
      overdrive_5: { name: 'Пілот Форсажу', cond: 'Активуй Overdrive 5 разів сумарно' },
      endless_10: { name: 'Ветеран ∞', cond: 'Дійди до 10-ї хвилі в ∞ Виживанні' },
      daily_hero: { name: 'Щоденний ас', cond: 'Пройди Випробування дня' },
      emp_ace: { name: 'Імпульсний удар', cond: 'Застосуй EMP-бомбу в бою' },
      ship_collector: { name: 'Колекціонер ангару', cond: 'Відкрий усі 3 кораблі' },
    },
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
      wingman: 'Дрон-напарник!',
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
    medalsTab: 'Medals',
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
    bossWarning: 'WARNING: BOSS!',
    bonusWaveTitle: 'Star Fever!',
    bonusPerfect: 'PERFECT! +80 🪙',
    overdriveReady: 'OVERDRIVE ×2!',
    grazeLabel: 'Graze',
    perkTitle: 'Choose a run perk',
    perkSub: 'Active until the end of this run',
    perkRerollAd: 'Reroll (AD)',
    medalUnlocked: 'Medal unlocked',
    bossNames: ['Dreadnought', 'Hive Mother', 'Orion Prism Core', 'Crimson Leviathan'],
    perks: {
      wingman: { name: '+1 Wingman Drone', desc: 'Flies beside you, echoes fire & absorbs 1 hit' },
      pierce: { name: 'Piercing Plasma', desc: 'Player shots pierce +1 extra enemy' },
      missiles_x2: { name: 'Missiles ×2', desc: 'Double damage & faster homing missiles' },
      magnet_coins: { name: 'Gold Magnet', desc: '+30% magnet radius & +20% coins' },
      shield_regen: { name: 'Shield Regen', desc: 'Restores +1 energy shield every 2 waves' },
      emp_overcharge: { name: 'EMP Overcharge', desc: '+1 EMP charge & stronger shockwave' },
      graze_master: { name: 'Graze Master', desc: 'Double Overdrive charge from near misses' },
      repair_kit: { name: 'Repair Kit', desc: '+1 Hull HP & +1 max Energy Shield' },
    },
    medals: {
      perfect_wave: { name: 'Perfect Wave', cond: 'Clear 100% targets in Star Fever' },
      combo_25: { name: 'Combo ×25', cond: 'Reach a ×25 kill combo in one run' },
      graze_100: { name: 'Untouchable', cond: 'Score 100 total Graze near-misses' },
      all_sectors: { name: 'Galaxy Conqueror', cond: 'Clear all 20 waves (4 sectors)' },
      boss_slayer_3: { name: 'Boss Slayer', cond: 'Defeat 3 bosses total' },
      twin_wingman: { name: 'Full Squadron', cond: 'Have 2 Wingman drones at once' },
      weapon_lv4: { name: 'Max Firepower', cond: 'Upgrade weapon to Lv.4 in combat' },
      overdrive_5: { name: 'Overdrive Ace', cond: 'Trigger Overdrive 5 times total' },
      endless_10: { name: 'Endless Veteran', cond: 'Reach Wave 10 in ∞ Endless' },
      daily_hero: { name: 'Daily Ace', cond: 'Clear a Daily Wave' },
      emp_ace: { name: 'Pulse Strike', cond: 'Trigger an EMP bomb in combat' },
      ship_collector: { name: 'Hangar Collector', cond: 'Unlock all 3 ships' },
    },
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
      wingman: 'Wingman Drone!',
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
