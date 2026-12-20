// Модель цен. В базе цен нет, поэтому считаем свою:
//   цена экземпляра = базовая цена скина (FN) × множитель износа × множитель StatTrak × множитель паттерна × множитель рынка
// Базовая цена детерминирована по id скина (у всех игроков одинаковая).
// Множитель рынка пока 1 — живой рынок появится на этапе 3 (src/core/market.js).

import { ECONOMY } from '../config.js';
import { CASES, ITEMS, getItem, wearIndex } from './catalog.js';
import { hash01 } from './rng.js';
import { avgPatternMult, patternMult } from './patterns.js';

// Диапазоны базовой цены (USD, Factory New) по редкости; внутри — лог-равномерно по хэшу
const RANGE = [
  [0.06, 1.6],   // Mil-Spec
  [0.4, 9],      // Restricted
  [2.5, 50],     // Classified
  [10, 240],     // Covert
];
const KNIFE_RANGE = [110, 1500];
const GLOVE_RANGE = [90, 1100];

// Популярное оружие стоит дороже
const HYPE = {
  'AK-47': 2, AWP: 2.2, 'M4A4': 1.6, 'M4A1-S': 1.7, 'Desert Eagle': 1.5, 'USP-S': 1.5, 'Glock-18': 1.4,
  '★ Karambit': 1.9, '★ Butterfly Knife': 2, '★ M9 Bayonet': 1.7, '★ Talon Knife': 1.5, '★ Skeleton Knife': 1.5,
  '★ Sport Gloves': 1.8, '★ Specialist Gloves': 1.4, '★ Driver Gloves': 1.3,
};
const PHASE = { Ruby: 4.5, Sapphire: 5, 'Black Pearl': 3.2, Emerald: 6, 'Phase 2': 1.35, 'Phase 4': 1.2 };

// Множители износа относительно FN
export const WEAR_MULT = [1, 0.72, 0.5, 0.41, 0.36];

const logRange = ([a, b], u) => a * Math.pow(b / a, u);

const baseCache = {};
export function basePrice(id) {
  if (baseCache[id] !== undefined) return baseCache[id];
  const it = getItem(id);
  const u = hash01('price:' + id);
  const weapon = it.n.split(' | ')[0];
  let p;
  if (it.r < 4) p = logRange(RANGE[it.r], u);
  else {
    p = logRange(it.k === 2 ? GLOVE_RANGE : KNIFE_RANGE, u);
    if (it.fmin < 0) p *= 0.75; // ванильный нож без раскраски
    p *= PHASE[it.ph] || 1;
  }
  p *= HYPE[weapon] || 1;
  return (baseCache[id] = p);
}

export function stattrakMult(it) {
  return it.k === 1 ? 1.25 : 1.9;
}

// Цена конкретного экземпляра { id, fl, st, pat }
export function itemPrice(inst, market = null) {
  const it = getItem(inst.id);
  let p = basePrice(inst.id);
  const w = wearIndex(inst.fl);
  if (w > 0) p *= WEAR_MULT[w];
  if (inst.st) p *= stattrakMult(it);
  p *= patternMult(inst);
  if (market) p *= market.mult(inst.id);
  return round2(Math.max(0.03, p));
}

export const round2 = (x) => Math.round(x * 100) / 100;

// --- Ожидаемая стоимость дропа из кейса (для расчёта цены кейса) ---

// Средний множитель износа для скина: флоат равномерен на [fmin, fmax]
function avgWearMult(it) {
  if (it.fmin < 0) return 1;
  const edges = [0, 0.07, 0.15, 0.38, 0.45, 1];
  const len = it.fmax - it.fmin || 1;
  let m = 0;
  for (let w = 0; w < 5; w++) {
    const a = Math.max(edges[w], it.fmin), b = Math.min(edges[w + 1], it.fmax);
    if (b > a) m += ((b - a) / len) * WEAR_MULT[w];
  }
  return m;
}

export function caseEV(c) {
  const odds = ECONOMY.rarityOdds;
  let ev = 0;
  c.pool.forEach((tier, r) => {
    if (!tier.length) return;
    let avg = 0;
    for (const id of tier) {
      const it = ITEMS[id];
      const st = it.st ? 1 + ECONOMY.stattrakChance * (stattrakMult(it) - 1) : 1;
      avg += basePrice(id) * avgWearMult(it) * st * avgPatternMult(id);
    }
    ev += odds[r] * (avg / tier.length);
  });
  return ev;
}

// Цена самого кейса подбирается так, чтобы окупаемость (EV / (кейс + ключ)) была около targetRTP.
// Если EV слишком мал — кейс стоит минимум, а окупаемость выходит ниже (как у дешёвых кейсов в реальной CS).
const casePriceCache = {};
// Цена кейса без рынка и без округления
export function casePriceRaw(c) {
  if (casePriceCache[c.id] === undefined) {
    const raw = caseEV(c) / ECONOMY.targetRTP - ECONOMY.keyPrice;
    const jitter = 0.9 + 0.2 * hash01('case:' + c.id);
    casePriceCache[c.id] = Math.max(ECONOMY.minCasePrice, raw * jitter);
  }
  return casePriceCache[c.id];
}

export function casePrice(c, market = null) {
  let p = casePriceRaw(c);
  if (market) p *= market.caseMult(c.id);
  return round2(p);
}

export const openCost = (c, market) => round2(casePrice(c, market) + ECONOMY.keyPrice);

export const allCasePrices = () => CASES.map((c) => [c.n, casePrice(c), caseEV(c)]);

// Самая дешёвая версия скина: худший износ, без StatTrak, обычный паттерн
export const cheapestPrice = (id) => {
  const it = getItem(id);
  return itemPrice({ id, fl: it.fmin < 0 ? -1 : it.fmax - 1e-6, st: false });
};
