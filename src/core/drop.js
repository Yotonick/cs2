// Дроп из кейса — канон CS2:
// 1) редкость по шансам ECONOMY.rarityOdds (если в кейсе нет предметов этой редкости — берём ближайшую ниже)
// 2) равновероятно скин внутри редкости
// 3) флоат равномерно на [fmin, fmax] скина
// 4) StatTrak с шансом 10% (у перчаток не бывает)

import { ECONOMY } from '../config.js';
import { getItem } from './catalog.js';
import { rand, pick, uid } from './rng.js';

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

export function makeInstance(id, { st = null, fl = null, source = null } = {}) {
  const it = getItem(id);
  return {
    uid: uid(),
    id,
    fl: fl ?? rollFloat(it),
    st: st ?? (it.st ? rand() < ECONOMY.stattrakChance : false),
    t: Date.now(),
    src: source, // откуда пришёл: { type: 'case', id } и т.п.
  };
}

export function rollCase(c) {
  const r = rollRarity(c);
  const id = pick(c.pool[r]);
  return makeInstance(id, { source: { type: 'case', id: c.id } });
}

// Случайный предмет для «массовки» в ленте рулетки (по тем же шансам, без флоата)
export function fillerItem(c) {
  const r = rollRarity(c);
  return { id: pick(c.pool[r]), r };
}
