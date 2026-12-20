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

// Живой рынок. Всё детерминировано по времени: у всех игроков в один момент одинаковые цены и новости
// (на этапе 6 рынок переедет на сервер без изменения правил).
// Индекс каждой серии — процесс с возвратом к среднему: x(t) = a·x(t−1) + sigma·шум. Множитель цены = e^x.
export const MARKET = {
  tickMs: 2 * 60 * 1000,     // один тик рынка — 2 минуты
  window: 260,               // сколько прошлых тиков учитывать при расчёте (a^window ≈ 0)
  historyTicks: 360,         // длина графиков: 360 тиков = 12 часов
  series: {
    all: { a: 0.99, sigma: 0.005 },    // весь рынок
    case: { a: 0.98, sigma: 0.018 },   // кейс и скины из его коллекции (≈ ±9%)
    knife: { a: 0.985, sigma: 0.015 }, // все ножи
    glove: { a: 0.985, sigma: 0.016 }, // все перчатки
    item: { a: 0.97, sigma: 0.009 },   // личный шум скина (≈ ±4%)
  },
  events: {
    chance: 0.035,           // шанс события в тик (≈ раз в час)
    decay: 0.995,            // как быстро затухает эффект (половина за ~4.6 часа)
    lookback: 1000,          // сколько тиков назад ещё ищем события
  },
  sellFee: 0.10,             // комиссия при моментальной продаже
  listingFee: 0.05,          // комиссия с проданного лота
  maxCatchUpMs: 24 * 60 * 60 * 1000, // сколько оффлайна досчитываем (лоты, ордера)
  lot: { base: 0.12, steep: 7, maxCount: 20, maxMarkup: 3 },  // шанс продажи лота за тик = base·e^(−steep·(цена/рынок−1))
  order: { base: 0.10, steep: 9, maxCount: 10, minShare: 0.5 }, // шанс исполнения ордера = base·e^(−steep·(1−цена/рынок))
  listingsPerItem: 6,        // сколько предложений показывать по скину
  listingsRefreshTicks: 15,  // предложения обновляются раз в 30 минут
  rotation: {
    periodMs: 7 * 24 * 60 * 60 * 1000, // ротация раз в неделю
    inDrop: 8,                // столько кейсов в активном дропе — они дешевле
    dropMult: 0.85,
    newMult: 1.25,            // «новинка недели»
    newFrom: 10,              // новинку выбираем из 10 самых свежих кейсов
    outGrowth: 0.03,          // кейс вне дропа дорожает на 3% в неделю…
    outMax: 1.3,              // …но не больше чем в 1.3 раза
    outLookback: 10,
  },
};

// Шаблоны событий рынка. target: case (случайный кейс), knife, glove, all. pct — диапазон изменения.
export const MARKET_EVENTS = [
  { target: 'case', pct: [15, 40], text: 'Стример открыл «{name}» на трансляции: спрос вырос на {pct}%' },
  { target: 'case', pct: [10, 25], text: 'Про-игрок засветил скины из «{name}»: +{pct}%' },
  { target: 'case', pct: [-25, -10], text: 'Перекупщики сбрасывают «{name}»: −{pct}%' },
  { target: 'case', pct: [-20, -8], text: 'Слухи о переиздании «{name}»: цены просели на {pct}%' },
  { target: 'knife', pct: [8, 20], text: 'Ножи в моде: весь сегмент +{pct}%' },
  { target: 'knife', pct: [-15, -6], text: 'Крупный трейдер продаёт коллекцию ножей: −{pct}%' },
  { target: 'glove', pct: [8, 22], text: 'Перчатки снова в тренде: +{pct}%' },
  { target: 'glove', pct: [-15, -6], text: 'Перчатки дешевеют: −{pct}%' },
  { target: 'all', pct: [5, 10], text: 'Анонс мейджора: весь рынок растёт на {pct}%' },
  { target: 'all', pct: [-8, -4], text: 'Обновление игры обвалило рынок на {pct}%' },
];
