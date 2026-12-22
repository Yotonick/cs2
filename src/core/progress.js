// Прогрессия: опыт и ранги, ежедневные задания, недельный дроп, пропуск сезона, ачивки.
// Чистые функции: считают по состоянию игрока и дате, ничего не меняют.

import { ACHIEVEMENTS, DAILY, GOAL, GUIDE, RANKS, SEASON, WEEKLY, WEEK_TASKS } from '../config.js';
import { hash01 } from './rng.js';
export { dayKey, weekKey } from './time.js';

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
// Бесплатный кейс за ранг i
export const rankCase = (i) => RANKS.cases.reduce((c, [from, id]) => (i >= from ? id : c), null);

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

// --- Задания дня и недели ---

// Задания на день и на неделю устроены одинаково: count шаблонов из pool, выбор по ключу периода (у всех игроков одинаковый).
// swap = { slot, i } — игрок заменил задание в этом слоте на шаблон i.
function taskList(cfg, seed, key, swap) {
  const order = cfg.pool.map((t, i) => ({ i, k: hash01(`${seed}:${key}:${i}`) })).sort((a, b) => a.k - b.k);
  return order.slice(0, cfg.count).map(({ i }, slot) => {
    const at = swap && swap.slot === slot && cfg.pool[swap.i] ? swap.i : i;
    const t = cfg.pool[at];
    const lv = Math.floor(hash01(`${seed}:${key}:lv:${slot}`) * t.n.length);
    return { slot, i: at, metric: t.metric, n: t.n[lv], money: t.reward[lv], stars: cfg.starsEach, text: t.text.replace('{n}', t.n[lv]) };
  });
}

// Прогресс: сколько набрано с начала периода (snap.base — снимок метрик на его начало). fresh — период только начался, снимка ещё нет
function tasksStatus(s, cfg, list, snap, fresh) {
  const m = metrics(s);
  const tasks = list.map((t) => {
    const have = fresh ? 0 : Math.max(0, m[t.metric] - (snap.base[t.metric] ?? m[t.metric]));
    return { ...t, have: Math.min(have, t.n), done: have >= t.n, claimed: !fresh && snap.claimed.includes(t.slot) };
  });
  return { tasks, allClaimed: tasks.every((t) => t.claimed), bonusClaimed: !fresh && snap.bonus, bonus: cfg.allBonus };
}

export const dailyTasks = (day, swap = null) => taskList(DAILY, 'daily', day, swap);

export function dailyStatus(s, day) {
  const d = s.progress.daily, fresh = d.day !== day;
  const swap = fresh ? null : d.swap || null;
  return { ...tasksStatus(s, DAILY, dailyTasks(day, swap), d, fresh), canSwap: !swap };
}

export function weekTasksStatus(s, week) {
  const w = s.progress.weekTasks;
  return tasksStatus(s, WEEK_TASKS, taskList(WEEK_TASKS, 'week', week), w, w.week !== week);
}

// На какие шаблоны можно заменить задание дня: тех, что сейчас в списке, нет; уже выполненные сегодня — только если других не осталось
export function swapOptions(s, day) {
  const st = dailyStatus(s, day), used = new Set(st.tasks.map((t) => t.i)), m = metrics(s), base = s.progress.daily.base;
  const free = DAILY.pool.map((t, i) => i).filter((i) => !used.has(i));
  const open = free.filter((i) => { const t = DAILY.pool[i]; return m[t.metric] - (base[t.metric] ?? m[t.metric]) < t.n[0]; });
  return open.length ? open : free;
}

// --- Обучение новичка ---

const guideFacts = (s) => ({
  open: s.stats.opened > 0, sell: s.stats.earned > 0, daily: s.bonus.dailyAt > 0, wheel: !!s.bonus.wheelDay,
  game: s.stats.games.bets > 0, upgrade: s.stats.upgrades > 0,
});
// Шаги, которые игрок выполнил, но награду ещё не получил
export function newGuideSteps(s) {
  if (s.guide.off) return [];
  const f = guideFacts(s);
  return GUIDE.steps.filter((x) => f[x.have] && !s.guide.got.includes(x.id));
}
export const guideDone = (s) => GUIDE.steps.every((x) => s.guide.got.includes(x.id));

// --- Общая цель недели ---

// total — сколько открыли все вместе (знает сервер)
export function goalStatusOf(s, week, total) {
  const g = s.goal.week === week ? s.goal : { n: 0, got: [] };
  const tiers = week < GOAL.from ? GOAL.tiers.map((t, i) => ({ ...t, n: GOAL.old[i] })) : GOAL.tiers;
  return {
    total, mine: g.n, min: GOAL.min,
    tiers: tiers.map((t, i) => ({ ...t, i, done: total >= t.n, claimed: g.got.includes(i), ready: total >= t.n && g.n >= GOAL.min && !g.got.includes(i) })),
  };
}

// --- Недельный дроп ---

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
