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
