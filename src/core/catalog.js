// Каталог: кейсы и предметы из src/data + справочники редкостей и износа.

import casesData from '../data/cases.json' with { type: 'json' };
import items from '../data/items.json' with { type: 'json' };

export const IMG_PREFIX = casesData.imgPrefix;
export const CASES = casesData.cases;
export const ITEMS = items;

const caseById = new Map(CASES.map((c) => [c.id, c]));
export const getCase = (id) => caseById.get(id);
export const getItem = (id) => ITEMS[id];

// В каком кейсе впервые встречается предмет (для обычных скинов он один)
export const itemCase = {};
for (const c of CASES) for (const tier of c.pool) for (const id of tier) itemCase[id] ??= c.id;

export const RARITIES = [
  { name: 'Армейское', en: 'Mil-Spec', color: '#4b69ff' },
  { name: 'Запрещённое', en: 'Restricted', color: '#8847ff' },
  { name: 'Засекреченное', en: 'Classified', color: '#d32ce6' },
  { name: 'Тайное', en: 'Covert', color: '#eb4b4b' },
  { name: 'Редкий особый', en: 'Rare Special', color: '#e4ae39' },
];

// Границы износа по флоату — канон CS2
export const WEARS = [
  { max: 0.07, name: 'Прямо с завода', short: 'FN', en: 'Factory New' },
  { max: 0.15, name: 'Немного поношенное', short: 'MW', en: 'Minimal Wear' },
  { max: 0.38, name: 'После полевых испытаний', short: 'FT', en: 'Field-Tested' },
  { max: 0.45, name: 'Поношенное', short: 'WW', en: 'Well-Worn' },
  { max: 1.0, name: 'Закалённое в боях', short: 'BS', en: 'Battle-Scarred' },
];

export const wearIndex = (fl) => (fl < 0 ? -1 : WEARS.findIndex((w) => fl < w.max || w.max === 1));

export const imgUrl = (path, size = 256) =>
  path.startsWith('http') ? path : `${IMG_PREFIX}${path}/${size}fx${size}f`;

// "AK-47 | Redline" → { weapon: "AK-47", skin: "Redline" }
export function splitName(item) {
  const [weapon, skin = ''] = item.n.split(' | ');
  return { weapon, skin: skin + (item.ph ? ` (${item.ph})` : '') };
}
