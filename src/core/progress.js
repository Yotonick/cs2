// Прогрессия: опыт и ранги, ежедневные задания, недельный дроп, пропуск сезона, ачивки.
// Чистые функции: считают по состоянию игрока и дате, ничего не меняют.

import { ACHIEVEMENTS, DAILY, RANKS, SEASON, WEEKLY } from '../config.js';
import { hash01 } from './rng.js';

// --- Ранги ---

export const RANK_COUNT = RANKS.names.length;
const step = (i) => RANKS.stepBase + RANKS.stepGrow * i; // опыт от ранга i до i+1

// Сколько опыта нужно, чтобы получить ранг i (0 — Silver I, с него начинают)
export function rankStart(i) {
  let t = 0;
  for (let k = 0; k < i; k++) t += step(k);
  return t;
}

export function rankOf(xp) {
  let r = 0;
  while (r < RANK_COUNT - 1 && xp >= rankStart(r + 1)) r++;
  const max = r === RANK_COUNT - 1;
  const from = rankStart(r);
  const need = max ? 0 : step(r);
  return { rank: r, name: RANKS.names[r], short: RANKS.short[r], tier: RANKS.tier[r], max, into: xp - from, need, progress: max ? 1 : (xp - from) / need };
}

export const rankReward = (i) => Math.round((RANKS.reward.base + RANKS.reward.perRank * i) * 2) / 2;

// --- Метрики: что считаем для заданий и ачивок ---

export function metrics(s) {
  const st = s.stats;
  const p = s.progress;
  return {
    opened: st.opened,
    crafts: st.crafts,
    upgrades: st.upgrades,
    upgradesWon: st.upgradesWon,
    bets: st.games.bets,
    soldSum: st.earned,
    classified: st.drops.classified,
    covert: st.drops.covert,
    knives: st.drops.knives,
    best: st.best?.price || 0,
    stickers: st.stickers,
    market: st.marketBuys,
    clicks: st.clicks,
    dex: Object.keys(s.dex).length,
    collections: Object.keys(s.collections).length,
    rank: p ? p.rank : 0,
  };
}

// --- Ежедневные задания ---

export const dayKey = (d = new Date()) => d.toLocaleDateString('sv'); // YYYY-MM-DD по местному времени

// Задания дня: одинаковые у всех игроков, выбираются по дате
export function dailyTasks(day) {
  const order = DAILY.pool.map((t, i) => ({ i, k: hash01(`daily:${day}:${i}`) })).sort((a, b) => a.k - b.k);
  return order.slice(0, DAILY.count).map(({ i }, slot) => {
    const t = DAILY.pool[i];
    const lv = Math.floor(hash01(`daily:${day}:lv:${slot}`) * t.n.length);
    return { slot, metric: t.metric, n: t.n[lv], money: t.reward[lv], stars: DAILY.starsEach, text: t.text.replace('{n}', t.n[lv]) };
  });
}

// Прогресс заданий: сколько набрано с начала дня (base — снимок метрик на начало дня)
export function dailyStatus(s, day) {
  const d = s.progress.daily;
  const m = metrics(s);
  const fresh = d.day !== day;
  const tasks = dailyTasks(day).map((t) => {
    const have = fresh ? 0 : Math.max(0, m[t.metric] - (d.base[t.metric] ?? m[t.metric]));
    const claimed = !fresh && d.claimed.includes(t.slot);
    return { ...t, have: Math.min(have, t.n), done: have >= t.n, claimed };
  });
  const allClaimed = tasks.every((t) => t.claimed);
  return { tasks, allClaimed, bonusClaimed: !fresh && d.bonus, bonus: DAILY.allBonus };
}

// --- Недельный дроп ---

// Неделя по ISO (понедельник — начало), строкой YYYY-Www
export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}

export function weeklyStatus(s, week) {
  const w = s.progress.weekly;
  const fresh = w.week !== week;
  const got = fresh ? 0 : Math.max(0, s.progress.xp - w.xp0);
  return {
    week,
    xp: Math.min(got, WEEKLY.xpNeeded),
    need: WEEKLY.xpNeeded,
    unlocked: got >= WEEKLY.xpNeeded,
    offers: fresh ? null : w.offers,
    picked: !fresh && w.picked,
  };
}

// --- Пропуск сезона ---

export function seasonActive(day) {
  return day >= SEASON.from && day <= SEASON.to;
}

export function seasonStatus(s, day) {
  const p = s.progress.season;
  const stars = p.id === SEASON.id ? p.stars : 0;
  const claimed = p.id === SEASON.id ? p.claimed : [];
  const level = Math.min(SEASON.levels.length, Math.floor(stars / SEASON.starsPerLevel));
  return {
    id: SEASON.id, name: SEASON.name, to: SEASON.to, active: seasonActive(day),
    stars, level, perLevel: SEASON.starsPerLevel, max: SEASON.levels.length,
    levels: SEASON.levels.map((r, i) => ({ lv: i + 1, ...r, open: i < level, claimed: claimed.includes(i + 1) })),
  };
}

// --- Ачивки ---

export function newAchievements(s) {
  const m = metrics(s);
  return ACHIEVEMENTS.filter((a) => !s.progress.ach[a.id] && m[a.metric] >= a.n);
}

export function achievementList(s) {
  const m = metrics(s);
  return ACHIEVEMENTS.map((a) => ({ ...a, have: Math.min(m[a.metric], a.n), got: s.progress.ach[a.id] || 0 }));
}
