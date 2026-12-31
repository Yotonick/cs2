// Модель цен. В базе цен нет, поэтому считаем свою:
//   цена экземпляра = базовая цена скина (FN) × множитель износа × множитель StatTrak × множитель паттерна × множитель рынка
// Базовая цена детерминирована по id скина (у всех игроков одинаковая).
// Множитель рынка пока 1 — живой рынок появится на этапе 3 (src/core/market.js).

import { caseSale } from './live.js';
import { CHARMS, ECONOMY, LEGENDS, SOUVENIR, STAR_PRICE, STICKERS, TOP_PRICES, TRADEUP } from '../config.js';
import { CASES, ITEMS, getCase, getItem, itemCapsule, itemCase, wearIndex } from './catalog.js';
import { hash01 } from './rng.js';
import { avgPatternMult, patternMult } from './patterns.js';

// Диапазоны базовой цены (USD, Factory New) по редкости; внутри — лог-равномерно по хэшу
const RANGE = [
  [0.06, 1.6],   // Mil-Spec
  [0.4, 9],      // Restricted
  [2.5, 50],     // Classified
  [10, 240],     // Covert
];

// Популярное оружие стоит дороже (ножи и перчатки — в config.js → STAR_PRICE)
const HYPE = {
  'AK-47': 2, AWP: 2.2, 'M4A4': 1.6, 'M4A1-S': 1.7, 'Desert Eagle': 1.5, 'USP-S': 1.5, 'Glock-18': 1.4,
};

// Множители износа относительно FN
export const WEAR_MULT = [1, 0.72, 0.5, 0.41, 0.36];

const logRange = ([a, b], u) => a * Math.pow(b / a, u);

// Нож или перчатки: тип × раскраска × фаза × разброс
function starPrice(it, u) {
  const S = STAR_PRICE, glove = it.k === 2;
  const [type, skin = ''] = it.n.replace('★ ', '').split(' | ');
  const base = (glove ? S.glove : S.knife)[type] ?? (glove ? 400 : 450); // новый тип из обновления данных — средняя цена
  return base * ((glove ? S.gloveSkin : S.knifeSkin)[skin] ?? S.other) * (S.phase[it.ph] || 1) * (1 - S.spread + 2 * S.spread * u);
}

const baseCache = {};
export function basePrice(id) {
  if (baseCache[id] !== undefined) return baseCache[id];
  const it = getItem(id);
  const u = hash01('price:' + id);
  const weapon = it.n.split(' | ')[0];
  let p;
  if (it.leg) p = LEGENDS[(it.sv ? 'SV ' : '') + it.n + (it.ph ? ` (${it.ph})` : '')] ?? 500; // цена задана вручную
  else if (it.k === 0 && TOP_PRICES[it.n]) p = TOP_PRICES[it.n];
  else if (it.tour) p = 0.03; // золотая наклейка живёт только на сувенире
  else if (it.k === 4) p = logRange(CHARMS.priceRange[it.r], u);
  else if (it.sv) p = logRange(it.lo ? SOUVENIR.lowRange[it.lo - 1] : RANGE[it.r], u) * (it.lo ? 1 : HYPE[weapon] || 1) * SOUVENIR.mult;
  else if (it.k === 3) p = logRange(STICKERS.priceRange[it.r], u); // наклейка
  else if (it.r < 4) p = logRange(RANGE[it.r], u) * (HYPE[weapon] || 1);
  else {
    p = starPrice(it, u);
  }
  return (baseCache[id] = Math.max(p, craftFloor(id, it)));
}

// «Спрос со стороны контрактов», как на настоящем рынке: дешёвый скин не может стоить меньше,
// чем доля средней цены следующей редкости его коллекции / число входов. Иначе контракты из самых
// дешёвых скинов давали бы гарантированный плюс. Наклейки — то же для крафта 5 → 1.
const floorCache = {};
function craftFloor(id, it) {
  const sticker = it.k === 3;
  if (it.k !== 0 && !sticker) return 0;
  const c = getCase(sticker ? itemCapsule[id] : itemCase[id]);
  if (!c || c.event || it.r >= (sticker ? 3 : 4)) return 0;
  const key = c.id + ':' + it.r;
  if (floorCache[key] === undefined) {
    const next = c.pool[it.r + 1] || [];
    const need = sticker ? STICKERS.craftCount : it.r === 3 ? TRADEUP.covertCount : TRADEUP.count;
    floorCache[key] = next.length ? (next.reduce((a, x) => a + basePrice(x), 0) / next.length) * (it.r === 3 && !sticker ? TRADEUP.covertFloorShare : TRADEUP.floorShare) / need : 0;
  }
  return floorCache[key];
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
  if (inst.stickers?.length) p += stickersValue(inst);
  if (market) p *= market.mult(inst.id);
  p = round2(Math.max(0.03, p));
  return inst.charm ? round2(p + itemPrice({ id: inst.charm.id, fl: -1 }, market)) : p; // брелок снимается целым — считаем полную цену
}

// Наклейки на оружии добавляют долю своей цены (config.js → STICKERS.applyShare)
export function stickersValue(inst) {
  let v = 0;
  for (const s of inst.stickers) {
    const st = getItem(s.id);
    if (st && !st.tour) v += basePrice(s.id) * STICKERS.applyShare[st.r];
  }
  return v;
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

// Ожидаемая цена одного выпавшего экземпляра скина (износ, StatTrak, паттерн — в среднем)
const evCache = new Map(); // от рынка не зависит, поэтому считаем один раз
export function itemEV(id) {
  if (!evCache.has(id)) evCache.set(id, calcEV(id));
  return evCache.get(id);
}
function calcEV(id) {
  const it = ITEMS[id];
  const st = it.st ? 1 + ECONOMY.stattrakChance * (stattrakMult(it) - 1) : 1;
  return basePrice(id) * avgWearMult(it) * st * avgPatternMult(id);
}

export function caseEV(c) {
  if (c.custom) return c.items.reduce((a, x) => a + x.p * itemEV(x.id), 0);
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
    const raw = caseEV(c) / ECONOMY.targetRTP - (c.capsule ? 0 : ECONOMY.keyPrice); // капсулы без ключа
    const jitter = 0.9 + 0.2 * hash01('case:' + c.id);
    casePriceCache[c.id] = Math.max(ECONOMY.minCasePrice, raw * jitter);
  }
  return casePriceCache[c.id];
}

export function casePrice(c, market = null) {
  if (c.custom) return c.price; // свои кейсы — фиксированная цена, рынок их не двигает
  let p = casePriceRaw(c);
  if (market) p *= market.caseMult(c.id);
  return round2(p);
}

// Цена открытия без ивентов и со скидкой ивента (core/live.js)
export const fullCost = (c, market) => round2(casePrice(c, market) + (c.capsule || c.custom ? 0 : ECONOMY.keyPrice));
export const openCost = (c, market) => { const k = c.limited ? 0 : caseSale(c.id); return k ? Math.max(0.01, round2(fullCost(c, market) * (1 - k))) : fullCost(c, market); };

export const allCasePrices = () => CASES.map((c) => [c.n, casePrice(c), caseEV(c)]);

// Самая дешёвая версия скина: худший износ, без StatTrak, обычный паттерн
export const cheapestPrice = (id) => {
  const it = getItem(id);
  return itemPrice({ id, fl: it.fmin < 0 ? -1 : it.fmax - 1e-6, st: false });
};
