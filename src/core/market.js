// Живой рынок. Чистые функции от времени — без состояния, поэтому:
//  • у всех игроков в один момент одинаковые цены и новости;
//  • оффлайн ничего «досчитывать» не нужно — цена в любой момент считается сразу;
//  • на этапе 6 этот же код поедет на сервер.
//
// Серия (весь рынок, кейс, ножи, перчатки, отдельный скин) — процесс с возвратом к среднему:
//   x(t) = a·x(t−1) + sigma·шум(t),  шум детерминирован по (серия, t).
// Поверх — события: разовый скачок, который затухает со временем.
// Множитель цены = e^(сумма серий). Ротация кейсов — недельная, тоже по времени.

import { MARKET, MARKET_EVENTS } from '../config.js';
import { CASES, ITEMS, getItem, itemCase } from './catalog.js';
import { hash01, hashStr } from './rng.js';

export const tickOf = (now) => Math.floor(now / MARKET.tickMs);
export const tickTime = (t) => t * MARKET.tickMs;

// Нормальный шум по Боксу–Мюллеру из двух детерминированных чисел
function gauss(key, t) {
  const u = Math.max(1e-12, hash01(`${key}#${t}`));
  const v = hash01(`${key}@${t}`);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const kindOf = (key) => key.split(':')[0];

// --- события ---

// Событие в тик t (или null). Одно событие на тик максимум, цель выбирается по хэшу.
const eventCache = new Map();
export function eventAt(t) {
  if (eventCache.has(t)) return eventCache.get(t);
  let ev = null;
  if (hash01(`ev#${t}`) < MARKET.events.chance) {
    const tpl = MARKET_EVENTS[hashStr(`evt#${t}`) % MARKET_EVENTS.length];
    const [lo, hi] = tpl.pct;
    const pct = Math.round(lo + (hi - lo) * hash01(`evp#${t}`));
    let key = tpl.target, name = '';
    if (tpl.target === 'case') {
      const c = CASES[hashStr(`evc#${t}`) % CASES.length];
      key = `case:${c.id}`;
      name = c.n;
    }
    ev = { t, key, pct, shock: Math.log(1 + pct / 100), text: tpl.text.replace('{name}', name).replace('{pct}', Math.abs(pct)) };
  }
  if (eventCache.size > 5000) eventCache.clear();
  eventCache.set(t, ev);
  return ev;
}

// Последние события до тика T включительно (новые сверху)
export function recentEvents(T, count = 20, maxBack = MARKET.events.lookback) {
  const out = [];
  for (let t = T; t > T - maxBack && out.length < count; t--) {
    const ev = eventAt(t);
    if (ev) out.push(ev);
  }
  return out;
}

// --- серии ---

// История серии: значения x на тиках [T−len+1 … T]. Кэшируется на текущий T.
const histCache = new Map();

// Шум серии на тиках [t0 … t1]. Новый тик — это один новый шум, остальные 260 те же: держим их, а не считаем заново
const noiseCache = new Map();
function noise(key, t0, t1) {
  const old = noiseCache.get(key);
  if (old && old.t0 <= t0 && old.t1 >= t1) return old;
  const v = new Float64Array(t1 - t0 + 1);
  for (let t = t0; t <= t1; t++) v[t - t0] = old && t >= old.t0 && t <= old.t1 ? old.v[t - old.t0] : gauss(key, t);
  const n = { t0, t1, v };
  if (noiseCache.size > 4000) noiseCache.clear();
  noiseCache.set(key, n);
  return n;
}
export function seriesHistory(key, T, len = 1) {
  const ck = `${key}|${T}`;
  const cached = histCache.get(ck);
  if (cached && cached.length >= len) return cached.slice(cached.length - len);
  const { a, sigma } = MARKET.series[kindOf(key)];
  const ea = MARKET.events.decay;
  const start = T - len + 1;
  // Разгон: начинаем за window тиков до нужного отрезка, вклад более ранних шумов ≈ 0
  const ns = noise(key, start - MARKET.window, T);
  let x = 0;
  for (let t = start - MARKET.window; t < start; t++) x = a * x + sigma * ns.v[t - ns.t0];
  // События затухают медленнее, поэтому для них отдельная сумма с большим окном
  let e = 0;
  const hasEvents = kindOf(key) !== 'item'; // у отдельных скинов своих событий нет
  for (let t = start - MARKET.events.lookback; hasEvents && t < start; t++) {
    e *= ea;
    const ev = eventAt(t);
    if (ev && ev.key === key) e += ev.shock;
  }
  const out = new Array(len);
  for (let i = 0; i < len; i++) {
    const t = start + i;
    x = a * x + sigma * ns.v[t - ns.t0];
    if (hasEvents) {
      e *= ea;
      const ev = eventAt(t);
      if (ev && ev.key === key) e += ev.shock;
    }
    out[i] = x + e;
  }
  if (histCache.size > 4000) histCache.clear();
  histCache.set(ck, out);
  return out;
}

export const seriesAt = (key, T) => seriesHistory(key, T, 1)[0];

// Ключи серий, из которых складывается цена предмета
function itemKeys(id) {
  const it = getItem(id);
  const keys = ['all', `item:${id}`];
  if (it.r === 4) keys.push(it.k === 2 ? 'glove' : 'knife');
  else if (itemCase[id]) keys.push(`case:${itemCase[id]}`);
  return keys;
}

// --- ротация кейсов ---

export const weekOf = (now) => Math.floor(now / MARKET.rotation.periodMs);

const rotCache = new Map();
export function rotationAt(w) {
  if (rotCache.has(w)) return rotCache.get(w);
  const R = MARKET.rotation;
  const ranked = CASES.map((c) => c.id).sort((x, y) => hash01(`rot#${w}#${x}`) - hash01(`rot#${w}#${y}`));
  const fresh = CASES.slice().sort((x, y) => (y.date || '').localeCompare(x.date || '')).slice(0, R.newFrom);
  const newCase = fresh[hashStr(`new#${w}`) % fresh.length].id;
  const r = { w, inDrop: new Set(ranked.slice(0, R.inDrop).filter((id) => id !== newCase)), newCase };
  rotCache.set(w, r);
  return r;
}

// Статус кейса на неделе w: { status: 'new' | 'drop' | 'out', weeksOut, mult }
export function caseStatus(caseId, w) {
  const R = MARKET.rotation;
  const r = rotationAt(w);
  if (r.newCase === caseId) return { status: 'new', weeksOut: 0, mult: R.newMult };
  if (r.inDrop.has(caseId)) return { status: 'drop', weeksOut: 0, mult: R.dropMult };
  let weeksOut = 1;
  while (weeksOut < R.outLookback) {
    const p = rotationAt(w - weeksOut);
    if (p.inDrop.has(caseId) || p.newCase === caseId) break;
    weeksOut++;
  }
  return { status: 'out', weeksOut, mult: Math.min(R.outMax, 1 + R.outGrowth * weeksOut) };
}

// --- снимок рынка ---

const regular = new Set(CASES.map((c) => c.id));
const isRegular = (id) => regular.has(id);

// Рынок в момент now: множители для pricing.js (itemPrice / casePrice принимают его параметром)
export function marketAt(now = Date.now()) {
  const T = tickOf(now), w = weekOf(now);
  const cache = new Map();
  const x = (key) => {
    if (!cache.has(key)) cache.set(key, seriesAt(key, T));
    return cache.get(key);
  };
  return {
    T, w, now,
    mult: (id) => Math.exp(itemKeys(id).reduce((s, k) => s + x(k), 0)),
    // Ивентовый кейс не участвует в ротации и своих событиях — только общий рынок
    caseMult: (caseId) => (isRegular(caseId) ? Math.exp(x('all') + x(`case:${caseId}`)) * caseStatus(caseId, w).mult : Math.exp(x('all'))),
  };
}

// История множителя предмета или кейса за len тиков до T (для графиков)
export function itemMultHistory(id, T, len) {
  const hs = itemKeys(id).map((k) => seriesHistory(k, T, len));
  return Array.from({ length: len }, (_, i) => Math.exp(hs.reduce((s, h) => s + h[i], 0)));
}

export function caseMultHistory(caseId, T, len) {
  const a = seriesHistory('all', T, len), c = seriesHistory(`case:${caseId}`, T, len);
  // Ротация на графике тоже видна: берём статус на неделе каждой точки
  return Array.from({ length: len }, (_, i) => {
    const t = T - len + 1 + i;
    return Math.exp(a[i] + c[i]) * caseStatus(caseId, weekOf(tickTime(t))).mult;
  });
}

// --- предложения на рынке ---

// Детерминированные предложения по скину: { key, fl01, pat01, st } — флоат/паттерн подставит drop.js
export function listingSeeds(id, T) {
  const slot = Math.floor(T / MARKET.listingsRefreshTicks);
  const it = ITEMS[id];
  return Array.from({ length: MARKET.listingsPerItem }, (_, i) => {
    const k = `lst#${id}#${slot}#${i}`;
    return { key: `${slot}-${i}`, fl01: hash01(k + 'f'), pat01: hash01(k + 'p'), st: !!it.st && hash01(k + 's') < 0.15 };
  });
}

// --- лоты и ордера игрока ---

// Шанс, что лот по цене price купят за один тик при рыночной цене market
export function lotChance(price, market) {
  const L = MARKET.lot;
  return Math.min(0.9, L.base * Math.exp(-L.steep * (price / market - 1)));
}

// Шанс, что ордер на покупку по цене price исполнится за один тик
export function orderChance(price, market) {
  const O = MARKET.order;
  return Math.min(0.9, O.base * Math.exp(-O.steep * (1 - price / market)));
}
