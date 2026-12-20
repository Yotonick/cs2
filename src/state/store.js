// Хранилище состояния игрока + сохранение в localStorage.
// На этапе 6 источником правды станет сервер, а это хранилище — кэшем на клиенте.

import { ECONOMY, SAVE_KEY } from '../config.js';

const fresh = () => ({
  v: 1,
  balance: ECONOMY.startBalance,
  inv: [],          // экземпляры предметов { uid, id, fl, st, t, src }
  history: [],      // последние дропы { uid, id, fl, st, price, t, caseId }
  stats: {
    opened: 0, spent: 0, earned: 0, clicks: 0, clickEarned: 0, bonusEarned: 0,
    byRarity: [0, 0, 0, 0, 0],
    best: null,     // { id, fl, st, price, t }
  },
  bonus: { hourlyAt: 0, dailyAt: 0, streak: 0, gifts: {} },
  settings: { fast: false, sound: true, openCount: 1 },
  createdAt: Date.now(),
});

// Миграции сохранений: при изменении формата повышаем v и дописываем шаг сюда
function migrate(s) {
  const base = fresh();
  return {
    ...base, ...s,
    stats: { ...base.stats, ...s.stats },
    bonus: { ...base.bonus, ...s.bonus },
    settings: { ...base.settings, ...s.settings },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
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
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Не удалось сохранить', e);
  }
}

export function resetState() {
  state = fresh();
  save();
  subs.forEach((f) => f(state));
}
