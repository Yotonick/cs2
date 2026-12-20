// Общие настройки игры. Всё, что хочется крутить при балансе, — здесь.

export const GAME_NAME = 'CS2 CASE SIM'; // рабочее название, поменять когда выберем

export const SAVE_KEY = 'cs2sim.save.v1';

export const ECONOMY = {
  startBalance: 20,
  keyPrice: 2.49,          // цена ключа, как в CS2
  targetRTP: 0.7,          // средняя окупаемость кейса (0.7 = в среднем возвращается 70% от стоимости открытия)
  minCasePrice: 0.03,
  // Шансы редкостей, канон CS2: Mil-Spec, Restricted, Classified, Covert, Rare Special
  rarityOdds: [0.7992, 0.1598, 0.032, 0.0064, 0.0026],
  stattrakChance: 0.1,
  maxOpenAtOnce: 5,
};

export const BONUS = {
  hourly: { amount: 2, cooldownMs: 60 * 60 * 1000 },
  daily: { base: 5, perStreak: 1, maxStreak: 7, cooldownMs: 20 * 60 * 60 * 1000, streakBreakMs: 48 * 60 * 60 * 1000 },
  click: { amount: 0.02 },  // кликер — копейки, но на ключ насобирать можно
};

export const ROULETTE = {
  cards: 60,          // карточек в ленте
  winIndex: 52,       // на какой карточке останавливаемся
  cardWidth: 150,
  gap: 6,
  durationMs: 6500,
  fastDurationMs: 1300,
  nearMissChance: 0.1, // шанс, что «★» проедет мимо стрелки на пару пикселей
};

// Паттерны (сид 0–999). Каждое правило срабатывает на скины с точно таким названием раскраски.
// tiers — редкие сиды по порядку важности: seeds — известные сиды для конкретного оружия,
// иначе берём count сидов, детерминированно выбранных по хэшу (одинаковые у всех игроков).
// mult — множитель цены: число или { 0: оружие, 1: нож, 2: перчатки }.
export const PATTERNS = [
  {
    skin: 'Case Hardened',
    tiers: [
      {
        label: 'Blue Gem · Tier 1', cls: 'gem', count: 3, mult: { 0: 12, 1: 8, 2: 6 },
        seeds: {
          'AK-47': [661, 670, 321, 955, 151, 179],
          'Five-SeveN': [278, 690, 868, 363, 872],
          '★ Karambit': [387, 442, 463, 853, 269],
        },
      },
      { label: 'Blue Gem · Tier 2', cls: 'gem', count: 12, mult: { 0: 4, 1: 3, 2: 2.5 } },
      { label: 'Синий верх', cls: 'good', count: 40, mult: 1.4 },
    ],
  },
  {
    skin: 'Marble Fade',
    tiers: [
      { label: 'Fire & Ice', cls: 'gem', count: 12, mult: 2.2 },
      { label: 'Fake Fire & Ice', cls: 'good', count: 25, mult: 1.3 },
    ],
  },
  {
    skin: 'Crimson Web',
    tiers: [{ label: 'Центральная паутина', cls: 'good', count: 25, mult: { 0: 1.15, 1: 1.5, 2: 1.4 } }],
  },
  {
    skin: 'Fade',
    // Процент фейда считается из сида: min..max. Множитель — по первому порогу, который процент перешёл.
    fade: { min: 80, max: 100, steps: [[99, 1.35, 'gem'], [97, 1.18, 'good'], [94, 1.06, ''], [88, 1, ''], [0, 0.92, '']] },
  },
];

// Коллекции: каждый кейс — коллекция из обычных скинов (без ножей и перчаток, как в CS2).
// Скин засчитывается, если он хоть раз был у игрока. Награда — доля от суммы самых дешёвых версий скинов.
export const COLLECTIONS = {
  rewardShare: 0.5,
};

// Звуки: сэмплы из public/sounds (Kenney, CC0 — см. docs/SOUNDS.md).
// Событие → слои [файл, громкость, задержка мс]. Громкость 0..1, всё дополнительно идёт через master.
export const SOUND = {
  master: 0.7,
  tickMinGapMs: 28,          // на быстрой ленте не превращаем тики в треск
  tickRateJitter: 0.06,      // лёгкий разброс высоты тика, чтобы лента звучала живее
  events: {
    tick: [['tick', 0.55]],
    open: [['open', 0.8]],
    reveal: [
      [['reveal0', 0.5]],                                   // Mil-Spec
      [['reveal1', 0.6]],                                   // Restricted
      [['reveal2', 0.6], ['shine2', 0.35, 120]],            // Classified
      [['bell3', 0.7], ['reveal3', 0.5, 80]],               // Covert
      [['bell4', 0.8], ['shimmer', 0.55, 60], ['reveal3', 0.45, 260]], // ★ нож / перчатки
    ],
    gem: [['shimmer', 0.6], ['reveal3', 0.4, 150]],         // редкий паттерн
    coin: [['coin', 0.7]],
    coins: [['coins', 0.75]],                               // крупная сумма: коллекция, дорогая продажа
    click: [['click', 0.45]],
    toggle: [['toggle', 0.5]],
    error: [['error', 0.55]],
    news: [['news', 0.5]],
  },
};
