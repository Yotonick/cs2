// Хранилище состояния игрока + сохранение в localStorage.
// На этапе 6 источником правды станет сервер, а это хранилище — кэшем на клиенте.

import { AUTOSELL, ECONOMY, GUIDE, HISTORY_DAYS, NEWS, SAVE_KEY, SEASON, XP } from '../config.js';
import { getItem } from '../core/catalog.js';
import { dayKey } from '../core/time.js';
import { rollPattern } from '../core/drop.js';
import { rankOf } from '../core/progress.js';

export const SAVE_VERSION = 13;

const fresh = () => ({
  v: SAVE_VERSION,
  savedAt: 0,       // когда сохранено (мс) — чтобы выбрать, какое сохранение новее: локальное или облачное
  balance: ECONOMY.startBalance,
  inv: [],          // экземпляры предметов { uid, id, fl, st, pat, t, src, fav?, lock?, stickers?: [{ id, slot }], name?, b? } (b — за сколько достался, для прибыли; null — неизвестно)
  history: [],      // последние дропы { uid, id, fl, st, pat, price, t, caseId }
  days: {},         // открытия по дням { 'ГГГГ-ММ-ДД': { n, got, top: экземпляр с ценой } } — график в истории
  stats: {
    opened: 0, spent: 0, earned: 0, clicks: 0, clickEarned: 0, bonusEarned: 0,
    byRarity: [0, 0, 0, 0, 0],
    best: null,     // { id, fl, st, price, t }
    crafts: 0, upgrades: 0, upgradesWon: 0,
    games: { bets: 0, wagered: 0, won: 0 },
    drops: { classified: 0, covert: 0, knives: 0 }, // выбито из кейсов: «Засекреченное»+, «Тайное»+, ★ (без наклеек)
    stickers: 0, marketBuys: 0,
    battles: { played: 0, won: 0, wonSum: 0 }, // батлы (этап 7)
  },
  // Прогрессия (этап 5): опыт, ранг (уже выданный), ачивки, задания дня, недельный дроп, сезон, промокоды
  progress: {
    xp: 0, rank: 0,
    prestige: 0,                                     // сколько раз прошёл все ранги заново
    ach: {},                                         // { id: время }
    daily: { day: '', base: {}, claimed: [], bonus: false, swap: null }, // swap — { slot, i }: заменённое задание
    weekTasks: { week: '', base: {}, claimed: [], bonus: false },
    weekly: { week: '', xp0: 0, offers: null, picked: false },
    season: { id: SEASON.id, stars: 0, claimed: [] },
    promo: {},                                       // { хэш кода: время }
  },
  bonus: { hourlyAt: 0, dailyAt: 0, streak: 0, gifts: {}, wheelDay: '' }, // streak — какой день календаря забран последним
  pity: { red: 0, own: 0 }, // гарант: сколько потрачено с последней удачи (core/pity.js)
  favCases: [],     // избранные кейсы
  clicker: { power: 0, auto: 0, at: 0, bank: 0 }, // улучшения кликера: уровни, с какого момента копится автодоход, накоплено раньше
  guide: { got: [], off: false },       // обучение: за какие шаги уже наградили; off — скрыто
  access: false,                        // получил бонус за доступ боту
  luck: 0,                              // слито в апгрейде с учётом побед, $ (core/craft.js → upgradeLuck)
  limited: { day: '', n: 0 },           // лимитка: сколько открыл сам за день
  goal: { week: '', n: 0, got: [] },    // общая цель недели: сколько открыл сам, какие награды забрал
  mines: null,      // начатый раунд { bet, count, open }
  tower: null,      // начатый раунд { bet, level, picks: [{ tile, trap }] }
  battleSets: [],   // сохранённые наборы для батлов [{ name, cases }]
  cases: {},        // бесплатные открытия { caseId: сколько } — календарь, колесо, ранги, задания недели
  dex: {},          // какие скины хоть раз были у игрока { itemId: время } — для коллекций
  collections: {},  // забранные награды { caseId: время }
  loadout: { ct: {}, t: {} }, // слот → uid экземпляра
  lots: [],         // свои лоты на рынке { uid, inst, price, t }
  orders: [],       // ордера на покупку { uid, id, w, price, t } — деньги зарезервированы
  trades: [],       // последние сделки { t, type, id, price }
  battles: {},      // батлы, за которые заплачено и которые ещё не рассчитаны { id: { cost, t } }
  market: { lastTick: 0 }, // до какого тика обработаны лоты и ордера
  settings: { fast: false, sound: true, vibro: true, pings: true, tips: true, openCount: 1, autosell: 0, walls: true }, // walls — показывать чужие фоны профиля; pings, tips — сообщения от бота: от друзей и напоминания
  // Косметика (этап 9): свой ник, открытое (купленное/выбитое/выданное), надетое, теги от владельца
  cosmo: {
    nick: '', nickAt: 0,
    owned: { frame: [], color: [], badge: [], bg: [], page: [], line: [], pointer: [], tape: [] },
    eq: { frame: '', color: '', badge: '', bg: '', page: '', line: '', pointer: '', tape: '', charm: '', tag: null },
    ach: [],          // ачивки в витрине профиля
    tags: [],         // [{ text, color }] — выдаёт владелец; tag в eq — индекс
  },
  // Анонсы «Что нового», которые игрок уже видел. Новичку сразу все — ему и так всё новое
  news: NEWS.map((n) => n.id),
  createdAt: Date.now(),
});

// Настройки, которые можно менять, и какие значения у них бывают. Остальное отбрасываем (сервер не доверяет клиенту)
const bool = (v) => typeof v === 'boolean';
const SETTINGS = { fast: bool, sound: bool, vibro: bool, pings: bool, tips: bool, walls: bool, autosell: (v) => AUTOSELL.includes(v), openCount: (v) => Number.isInteger(v) && v >= 1 && v <= ECONOMY.maxOpenAtOnce };
export const cleanSettings = (x) => Object.fromEntries(Object.entries(x || {}).filter(([k, v]) => Object.hasOwn(SETTINGS, k) && SETTINGS[k](v)));

// Записать дроп в график открытий
export function addDay(s, day, drop) {
  const d = (s.days[day] ||= { n: 0, got: 0, top: null });
  d.n++;
  d.got = Math.round((d.got + drop.price) * 100) / 100;
  if (!d.top || drop.price > d.top.price) d.top = { id: drop.id, fl: drop.fl, st: drop.st, pat: drop.pat, price: drop.price, uid: drop.uid };
  const keys = Object.keys(s.days).sort();
  while (keys.length > HISTORY_DAYS) delete s.days[keys.shift()];
}

// Миграции сохранений: при изменении формата повышаем v и дописываем шаг сюда
function migrate(s) {
  const base = fresh();
  const v = s.v || 1;
  const hadNews = Array.isArray(s.news);
  s = {
    ...base, ...s,
    stats: { ...base.stats, ...s.stats },
    bonus: { ...base.bonus, ...s.bonus },
    settings: { ...base.settings, ...s.settings },
    loadout: { ...base.loadout, ...s.loadout },
    market: { ...base.market, ...s.market },
    progress: { ...base.progress, ...s.progress },
    clicker: { ...base.clicker, ...s.clicker },
    cosmo: { ...base.cosmo, ...s.cosmo },
  };
  s.cosmo.owned = { ...base.cosmo.owned, ...s.cosmo.owned };
  s.cosmo.eq = { ...base.cosmo.eq, ...s.cosmo.eq };
  // v1 → v2: паттерны, коллекции, лоадаут
  if (v < 2) {
    const known = (x) => getItem(x.id);
    s.inv = s.inv.filter(known);
    // Один и тот же экземпляр может лежать и в инвентаре, и в истории — сид у копий должен совпадать
    const pats = new Map();
    const give = (x) => {
      if (!x || !known(x)) return;
      x.pat ??= pats.get(x.uid) ?? rollPattern(getItem(x.id));
      pats.set(x.uid, x.pat);
    };
    for (const x of s.inv) give(x);
    for (const x of s.history) give(x);
    give(s.stats.best);
    for (const x of [...s.inv, ...s.history]) if (known(x)) s.dex[x.id] ??= x.t || Date.now();
  }
  // v2 → v3: рынок (лоты, ордера, сделки) — хватает значений по умолчанию
  // v3 → v4: наклейки и бирки у предметов (необязательные поля), статистика крафта и игр — хватает значений по умолчанию
  s.stats.games = { ...base.stats.games, ...s.stats.games };
  // v4 → v5: прогрессия. Опыт за уже потраченное на кейсы, ранг засчитываем без денежных наград.
  // Счётчики редких дропов — по byRarity (там были и наклейки из капсул, так что примерно).
  if (v < 5) {
    const br = s.stats.byRarity;
    s.stats.drops = { classified: br[2] + br[3] + br[4], covert: br[3] + br[4], knives: br[4] };
    s.progress.xp = Math.round(s.stats.spent * XP.perDollar.case);
    s.progress.rank = rankOf(s.progress.xp).rank;
  }
  s.stats.drops = { ...base.stats.drops, ...s.stats.drops };
  s.stats.battles = { ...base.stats.battles, ...s.stats.battles };
  // v5 → v6: батлы (этап 7) — хватает пустого списка по умолчанию
  // v6 → v7: косметика (этап 9) — хватает значений по умолчанию; анонсы: старым игрокам показываем все
  // v7 → v8: бесплатные кейсы, колесо, задания недели — хватает значений по умолчанию
  // v8 → v9: гарант, избранные кейсы и автопродажа — хватает значений по умолчанию
  // v9 → v10: наборы для батлов — хватает значения по умолчанию
  // v10 → v11: улучшения кликера, мины и башня — хватает значений по умолчанию
  // v11 → v12: фоны, витрина ачивок, график открытий. График начинаем с того, что помнит история
  if (v < 12) for (const h of s.history) if (h.caseId && getItem(h.id) && h.t) addDay(s, dayKey(h.t), h);
  // v12 → v13: обучение, престиж, общая цель, цена покупки у предметов (знаем её только для последних дропов)
  if (v < 13) {
    s.guide = { got: [], off: s.stats.opened >= GUIDE.skipOpened };
    const was = new Map(s.history.filter((h) => h.caseId).map((h) => [h.uid, h.price]));
    for (const x of s.inv) x.b ??= was.get(x.uid) ?? null;
  }
  if (!hadNews) s.news = [];
  s.v = SAVE_VERSION;
  return s;
}

// В Telegram у каждого аккаунта своё сохранение (на одном телефоне может быть несколько аккаунтов)
let saveKey = SAVE_KEY;
// Облако (Telegram CloudStorage): сюда уходит каждое сохранение, см. platform/telegram.js
let remote = null;

const hasLS = typeof localStorage !== 'undefined';

function load() {
  if (!hasLS) return fresh();
  try {
    const raw = localStorage.getItem(saveKey);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) {
    console.warn('Сохранение не прочиталось, начинаем заново', e);
  }
  return fresh();
}

let state = load();
const subs = new Set();

export const getState = () => state;

export function mutate(fn) {
  fn(state);
  save();
  subs.forEach((f) => f(state));
}

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

function save() {
  state.savedAt = Date.now();
  if (!hasLS && !remote) return; // на сервере сохраняет сам воркер
  const json = JSON.stringify(state);
  try {
    localStorage.setItem(saveKey, json);
  } catch (e) {
    console.warn('Не удалось сохранить', e);
  }
  remote?.save(json, state.savedAt);
}

// ---------- онлайн-режим (этап 7): источник правды — сервер ----------

// Сервер: на время одного действия подставляет состояние игрока из базы
export function useState(s) { state = s; }
export { migrate, fresh };

// Клиент: пришло состояние с сервера — кладём в локальный кэш (без облака Telegram) и перерисовываем
export function setServerState(s) {
  remote = null;
  state = migrate(s);
  try { localStorage.setItem(saveKey, JSON.stringify(state)); } catch { /* кэш необязателен */ }
  subs.forEach((f) => f(state));
}

// Подключить облако: берём то сохранение, что новее (локальное или облачное), и дальше пишем в оба места.
// remote = { load(): Promise<{ json, t } | null>, save(json, t) }
export async function attachRemote(scope, r) {
  saveKey = `${SAVE_KEY}.${scope}`;
  state = load();
  remote = r;
  try {
    const cloud = await r.load();
    if (cloud?.json && (cloud.t || 0) > (state.savedAt || 0)) {
      state = migrate(JSON.parse(cloud.json));
      localStorage.setItem(saveKey, cloud.json);
    } else if (state.savedAt) {
      r.save(JSON.stringify(state), state.savedAt);
    }
  } catch (e) {
    console.warn('Облачное сохранение не прочиталось, играем с локальным', e);
  }
  subs.forEach((f) => f(state));
}
