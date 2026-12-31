// Боты-игроки: стоят в топе, «сидят» в онлайне и мелькают в ленте под обычными никами (config.js → NICKS, BOTS).
// Всё детерминировано по дате: у всех игроков и на сервере одинаково, профили понемногу растут каждый день.
// id ботов отрицательные (у Telegram они всегда положительные) — с ботом нельзя обменяться или подарить.

import { BOTS, COSMO, NICKS, RANKS } from '../config.js';
import { ITEMS } from './catalog.js';
import { itemEV, itemPrice, round2 } from './pricing.js';
import { hash01 } from './rng.js';

const DAY = 86400000;
export const isBotId = (id) => Number(id) < 0;
const botId = (i) => -(1001 + i);

// Скины по цене (для «лучшего дропа» и витрины ботов)
let byPrice = null;
const priced = () => byPrice || (byPrice = Object.keys(ITEMS)
  .filter((id) => ITEMS[id].k <= 2 && !ITEMS[id].sv && !ITEMS[id].leg && ITEMS[id].fmin >= 0)
  .map((id) => ({ id, v: itemEV(id) }))
  .sort((a, b) => a.v - b.v));

// Предмет с ценой около v (с разбросом по сиду)
function itemNear(v, seed) {
  const list = priced();
  let lo = 0, hi = list.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].v < v) lo = m + 1; else hi = m; }
  const j = Math.max(0, Math.min(list.length - 1, lo - 3 + Math.floor(hash01(seed) * 7)));
  const id = list[j].id, it = ITEMS[id];
  return {
    uid: 'b' + seed,
    id,
    fl: it.fmin + hash01(seed + 'f') * (it.fmax - it.fmin),
    pat: Math.floor(hash01(seed + 'p') * 1000),
    st: false,
    t: 0,
    src: null,
  };
}

// Профиль бота i на момент now
export function botProfile(i, now = Date.now()) {
  const days = Math.max(0, (now - BOTS.start) / DAY);
  const d = Math.floor(days);
  const w = 0.02 + Math.pow(hash01(`bw${i}`), 2.4);          // «богатство»: у большинства немного, у пары — много
  const pace = 0.02 + hash01(`bp${i}`) * 0.05;                // как быстро растёт в день
  const g = 1 + days * pace;
  const wobble = 1 + 0.12 * Math.sin(d * 1.7 + i) * hash01(`bo${i}`); // то вырос, то проторговался
  const inv = round2((12 + w * 1600) * g * wobble);
  const opened = Math.floor((25 + w * 700 + hash01(`bn${i}`) * 120) * g);
  const knives = Math.floor(w * 7 * g * hash01(`bk${i}`) + (w > 0.5 ? 1 : 0));
  const won = Math.floor(hash01(`bb${i}`) * 18 * g * (hash01(`bb2${i}`) < 0.3 ? 0.2 : 1));
  const rank = Math.min(RANKS.names.length - 1, Math.floor(1 + Math.sqrt(opened) * 0.3 + w * 3));
  const best = itemNear(Math.max(1, inv * (0.25 + hash01(`bv${i}`) * 0.3)), `${i}:${Math.floor(d / 3)}`);
  const showcase = [best];
  for (let k = 1; k < 5; k++) showcase.push(itemNear(Math.max(0.2, inv * 0.25 / (k + 1)), `${i}:${k}:${Math.floor(d / 4)}`));
  const shownKnives = new Set(showcase.filter((x) => ITEMS[x.id].k === 1 || ITEMS[x.id].k === 2).map((x) => x.id)).size;
  return {
    id: botId(i),
    name: NICKS[i % NICKS.length],
    username: '',
    photo: '',
    rank,
    inv_value: inv,
    best_price: round2(itemPrice(best)),
    best_item: best,
    knives: Math.max(knives, shownKnives),
    opened,
    showcase,
    battles_won: won,
    look: botLook(i, rank, Math.max(knives, shownKnives)),
  };
}

// Внешний вид бота: примерно у половины что-то надето (как у обычных игроков), чем богаче — тем чаще
function botLook(i, rank, knives) {
  const look = {}, pick = (l, k) => l[Math.floor(hash01(`${k}${i}`) * l.length)];
  const ok = (x) => x.how === 'buy' || x.how === 'drop' || (x.how === 'rank' && rank >= x.rank) || (x.how === 'knives' && knives >= x.knives);
  if (hash01(`lf${i}`) < 0.35) look.f = pick(COSMO.frames.filter(ok), 'lf2').id;
  if (hash01(`lc${i}`) < 0.3) look.c = pick(COSMO.colors.filter(ok), 'lc2').id;
  if (hash01(`lb${i}`) < 0.25) look.b = pick(COSMO.badges.filter(ok), 'lb2').id;
  return look;
}

export const botProfiles = (now = Date.now()) => Array.from({ length: BOTS.top }, (_, i) => botProfile(i, now));
export const botById = (id, now = Date.now()) => {
  const i = -Number(id) - 1001;
  return i >= 0 && i < BOTS.top ? botProfile(i, now) : null;
};

// Сколько ботов «в сети»: по времени суток в Москве (UTC+3) + немного шума каждые 5 минут
export function botsOnline(now = Date.now()) {
  const [lo, hi] = BOTS.online;
  const h = ((now / 3600000 + 3) % 24 + 24) % 24;
  const day = (1 - Math.cos(((h - 4) / 24) * 2 * Math.PI)) / 2; // минимум в 4 утра, максимум в 16–22
  const noise = hash01(`on${Math.floor(now / 300000)}`) * 3 - 1.5;
  return Math.max(lo, Math.min(hi, Math.round(lo + (hi - lo) * day + noise)));
}
