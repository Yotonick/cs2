// Свои кейсы (как на кейс-сайтах): тематический набор скинов из всей игры и свой шанс у каждого предмета.
// Набор и шансы детерминированы (у всех игроков и на сервере одинаковые). Настройки — config.js → CUSTOM.
//
// Как подбираются шансы: вес предмета = цена^(−α); α ищем так, чтобы средний выигрыш = price × rtp.
// Так дешёвое падает часто, дорогое — редко, а окупаемость ровно заданная.

import { CUSTOM } from '../config.js';
import { ITEMS } from './catalog.js';
import { itemEV } from './pricing.js';
import { hash01 } from './rng.js';

const weaponOf = (it) => it.n.split(' | ')[0];
const skinOf = (it) => it.n.split(' | ')[1] || '';

function matches(it, f) {
  if (!(f.k || [0]).includes(it.k)) return false;
  if (f.r && !f.r.includes(it.r)) return false;
  if (f.w && !f.w.includes(weaponOf(it))) return false;
  if (f.kw && !new RegExp(f.kw, 'i').test(skinOf(it))) return false;
  return true;
}

// Выбрать count предметов, равномерно по шкале цен (детерминированно)
function spread(list, count, seed) {
  if (list.length <= count) return list.slice();
  const out = [];
  for (let i = 0; i < count; i++) {
    const j = Math.min(list.length - 1, Math.floor(((i + hash01(`${seed}:${i}`) * 0.8) / count) * list.length));
    if (!out.includes(list[j])) out.push(list[j]);
  }
  for (const x of list) if (out.length < count && !out.includes(x)) out.push(x);
  return out;
}

// Шансы под целевой средний выигрыш: бисекция по α
export function solveOdds(values, target) {
  const ev = (a) => {
    const w = values.map((v) => Math.pow(v, -a));
    const s = w.reduce((x, y) => x + y, 0);
    return { p: w.map((x) => x / s), ev: w.reduce((acc, x, i) => acc + (x / s) * values[i], 0) };
  };
  let lo = 0, hi = 12;
  if (ev(lo).ev <= target) return ev(lo).p; // даже поровну дешевле цели — оставляем поровну
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (ev(mid).ev > target) lo = mid; else hi = mid;
  }
  return ev(hi).p;
}

function build(spec) {
  const rtp = spec.rtp ?? CUSTOM.rtp;
  const target = spec.price * rtp;
  const hi = spec.price * (spec.maxX ?? 40);
  const size = spec.size ?? 14;
  const byValue = (f) => Object.keys(ITEMS)
    .filter((id) => matches(ITEMS[id], f))
    .map((id) => ({ id, v: itemEV(id) }))
    .filter((x) => x.v <= hi)
    .sort((a, b) => a.v - b.v);

  let picked = spread(byValue(spec), size, spec.id);
  let plus = [];
  if (spec.plus) {
    // Добавка другого вида (ножи в «Ножевом»): самые доступные из подходящих, чтобы шанс на них был заметным
    const extra = byValue({ k: spec.plus.k, w: spec.plus.w, r: spec.plus.r });
    plus = spread(extra.slice(0, Math.max(spec.plus.n * 3, spec.plus.n)), spec.plus.n, spec.id + ':plus');
    picked = picked.concat(plus);
  }
  picked.sort((a, b) => a.v - b.v);
  const p = solveOdds(picked.map((x) => x.v), target);
  const items = picked.map((x, i) => ({ id: x.id, p: p[i] }));
  const pool = [[], [], [], [], []];
  for (const x of items) pool[ITEMS[x.id].r].push(x.id);
  // На кейсе — главный предмет темы: самый дорогой из добавки (нож, перчатки) или из всего набора
  const top = plus.length ? plus.reduce((a, b) => (b.v > a.v ? b : a)) : picked[picked.length - 1];
  return {
    id: 'x-' + spec.id,
    n: spec.n,
    custom: true,
    sec: spec.sec,
    color: spec.color,
    price: spec.price,
    rtp,
    items,             // [{ id, p }] — дешёвые первыми
    pool,              // по редкостям: нужно ленте и рулетке
    feature: top?.id,  // самый дорогой предмет — его картинка на кейсе
    img: top ? ITEMS[top.id].img : '',
  };
}

let cache = null;
export function customCases() {
  if (!cache) cache = CUSTOM.cases.map(build).filter((c) => c.items.length >= 3);
  return cache;
}

export const customCase = (id) => customCases().find((c) => c.id === id) || null;
