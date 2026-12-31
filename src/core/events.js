// Сезонные ивенты. Ивентовый кейс собирается из существующих скинов по ключевым словам в названии.

import { CASES, ITEMS } from './catalog.js';
import { dayKey } from './time.js';

export const EVENTS = [
  {
    id: 'newyear-2027',
    title: 'Новогодний ивент',
    from: '2026-12-15',
    to: '2027-01-14',
    snow: true,
    giftCase: true, // раз в день бесплатно открыть ивентовый кейс
    caseName: 'Зимний кейс',
    keywords: /Winter|Frost|Snow|Ice|Polar|Glacier|Arctic|Blizzard|Cold|Freeze|Chill|Boreal|Night|Christmas|Gift|Candy|Mint|Aurora/i,
  },
];

export function activeEvent(now = new Date()) {
  const d = dayKey(now);
  return EVENTS.find((e) => d >= e.from && d <= e.to) || null;
}

// Собираем пул ивентового кейса: подходящие по названию скины, ножи и перчатки — из всех кейсов
let eventCaseCache = null;
export function eventCase(ev) {
  if (!ev) return null;
  if (eventCaseCache?.evId === ev.id) return eventCaseCache.c;
  const pool = [[], [], [], [], []];
  for (const [id, it] of Object.entries(ITEMS)) {
    const skin = it.n.split(' | ')[1] || '';
    if (!it.leg && ev.keywords.test(skin)) pool[it.r].push(id);
  }
  // Подстраховка: если в какой-то редкости пусто — добираем из самого свежего кейса
  for (let r = 0; r < 5; r++) if (!pool[r].length) pool[r] = CASES[0].pool[r].slice();
  const c = {
    id: 'event-' + ev.id,
    n: ev.caseName,
    img: CASES.find((x) => /Winter/.test(x.n))?.img || CASES[0].img,
    date: ev.from,
    pool,
    event: ev.id,
  };
  eventCaseCache = { evId: ev.id, c };
  return c;
}
