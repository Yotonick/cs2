// Единая точка входа для всех игровых действий.
// Интерфейс зовёт ТОЛЬКО эти функции. Сейчас они считают всё локально,
// на этапе 6 внутри будут запросы к серверу (Supabase Edge Functions) — интерфейс менять не придётся.
// Поэтому все функции async и бросают Error с понятным текстом.

import { BONUS, COLLECTIONS, ECONOMY, MARKET } from '../config.js';
import { CASES, ITEMS, collectionItems, getCase, getItem, slotOf, slotSides, wearRange } from '../core/catalog.js';
import { instanceFromSeed, instanceInWear, rollCase } from '../core/drop.js';
import { caseMultHistory, caseStatus, itemMultHistory, listingSeeds, lotChance, marketAt, orderChance, recentEvents, tickOf } from '../core/market.js';
import { rand, uid as newUid } from '../core/rng.js';
import { botFeed } from '../core/feed.js';
import { FEED, ROULETTE } from '../config.js';
import { activeEvent, eventCase } from '../core/events.js';
import { casePrice, casePriceRaw, cheapestPrice, itemPrice, openCost, round2 } from '../core/pricing.js';
import { getState, mutate, resetState } from './store.js';

const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD по местному времени

export function findCase(id) {
  const c = getCase(id);
  if (c) return c;
  const ev = activeEvent();
  const ec = eventCase(ev);
  return ec && ec.id === id ? ec : null;
}

// --- Цены (с учётом живого рынка) ---

let mkCache = null;
export function market(now = Date.now()) {
  const T = tickOf(now);
  if (!mkCache || mkCache.T !== T) mkCache = marketAt(now);
  return mkCache;
}

export const priceOf = (inst) => itemPrice(inst, market());              // рыночная цена
export const sellPrice = (inst) => round2(priceOf(inst) * (1 - MARKET.sellFee)); // столько получишь при моментальной продаже
export const caseCost = (c) => openCost(c, market());                     // кейс + ключ
export const boxPrice = (c) => casePrice(c, market());                    // только кейс
export const sellFee = () => MARKET.sellFee;

export async function openCase(caseId, count = 1, { free = false } = {}) {
  const c = findCase(caseId);
  if (!c) throw new Error('Кейс не найден');
  count = Math.max(1, Math.min(ECONOMY.maxOpenAtOnce, count | 0));
  if (free) {
    const ev = activeEvent();
    if (!ev || c.event !== ev.id) throw new Error('Бесплатное открытие недоступно');
    if (getState().bonus.gifts[ev.id] === today()) throw new Error('Подарок на сегодня уже забран');
    count = 1;
  }
  const cost = free ? 0 : round2(caseCost(c) * count);
  if (getState().balance + 1e-9 < cost) throw new Error('Недостаточно средств');

  const drops = [];
  for (let i = 0; i < count; i++) {
    const inst = rollCase(c);
    drops.push({ inst, price: priceOf(inst) });
  }

  mutate((s) => {
    s.balance = round2(s.balance - cost);
    s.stats.opened += count;
    s.stats.spent = round2(s.stats.spent + cost);
    if (free) s.bonus.gifts[activeEvent().id] = today();
    for (const { inst, price } of drops) {
      s.inv.push(inst);
      s.dex[inst.id] ??= inst.t;
      s.stats.byRarity[getItem(inst.id).r]++;
      s.history.unshift({ ...inst, price, caseId: c.id });
      if (!s.stats.best || price > s.stats.best.price) s.stats.best = { ...inst, price };
    }
    s.history.length = Math.min(s.history.length, 100);
  });
  return { drops, cost, caseId: c.id };
}

// Моментальная продажа по рынку минус комиссия. Заблокированные пропускаются, проданные снимаются с лоадаута.
export async function sell(uids) {
  const set = new Set(uids);
  let total = 0;
  mutate((s) => {
    s.inv = s.inv.filter((inst) => {
      if (!set.has(inst.uid) || inst.lock) return true;
      total += sellPrice(inst);
      logTrade(s, 'sell', inst.id, sellPrice(inst));
      return false;
    });
    unequipMissing(s);
    total = round2(total);
    s.balance = round2(s.balance + total);
    s.stats.earned = round2(s.stats.earned + total);
  });
  return total;
}

const findInst = (uid) => {
  const inst = getState().inv.find((x) => x.uid === uid);
  if (!inst) throw new Error('Предмета нет в инвентаре');
  return inst;
};

// --- Избранное и блокировка ---

export async function toggleFav(uid) {
  findInst(uid);
  let on;
  mutate((s) => { const x = s.inv.find((i) => i.uid === uid); on = x.fav = !x.fav; });
  return on;
}

export async function toggleLock(uid) {
  findInst(uid);
  let on;
  mutate((s) => { const x = s.inv.find((i) => i.uid === uid); on = x.lock = !x.lock; });
  return on;
}

// --- Лоадаут CT/T ---

function unequipMissing(s) {
  const have = new Set(s.inv.map((x) => x.uid));
  for (const side of ['ct', 't']) for (const [slot, u] of Object.entries(s.loadout[side])) if (!have.has(u)) delete s.loadout[side][slot];
}

export async function equip(uid, side) {
  const inst = findInst(uid);
  const slot = slotOf(inst.id);
  if (!slotSides(slot).includes(side)) throw new Error(`Это оружие нельзя взять за ${side.toUpperCase()}`);
  mutate((s) => { s.loadout[side][slot] = uid; });
  return slot;
}

export async function unequip(side, slot) {
  mutate((s) => { delete s.loadout[side][slot]; });
}

// За какие стороны надет экземпляр: [] / ['ct'] / ['t'] / ['ct','t']
export function equippedSides(uid) {
  const lo = getState().loadout;
  return ['ct', 't'].filter((side) => Object.values(lo[side]).includes(uid));
}

// --- Коллекции ---

const rewardCache = {};
export function collectionReward(c) {
  return (rewardCache[c.id] ??= round2(COLLECTIONS.rewardShare * collectionItems(c).reduce((a, id) => a + cheapestPrice(id), 0)));
}

export function collectionStatus(c) {
  const s = getState();
  const items = collectionItems(c);
  const have = items.filter((id) => s.dex[id]).length;
  return { items, have, total: items.length, done: have === items.length, claimed: !!s.collections[c.id], reward: collectionReward(c) };
}

export const allCollections = () => CASES.map((c) => ({ c, ...collectionStatus(c) }));

export async function claimCollection(caseId) {
  const c = getCase(caseId);
  if (!c) throw new Error('Коллекция не найдена');
  const st = collectionStatus(c);
  if (st.claimed) throw new Error('Награда уже получена');
  if (!st.done) throw new Error(`Собрано ${st.have} из ${st.total}`);
  mutate((s) => {
    s.collections[c.id] = Date.now();
    s.balance = round2(s.balance + st.reward);
    s.stats.bonusEarned = round2(s.stats.bonusEarned + st.reward);
  });
  return st.reward;
}

// --- Лента дропов: боты + свои дропы игрока ---

export function dropFeed(now = Date.now()) {
  // Свой дроп появляется в ленте только после того, как прокрутилась рулетка, — чтобы не спойлерить
  const own = getState().history
    .filter((h) => getItem(h.id) && getItem(h.id).r >= FEED.minOwnRarity && now - h.t > ROULETTE.durationMs + 800)
    .slice(0, 8)
    .map((h) => ({ key: 'm' + h.uid, t: h.t, nick: 'Ты', id: h.id, r: getItem(h.id).r, caseId: h.caseId, me: true }));
  return [...botFeed(now), ...own].sort((a, b) => b.t - a.t).slice(0, FEED.size);
}

// --- Рынок ---

function logTrade(s, type, id, price) {
  s.trades.unshift({ t: Date.now(), type, id, price: round2(price) });
  s.trades.length = Math.min(s.trades.length, 60);
}

export const marketNews = (count = 30) => recentEvents(market().T, count);
export const caseMarketStatus = (c) => caseStatus(c.id, market().w);

// Цена на графике: история за MARKET.historyTicks тиков
export function caseHistory(c) {
  const T = market().T, n = MARKET.historyTicks;
  const base = casePriceRaw(c);
  return caseMultHistory(c.id, T, n).map((m) => base * m); // без округления — иначе у дешёвых кейсов «ступеньки»
}
export function itemHistory(inst) {
  const T = market().T, n = MARKET.historyTicks;
  const base = itemPrice(inst);
  return itemMultHistory(inst.id, T, n).map((m) => base * m);
}

// Стоимость текущего инвентаря в прошлом (по рыночным ценам каждого момента)
let portCache = null;
export function portfolioHistory() {
  const s = getState(), T = market().T, n = MARKET.historyTicks;
  const key = `${T}|${s.inv.length}|${s.inv[0]?.uid}|${s.inv[s.inv.length - 1]?.uid}`;
  if (portCache?.key === key) return portCache.v;
  const byId = new Map();
  for (const inst of s.inv) byId.set(inst.id, (byId.get(inst.id) || 0) + itemPrice(inst));
  const out = new Array(n).fill(0);
  for (const [id, base] of byId) itemMultHistory(id, T, n).forEach((m, i) => { out[i] += base * m; });
  portCache = { key, v: out.map(round2) };
  return portCache.v;
}

// Поиск скинов на рынке
export function searchSkins(query, limit = 60) {
  const q = query.trim().toLowerCase();
  const mk = market();
  const seen = new Set(), out = [];
  for (const [id, it] of Object.entries(ITEMS)) {
    const name = it.n + (it.ph ? ` (${it.ph})` : '');
    if (q && !name.toLowerCase().includes(q)) continue;
    if (seen.has(name)) continue; // один и тот же скин встречается в нескольких кейсах
    seen.add(name);
    out.push({ id, price: itemPrice({ id, fl: it.fmin < 0 ? -1 : (it.fmin + it.fmax) / 2 }, mk) });
    if (!q && out.length >= limit * 4) break;
  }
  return out.sort((a, b) => b.price - a.price).slice(0, limit);
}

// Предложения по скину прямо сейчас (уже купленные игроком скрыты)
export function listings(id) {
  const mk = market();
  const bought = new Set(getState().trades.filter((x) => x.type === 'buy' && x.key).map((x) => x.key));
  return listingSeeds(id, mk.T)
    .filter((sd) => !bought.has(`${id}|${sd.key}`))
    .map((sd) => {
      const inst = instanceFromSeed(id, sd, { type: 'market' });
      return { key: sd.key, inst, price: itemPrice(inst, mk) };
    });
}

export async function buyListing(id, key) {
  const l = listings(id).find((x) => x.key === key);
  if (!l) throw new Error('Предложение уже недоступно');
  if (getState().balance + 1e-9 < l.price) throw new Error('Недостаточно средств');
  const inst = { ...l.inst, t: Date.now() };
  mutate((s) => {
    s.balance = round2(s.balance - l.price);
    s.stats.spent = round2(s.stats.spent + l.price);
    s.inv.push(inst);
    s.dex[inst.id] ??= inst.t;
    logTrade(s, 'buy', id, l.price);
    s.trades[0].key = `${id}|${key}`;
  });
  return inst;
}

// Средняя рыночная цена скина в износе w (для ордеров)
export function wearPrice(id, w) {
  const r = wearRange(getItem(id), w);
  if (!r) return null;
  return itemPrice({ id, fl: (r[0] + r[1]) / 2, st: false }, market());
}

// Свой лот: предмет уходит из инвентаря, бот-покупатель найдётся тем быстрее, чем ближе цена к рынку
export async function listItem(uid, price) {
  const inst = findInst(uid);
  price = round2(+price);
  const mp = priceOf(inst);
  if (inst.lock) throw new Error('Предмет заблокирован');
  if (!(price > 0)) throw new Error('Укажи цену');
  if (price > mp * MARKET.lot.maxMarkup) throw new Error(`Слишком дорого: максимум ${MARKET.lot.maxMarkup}× от рынка`);
  if (getState().lots.length >= MARKET.lot.maxCount) throw new Error(`Не больше ${MARKET.lot.maxCount} лотов`);
  mutate((s) => {
    s.inv = s.inv.filter((x) => x.uid !== uid);
    unequipMissing(s);
    s.lots.push({ uid: newUid(), inst, price, t: Date.now() });
  });
}

export async function cancelLot(lotUid) {
  const lot = getState().lots.find((l) => l.uid === lotUid);
  if (!lot) throw new Error('Лот не найден');
  mutate((s) => {
    s.lots = s.lots.filter((l) => l.uid !== lotUid);
    s.inv.push(lot.inst);
  });
}

// Ордер: деньги резервируются сразу и возвращаются при отмене
export async function placeOrder(id, w, price) {
  price = round2(+price);
  const mp = wearPrice(id, w);
  if (mp === null) throw new Error('У этого скина нет такого износа');
  if (!(price > 0)) throw new Error('Укажи цену');
  if (price > mp) throw new Error('Ордер выше рынка не нужен — просто купи');
  if (price < mp * MARKET.order.minShare) throw new Error(`Слишком дёшево: минимум ${Math.round(MARKET.order.minShare * 100)}% от рынка`);
  if (getState().orders.length >= MARKET.order.maxCount) throw new Error(`Не больше ${MARKET.order.maxCount} ордеров`);
  if (getState().balance + 1e-9 < price) throw new Error('Недостаточно средств');
  mutate((s) => {
    s.balance = round2(s.balance - price);
    s.orders.push({ uid: newUid(), id, w, price, t: Date.now() });
  });
}

export async function cancelOrder(orderUid) {
  const o = getState().orders.find((x) => x.uid === orderUid);
  if (!o) throw new Error('Ордер не найден');
  mutate((s) => {
    s.orders = s.orders.filter((x) => x.uid !== orderUid);
    s.balance = round2(s.balance + o.price);
  });
}

// Прогон тиков с прошлого раза: продаём лоты, исполняем ордера. Возвращает, что случилось.
export async function processMarket(now = Date.now()) {
  const s = getState();
  const T = tickOf(now);
  const maxBack = Math.floor(MARKET.maxCatchUpMs / MARKET.tickMs);
  const from = Math.max(s.market.lastTick + 1, T - maxBack + 1);
  const n = T - from + 1;
  const res = { sold: [], filled: [] };
  if (n <= 0) return res;
  if (!s.lots.length && !s.orders.length) {
    mutate((st) => { st.market.lastTick = T; });
    return res;
  }
  const histCache = new Map();
  const hist = (id) => {
    if (!histCache.has(id)) histCache.set(id, itemMultHistory(id, T, n));
    return histCache.get(id);
  };
  for (const lot of s.lots) {
    const base = itemPrice(lot.inst), h = hist(lot.inst.id);
    // Лот, выставленный позже начала прогона, участвует только с момента выставления
    for (let i = Math.max(0, tickOf(lot.t) - from + 1); i < n; i++) {
      if (rand() < lotChance(lot.price, base * h[i])) { res.sold.push(lot); break; }
    }
  }
  for (const o of s.orders) {
    const r = wearRange(getItem(o.id), o.w);
    const base = itemPrice({ id: o.id, fl: (r[0] + r[1]) / 2, st: false }), h = hist(o.id);
    for (let i = Math.max(0, tickOf(o.t) - from + 1); i < n; i++) {
      if (rand() < orderChance(o.price, base * h[i])) { res.filled.push(o); break; }
    }
  }
  mutate((st) => {
    st.market.lastTick = T;
    const soldIds = new Set(res.sold.map((l) => l.uid));
    const filledIds = new Set(res.filled.map((o) => o.uid));
    st.lots = st.lots.filter((l) => !soldIds.has(l.uid));
    st.orders = st.orders.filter((o) => !filledIds.has(o.uid));
    for (const lot of res.sold) {
      const net = round2(lot.price * (1 - MARKET.listingFee));
      lot.net = net;
      st.balance = round2(st.balance + net);
      st.stats.earned = round2(st.stats.earned + net);
      logTrade(st, 'lot', lot.inst.id, net);
    }
    for (const o of res.filled) {
      const inst = instanceInWear(o.id, o.w, { type: 'order' });
      o.inst = inst;
      st.inv.push(inst);
      st.dex[inst.id] ??= inst.t;
      st.stats.spent = round2(st.stats.spent + o.price);
      logTrade(st, 'order', o.id, o.price);
    }
  });
  return res;
}

// --- Бонусы ---

export function bonusStatus(now = Date.now()) {
  const b = getState().bonus;
  const ev = activeEvent();
  const dailyReady = now - b.dailyAt >= BONUS.daily.cooldownMs;
  const streakAlive = now - b.dailyAt < BONUS.daily.streakBreakMs;
  const nextStreak = dailyReady ? (streakAlive ? Math.min(b.streak + 1, BONUS.daily.maxStreak) : 1) : b.streak;
  return {
    hourlyIn: Math.max(0, b.hourlyAt + BONUS.hourly.cooldownMs - now),
    dailyIn: Math.max(0, b.dailyAt + BONUS.daily.cooldownMs - now),
    streak: b.streak,
    nextStreak,
    dailyAmount: BONUS.daily.base + BONUS.daily.perStreak * (nextStreak - 1),
    hourlyAmount: BONUS.hourly.amount,
    giftReady: !!ev?.giftCase && b.gifts[ev.id] !== today(),
  };
}

export async function claimHourly() {
  const st = bonusStatus();
  if (st.hourlyIn > 0) throw new Error('Бонус ещё не готов');
  mutate((s) => {
    s.bonus.hourlyAt = Date.now();
    s.balance = round2(s.balance + st.hourlyAmount);
    s.stats.bonusEarned = round2(s.stats.bonusEarned + st.hourlyAmount);
  });
  return st.hourlyAmount;
}

export async function claimDaily() {
  const st = bonusStatus();
  if (st.dailyIn > 0) throw new Error('Ежедневный бонус ещё не готов');
  mutate((s) => {
    s.bonus.dailyAt = Date.now();
    s.bonus.streak = st.nextStreak;
    s.balance = round2(s.balance + st.dailyAmount);
    s.stats.bonusEarned = round2(s.stats.bonusEarned + st.dailyAmount);
  });
  return { amount: st.dailyAmount, streak: st.nextStreak };
}

// Кликер. Ограничение по частоте — защита от автокликера (~15 кликов/сек)
let lastClick = 0;
export async function click() {
  const now = performance.now();
  if (now - lastClick < 66) return 0;
  lastClick = now;
  const a = BONUS.click.amount;
  mutate((s) => {
    s.balance = round2(s.balance + a);
    s.stats.clicks++;
    s.stats.clickEarned = round2(s.stats.clickEarned + a);
  });
  return a;
}

export async function setSetting(key, value) {
  mutate((s) => { s.settings[key] = value; });
}

export async function resetProgress() {
  resetState();
}
