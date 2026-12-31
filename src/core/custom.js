// Свои кейсы (как на кейс-сайтах): тематический набор скинов из всей игры и свой шанс у каждого предмета.
// Набор и шансы детерминированы (у всех игроков и на сервере одинаковые). Настройки — config.js → CUSTOM.
//
// Как подбираются шансы: вес предмета = цена^(−α); α ищем так, чтобы средний выигрыш = price × rtp.
// Так дешёвое падает часто, дорогое — редко, а окупаемость ровно заданная.

import { CUSTOM, HAPPY, LIMITED } from '../config.js';
import { ITEMS } from './catalog.js';
import { itemEV } from './pricing.js';
import { packById } from './packs.js';
import { hash01 } from './rng.js';

const weaponOf = (it) => it.n.split(' | ')[0];
const skinOf = (it) => it.n.split(' | ')[1] || '';

const kwCache = new Map(); // шаблон собираем один раз, а не на каждый предмет
const kwOf = (kw) => kwCache.get(kw) || kwCache.set(kw, new RegExp(kw, 'i')).get(kw);

function matches(it, f) {
  if (it.leg || it.sv || !(f.k || [0]).includes(it.k)) return false; // сувениры — только в своих наборах, легенды — только в апгрейде
  if (f.r && !f.r.includes(it.r)) return false;
  if (f.w && !f.w.includes(weaponOf(it))) return false;
  if (f.kw && !kwOf(f.kw).test(skinOf(it))) return false;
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

// Шансы «как на кейс-сайтах»: с вероятностью win выпадает предмет не дешевле кейса, остальное — дешевле.
// Внутри дешёвых шансы ровные, внутри дорогих вес = цена^(−α): α подбираем, чтобы при нужной окупаемости
// доля «окупа» была как можно ближе к win. Если так не сходится — запасной вариант solveOdds.
export function solveOddsWin(values, price, target, win) {
  const lowI = [], highI = [];
  values.forEach((v, i) => (v < price ? lowI : highI).push(i));
  if (!lowI.length || !highI.length) return null;
  const EL = lowI.reduce((a, i) => a + values[i], 0) / lowI.length;
  if (EL >= target) return null;
  const high = (a) => {
    const w = highI.map((i) => Math.pow(values[i], -a)); const s = w.reduce((x, y) => x + y, 0);
    return { w: w.map((x) => x / s), EH: w.reduce((acc, x, k) => acc + (x / s) * values[highI[k]], 0) };
  };
  const W = (EH) => (target - EL) / (EH - EL);
  let a = 0;
  const aMax = CUSTOM.alphaMax ?? 2.5; // круче не делаем: у ножей и джекпотов остаётся заметный шанс
  if (W(high(0).EH) < win) {
    let lo = 0, hi = aMax;
    for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (W(high(m).EH) < win) lo = m; else hi = m; }
    a = hi;
  }
  const h = high(a), w = W(h.EH);
  if (!(w > 0.02 && w < 0.98)) return null;
  const p = new Array(values.length).fill(0);
  lowI.forEach((i) => (p[i] = (1 - w) / lowI.length));
  highI.forEach((i, k) => (p[i] = w * h.w[k]));
  return p;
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
  const hi = spec.price * (spec.capX ?? Math.min(spec.maxX ?? 40, CUSTOM.maxX ?? Infinity)); // capX — свой потолок (лимитка)
  const size = spec.size ?? 14;
  const lo = spec.price * (spec.floor ?? CUSTOM.floor ?? 0);
  const all = (f) => Object.keys(ITEMS)
    .filter((id) => matches(ITEMS[id], f))
    .map((id) => ({ id, v: itemEV(id) }))
    .filter((x) => x.v <= hi)
    .sort((a, b) => a.v - b.v);
  // Основной набор — не дешевле price × floor: «пыли» мало, чаще падает что-то около цены кейса
  const byValue = (f) => { const l = all(f); const top = l.filter((x) => x.v >= lo); return top.length >= 4 ? top : l.slice(-Math.max(4, top.length)); };

  let base = byValue(spec);
  if (spec.kw && base.length < size) {
    // мало скинов по теме — добираем из тех же редкостей без фильтра по словам
    const more = byValue({ ...spec, kw: undefined }).filter((x) => !base.some((b) => b.id === x.id));
    base = base.concat(spread(more, size - base.length, spec.id + ':fill')).sort((a, b) => a.v - b.v);
  }
  let picked = spread(base, size, spec.id);
  let plus = [];
  if (spec.plus) {
    // Добавка другого вида (ножи в «Ножевом»): самые доступные из подходящих, чтобы шанс на них был заметным
    const extra = byValue({ k: spec.plus.k, w: spec.plus.w, r: spec.plus.r });
    plus = spread(extra.slice(0, Math.max(spec.plus.n * 3, spec.plus.n)), spec.plus.n, spec.id + ':plus');
    picked = picked.concat(plus);
  }
  // Нет дешёвых предметов (ножевые кейсы) — добавляем скины подешевле цены кейса, как на кейс-сайтах:
  // иначе окупаемость не опустить ниже 100%
  if (picked.length && picked.reduce((m, x) => Math.min(m, x.v), Infinity) > target * 0.5) {
    const [from, to] = CUSTOM.sections.find((x) => x.id === spec.sec)?.cheap || [CUSTOM.cheapFrom, CUSTOM.cheapTo];
    const lo2 = target * from, hi2 = target * to;
    let pool = all({ ...spec, k: [0], r: undefined }).filter((x) => x.v >= lo2 && x.v <= hi2);
    if (pool.length < 4) pool = all({ k: [0] }).filter((x) => x.v >= lo2 && x.v <= hi2);
    picked = picked.concat(spread(pool, CUSTOM.cheapCount ?? 4, spec.id + ':cheap'));
  }
  picked.sort((a, b) => a.v - b.v);
  const vals = picked.map((x) => x.v);
  const p = solveOddsWin(vals, spec.price, target, spec.win ?? CUSTOM.win ?? 0.3) || solveOdds(vals, target);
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
    color: spec.color || CUSTOM.sections.find((x) => x.id === spec.sec)?.color,
    pic: spec.pic ?? `cases/${spec.id}.webp`, // картинка кейса (public/cases)
    price: spec.price,
    rtp,
    items,             // [{ id, p }] — дешёвые первыми
    pool,              // по редкостям: нужно ленте и рулетке
    feature: top?.id,  // самый дорогой предмет — его картинка на кейсе
    img: top ? ITEMS[top.id].img : '',
  };
}

// Собираем по одному и только когда понадобился: весь набор — это сотни миллисекунд, серверу столько нельзя
const built = new Map();
function caseOf(spec) {
  if (!built.has(spec.id)) { const c = build(spec); built.set(spec.id, c.items.length >= 3 ? c : null); }
  return built.get(spec.id);
}
let cache = null;
export function customCases() {
  if (!cache) cache = CUSTOM.cases.map(caseOf).filter(Boolean);
  return cache;
}
const specById = new Map(CUSTOM.cases.map((s) => ['x-' + s.id, s]));

export const customCase = (id) => (specById.has(id) ? caseOf(specById.get(id)) : packById(id)); // и сувенирные наборы с брелоками

// Тот же кейс с повышенными шансами (счастливый час и ивент «удача»): набор прежний, вероятности — под HAPPY.rtp
const lucky = new Map();
export function luckyVersion(c) {
  if (!lucky.has(c.id)) {
    const vals = c.items.map((x) => itemEV(x.id));
    const spec = CUSTOM.cases.find((x) => 'x-' + x.id === c.id);
    const target = c.price * HAPPY.rtp, win = Math.min(0.6, (spec?.win ?? CUSTOM.win) * HAPPY.win);
    const p = solveOddsWin(vals, c.price, target, win) || solveOdds(vals, target);
    lucky.set(c.id, { ...c, lucky: true, rtp: HAPPY.rtp, items: c.items.map((x, i) => ({ id: x.id, p: p[i] })) });
  }
  return lucky.get(c.id);
}

// Лимитка дня: у каждого дня свой тип ножа, набор считается по дате и одинаков у всех.
// Своей картинки нет — на кейсе главный нож набора
let limited = null, knifeTypes = null;
export function limitedCase(day) {
  if (limited?.day !== day) {
    const L = LIMITED;
    knifeTypes ||= [...new Set(Object.values(ITEMS).filter((it) => it.k === 1).map(weaponOf))].sort();
    // Идём по кругу в перемешанном порядке, чтобы типы не повторялись подряд
    const order = knifeTypes.map((w) => [hash01('lim:' + w), w]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const w = order[Math.floor(Date.parse(day) / 86400000) % order.length];
    const c = build({ id: 'limited-' + day, n: `${L.name}: ${w.replace('★ ', '')}`, price: L.price, rtp: L.rtp, win: L.win, size: L.size, capX: L.maxX, r: [1, 2, 3], plus: { k: [1], w: [w], n: L.knives }, pic: '' });
    // Шанс ножа — LIMITED.knife на все ножи, но у дорогих типов (бабочка) меньше: на ножи уходит не больше knifeShare выигрыша.
    // Остальные шансы подбираем под прежнюю окупаемость
    const isKnife = (x) => ITEMS[x.id].k === 1, knives = c.items.filter(isKnife), rest = c.items.filter((x) => !isKnife(x));
    const kEV = knives.reduce((a, x) => a + itemEV(x.id), 0) / knives.length;
    const chance = Math.min(L.knife, (L.price * L.rtp * L.knifeShare) / kEV);
    const target = (L.price * L.rtp - chance * kEV) / (1 - chance);
    const vals = rest.map((x) => itemEV(x.id));
    const p = solveOddsWin(vals, L.price, target, L.win) || solveOdds(vals, target);
    const items = rest.map((x, i) => ({ id: x.id, p: p[i] * (1 - chance) })).concat(knives.map((x) => ({ id: x.id, p: chance / knives.length })));
    limited = { ...c, items, id: 'x-limited', limited: true, day };
  }
  return limited;
}
