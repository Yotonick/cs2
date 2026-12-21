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

// --- апгрейд ---

// id цели нужен для скинов с редкими паттернами (Case Hardened и т.п.): в среднем они дороже показанной цены,
// без поправки такой апгрейд был бы выгоднее 100%.
export function upgradeChance(stake, target, id) {
  if (!(target > 0)) return 0;
  const value = target * Math.max(1, avgPatternMult(id));
  return Math.min(UPGRADE.maxChance, (stake / value) * (1 - UPGRADE.houseEdge)); // ниже minChance апгрейд запрещён (см. api.upgrade)
}

// Крутим колесо: зелёный сектор от 0 до chance·360°. Возвращает угол стрелки и результат.
// Результат решает только u; угол лишь чуть отодвигаем от границ сектора, чтобы было видно, куда попала стрелка.
export function upgradeRoll(chance) {
  const u = rand(), win = u < chance, edge = chance * 360;
  const [from, to] = win ? [0, edge] : [edge, 360];
  const gap = Math.min(UPGRADE.edgeGapDeg, (to - from) / 3);
  return { win, angle: Math.min(to - gap, Math.max(from + gap, u * 360)) };
}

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
