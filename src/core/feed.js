// Лента дропов ботов: детерминированно по времени, у всех одинаковая.

import { FEED, NICKS } from '../config.js';
import { CASES, getItem } from './catalog.js';
import { customCases } from './custom.js';
import { hash01, hashStr } from './rng.js';

export const feedSlot = (now) => Math.floor(now / FEED.intervalMs);

function pickRarity(u, c) {
  let acc = 0;
  for (let r = 0; r < FEED.odds.length; r++) {
    acc += FEED.odds[r];
    if (u < acc && c.pool[r].length) return r;
  }
  for (let r = 4; r >= 0; r--) if (c.pool[r].length) return r;
  return 0;
}

// Из своего кейса: шансы предметов сглажены (p^0.45), чтобы в ленте мелькало и дорогое, как на кейс-сайтах
function pickCustom(u, c) {
  const w = c.items.map((x) => Math.pow(x.p, 0.45));
  let acc = 0, s = w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { acc += w[i] / s; if (u < acc) return c.items[i].id; }
  return c.items[c.items.length - 1].id;
}

// Дроп бота в слот n
export function botDrop(n) {
  const own = customCases();
  const nick = NICKS[Math.floor(hash01(`fn#${n}`) * NICKS.length)];
  if (own.length && hash01(`fo#${n}`) < FEED.customShare) {
    const c = own[Math.floor(hash01(`fc#${n}`) * own.length)];
    const id = pickCustom(hash01(`fr#${n}`), c);
    return { key: `b${n}`, t: n * FEED.intervalMs, nick, id, r: getItem(id).r, caseId: c.id };
  }
  const c = CASES[hashStr(`fc#${n}`) % CASES.length];
  const r = pickRarity(hash01(`fr#${n}`), c);
  const tier = c.pool[r];
  const id = tier[hashStr(`fi#${n}`) % tier.length];
  return { key: `b${n}`, t: n * FEED.intervalMs, nick, id, r, caseId: c.id };
}

// Последние count дропов ботов к моменту now (новые первыми)
export function botFeed(now, count = FEED.size) {
  const s = feedSlot(now);
  return Array.from({ length: count }, (_, i) => botDrop(s - i));
}
