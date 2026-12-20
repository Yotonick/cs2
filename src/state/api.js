// Единая точка входа для всех игровых действий.
// Интерфейс зовёт ТОЛЬКО эти функции. Сейчас они считают всё локально,
// на этапе 6 внутри будут запросы к серверу (Supabase Edge Functions) — интерфейс менять не придётся.
// Поэтому все функции async и бросают Error с понятным текстом.

import { BONUS, COLLECTIONS, ECONOMY } from '../config.js';
import { CASES, collectionItems, getCase, getItem, slotOf, slotSides } from '../core/catalog.js';
import { rollCase } from '../core/drop.js';
import { activeEvent, eventCase } from '../core/events.js';
import { cheapestPrice, itemPrice, openCost, round2 } from '../core/pricing.js';
import { getState, mutate, resetState } from './store.js';

const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD по местному времени

export function findCase(id) {
  const c = getCase(id);
  if (c) return c;
  const ev = activeEvent();
  const ec = eventCase(ev);
  return ec && ec.id === id ? ec : null;
}

export const priceOf = (inst) => itemPrice(inst);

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
  const cost = free ? 0 : round2(openCost(c) * count);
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

// Продажа. Заблокированные предметы пропускаются, проданные снимаются с лоадаута.
export async function sell(uids) {
  const set = new Set(uids);
  let total = 0;
  mutate((s) => {
    s.inv = s.inv.filter((inst) => {
      if (!set.has(inst.uid) || inst.lock) return true;
      total += priceOf(inst);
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
