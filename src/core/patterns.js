// Паттерны скинов: сид 0–999 у каждого экземпляра с раскраской.
// Редкие сиды (Blue Gem, Fire & Ice, процент Fade, центральная паутина) дают множитель цены.
// Чистые функции, правила — в config.js → PATTERNS.

import { PATTERNS } from '../config.js';
import { getItem } from './catalog.js';
import { hash01 } from './rng.js';

export const PATTERN_MAX = 999;

const ruleCache = {};
function ruleFor(id) {
  if (ruleCache[id] !== undefined) return ruleCache[id];
  const it = getItem(id);
  const [, skin = ''] = it.n.split(' | ');
  return (ruleCache[id] = (it.fmin >= 0 && PATTERNS.find((p) => p.skin === skin)) || null);
}

const multFor = (m, k) => (typeof m === 'number' ? m : m[k] ?? 1);

// Таблица сид → номер тира для конкретного предмета. Выбор сидов зависит от названия, а не id,
// чтобы у одного и того же ножа в разных кейсах были одни и те же редкие паттерны.
const tierCache = {};
function tierTable(id, rule) {
  if (tierCache[id]) return tierCache[id];
  const it = getItem(id);
  const weapon = it.n.split(' | ')[0];
  const h = Array.from({ length: PATTERN_MAX + 1 }, (_, s) => hash01(`pat:${it.n}:${s}`)); // один раз на сид, иначе сортировка считает их тысячами
  const ranked = h.map((_, s) => s).sort((a, b) => h[a] - h[b]);
  const table = new Map();
  let next = 0;
  rule.tiers.forEach((t, ti) => {
    const seeds = t.seeds?.[weapon];
    if (seeds) seeds.forEach((s) => table.has(s) || table.set(s, ti));
    else {
      let n = 0;
      while (n < t.count && next < ranked.length) {
        const s = ranked[next++];
        if (!table.has(s)) { table.set(s, ti); n++; }
      }
    }
  });
  return (tierCache[id] = table);
}

export function fadePercent(it, seed, f) {
  return Math.round((f.min + (f.max - f.min) * hash01(`fade:${it.n}:${seed}`)) * 10) / 10;
}

// Информация о паттерне экземпляра: { seed, label, cls, mult } или null, если у предмета нет сида
export function patternInfo(inst) {
  const seed = inst.pat;
  if (seed === undefined || seed === null || seed < 0) return null;
  const rule = ruleFor(inst.id);
  const base = { seed, label: '', cls: '', mult: 1 };
  if (!rule) return base;
  const it = getItem(inst.id);
  if (rule.fade) {
    const pct = fadePercent(it, seed, rule.fade);
    const [, mult, cls] = rule.fade.steps.find(([min]) => pct >= min);
    return { ...base, label: `Fade ${pct}%`, cls, mult };
  }
  const ti = tierTable(inst.id, rule).get(seed);
  if (ti === undefined) return base;
  const t = rule.tiers[ti];
  return { ...base, label: t.label, cls: t.cls, mult: multFor(t.mult, it.k) };
}

export const patternMult = (inst) => patternInfo(inst)?.mult ?? 1;

// Средний множитель паттерна по всем сидам — для ожидаемой стоимости кейса
const avgCache = {};
export function avgPatternMult(id) {
  if (avgCache[id] !== undefined) return avgCache[id];
  if (!ruleFor(id)) return (avgCache[id] = 1);
  let sum = 0;
  for (let s = 0; s <= PATTERN_MAX; s++) sum += patternMult({ id, pat: s });
  return (avgCache[id] = sum / (PATTERN_MAX + 1));
}

// Все редкие сиды предмета (для справки на странице осмотра)
export function rareSeeds(id) {
  const rule = ruleFor(id);
  if (!rule || rule.fade) return [];
  return [...tierTable(id, rule)].map(([seed, ti]) => ({ seed, label: rule.tiers[ti].label })).sort((a, b) => a.seed - b.seed);
}
