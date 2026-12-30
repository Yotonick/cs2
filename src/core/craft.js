// Крафт: контракты обмена, апгрейд, крафт наклеек. Чистые функции; случайность — через rng.rand.

import { STICKERS, TRADEUP, UPGRADE } from '../config.js';
import { getCase, getItem, itemCapsule, itemCase } from './catalog.js';
import { makeInstance } from './drop.js';
import { avgPatternMult } from './patterns.js';
import { rand } from './rng.js';

const pctNorm = (inst, it) => (it.fmax > it.fmin ? (inst.fl - it.fmin) / (it.fmax - it.fmin) : 0);

// Проверка контракта. covert=false — 10→1 (редкости 0–2), covert=true — 5 «Тайных» → нож/перчатки.
// Возвращает { ok, error?, outcomes: [{ id, p }], st, norm }
export function tradeupCheck(insts, { covert = false } = {}) {
  const need = covert ? TRADEUP.covertCount : TRADEUP.count;
  const res = { ok: false, outcomes: [], st: false, norm: 0 };
  if (!insts.length) return { ...res, error: `Добавь ${need} предметов` };
  const its = insts.map((x) => getItem(x.id));
  const r = its[0].r;
  if (its.some((it) => it.k !== 0)) return { ...res, error: 'В контракт идёт только оружие' };
  if (its.some((it) => it.r !== r)) return { ...res, error: 'Все предметы должны быть одной редкости' };
  if (covert ? r !== 3 : r > 2) return { ...res, error: covert ? 'Нужны «Тайные» предметы' : 'Подходят редкости от «Армейского» до «Засекреченного»' };
  const st = !!insts[0].st;
  if (insts.some((x) => !!x.st !== st)) return { ...res, error: 'StatTrak™ нельзя смешивать с обычными' };
  const map = new Map();
  for (const inst of insts) {
    const c = getCase(itemCase[inst.id]);
    const next = c?.pool[r + 1] || [];
    if (!next.length) return { ...res, error: `В коллекции «${c?.n || '?'}» нет предметов следующей редкости` };
    for (const id of next) map.set(id, (map.get(id) || 0) + 1 / need / next.length);
  }
  const norm = insts.reduce((a, x, i) => a + pctNorm(x, its[i]), 0) / insts.length;
  const outcomes = [...map].map(([id, p]) => ({ id, p })).sort((a, b) => b.p - a.p);
  if (insts.length < need) return { ...res, outcomes, st, norm, error: `Добавь ещё ${need - insts.length}` };
  if (insts.length > need) return { ...res, error: `Нужно ровно ${need}` };
  return { ok: true, outcomes, st, norm };
}

// Флоат результата по правилам CS2: среднее нормализованных флоатов → диапазон результата
export function outcomeFloat(id, norm) {
  const it = getItem(id);
  return it.fmin < 0 ? -1 : it.fmin + norm * (it.fmax - it.fmin);
}

function pickWeighted(outcomes) {
  let u = rand(), acc = 0;
  for (const o of outcomes) { acc += o.p; if (u < acc) return o.id; }
  return outcomes[outcomes.length - 1].id;
}

export function tradeupRoll(check) {
  const id = pickWeighted(check.outcomes);
  const it = getItem(id);
  return makeInstance(id, { fl: outcomeFloat(id, check.norm), st: check.st && !!it.st, source: { type: 'tradeup' } });
}

// Подбор контрактов из инвентаря. price(inst) — рыночная цена. → до трёх разных наборов:
// [{ why: 'profit' | 'chance' | 'cheap', uids, cost, ev, win, r, st }]
export function suggestTradeups(insts, price, { covert = false } = {}) {
  const need = covert ? TRADEUP.covertCount : TRADEUP.count;
  const groups = new Map();
  for (const x of insts) {
    const it = getItem(x.id), k = it.r + (x.st ? 's' : '');
    (groups.get(k) || groups.set(k, []).get(k)).push({ x, it, p: price(x), norm: pctNorm(x, it), c: itemCase[x.id] });
  }
  const found = new Map();
  for (const g of groups.values()) {
    if (g.length < need) continue;
    const st = !!g[0].x.st, r = g[0].it.r;
    const outPrice = (id, norm) => price({ id, fl: outcomeFloat(id, norm), st: st && !!getItem(id).st });
    const evs = new Map(); // средняя цена следующей редкости кейса при таком износе
    const caseAvg = (c, norm) => {
      const k = c + '|' + norm;
      if (!evs.has(k)) { const next = getCase(c).pool[r + 1]; evs.set(k, next.reduce((a, id) => a + outPrice(id, norm), 0) / next.length); }
      return evs.get(k);
    };
    const add = (list) => {
      if (list.length < need) return;
      const pick = list.slice(0, need), check = tradeupCheck(pick.map((v) => v.x), { covert });
      if (!check.ok) return;
      const uids = pick.map((v) => v.x.uid), cost = pick.reduce((a, v) => a + v.p, 0);
      let ev = 0, win = 0;
      for (const o of check.outcomes) { const v = outPrice(o.id, check.norm); ev += o.p * v; if (v > cost) win += o.p; }
      found.set(uids.slice().sort().join(), { uids, cost, ev, win, r, st });
    };
    const cheap = [...g].sort((a, b) => a.p - b.p);
    add(cheap);
    // Вклад предмета примерно = доля средней цены исхода минус его цена. Пробуем разный потолок износа: чистые входы дают чистый результат
    for (const cut of [0.07, 0.15, 0.3, 0.45, 0.7, 1.01]) {
      const l = g.filter((v) => v.norm <= cut);
      if (l.length < need) continue;
      const mid = l.reduce((a, v) => a + v.norm, 0) / l.length;
      const score = (v) => caseAvg(v.c, mid) / need - v.p;
      add(l.map((v) => ({ v, s: score(v) })).sort((a, b) => b.s - a.s).map((q) => q.v));
      // Все входы из одного кейса: исходов меньше, шанс на хороший выше
      const by = new Map();
      for (const v of cheap) if (v.norm <= cut) (by.get(v.c) || by.set(v.c, []).get(v.c)).push(v);
      for (const list of by.values()) add(list);
    }
  }
  const all = [...found.values()], out = [];
  // Второй и третий показываем, только если они правда лучше первых по своему признаку
  const take = (why, cmp, better = () => true) => { const b = [...all].sort(cmp)[0]; if (b && out.every((o) => better(b, o))) out.push({ ...b, why }); };
  take('profit', (a, b) => (b.ev - b.cost) - (a.ev - a.cost));
  take('chance', (a, b) => b.win - a.win || b.ev / b.cost - a.ev / a.cost, (b, o) => b.win > o.win + 0.005);
  take('cheap', (a, b) => a.cost - b.cost, (b, o) => b.cost < o.cost - 0.005);
  return out;
}

// --- апгрейд ---

// id цели нужен для скинов с редкими паттернами (Case Hardened и т.п.): в среднем они дороже показанной цены,
// без поправки такой апгрейд был бы выгоднее 100%.
export function upgradeChance(stake, target, id) {
  if (!(target > 0)) return 0;
  const value = target * Math.max(1, avgPatternMult(id));
  return Math.min(UPGRADE.maxChance, (stake / value) * (1 - UPGRADE.houseEdge)); // ниже minChance апгрейд запрещён (см. api.upgrade)
}

// Крутим колесо. Угол — от нижней точки кольца по часовой, −180..180. Зелёный сектор шириной chance·360° стоит внизу,
// золотой «0» — его середина (доля UPGRADE.zero.share).
// real — шанс с удачей после проигрышей (upgradeLuck), chance — показанный: секторы рисуем по нему.
// Угол чуть отодвигаем от границ, чтобы было видно, куда попала стрелка.
export function upgradeRoll(chance, real = chance, zeroShare = UPGRADE.zero.share) {
  const win = rand() < real, zero = win && rand() < zeroShare;
  const edge = chance * 180, z = edge * zeroShare;
  const [from, to] = zero ? [0, z] : win ? [z, edge] : [edge, 180];
  const gap = Math.min(UPGRADE.edgeGapDeg, (to - from) / 3);
  const lo = from ? from + gap : 0, hi = to < 180 ? to - gap : 180; // в центре «0» и наверху границ нет
  return { win, zero, angle: (rand() < 0.5 ? -1 : 1) * (lo + rand() * (hi - lo)) };
}

// Серия после «0»: крутим, пока выпадает победа. → [{ win, angle }]. На что крутим — решает actions.upgrade
export function zeroSeries() {
  const { chance, max } = UPGRADE.zero, out = [];
  for (let i = 0; i < max; i++) {
    const { win, angle } = upgradeRoll(chance, chance, 0);
    out.push({ win, angle });
    if (!win) break;
  }
  return out;
}

// lost — слито в апгрейде с учётом побед, $. Считаем деньги, а не попытки: копейками удачу не накрутить и не сжечь
export function upgradeLuck(chance, lost, target) {
  const { grow, max, cap } = UPGRADE.luck;
  return Math.max(chance, Math.min(cap, chance * (1 + Math.min(max, (grow * (lost || 0)) / target))));
}
export const luckNext = (lost, stake, target, win) => Math.round(Math.max(0, (lost || 0) + (win ? -target : stake)) * 100) / 100;

// --- наклейки ---

// Крафт наклеек: N одной редкости → 1 следующей редкости из капсул входящих
export function stickerCraftCheck(insts) {
  const need = STICKERS.craftCount;
  const res = { ok: false, outcomes: [] };
  if (!insts.length) return { ...res, error: `Выбери ${need} наклеек` };
  const its = insts.map((x) => getItem(x.id));
  if (its.some((it) => it.k !== 3)) return { ...res, error: 'Только наклейки' };
  const r = its[0].r;
  if (its.some((it) => it.r !== r)) return { ...res, error: 'Все наклейки должны быть одной редкости' };
  if (r >= 3) return { ...res, error: 'Выше «Необычайной» редкости нет' };
  const map = new Map();
  for (const inst of insts) {
    const c = getCase(itemCapsule[inst.id]);
    const next = c?.pool[r + 1] || [];
    if (!next.length) return { ...res, error: `В «${c?.n || '?'}» нет наклеек следующей редкости` };
    for (const id of next) map.set(id, (map.get(id) || 0) + 1 / need / next.length);
  }
  const outcomes = [...map].map(([id, p]) => ({ id, p })).sort((a, b) => b.p - a.p);
  if (insts.length !== need) return { ...res, outcomes, error: `Нужно ровно ${need}` };
  return { ok: true, outcomes };
}

export const stickerCraftRoll = (check) => makeInstance(pickWeighted(check.outcomes), { source: { type: 'craft' } });
