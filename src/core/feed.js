// Лента дропов ботов: детерминированно по времени, у всех одинаковая.

import { FEED } from '../config.js';
import { CASES } from './catalog.js';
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

// Дроп бота в слот n
export function botDrop(n) {
  const c = CASES[hashStr(`fc#${n}`) % CASES.length];
  const r = pickRarity(hash01(`fr#${n}`), c);
  const tier = c.pool[r];
  const id = tier[hashStr(`fi#${n}`) % tier.length];
  const nick = FEED.nicks[hashStr(`fn#${n}`) % FEED.nicks.length] + (hashStr(`fk#${n}`) % 90 + 10);
  return { key: `b${n}`, t: n * FEED.intervalMs, nick, id, r, caseId: c.id };
}

// Последние count дропов ботов к моменту now (новые первыми)
export function botFeed(now, count = FEED.size) {
  const s = feedSlot(now);
  return Array.from({ length: count }, (_, i) => botDrop(s - i));
}
