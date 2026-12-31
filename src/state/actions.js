// Игровые действия над состоянием игрока: кейсы, продажа, рынок, крафт, игры, бонусы, прогрессия.
// Один и тот же код работает в двух местах:
//  - на сервере (server/worker.js): сервер подставляет состояние игрока из базы и вызывает действие — это и есть онлайн-режим;
//  - в браузере вне Telegram: гостевая игра с локальным сохранением.
// Интерфейс сюда напрямую не ходит — только через state/api.js, который решает, куда отправить действие.
// Все действия async и бросают Error с понятным текстом. Поля состояния с «_» сервер не отдаёт клиенту (секреты вроде точки краша).

import { cloudAvailable, inTelegram, tgUser } from '../platform/telegram.js';
import { ACCESS, BONUS, COLLECTIONS, ECONOMY, GAMES, MARKET, NAME_TAG, STICKERS, TRADEUP, UPGRADE } from '../config.js';
import { suggestTradeups, stickerCraftCheck, stickerCraftRoll, tradeupCheck, tradeupRoll, upgradeChance, upgradeRoll, upgradeLuck, luckNext, zeroSeries } from '../core/craft.js';
import { CLICKER } from '../config.js';
import { coinflip as flip, crashMult, crashPoint, mineHit, mineLayout, minesMult, plinkoDrop, plinkoLevel, rouletteSpin, scratchTicket, towerLevel, towerMult, towerStep } from '../core/games.js';
import { CAPSULES, CASES, ITEMS, collectionItems, getCase, getItem, itemCase, slotOf, slotSides, wearRange } from '../core/catalog.js';
import { isLuckyDrop, pityKind, pityLeft, pityNext } from '../core/pity.js';
import { BATTLE, FAV_CASES_MAX, LIMITED } from '../config.js';
import { adminNote } from '../core/adminNote.js';
import { battleCase } from '../core/battle.js';
import { instanceFromSeed, instanceInWear, rollCase, rollLucky } from '../core/drop.js';
import { caseMultHistory, caseStatus, itemMultHistory, listingSeeds, lotChance, marketAt, orderChance, recentEvents, tickOf } from '../core/market.js';
import { rand, uid as newUid } from '../core/rng.js';
import { botFeed } from '../core/feed.js';
import { FEED, ROULETTE } from '../config.js';
import { activeEvent, eventCase } from '../core/events.js';
import { customCase, customCases, limitedCase, luckyVersion } from '../core/custom.js';
import { activeBoosts, caseSale, getLive, happyHour, isLucky, setLive, xpMult } from '../core/live.js';
export { activeBoosts, caseSale, getLive, happyHour, setLive };
export { customCases };
import { casePrice, casePriceRaw, cheapestPrice, fullCost, itemPrice, openCost, round2 } from '../core/pricing.js';
import { CALENDAR, WHEEL } from '../config.js';
import { addDay, cleanSettings, getState, mutate } from './store.js';
import { ACHIEVEMENTS, ACHIEVEMENT_STARS, PROMO, SEASON, WEEKLY, XP } from '../config.js';
import { RANK_COUNT, goalStatusOf, guideDone, newGuideSteps, achievementList, dailyStatus, dayKey, metrics, newAchievements, rankCase, rankOf, rankReward, seasonActive, seasonStatus, swapOptions, weekKey, weekTasksStatus, weeklyStatus } from '../core/progress.js';
import { msToNextDay } from '../core/time.js';
import { makeInstance } from '../core/drop.js';
import { COSMO, GOAL, GUIDE, NEWS, PRESTIGE, TRADE } from '../config.js';
import { KINDS, checkNick, eventOpen, findCosmo, hasCharm, isOwned, listOf, lookOf } from '../core/cosmo.js';

const today = () => dayKey(); // игровой день, общий для всех (core/time.js)

// --- Прогрессия: общая обёртка для действий ---
// act(fn): перед действием закрываем прошлый день/неделю (снимок метрик для заданий),
// после — выдаём новые ранги и ачивки. События копятся, интерфейс забирает их через takeProgressEvents().

const progressEvents = [];
export const takeProgressEvents = () => progressEvents.splice(0);
export const pushProgressEvents = (list) => { progressEvents.push(...list); };

function act(fn) {
  mutate((s) => {
    rollPeriods(s);
    fn(s);
    // Новому предмету запоминаем, по какой цене он достался (покупкам её ставит сама покупка)
    for (const x of s.inv) if (x.b === undefined) x.b = priceOf(x);
    settleProgress(s);
  });
}

function rollPeriods(s) {
  const p = s.progress;
  const day = dayKey(), week = weekKey();
  if (p.daily.day !== day) p.daily = { day, base: metrics(s), claimed: [], bonus: false, swap: null };
  if (p.weekTasks.week !== week) p.weekTasks = { week, base: metrics(s), claimed: [], bonus: false };
  if (p.weekly.week !== week) p.weekly = { week, xp0: p.xp, offers: null, picked: false };
  if (p.season.id !== SEASON.id) p.season = { id: SEASON.id, stars: 0, claimed: [] };
}

function reward(s, money) {
  if (!money) return;
  s.balance = round2(s.balance + money);
  s.stats.bonusEarned = round2(s.stats.bonusEarned + money);
}

// Подарить бесплатное открытие кейса → название кейса (или null, если такого кейса нет)
function giveCase(s, id) {
  const c = id && findCase(id);
  if (!c) return null;
  s.cases[c.id] = (s.cases[c.id] || 0) + 1;
  return c.n;
}
export const caseName = (id) => findCase(id)?.n || '';
// Бесплатные кейсы игрока: [{ c, n }]
export const freeCases = () => Object.entries(getState().cases).map(([id, n]) => ({ c: findCase(id), n })).filter((x) => x.c && x.n > 0);

const addXp = (s, kind, dollars) => { s.progress.xp = round2(s.progress.xp + Math.max(0, dollars) * XP.perDollar[kind] * xpMult()); };
// Кто сколько слил: сколько стоимости ушло в минус, по видам (отрицательное — игрок в плюсе). Поле с «_» игроку не отдаётся,
// его видит только владелец в админке. Мини-игры считаются отдельно, из stats.games.
const lose = (s, kind, x) => { s._lost ||= { since: Date.now() }; s._lost[kind] = round2((s._lost[kind] || 0) + x); };
const addStars = (s, n) => { if (seasonActive(dayKey())) s.progress.season.stars += n; };

function settleProgress(s) {
  const p = s.progress;
  const target = rankOf(p.xp).rank;
  while (p.rank < target) {
    p.rank++;
    const money = p.prestige ? 0 : rankReward(p.rank);
    const box = giveCase(s, rankCase(p.rank));
    reward(s, money);
    progressEvents.push({ type: 'rank', rank: p.rank, money, box });
  }
  for (const g of newGuideSteps(s)) {
    s.guide.got.push(g.id);
    reward(s, g.money);
    progressEvents.push({ type: 'guide', id: g.id, name: g.n, money: g.money });
    if (guideDone(s)) progressEvents.push({ type: 'guideEnd', box: giveCase(s, GUIDE.bonusCase) });
  }
  for (const a of newAchievements(s)) {
    p.ach[a.id] = Date.now();
    reward(s, a.money);
    addStars(s, ACHIEVEMENT_STARS);
    progressEvents.push({ type: 'ach', id: a.id, name: a.name, money: a.money });
  }
}

// Лимитка: сколько осталось сегодня. Знает только сервер; null — гость, лимитки нет
let limitedInfo = null;
// Счётчики за день и неделю только убывают/растут: если пришло число постарше, оставляем своё
export function setLimited(x) {
  const same = limitedInfo?.day === x?.day && limitedInfo?.perDay === x?.perDay; // партию могли увеличить посреди дня
  limitedInfo = x && Number.isInteger(x.left) ? { ...x, left: same ? Math.min(x.left, limitedInfo.left) : x.left } : null;
}
// Правила партии: { perDay: всего, perHand: в одни руки, mine: сколько я уже открыл сегодня }
export const limitedRules = () => ({ perDay: limitedInfo?.perDay ?? LIMITED.perDay, perHand: limitedInfo?.perHand ?? LIMITED.perHand, mine: getState().limited?.day === dayKey() ? getState().limited.n : 0 });
export const limitedLeft = () => (!limitedInfo ? null : limitedInfo.day === dayKey() ? limitedInfo.left : limitedRules().perDay);
// Общая цель недели: сколько открыли все вместе. Знает только сервер; null — гость
let goalInfo = null;
export function setGoal(x) { goalInfo = x && Number.isInteger(x.n) ? { week: x.week, n: goalInfo?.week === x.week ? Math.max(x.n, goalInfo.n) : x.n } : null; }
export function bumpGoal(n) { if (goalInfo?.week === weekKey()) goalInfo.n += n; } // пока сервер не прислал свежее число
export const goalStatus = () => (goalInfo ? goalStatusOf(getState(), weekKey(), goalInfo.week === weekKey() ? goalInfo.n : 0) : null);
export async function claimGoal(i) {
  const t = goalStatus()?.tiers[i];
  if (!t) throw new Error('Нет такой награды');
  if (t.claimed) throw new Error('Награда уже получена');
  if (!t.done) throw new Error('Цель ещё не набрана');
  if (!t.ready) throw new Error(`Открой сам хотя бы ${GOAL.min} кейсов за неделю`);
  let box = null;
  act((s) => { s.goal.got.push(i); reward(s, t.money || 0); if (t.case) box = giveCase(s, t.case); });
  return { money: t.money || 0, box };
}

export const todayLimited = () => limitedCase(dayKey());

export function findCase(id) {
  if (id === 'x-limited') return todayLimited();
  const c = getCase(id) || customCase(id);
  if (c) return c.custom && isLucky(c.id) ? luckyVersion(c) : c;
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
export const caseFullCost = (c) => fullCost(c, market());                 // то же без скидки ивента
export const boxPrice = (c) => casePrice(c, market());                    // только кейс
export const sellFee = () => MARKET.sellFee;

export async function openCase(caseId, count = 1, { free = false, ticket = false } = {}) {
  const c = findCase(caseId);
  if (!c) throw new Error('Кейс не найден');
  count = Math.max(1, Math.min(ECONOMY.maxOpenAtOnce, count | 0));
  if (free) {
    const ev = activeEvent();
    if (!ev || c.event !== ev.id) throw new Error('Бесплатное открытие недоступно');
    if (getState().bonus.gifts[ev.id] === today()) throw new Error('Подарок на сегодня уже забран');
    count = 1;
  } else if (ticket && !((getState().cases[c.id] || 0) >= count)) throw new Error('Бесплатных открытий этого кейса нет');
  if (c.limited) {
    if (limitedLeft() === null) throw new Error('Лимитка открывается только в Telegram');
    if (ticket || limitedLeft() < count) throw new Error(limitedLeft() ? `Осталось только ${limitedLeft()}` : 'Лимитка на сегодня закончилась');
    const { perHand, mine } = limitedRules();
    if (mine + count > perHand) throw new Error(mine < perHand ? `Тебе осталось ${perHand - mine} на сегодня` : `Ты уже открыл свои ${perHand}, приходи завтра`);
  }
  const cost = free || ticket ? 0 : round2(caseCost(c) * count);
  if (getState().balance + 1e-9 < cost) throw new Error('Недостаточно средств');

  const drops = [];
  // Гарант: бесплатные открытия его не двигают и не тратят
  const kind = cost ? pityKind(c) : null, full = caseFullCost(c);
  let sum = kind ? getState().pity[kind] : 0;
  for (let i = 0; i < count; i++) {
    const inst = (kind && pityLeft(sum, kind, full) === 1 && rollLucky(c, market())) || rollCase(c);
    const price = priceOf(inst);
    if (kind) sum = pityNext(sum, kind, full, isLuckyDrop(kind, inst, price, full));
    drops.push({ inst, price });
  }

  act((s) => {
    s.balance = round2(s.balance - cost);
    s.stats.opened += count;
    if (s.goal.week !== weekKey()) s.goal = { week: weekKey(), n: 0, got: [] };
    s.goal.n += count;
    if (c.limited) s.limited = { day: dayKey(), n: limitedRules().mine + count };
    s.stats.spent = round2(s.stats.spent + cost);
    addXp(s, 'case', cost);
    if (kind) s.pity[kind] = sum;
    if (cost) lose(s, 'case', cost - drops.reduce((a, d) => a + d.price, 0));
    if (free) s.bonus.gifts[activeEvent().id] = today();
    else if (ticket && (s.cases[c.id] -= count) <= 0) delete s.cases[c.id];
    for (const { inst, price } of drops) {
      s.inv.push(inst);
      s.dex[inst.id] ??= inst.t;
      const it = getItem(inst.id);
      s.stats.byRarity[it.r]++;
      if (it.k < 3 && it.r >= 2) s.stats.drops.classified++;
      if (it.k < 3 && it.r >= 3) s.stats.drops.covert++;
      if (it.k < 3 && it.r >= 4) s.stats.drops.knives++;
      s.history.unshift({ ...inst, price, caseId: c.id });
      addDay(s, today(), { ...inst, price });
      if (!s.stats.best || price > s.stats.best.price) s.stats.best = { ...inst, price };
    }
    s.history.length = Math.min(s.history.length, 100);
  });
  if (cost) dropCosmo(count);
  return { drops, cost, caseId: c.id };
}

// Гарант этого кейса для экрана: { kind, left } — удача не позже чем через left открытий; null — здесь его нет
export function casePity(c) {
  const kind = pityKind(c);
  return kind && { kind, left: pityLeft(getState().pity[kind], kind, caseFullCost(c)) };
}

// Избранные кейсы
export async function toggleFavCase(id) {
  id = String(id);
  if (!findCase(id) || id === 'x-limited') throw new Error('Кейс не найден');
  const on = !getState().favCases.includes(id);
  if (on && getState().favCases.length >= FAV_CASES_MAX) throw new Error(`Не больше ${FAV_CASES_MAX} избранных кейсов`);
  mutate((s) => { s.favCases = on ? [...s.favCases, id] : s.favCases.filter((x) => x !== id); });
  return on;
}
export const favCases = () => getState().favCases.map(findCase).filter(Boolean);

// Моментальная продажа по рынку минус комиссия. Заблокированные пропускаются, проданные снимаются с лоадаута.
export async function sell(uids) {
  const set = new Set(uids);
  let total = 0;
  act((s) => {
    s.inv = s.inv.filter((inst) => {
      if (!set.has(inst.uid) || inst.lock) return true;
      total += sellPrice(inst);
      lose(s, 'fee', priceOf(inst) - sellPrice(inst));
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
  act((s) => { const x = s.inv.find((i) => i.uid === uid); on = x.fav = !x.fav; });
  return on;
}

export async function toggleLock(uid) {
  findInst(uid);
  let on;
  act((s) => { const x = s.inv.find((i) => i.uid === uid); on = x.lock = !x.lock; });
  return on;
}

// --- Лоадаут CT/T ---

function unequipMissing(s) {
  const have = new Set(s.inv.map((x) => x.uid));
  for (const side of ['ct', 't']) for (const [slot, u] of Object.entries(s.loadout[side])) if (!have.has(u)) delete s.loadout[side][slot];
}

export async function equip(uid, side) {
  const inst = findInst(uid);
  if (getItem(inst.id).k >= 3) throw new Error('Это нельзя взять в руки');
  const slot = slotOf(inst.id);
  if (!slotSides(slot).includes(side)) throw new Error(`Это оружие нельзя взять за ${side.toUpperCase()}`);
  act((s) => { s.loadout[side][slot] = uid; });
  return slot;
}

export async function unequip(side, slot) {
  act((s) => { delete s.loadout[side][slot]; });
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
  act((s) => {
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
  // Настоящие дропы других игроков с сервера (свои уже есть выше как «Ты»)
  const real = liveDrops
    .filter((d) => d.user_id !== myId() && getItem(d.item.id) && now - d.t > 0)
    .map((d) => ({ key: 's' + d.id, t: d.t, nick: d.name, id: d.item.id, r: getItem(d.item.id).r, caseId: d.case_id, real: true }));
  return [...botFeed(now), ...own, ...real].sort((a, b) => b.t - a.t).slice(0, FEED.size);
}

let liveDrops = [], myId = () => 0;
// Настоящие дропы с сервера кладёт state/api.js
export function setLiveDrops(rows, me) { liveDrops = rows; myId = () => me; }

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
    if (seen.has(name) || it.tour || it.leg) continue; // один и тот же скин встречается в нескольких кейсах
    seen.add(name);
    out.push({ id, price: itemPrice({ id, fl: it.fmin < 0 ? -1 : (it.fmin + it.fmax) / 2 }, mk) });
    if (!q && out.length >= limit * 4) break;
  }
  return out.sort((a, b) => b.price - a.price).slice(0, limit);
}

// Предложения по скину прямо сейчас (уже купленные игроком скрыты)
export function listings(id) {
  if (getItem(id).leg) return []; // легенды не продаются, только апгрейд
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
  const inst = { ...l.inst, t: Date.now(), b: l.price };
  act((s) => {
    s.balance = round2(s.balance - l.price);
    s.stats.spent = round2(s.stats.spent + l.price);
    s.stats.marketBuys++;
    addXp(s, 'market', l.price);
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
  act((s) => {
    s.inv = s.inv.filter((x) => x.uid !== uid);
    unequipMissing(s);
    s.lots.push({ uid: newUid(), inst, price, t: Date.now() });
  });
}

export async function cancelLot(lotUid) {
  const lot = getState().lots.find((l) => l.uid === lotUid);
  if (!lot) throw new Error('Лот не найден');
  act((s) => {
    s.lots = s.lots.filter((l) => l.uid !== lotUid);
    s.inv.push(lot.inst);
  });
}

// Ордер: деньги резервируются сразу и возвращаются при отмене
export async function placeOrder(id, w, price) {
  if (getItem(id)?.leg) throw new Error('Легенды выигрываются только в апгрейде');
  price = round2(+price);
  const mp = wearPrice(id, w);
  if (mp === null) throw new Error('У этого скина нет такого износа');
  if (!(price > 0)) throw new Error('Укажи цену');
  if (price > mp) throw new Error('Ордер выше рынка не нужен — просто купи');
  if (price < mp * MARKET.order.minShare) throw new Error(`Слишком дёшево: минимум ${Math.round(MARKET.order.minShare * 100)}% от рынка`);
  if (getState().orders.length >= MARKET.order.maxCount) throw new Error(`Не больше ${MARKET.order.maxCount} ордеров`);
  if (getState().balance + 1e-9 < price) throw new Error('Недостаточно средств');
  act((s) => {
    s.balance = round2(s.balance - price);
    s.orders.push({ uid: newUid(), id, w, price, t: Date.now() });
  });
}

export async function cancelOrder(orderUid) {
  const o = getState().orders.find((x) => x.uid === orderUid);
  if (!o) throw new Error('Ордер не найден');
  act((s) => {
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
    act((st) => { st.market.lastTick = T; });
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
  act((st) => {
    st.market.lastTick = T;
    const soldIds = new Set(res.sold.map((l) => l.uid));
    const filledIds = new Set(res.filled.map((o) => o.uid));
    st.lots = st.lots.filter((l) => !soldIds.has(l.uid));
    st.orders = st.orders.filter((o) => !filledIds.has(o.uid));
    for (const lot of res.sold) {
      const net = round2(lot.price * (1 - MARKET.listingFee));
      lot.net = net;
      lose(st, 'fee', lot.price - net);
      st.balance = round2(st.balance + net);
      st.stats.earned = round2(st.stats.earned + net);
      logTrade(st, 'lot', lot.inst.id, net);
    }
    for (const o of res.filled) {
      const inst = instanceInWear(o.id, o.w, { type: 'order' });
      inst.b = o.price;
      o.inst = inst;
      st.inv.push(inst);
      st.dex[inst.id] ??= inst.t;
      st.stats.spent = round2(st.stats.spent + o.price);
      st.stats.marketBuys++;
      addXp(st, 'market', o.price);
      logTrade(st, 'order', o.id, o.price);
    }
  });
  return res;
}

// --- Крафт ---

const pickInsts = (uids) => {
  const s = getState();
  const set = new Set(uids);
  const l = s.inv.filter((x) => set.has(x.uid));
  if (l.length !== set.size) throw new Error('Часть предметов уже не в инвентаре');
  if (l.some((x) => x.lock)) throw new Error('Заблокированные предметы нельзя использовать');
  return l;
};

// Убрать предметы из инвентаря и положить новый (общая часть крафта)
function swapItems(s, uids, inst, kind) {
  const set = new Set(uids);
  for (const x of [...s.inv]) if (set.has(x.uid) && x.charm) takeCharm(s, x); // брелок в крафте не сгорает
  s.inv = s.inv.filter((x) => !set.has(x.uid));
  unequipMissing(s);
  s.inv.push(inst);
  s.dex[inst.id] ??= inst.t;
  s.stats.crafts++;
  s.history.unshift({ ...inst, price: priceOf(inst), caseId: null, via: kind });
  s.history.length = Math.min(s.history.length, 100);
}

export const tradeupPreview = (uids, covert = false) => {
  const s = getState();
  const set = new Set(uids);
  return tradeupCheck(s.inv.filter((x) => set.has(x.uid)), { covert });
};

// Какие контракты можно собрать из инвентаря: без избранного, замков и надетого
export const tradeupIdeas = (covert = false) => suggestTradeups(getState().inv.filter((x) => tradeupEligible(x, covert) && !x.fav && !equippedSides(x.uid).length), bare, { covert });
const bare = (x) => priceOf(x.charm ? { ...x, charm: undefined } : x); // цена без брелока: он вернётся в инвентарь

export async function signTradeup(uids, covert = false) {
  const insts = pickInsts(uids);
  const check = tradeupCheck(insts, { covert });
  if (!check.ok) throw new Error(check.error);
  const inst = tradeupRoll(check);
  const value = insts.reduce((a, x) => a + bare(x), 0);
  act((s) => { swapItems(s, uids, inst, covert ? 'covert' : 'tradeup'); addXp(s, 'tradeup', value); lose(s, 'craft', value - priceOf(inst)); });
  return { inst, price: priceOf(inst) };
}

// Подходит ли предмет для контракта (для фильтра в интерфейсе)
export function tradeupEligible(inst, covert = false) {
  const it = getItem(inst.id);
  if (inst.lock || it.k !== 0 || !itemCase[inst.id]) return false;
  if (covert) return it.r === 3 && getCase(itemCase[inst.id]).pool[4].length > 0;
  return it.r <= 2 && getCase(itemCase[inst.id]).pool[it.r + 1].length > 0;
}

// Апгрейд
export const upgradeOdds = (stake, target, id) => upgradeChance(stake, target, id);

// Цель по множителю: скин, цена которого ближе всего к ставке × mult; min и max — границы, во сколько раз дороже ставки
export function upgradeTarget(stake, mult, exclude = [], min = 0, max = Infinity) {
  const want = stake * mult;
  const mk = market();
  let best = null;
  for (const [id, it] of Object.entries(ITEMS)) {
    if (it.k >= 3 || exclude.includes(id)) continue;
    for (let w = 0; w < 5; w++) {
      const r = wearRange(it, w);
      if (!r && !(it.fmin < 0 && w === 0)) continue;
      const price = itemPrice({ id, fl: r ? (r[0] + r[1]) / 2 : -1, st: false }, mk);
      const d = Math.abs(Math.log(price / want));
      if (price >= stake * min && price <= stake * max && (!best || d < best.d)) best = { id, w: r ? w : -1, price, d };
      if (it.fmin < 0) break;
    }
  }
  return best;
}

// Список целей для апгрейда: дороже ставки, шанс не ниже минимального. Один скин — одна строка: износ FT, а если он дешевле ставки — лучше.
export function upgradeTargets(stake, query = "", limit = Infinity) {
  const q = query.trim().toLowerCase();
  const mk = market();
  const seen = new Set(), out = [];
  const maxPrice = stake * (1 - UPGRADE.houseEdge) / UPGRADE.minChance;
  for (const [id, it] of Object.entries(ITEMS)) {
    if (it.k >= 3) continue;
    const name = (it.leg && it.sv ? 'Souvenir ' : '') + it.n + (it.ph ? ` (${it.ph})` : '');
    if (seen.has(name) || (q && !name.toLowerCase().includes(q))) continue;
    seen.add(name);
    const cost = (x) => { const r = x >= 0 ? wearRange(it, x) : null; return itemPrice({ id, fl: r ? (r[0] + r[1]) / 2 : -1, st: false }, mk); };
    const wears = it.fmin < 0 ? [-1] : [2, 1, 0, 3, 4].filter((x) => wearRange(it, x));
    const w = wears.find((x) => cost(x) > stake) ?? wears[0]; // FT дешевле ставки — берём износ получше
    const price = cost(w);
    if (stake > 0 && (price <= stake || price > maxPrice)) continue;
    out.push({ id, w, price, chance: stake > 0 ? upgradeChance(stake, price, id) : 0 });
  }
  return out.sort((a, b) => a.price - b.price).slice(0, limit);
}

export function targetPrice(id, w) {
  const it = getItem(id);
  if (it.fmin < 0) return itemPrice({ id, fl: -1, st: false }, market());
  return wearPrice(id, w);
}

// money — доплата с баланса: складывается с ценой предметов и поднимает шанс
export async function upgrade(uids, targetId, w, money = 0) {
  const bet = pickInsts(uids);
  if (!bet.length) throw new Error('Выбери предметы для апгрейда');
  if (bet.length > UPGRADE.maxItems) throw new Error(`Не больше ${UPGRADE.maxItems} предметов`);
  money = round2(+money || 0);
  if (money < 0) throw new Error('Неверная сумма');
  if (getState().balance + 1e-9 < money) throw new Error('Недостаточно средств');
  const stake = bet.reduce((a, x) => a + priceOf(x), 0) + money;
  const tp = targetPrice(targetId, w);
  if (!(tp > stake)) throw new Error('Цель должна быть дороже ставки');
  const chance = upgradeChance(stake, tp, targetId);
  if (chance < UPGRADE.minChance) throw new Error(`Цель слишком дорогая: шанс меньше ${UPGRADE.minChance * 100}%`);
  const roll = upgradeRoll(chance, upgradeLuck(chance, getState().luck, tp));
  // «0»: приз твой, дальше крутим на другой скин вдвое дороже. Победа — приз меняется на него, промах — остаётся последний выигранный
  // Вдвое дороже ничего нет — крутим на вторую копию приза
  let prize = { id: targetId, w, price: tp }, copies = 1;
  const series = [], seen = [targetId];
  for (const r of roll.zero ? zeroSeries() : []) {
    const next = upgradeTarget(prize.price, 2, seen, UPGRADE.zero.minStep, UPGRADE.zero.maxStep);
    if (!next) {
      series.push({ ...r, id: prize.id, w: prize.w, price: round2(prize.price), copy: true });
      if (r.win) copies = 2;
      break;
    }
    series.push({ ...r, id: next.id, w: next.w, price: round2(next.price) });
    seen.push(next.id);
    if (r.win) prize = next;
  }
  const make = () => (getItem(prize.id).fmin < 0 ? makeInstanceSafe(prize.id) : instanceInWear(prize.id, prize.w, { type: 'upgrade' }));
  const insts = !roll.win ? [] : Array.from({ length: copies }, make);
  const inst = insts[0] || null;
  const price = inst ? priceOf(inst) : 0;
  act((s) => {
    const set = new Set(uids);
    s.inv = s.inv.filter((x) => !set.has(x.uid));
    unequipMissing(s);
    s.balance = round2(s.balance - money);
    s.stats.upgrades++;
    s.luck = luckNext(s.luck, stake, prize.price, roll.win);
    addXp(s, 'upgrade', stake);
    lose(s, 'upgrade', stake - insts.reduce((a, x) => a + priceOf(x), 0));
    if (inst) { s.inv.push(...insts); s.dex[inst.id] ??= inst.t; s.stats.upgradesWon++; }
  });
  return { ...roll, chance, series, inst, copies, price };
}
const makeInstanceSafe = (id) => instanceInWear(id, 0, { type: 'upgrade' });

// --- Наклейки и бирки ---

export const capsules = () => CAPSULES;

export async function applySticker(weaponUid, stickerUid) {
  const w = findInst(weaponUid), st = findInst(stickerUid);
  if (getItem(w.id).k !== 0) throw new Error('Наклейки клеятся только на оружие');
  if (getItem(st.id).k !== 3) throw new Error('Это не наклейка');
  if (getItem(w.id).sv) throw new Error('На сувенире уже золотые наклейки турнира');
  if ((w.stickers?.length || 0) >= STICKERS.slots) throw new Error(`Не больше ${STICKERS.slots} наклеек`);
  if (st.lock) throw new Error('Наклейка заблокирована');
  act((s) => {
    const x = s.inv.find((i) => i.uid === weaponUid);
    const was = priceOf(x);
    x.stickers = [...(x.stickers || []), { id: st.id }];
    if (x.b != null) x.b = round2(x.b + priceOf(x) - was); // наклейка — не прибыль
    s.inv = s.inv.filter((i) => i.uid !== stickerUid);
    s.stats.stickers++;
  });
}

// Соскоблить наклейку — она пропадает, как в CS2
// Брелок: один на оружие, снимается обратно в инвентарь целым
export async function attachCharm(weaponUid, charmUid) {
  const w = findInst(weaponUid), c = findInst(charmUid);
  if (getItem(w.id).k !== 0) throw new Error('Брелок вешается только на оружие');
  if (getItem(c.id).k !== 4) throw new Error('Это не брелок');
  if (w.charm) throw new Error('Сначала сними старый брелок');
  if (c.lock) throw new Error('Брелок заблокирован');
  act((s) => {
    const x = s.inv.find((i) => i.uid === weaponUid);
    x.charm = { id: c.id };
    if (x.b != null) x.b = round2(x.b + (c.b ?? priceOf(c)));
    s.inv = s.inv.filter((i) => i.uid !== charmUid);
  });
}
function takeCharm(s, x) {
  const c = makeInstance(x.charm.id, { source: { type: 'charm' } });
  delete x.charm;
  if (x.b != null) x.b = round2(Math.max(0, x.b - priceOf(c)));
  s.inv.push(c);
}
export async function detachCharm(weaponUid) {
  if (!findInst(weaponUid).charm) throw new Error('Брелка нет');
  act((s) => takeCharm(s, s.inv.find((i) => i.uid === weaponUid)));
}

export async function scrapeSticker(weaponUid, index) {
  if (getItem(findInst(weaponUid).id).sv) throw new Error('Золотые наклейки с сувенира не снимаются');
  act((s) => {
    const x = s.inv.find((i) => i.uid === weaponUid);
    x.stickers = (x.stickers || []).filter((_, i) => i !== index);
  });
}

export const stickerCraftPreview = (uids) => {
  const set = new Set(uids);
  return stickerCraftCheck(getState().inv.filter((x) => set.has(x.uid)));
};

export async function craftStickers(uids) {
  const insts = pickInsts(uids);
  const check = stickerCraftCheck(insts);
  if (!check.ok) throw new Error(check.error);
  const inst = stickerCraftRoll(check);
  const value = insts.reduce((a, x) => a + priceOf(x), 0);
  act((s) => { swapItems(s, uids, inst, 'craft'); addXp(s, 'tradeup', value); lose(s, 'craft', value - priceOf(inst)); });
  return { inst, price: priceOf(inst) };
}

export async function setNameTag(uid, name) {
  const inst = findInst(uid);
  name = String(name || '').trim().slice(0, NAME_TAG.maxLength);
  if (!name) throw new Error('Напиши название');
  if (getItem(inst.id).k >= 3) throw new Error('Бирку можно повесить только на оружие, нож или перчатки');
  if (getState().balance + 1e-9 < NAME_TAG.price) throw new Error('Недостаточно средств');
  act((s) => {
    const x = s.inv.find((i) => i.uid === uid);
    x.name = name;
    s.balance = round2(s.balance - NAME_TAG.price);
    s.stats.spent = round2(s.stats.spent + NAME_TAG.price);
  });
}

export async function removeNameTag(uid) {
  findInst(uid);
  act((s) => { delete s.inv.find((i) => i.uid === uid).name; });
}

// --- Мини-игры ---

function takeBet(bet) {
  bet = round2(+bet);
  if (!(bet >= GAMES.minBet)) throw new Error(`Минимальная ставка ${GAMES.minBet}`);
  if (getState().balance + 1e-9 < bet) throw new Error('Недостаточно средств');
  return bet;
}

function settle(s, bet, payout) {
  s.balance = round2(s.balance - bet + payout);
  s.stats.games.bets++;
  s.stats.games.wagered = round2(s.stats.games.wagered + bet);
  addXp(s, 'game', bet);
  s.stats.games.won = round2(s.stats.games.won + payout);
}

export async function playCoinflip(bet, side) {
  bet = takeBet(bet);
  const r = flip(side);
  const payout = r.win ? round2(bet * GAMES.coinflip.payout) : 0;
  act((s) => settle(s, bet, payout));
  return { ...r, payout };
}

export async function playRoulette(bet, color) {
  bet = takeBet(bet);
  const r = rouletteSpin();
  const payout = r.color === color ? round2(bet * GAMES.roulette.payout[color]) : 0;
  act((s) => settle(s, bet, payout));
  return { ...r, win: payout > 0, payout };
}

// Скретч-билет: исход решён сразу, экран только даёт его стереть
export async function playScratch(bet) {
  bet = takeBet(bet);
  const t = scratchTicket();
  const payout = round2(bet * t.mult);
  act((s) => settle(s, bet, payout));
  return { ...t, bet, payout };
}

// Плинко
export async function playPlinko(bet, level) {
  if (!plinkoLevel(level)) throw new Error('Неверный риск');
  bet = takeBet(bet);
  const d = plinkoDrop(level);
  const payout = round2(bet * d.mult);
  act((s) => settle(s, bet, payout));
  return { ...d, bet, payout };
}

// Мины и башня: раунд из нескольких шагов лежит в состоянии (s.mines, s.tower) — ушёл со страницы, вернулся и доиграл.
// Ставка списана на старте, выигрыш приходит, когда забираешь.
const payRound = (s, x) => { s.balance = round2(s.balance + x); s.stats.games.won = round2(s.stats.games.won + x); };

export async function minesStart(bet, count) {
  if (getState().mines) throw new Error('Раунд уже идёт');
  if (!GAMES.mines.counts.includes(count)) throw new Error('Неверное число мин');
  bet = takeBet(bet);
  act((s) => { settle(s, bet, 0); s.mines = { bet, count, open: [] }; });
  return getState().mines;
}
export async function minesOpen(cell) {
  const g = getState().mines;
  if (!g) throw new Error('Раунд не идёт');
  if (!Number.isInteger(cell) || cell < 0 || cell >= GAMES.mines.cells || g.open.includes(cell)) throw new Error('Эта клетка уже открыта');
  if (mineHit(g.count, g.open.length)) {
    const mines = mineLayout(g.count, g.open, cell);
    act((s) => { s.mines = null; });
    return { hit: true, mines, open: g.open };
  }
  const open = [...g.open, cell];
  act((s) => { s.mines.open = open; });
  // Открыты все безопасные — забираем сами
  if (open.length === GAMES.mines.cells - g.count) return minesCashout();
  return { hit: false, open, mult: minesMult(g.count, open.length) };
}
export async function minesCashout() {
  const g = getState().mines;
  if (!g) throw new Error('Раунд не идёт');
  if (!g.open.length) throw new Error('Открой хотя бы одну клетку');
  const mult = minesMult(g.count, g.open.length), payout = round2(g.bet * mult);
  act((s) => { payRound(s, payout); s.mines = null; });
  return { cashed: true, mult, payout, mines: mineLayout(g.count, g.open), open: g.open };
}

export async function towerStart(bet, level) {
  if (getState().tower) throw new Error('Раунд уже идёт');
  if (!towerLevel(level)) throw new Error('Неверная сложность');
  bet = takeBet(bet);
  act((s) => { settle(s, bet, 0); s.tower = { bet, level, picks: [] }; });
  return getState().tower;
}
export async function towerPick(tile) {
  const g = getState().tower;
  if (!g) throw new Error('Раунд не идёт');
  if (!Number.isInteger(tile) || tile < 0 || tile >= towerLevel(g.level).tiles) throw new Error('Нет такой плитки');
  const { ok, trap } = towerStep(g.level, tile);
  const picks = [...g.picks, { tile, trap }];
  if (!ok) {
    act((s) => { s.tower = null; });
    return { hit: true, picks };
  }
  act((s) => { s.tower.picks = picks; });
  if (picks.length === GAMES.tower.floors) return towerCashout();
  return { hit: false, picks, mult: towerMult(g.level, picks.length) };
}
export async function towerCashout() {
  const g = getState().tower;
  if (!g) throw new Error('Раунд не идёт');
  if (!g.picks.length) throw new Error('Пройди хотя бы один этаж');
  const mult = towerMult(g.level, g.picks.length), payout = round2(g.bet * mult);
  act((s) => { payRound(s, payout); s.tower = null; });
  return { cashed: true, mult, payout, picks: g.picks };
}

// Краш: раунд хранится в состоянии (s._crash), точку краша видит только сервер. Ставка списывается сразу.
// Если игрок ушёл посреди раунда, раунд досчитывается при следующем обращении: автозабор или проигрыш.
function resolveCrash(s, now) {
  const c = s._crash;
  if (!c || c.done) return;
  const mult = crashMult(now - c.start);
  if (c.auto && c.auto < c.point && mult >= c.auto) payCrash(s, c.auto);
  else if (mult >= c.point) { c.done = true; c.final = c.point; }
}

function payCrash(s, m) {
  const c = s._crash;
  const payout = round2(c.bet * m);
  c.done = true; c.cashed = m; c.final = m;
  s.balance = round2(s.balance + payout);
  s.stats.games.won = round2(s.stats.games.won + payout);
  return payout;
}

export async function crashStart(bet, auto = 0) {
  act((s) => resolveCrash(s, Date.now()));
  if (getState()._crash && !getState()._crash.done) throw new Error('Раунд уже идёт');
  bet = takeBet(bet);
  const c = { bet, auto: +auto > 1 ? +auto : 0, point: crashPoint(), start: Date.now(), done: false, cashed: 0 };
  act((s) => { s._crash = c; s.balance = round2(s.balance - bet); s.stats.games.bets++; s.stats.games.wagered = round2(s.stats.games.wagered + bet); addXp(s, 'game', bet); });
  return { start: c.start, bet: c.bet, auto: c.auto };
}

// Состояние раунда для экрана: текущий множитель, взорвался ли, сколько забрал. Точка краша — только после конца раунда.
export function crashState() {
  const c = getState()._crash;
  if (!c) return null;
  if (!c.done) {
    const mult = crashMult(Date.now() - c.start);
    if (!((c.auto && c.auto < c.point && mult >= c.auto) || mult >= c.point)) return { mult, crashed: false, cashed: 0, done: false, bet: c.bet };
    act((s) => resolveCrash(s, Date.now()));
  }
  const d = getState()._crash;
  return { mult: d.final, crashed: !d.cashed, cashed: d.cashed, point: d.point, done: true, bet: d.bet };
}

// Онлайн: клиент спрашивает сервер, пока раунд идёт (раунд досчитывается по часам сервера)
export async function crashPoll() { return crashState(); }

export async function crashCashout() {
  const st = crashState();
  if (!st || st.done) throw new Error(st?.crashed ? 'Не успел — взорвалось' : 'Раунд не идёт');
  let payout = 0;
  act((s) => { payout = payCrash(s, st.mult); });
  return { mult: st.mult, payout };
}

// --- Бонусы ---

export function bonusStatus(now = Date.now()) {
  const b = getState().bonus;
  const ev = activeEvent();
  // Календарь: забрать можно раз в игровой день; забирал вчера — следующий день круга, иначе снова первый
  const day = dayKey(new Date(now));
  const last = b.dailyAt ? dayKey(new Date(b.dailyAt)) : '';
  const dailyReady = last !== day;
  const alive = !dailyReady || last === dayKey(new Date(now - 86400000));
  const streak = alive ? b.streak : 0;                                // сколько дней круга уже забрано
  const nextStreak = dailyReady ? (streak % CALENDAR.length) + 1 : streak; // какой день сегодня
  return {
    hourlyIn: Math.max(0, b.hourlyAt + BONUS.hourly.cooldownMs - now),
    dailyIn: dailyReady ? 0 : msToNextDay(now),
    streak,
    nextStreak,
    dailyReward: CALENDAR[nextStreak - 1] || CALENDAR[0],
    wheelIn: b.wheelDay === day ? msToNextDay(now) : 0,
    hourlyAmount: BONUS.hourly.amount,
    giftReady: !!ev?.giftCase && b.gifts[ev.id] !== today(),
  };
}

export async function claimHourly() {
  const st = bonusStatus();
  if (st.hourlyIn > 0) throw new Error('Бонус ещё не готов');
  act((s) => {
    s.bonus.hourlyAt = Date.now();
    s.balance = round2(s.balance + st.hourlyAmount);
    s.stats.bonusEarned = round2(s.stats.bonusEarned + st.hourlyAmount);
  });
  return st.hourlyAmount;
}

export async function claimDaily() {
  const st = bonusStatus();
  if (st.dailyIn > 0) throw new Error('Сегодня уже забрал, приходи завтра');
  const r = st.dailyReward;
  let box = null;
  act((s) => {
    s.bonus.dailyAt = Date.now();
    s.bonus.streak = st.nextStreak;
    reward(s, r.money);
    box = giveCase(s, r.case);
  });
  return { amount: r.money || 0, box, streak: st.nextStreak };
}

// Колесо фортуны: → { index, sector } — на каком секторе остановилось (награда уже начислена, интерфейс только крутит)
export async function spinWheel() {
  if (bonusStatus().wheelIn > 0) throw new Error('Сегодня уже крутил, приходи завтра');
  const list = WHEEL.sectors, total = list.reduce((a, x) => a + x.w, 0);
  let u = rand() * total, index = 0;
  while (index < list.length - 1 && u >= list[index].w) u -= list[index++].w;
  const w = list[index];
  act((s) => {
    s.bonus.wheelDay = today();
    reward(s, w.money);
    if (w.xp) s.progress.xp = round2(s.progress.xp + w.xp);
    giveCase(s, w.case);
  });
  return { index, sector: w };
}

// Кликер. Ограничение по частоте — защита от автокликера (~15 кликов/сек)
const CLICK_GAP = 66;
export async function click() {
  return clickBatch(1);
}
// Сколько даёт один клик с улучшениями
export const clickAmount = () => BONUS.click.amount + CLICKER.power.add * getState().clicker.power;
export const clickerPrice = (kind) => { const c = CLICKER[kind], lv = getState().clicker[kind]; return lv >= c.max ? null : Math.round(c.base * Math.pow(c.grow, lv)); };
// Автодоход: сколько накопилось и потолок
export function autoStatus(now = Date.now()) {
  const c = getState().clicker, perHour = CLICKER.auto.perHour * c.auto, cap = perHour * CLICKER.autoHours;
  const got = c.auto ? c.bank + (Math.max(0, now - c.at) / 3600000) * perHour : 0;
  return { perHour, cap, have: Math.floor(Math.min(cap, got) * 100) / 100 };
}
export async function buyClicker(kind) {
  if (kind !== 'power' && kind !== 'auto') throw new Error('Нет такого улучшения');
  const price = clickerPrice(kind);
  if (price === null) throw new Error('Уже максимум');
  if (getState().balance + 1e-9 < price) throw new Error('Недостаточно средств');
  const { have } = autoStatus();
  act((s) => {
    s.balance = round2(s.balance - price);
    if (kind === 'auto') { s.clicker.bank = have; s.clicker.at = Date.now(); } // накопленное — по старой ставке
    s.clicker[kind]++;
  });
  return getState().clicker[kind];
}
export async function claimAuto() {
  const { have } = autoStatus();
  if (have < 0.01) throw new Error('Пока ничего не накопилось');
  act((s) => {
    s.clicker.bank = 0; s.clicker.at = Date.now();
    s.balance = round2(s.balance + have);
    s.stats.clickEarned = round2(s.stats.clickEarned + have);
  });
  return have;
}

// Пачка кликов (онлайн клиент копит клики и шлёт раз в секунду): засчитываем не больше, чем можно успеть по времени
export async function clickBatch(n) {
  const now = Date.now();
  const last = getState()._clickAt || 0;
  const ok = Math.max(0, Math.min(n | 0, 40, Math.floor((now - last) / CLICK_GAP)));
  if (!ok) return 0;
  // Полцента за клик не округляем поштучно: остаток копится до целого цента
  const raw = clickAmount() * ok + (getState()._clickRest || 0), a = Math.floor(raw * 100 + 1e-6) / 100;
  act((s) => {
    s._clickRest = Math.max(0, raw - a);
    s._clickAt = Math.max(last + ok * CLICK_GAP, now - 1000);
    s.balance = round2(s.balance + a);
    s.stats.clicks += ok;
    s.stats.clickEarned = round2(s.stats.clickEarned + a);
  });
  return a;
}

export async function setSetting(key, value) {
  const clean = cleanSettings({ [key]: value });
  if (!Object.hasOwn(clean, key)) throw new Error('Нет такой настройки');
  mutate((s) => { Object.assign(s.settings, clean); });
}

// --- Прогрессия: ранг, задания, недельный дроп, сезон, ачивки, промокоды ---

export function rankStatus() {
  const p = getState().progress, next = Math.min(p.rank + 1, RANK_COUNT - 1);
  return { ...rankOf(p.xp), xp: p.xp, prestige: p.prestige, rewardNext: p.prestige ? 0 : rankReward(next), caseNext: caseName(rankCase(next)) };
}

// Престиж: с последнего ранга начать заново
export async function prestige() {
  const p = getState().progress;
  if (!rankOf(p.xp).max) throw new Error('Сначала дойди до Global Elite');
  if (p.prestige >= PRESTIGE.max) throw new Error('Это последний престиж');
  act((s) => {
    const q = s.progress;
    q.weekly.xp0 -= q.xp; // недельный дроп считает опыт с начала недели — не сбиваем
    q.xp = 0; q.rank = 0; q.prestige++;
    reward(s, PRESTIGE.money);
  });
  return getState().progress.prestige;
}

export async function hideGuide() { mutate((s) => { s.guide.off = true; }); }

// Прибыль с момента, как предмет достался: { was, diff, pct } или null, если цена неизвестна
export function profitOf(inst) {
  if (inst.b == null) return null;
  const diff = round2(priceOf(inst) - inst.b);
  return { was: inst.b, diff, pct: inst.b > 0 ? (diff / inst.b) * 100 : 0 };
}

export function progressStatus() {
  const s = getState();
  const day = dayKey();
  const daily = dailyStatus(s, day);
  const weekly = weeklyStatus(s, weekKey());
  const weekTasks = weekTasksStatus(s, weekKey());
  const season = seasonStatus(s, day);
  const claimable =
    weekTasks.tasks.some((t) => t.done && !t.claimed) ||
    (weekTasks.allClaimed && !weekTasks.bonusClaimed) ||
    daily.tasks.some((t) => t.done && !t.claimed) ||
    (daily.allClaimed && !daily.bonusClaimed) ||
    (weekly.unlocked && !weekly.picked) ||
    (season.active && season.levels.some((l) => l.open && !l.claimed));
  return { rank: rankStatus(), daily, weekTasks, weekly, season, claimable };
}

export const achievements = () => achievementList(getState());

export async function claimDailyTask(slot) {
  const t = dailyStatus(getState(), dayKey()).tasks.find((x) => x.slot === slot);
  if (!t) throw new Error('Задание не найдено');
  if (t.claimed) throw new Error('Награда уже получена');
  if (!t.done) throw new Error(`Выполнено ${t.have} из ${t.n}`);
  act((s) => {
    s.progress.daily.claimed.push(slot);
    reward(s, t.money);
    addStars(s, t.stars);
  });
  return t;
}

export async function claimDailyBonus() {
  const d = dailyStatus(getState(), dayKey());
  if (d.bonusClaimed) throw new Error('Награда уже получена');
  if (!d.allClaimed) throw new Error('Сначала выполни все задания дня');
  act((s) => {
    s.progress.daily.bonus = true;
    reward(s, d.bonus.money);
    addStars(s, d.bonus.stars);
  });
  return d.bonus;
}

// Заменить одно задание дня на другое (раз в игровой день, пока награда за него не получена)
export async function swapDailyTask(slot) {
  const d = dailyStatus(getState(), dayKey());
  const t = d.tasks.find((x) => x.slot === slot);
  if (!t) throw new Error('Задание не найдено');
  if (!d.canSwap) throw new Error('Сегодня ты уже менял задание');
  if (t.claimed || t.done) throw new Error('Это задание уже выполнено');
  act((s) => {
    const list = swapOptions(s, dayKey());
    s.progress.daily.swap = { slot, i: list[Math.floor(rand() * list.length)] };
  });
  return dailyStatus(getState(), dayKey()).tasks.find((x) => x.slot === slot);
}

export async function claimWeekTask(slot) {
  const t = weekTasksStatus(getState(), weekKey()).tasks.find((x) => x.slot === slot);
  if (!t) throw new Error('Задание не найдено');
  if (t.claimed) throw new Error('Награда уже получена');
  if (!t.done) throw new Error(`Выполнено ${t.have} из ${t.n}`);
  act((s) => {
    s.progress.weekTasks.claimed.push(slot);
    reward(s, t.money);
    addStars(s, t.stars);
  });
  return t;
}

export async function claimWeekBonus() {
  const w = weekTasksStatus(getState(), weekKey());
  if (w.bonusClaimed) throw new Error('Награда уже получена');
  if (!w.allClaimed) throw new Error('Сначала выполни все задания недели');
  let box = null;
  act((s) => {
    s.progress.weekTasks.bonus = true;
    box = giveCase(s, w.bonus.case);
    addStars(s, w.bonus.stars);
  });
  return { box, stars: w.bonus.stars };
}

// Случайный скин редкости r из случайного кейса
function randomSkin(r, source) {
  const pool = CASES.filter((c) => c.pool[r]?.length);
  const c = pool[Math.floor(rand() * pool.length)];
  const ids = c.pool[r];
  return makeInstance(ids[Math.floor(rand() * ids.length)], { source });
}

function randomSticker(source) {
  const caps = CAPSULES.filter((c) => c.pool[0]?.length);
  if (!caps.length) return randomSkin(0, source);
  const c = caps[Math.floor(rand() * caps.length)];
  const r = rand() < 0.8 ? 0 : 1;
  const ids = c.pool[r]?.length ? c.pool[r] : c.pool[0];
  return makeInstance(ids[Math.floor(rand() * ids.length)], { source });
}

// Недельный дроп: предложения создаются один раз, когда игрок впервые смотрит открытый дроп
export async function revealWeekly() {
  const w = weeklyStatus(getState(), weekKey());
  if (!w.unlocked) throw new Error(`Нужно ещё ${Math.ceil(w.need - w.xp)} XP за эту неделю`);
  if (w.offers) return w.offers.map((inst) => ({ inst, price: priceOf(inst) }));
  const src = { type: 'weekly' };
  const offers = [];
  for (let i = 0; i < WEEKLY.offers - 1; i++) {
    const u = rand();
    const r = u < WEEKLY.odds[0] ? 0 : u < WEEKLY.odds[0] + WEEKLY.odds[1] ? 1 : 2;
    offers.push(randomSkin(r, src));
  }
  offers.push(randomSticker(src));
  act((s) => { s.progress.weekly.offers = offers; });
  return offers.map((inst) => ({ inst, price: priceOf(inst) }));
}

export async function pickWeekly(uids) {
  const w = weeklyStatus(getState(), weekKey());
  if (!w.offers) throw new Error('Недельный дроп ещё не открыт');
  if (w.picked) throw new Error('Дроп этой недели уже забран');
  const set = new Set(uids);
  const chosen = w.offers.filter((x) => set.has(x.uid));
  if (chosen.length !== WEEKLY.pick) throw new Error(`Выбери ${WEEKLY.pick} предмета`);
  act((s) => {
    const t = Date.now();
    for (const x of chosen) { const inst = { ...x, t }; s.inv.push(inst); s.dex[inst.id] ??= t; }
    s.progress.weekly.picked = true;
    addStars(s, WEEKLY.stars);
  });
  return chosen;
}

export async function claimSeasonLevel(lv) {
  const st = seasonStatus(getState(), dayKey());
  const l = st.levels.find((x) => x.lv === lv);
  if (!l) throw new Error('Уровень не найден');
  if (!st.active) throw new Error('Сезон закончился');
  if (!l.open) throw new Error('Уровень ещё не открыт');
  if (l.claimed) throw new Error('Награда уже получена');
  const inst = l.item != null ? randomSkin(l.item, { type: 'season', lv }) : null;
  act((s) => {
    s.progress.season.claimed.push(lv);
    if (l.money) reward(s, l.money);
    if (inst) { s.inv.push(inst); s.dex[inst.id] ??= inst.t; }
  });
  return { money: l.money || 0, inst, price: inst ? priceOf(inst) : 0 };
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const promoCode = (code) => String(code || '').trim().toUpperCase();
export const promoHash = (code) => sha256(promoCode(code));

// Промокод из базы сервера (их создаёт владелец в профиле): проверки срока и лимита — на сервере
// gift — подарок вместо денег. → сумма или, если подарок, что показать на карточке (core/adminNote.js)
export function grantPromo(h, money, gift = null) {
  if (getState().progress.promo[h]) throw new Error('Этот промокод уже активирован');
  let got = money;
  if (gift?.act === 'item') got = adminNote({ act: 'item', inst: adminItem(gift.item, 'promo').inst });
  if (gift?.act === 'case') got = adminNote({ ...gift, caseName: adminCase(gift.case, gift.n).name });
  act((s) => {
    s.progress.promo[h] = Date.now();
    reward(s, money);
  });
  return got;
}

export async function redeemPromo(code) {
  code = promoCode(code);
  if (!code) throw new Error('Введи промокод');
  const h = await sha256(code);
  const p = PROMO.find((x) => x.hash === h);
  if (!p) throw new Error('Такого промокода нет');
  if (p.until && dayKey() > p.until) throw new Error('Промокод истёк');
  if (getState().progress.promo[h]) throw new Error('Этот промокод уже активирован');
  act((s) => {
    s.progress.promo[h] = Date.now();
    reward(s, p.money);
  });
  return p.money;
}

// Сводка для профиля
export function profileStats() {
  const s = getState();
  const invValue = round2(s.inv.reduce((a, x) => a + priceOf(x), 0));
  const g = s.stats.games;
  return {
    ...s.stats,
    invValue,
    invCount: s.inv.length,
    dex: Object.keys(s.dex).length,
    dexTotal: new Set(CASES.flatMap((c) => collectionItems(c))).size,
    collections: Object.keys(s.collections).length,
    collectionsTotal: CASES.length,
    gamesNet: round2(g.won - g.wagered),
    since: s.createdAt,
  };
}

// ---------- аккаунт ----------

// Кто играет: в Telegram — аккаунт Telegram и облачное сохранение, в браузере — локальное сохранение
export function account() {
  if (!inTelegram || !tgUser) return { telegram: false, cloud: false };
  return {
    telegram: true,
    cloud: cloudAvailable,
    name: [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' '),
    username: tgUser.username || '',
    photo: tgUser.photo_url || '',
  };
}

// ---------- онлайн (этап 7): то, что сервер делает с состоянием игрока ----------

// Публичная статистика для лидербордов и карточки игрока (сервер пишет её в users при каждом сохранении)
export function publicProfile() {
  const s = getState();
  const nick = s.cosmo.nick, look = lookOf(s);
  const priced = s.inv.filter((x) => getItem(x.id)).map((x) => ({ x, p: priceOf(x) })).sort((a, b) => b.p - a.p);
  return {
    rank: s.progress.rank,
    invValue: round2(priced.reduce((a, b) => a + b.p, 0)),
    best: s.stats.best || null,
    bestPrice: s.stats.best?.price || 0,
    knives: s.stats.drops.knives,
    opened: s.stats.opened,
    showcase: priced.slice(0, 5).map(({ x: { b, ...x } }) => x), // за сколько куплено, другим не показываем
    nick, look,
  };
}

// Что можно передать другому игроку: предметы из инвентаря без замка
export const tradable = () => getState().inv.filter((x) => !x.lock && getItem(x.id));

// Забрать у игрока предметы и деньги (подарок, обмен): проверка и списание за один шаг
export function takeItems(uids = [], money = 0, { allowEmpty = false } = {}) {
  uids = [...new Set(uids.map(String))];
  money = round2(+money || 0);
  if (money < 0) throw new Error('Неверная сумма');
  if (uids.length > TRADE.maxItems) throw new Error(`Не больше ${TRADE.maxItems} предметов за раз`);
  const s0 = getState();
  const insts = uids.map((u) => {
    const x = s0.inv.find((i) => i.uid === u);
    if (!x) throw new Error('Предмета уже нет в инвентаре');
    if (x.lock) throw new Error('Сними замок с предмета, чтобы его передать');
    return x;
  });
  if (s0.balance + 1e-9 < money) throw new Error('Недостаточно средств');
  if (!insts.length && !money && !allowEmpty) throw new Error('Выбери предметы или сумму');
  const set = new Set(uids);
  act((s) => {
    s.inv = s.inv.filter((x) => !set.has(x.uid));
    unequipMissing(s);
    s.balance = round2(s.balance - money);
  });
  // Передаём только сам предмет, без личных пометок
  return { items: insts.map(({ fav, lock, b, ...x }) => x), money };
}

function giveItems(s, items = [], money = 0, src = null) {
  for (const x of items) {
    if (!getItem(x.id)) continue;
    const inst = { ...x, b: undefined, uid: newUid(), t: Date.now(), src: src || x.src };
    s.inv.push(inst);
    s.dex[inst.id] ??= inst.t;
  }
  s.balance = round2(s.balance + (+money || 0));
}

// Получить предметы и деньги (сторона обмена)
export function receiveItems(items, money, src) {
  act((s) => giveItems(s, items, money, src));
}

// Наборы кейсов для батлов
export async function saveBattleSet(name, cases) {
  name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 24);
  if (!name) throw new Error('Назови набор');
  if (!Array.isArray(cases) || !cases.length || cases.length > BATTLE.maxRounds) throw new Error('Добавь кейсы в набор');
  cases = cases.map(String);
  if (cases.some((id) => !battleCase(id))) throw new Error('Кейс не найден');
  const old = getState().battleSets.filter((x) => x.name !== name); // то же имя — заменяем
  if (old.length >= BATTLE.maxSets) throw new Error(`Не больше ${BATTLE.maxSets} наборов`);
  mutate((s) => { s.battleSets = [...old, { name, cases }]; });
}
export async function deleteBattleSet(name) {
  mutate((s) => { s.battleSets = s.battleSets.filter((x) => x.name !== String(name)); });
}

// Списать вход в батл
export function payBattle(cost) {
  if (getState().balance + 1e-9 < cost) throw new Error('Недостаточно средств');
  act((s) => { s.balance = round2(s.balance - cost); s.stats.spent = round2(s.stats.spent + cost); });
}

// Применить почту игрока: подарки, обмены, итоги батлов, возвраты. → список уведомлений для экрана
export function applyInbox(entries) {
  const notices = [];
  act((s) => {
    for (const { kind, payload: p } of entries) {
      if (kind === 'refund') {
        s.balance = round2(s.balance + p.money);
        if (p.spent) s.stats.spent = round2(Math.max(0, s.stats.spent - p.money));
        notices.push({ text: `${p.why}: вернули $${p.money.toFixed(2)}` });
      } else if (kind === 'gift') {
        giveItems(s, p.items, p.money, { type: 'gift', id: p.from.id });
        notices.push({ text: `Подарок от ${p.from.name}: ${giftText(p)}`, kind: 'gold' });
      } else if (kind === 'trade') {
        giveItems(s, p.items, p.money, { type: 'trade', id: p.trade });
        notices.push({ text: p.back ? `Обмен отменён, вещи вернулись: ${giftText(p)}` : `Обмен с ${p.with} состоялся: ${giftText(p)}`, kind: p.back ? '' : 'gold' });
      } else if (kind === 'admin') {
        // Владелец что-то выдал или написал (сами изменения уже в состоянии) — показываем карточкой
        const title = p.title === 'Сообщение от разработчика' ? '' : p.title || ''; // такой заголовок был у писем до этапа 12
        notices.push({ text: title || p.text || '', kind: 'gold', card: { icon: p.icon, kind: p.kind || '', title, sub: p.sub || '', text: p.text || '', comment: p.comment || '', item: p.item || null, case: p.case || '' } });
      } else if (kind === 'challenge') {
        // Личный вызов друга (или ответ на него). Протухший не показываем
        if (Date.now() < p.until) notices.push({ text: p.accepted ? `${p.from} принял твой вызов` : p.open ? `${p.from} зовёт к себе в батл` : `${p.from} зовёт на батл 1 на 1`, kind: 'gold', battle: p });
      } else if (kind === 'battle') {
        // p = { id, cases, cost, mine: [inst…], won, items, pot }
        s.stats.opened += p.cases;
        addXp(s, 'case', p.cost);
        lose(s, 'battle', p.cost - (p.won ? p.items.reduce((a, x) => a + priceOf(x), 0) : 0));
        s.stats.battles.played++;
        for (const inst of p.mine) {
          const it = getItem(inst.id);
          if (!it) continue;
          s.stats.byRarity[it.r]++;
          if (it.k < 3 && it.r >= 2) s.stats.drops.classified++;
          if (it.k < 3 && it.r >= 3) s.stats.drops.covert++;
          if (it.k < 3 && it.r >= 4) s.stats.drops.knives++;
        }
        if (p.won) {
          s.stats.battles.won++;
          s.stats.battles.wonSum = round2(s.stats.battles.wonSum + p.pot);
          giveItems(s, p.items, 0, { type: 'battle', id: p.id });
          for (const inst of s.inv.slice(-p.items.length)) {
            const price = priceOf(inst);
            if (!s.stats.best || price > s.stats.best.price) s.stats.best = { ...inst, price };
          }
        }
      }
    }
  });
  return notices;
}

const giftText = (p) => [p.items.length ? `${p.items.length} ${p.items.length === 1 ? 'предмет' : p.items.length < 5 ? 'предмета' : 'предметов'}` : '', p.money ? `$${(+p.money).toFixed(2)}` : ''].filter(Boolean).join(' и ');

// ---------- анонсы «Что нового» ----------

// Самый свежий непрочитанный анонс или null
export function pendingNews() {
  const seen = getState().news;
  return NEWS.find((n) => !seen.includes(n.id)) || null;
}

// Прочитал анонс: отметить и выдать бонус (один раз)
export async function claimNews(id) {
  const n = NEWS.find((x) => x.id === id);
  if (!n) throw new Error('Нет такого анонса');
  if (getState().news.includes(id)) return 0;
  act((s) => {
    s.news.push(id);
    if (n.bonus) { s.balance = round2(s.balance + n.bonus); s.stats.bonusEarned = round2((s.stats.bonusEarned || 0) + n.bonus); }
  });
  return n.bonus || 0;
}

// Бот может писать игроку: бонус один раз. Зовёт только сервер, когда сам проверил доступ (в ACTS этого действия нет)
export async function claimAccess() {
  if (getState().access) return 0;
  act((s) => {
    s.access = true;
    s.balance = round2(s.balance + ACCESS.money);
    s.stats.bonusEarned = round2((s.stats.bonusEarned || 0) + ACCESS.money);
  });
  return ACCESS.money;
}

// ---------- косметика (этап 9) ----------

const KIND_LIST = Object.keys(KINDS);
const cosmoKind = (kind) => { if (!KIND_LIST.includes(kind)) throw new Error('Неизвестный вид'); return kind; };

// Редкий бонус к открытию кейса: рамка, цвет или значок, который «только выпадает»
function dropCosmo(count) {
  if (rand() >= Math.min(1, COSMO.dropChance * count)) return;
  const s = getState();
  const pool = KIND_LIST.flatMap((k) => listOf(k).filter((x) => x.how === 'drop' && !isOwned(s, k, x.id)).map((x) => [k, x]));
  if (!pool.length) return;
  const [kind, it] = pool[Math.floor(rand() * pool.length)];
  act((st) => { st.cosmo.owned[kind].push(it.id); });
  progressEvents.push({ type: 'cosmo', kind, id: it.id, name: it.n });
}

export async function buyCosmo(kind, id) {
  cosmoKind(kind);
  const it = findCosmo(kind, id);
  const free = !!it && eventOpen(it); // праздничное — бесплатно, пока идёт праздник
  if (!free && it?.how !== 'buy') throw new Error('Это нельзя купить');
  if (isOwned(getState(), kind, id)) throw new Error('Уже есть');
  const price = free ? 0 : it.price;
  if (getState().balance + 1e-9 < price) throw new Error('Недостаточно средств');
  act((s) => {
    s.balance = round2(s.balance - price);
    s.cosmo.owned[kind].push(id);
    s.cosmo.eq[kind] = id;
  });
  return it.n;
}

// Надеть (id = '' — снять). Для тега id — индекс в cosmo.tags или null.
export async function equipCosmo(kind, id) {
  const s0 = getState();
  if (kind === 'tag') {
    const i = id === null || id === '' ? null : Number(id);
    if (i !== null && !s0.cosmo.tags[i]) throw new Error('Нет такого тега');
    act((s) => { s.cosmo.eq.tag = i; });
    return true;
  }
  if (kind === 'charm') {
    if (id && !hasCharm(s0, id)) throw new Error('Такого брелка у тебя нет');
    act((s) => { s.cosmo.eq.charm = id || ''; });
    return true;
  }
  cosmoKind(kind);
  if (id && !isOwned(s0, kind, id)) throw new Error('Сначала открой это');
  act((s) => { s.cosmo.eq[kind] = id || ''; });
  return true;
}

// Витрина ачивок: до COSMO.achShow полученных
export async function setAchShow(ids) {
  ids = [...new Set(Array.isArray(ids) ? ids.slice(0, 10).map(String) : [])];
  if (ids.length > COSMO.achShow) throw new Error(`В витрину влезает ${COSMO.achShow} ачивки`);
  if (ids.some((id) => !ACHIEVEMENTS.some((x) => x.id === id) || !getState().progress.ach[id])) throw new Error('Этой ачивки у тебя ещё нет');
  act((s) => { s.cosmo.ach = ids; });
  return ids;
}

// История открытий для экрана: последние n дней по порядку, пустые дни тоже
export function openDays(n) {
  const s = getState(), t = Date.parse(today() + 'T00:00:00Z');
  return Array.from({ length: n }, (_, i) => {
    const day = new Date(t - (n - 1 - i) * 86400000).toISOString().slice(0, 10);
    return { day, n: 0, got: 0, top: null, ...s.days[day] };
  });
}

export async function setNick(nick) {
  const s0 = getState();
  const left = s0.cosmo.nickAt + COSMO.nickCooldownMs - Date.now();
  if (s0.cosmo.nick && left > 0) throw new Error(`Ник можно сменить через ${Math.ceil(left / 86400000)} дн.`);
  nick = nick === '' ? '' : checkNick(nick);
  act((s) => { s.cosmo.nick = nick; s.cosmo.nickAt = Date.now(); });
  return nick;
}

// --- только сервер (админка владельца); клиенту эти действия не открыты ---

export function adminMoney(amount) {
  amount = round2(+amount || 0);
  if (!amount || Math.abs(amount) > 100000) throw new Error('Сумма от -100000 до 100000');
  const was = getState().balance;
  act((s) => { s.balance = round2(Math.max(0, s.balance + amount)); });
  return { balance: getState().balance, delta: round2(getState().balance - was) }; // delta — сколько изменилось на деле (ниже нуля не уходим)
}

// Выдать скин: id из каталога, флоат внутри диапазона скина, паттерн 0–999, StatTrak — если бывает
function giftInst({ id, fl, pat, st } = {}, type) {
  const it = getItem(String(id));
  if (!it || it.tour) throw new Error('Скин не найден');
  const plain = it.fmin < 0;
  fl = plain ? -1 : fl === '' || fl == null ? null : +fl;
  if (!plain && fl !== null && !(fl >= it.fmin && fl <= it.fmax)) throw new Error(`Флоат этого скина от ${it.fmin} до ${it.fmax}`);
  pat = plain || pat === '' || pat == null ? null : +pat;
  if (pat !== null && !(Number.isInteger(pat) && pat >= 0 && pat <= 999)) throw new Error('Паттерн от 0 до 999');
  if (st && !it.st) throw new Error('У этого предмета не бывает StatTrak');
  return makeInstance(String(id), { fl, pat, st: !!st, source: { type } });
}
export function adminItem(x, type = 'admin') {
  const inst = giftInst(x, type);
  adminPut(inst);
  return { inst, price: priceOf(inst) };
}
// Положить готовый предмет (отмена «забрать» возвращает тот же самый)
export function adminPut(inst) {
  act((s) => { s.inv.push(inst); s.dex[inst.id] ??= inst.t; });
}

// Подарок промокода: проверить и оставить только нужное. → { act: 'item', item } | { act: 'case', case, n }
export function checkGift(g) {
  if (g?.act === 'item') { const { id, fl, pat, st } = g.item || {}; giftInst({ id, fl, pat, st }, 'promo'); return { act: 'item', item: { id: String(id), fl: fl ?? null, pat: pat ?? null, st: !!st } }; }
  if (g?.act === 'case') { const n = caseCount(g.n); if (!customCase(String(g.case)) && !getCase(String(g.case))) throw new Error('Кейс не найден'); return { act: 'case', case: String(g.case), n }; }
  throw new Error('Выбери награду');
}
function caseCount(n) {
  n = Math.floor(+n);
  if (!(n >= 1 && n <= 50)) throw new Error('От 1 до 50 открытий');
  return n;
}

// Забрать предмет (если выдал не то)
export function adminTake(uid) {
  const inst = findInst(uid);
  act((s) => { s.inv = s.inv.filter((x) => x.uid !== uid); unequipMissing(s); });
  return inst;
}

// Подарить бесплатные открытия кейса; back — отмена: забрать, сколько ещё осталось
export function adminCase(id, n, back = false) {
  n = caseCount(n);
  if (!customCase(id) && !getCase(id)) throw new Error('Кейс не найден');
  if (back && !getState().cases[id]) throw new Error('Игрок уже открыл этот кейс');
  act((s) => { s.cases[id] = Math.max(0, (s.cases[id] || 0) + (back ? -n : n)); if (!s.cases[id]) delete s.cases[id]; });
  return { name: caseName(id), n };
}

// → изменилось ли что-то
export function adminGrant(kind, id, on = true) {
  cosmoKind(kind);
  if (!findCosmo(kind, id)) throw new Error('Нет такого');
  const was = getState().cosmo.owned[kind].includes(id);
  act((s) => {
    const l = s.cosmo.owned[kind];
    if (on && !l.includes(id)) l.push(id);
    if (!on) { s.cosmo.owned[kind] = l.filter((x) => x !== id); if (s.cosmo.eq[kind] === id) s.cosmo.eq[kind] = ''; }
  });
  return was !== on;
}

// → каким тег был до этого ({ text, color }) или null, если его не было
export function adminTag(text, color, { reserved = false, remove = false } = {}) {
  text = String(text || '').trim().toUpperCase().slice(0, 8);
  if (!text) throw new Error('Введи текст тега');
  if (!reserved && COSMO.reservedTags.includes(text)) throw new Error('Этот тег только у владельца');
  color = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#2fd66e';
  const old = getState().cosmo.tags.find((t) => t.text === text), was = old ? { ...old } : null;
  act((s) => {
    const i = s.cosmo.tags.findIndex((t) => t.text === text);
    if (remove) {
      if (i < 0) return;
      s.cosmo.tags.splice(i, 1);
      if (s.cosmo.eq.tag === i) s.cosmo.eq.tag = null; else if (s.cosmo.eq.tag > i) s.cosmo.eq.tag--;
      return;
    }
    if (i >= 0) s.cosmo.tags[i].color = color;
    else { s.cosmo.tags.push({ text, color }); if (s.cosmo.eq.tag == null) s.cosmo.eq.tag = s.cosmo.tags.length - 1; }
  });
  return was;
}

export function adminNick(nick) {
  nick = nick === '' ? '' : checkNick(nick);
  act((s) => { s.cosmo.nick = nick; s.cosmo.nickAt = Date.now(); });
  return nick;
}

// Владельцу — тег DEV и рамка «Разработчик» (сервер вызывает при каждом его действии)
export function ensureOwnerPerks() {
  const s = getState();
  const hasTag = s.cosmo.tags.some((t) => t.text === 'DEV');
  const hasFrame = s.cosmo.owned.frame.includes('dev');
  if (hasTag && hasFrame) return;
  act((st) => {
    if (!hasTag) { st.cosmo.tags.unshift({ text: 'DEV', color: '#ff4655' }); if (st.cosmo.eq.tag != null) st.cosmo.eq.tag++; else st.cosmo.eq.tag = 0; }
    if (!hasFrame) { st.cosmo.owned.frame.push('dev'); st.cosmo.eq.frame ||= 'dev'; }
  });
}
