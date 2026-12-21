// Дроп из кейса — по схеме CS2 (сами шансы щедрее канона, см. config.js):
// 1) редкость по шансам ECONOMY.rarityOdds (если в кейсе нет предметов этой редкости — берём ближайшую ниже)
// 2) равновероятно скин внутри редкости
// 3) флоат равномерно на [fmin, fmax] скина
// 4) StatTrak с шансом 10% (у перчаток не бывает)
// 5) паттерн — равномерный сид 0–999 (у ванильных ножей сида нет)

import { ECONOMY, PITY } from '../config.js';
import { itemEV, itemPrice } from './pricing.js';
import { getItem, wearRange } from './catalog.js';
import { goldStickers } from './packs.js';
import { rand, randInt, pick, uid } from './rng.js';
import { PATTERN_MAX } from './patterns.js';

export function rollRarity(c) {
  const u = rand();
  let acc = 0, r = 0;
  for (let i = 0; i < ECONOMY.rarityOdds.length; i++) {
    acc += ECONOMY.rarityOdds[i];
    if (u < acc) { r = i; break; }
    r = i;
  }
  while (r > 0 && !c.pool[r].length) r--;
  return r;
}

export function rollFloat(it) {
  if (it.fmin < 0) return -1;
  return it.fmin + rand() * (it.fmax - it.fmin);
}

export const rollPattern = (it) => (it.fmin < 0 ? -1 : randInt(0, PATTERN_MAX));

export function makeInstance(id, { st = null, fl = null, pat = null, source = null } = {}) {
  const it = getItem(id);
  fl ??= rollFloat(it);
  pat ??= rollPattern(it);
  return {
    uid: uid(),
    id,
    fl,
    pat,
    st: st ?? (it.st ? rand() < ECONOMY.stattrakChance : false),
    t: Date.now(),
    src: source, // откуда пришёл: { type: 'case', id } и т.п.
    ...(it.sv ? { stickers: goldStickers(id, `${id}:${fl.toFixed(6)}:${pat}`, source?.id) } : {}),
  };
}

// Предмет с рынка по детерминированному сиду из market.listingSeeds
export function instanceFromSeed(id, seed, source) {
  const it = getItem(id);
  return makeInstance(id, {
    fl: it.fmin < 0 ? -1 : it.fmin + seed.fl01 * (it.fmax - it.fmin),
    pat: it.fmin < 0 ? -1 : Math.floor(seed.pat01 * (PATTERN_MAX + 1)),
    st: seed.st,
    source,
  });
}

// Предмет по ордеру: флоат случайный внутри выбранного износа, без StatTrak
export function instanceInWear(id, w, source) {
  const it = getItem(id);
  const r = wearRange(it, w);
  return makeInstance(id, { fl: r ? r[0] + rand() * (r[1] - r[0]) : -1, st: false, source });
}

// Свой кейс (core/custom.js): у каждого предмета свой шанс c.items[i].p
function rollCustom(c) {
  const u = rand();
  let acc = 0;
  for (const x of c.items) { acc += x.p; if (u < acc) return x.id; }
  return c.items[c.items.length - 1].id;
}

export function rollCase(c) {
  const id = c.custom ? rollCustom(c) : pick(c.pool[rollRarity(c)]);
  return makeInstance(id, { source: { type: 'case', id: c.id } });
}

// Гарантированная удача (core/pity.js). Кейсы CS2 — «Тайное» (изредка ★); свои — предмет не дешевле кейса.
// null — в кейсе такого нет, тогда открываем как обычно
export function rollLucky(c, market) {
  const source = { type: 'case', id: c.id };
  if (!c.custom) {
    const r = c.pool[4].length && rand() < PITY.red.knife ? 4 : 3;
    return c.pool[r].length ? makeInstance(pick(c.pool[r]), { source }) : null;
  }
  const good = c.items.filter((x) => itemEV(x.id) >= c.price);
  const total = good.reduce((a, x) => a + x.p, 0);
  if (!total) return null;
  for (let k = 0; k < 40; k++) { // цена зависит от износа и рынка, поэтому проверяем сам экземпляр
    let u = rand() * total, i = 0;
    while (i < good.length - 1 && u >= good[i].p) u -= good[i++].p;
    const inst = makeInstance(good[i].id, { source });
    if (itemPrice(inst, market) >= c.price) return inst;
  }
  return null;
}

// Случайный предмет для «массовки» в ленте рулетки (по тем же шансам, без флоата)
export function fillerItem(c) {
  if (c.custom) { const id = rollCustom(c); return { id, r: getItem(id).r }; }
  const r = rollRarity(c);
  return { id: pick(c.pool[r]), r };
}
