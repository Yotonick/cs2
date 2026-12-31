// Каталог: кейсы и предметы из src/data + справочники редкостей и износа.

import casesData from '../data/cases.json' with { type: 'json' };
import items from '../data/items.json' with { type: 'json' };

export const IMG_PREFIX = casesData.imgPrefix;
export const CASES = casesData.cases;
export const CAPSULES = casesData.capsules || []; // капсулы с наклейками: открываются без ключа
export const ITEMS = items;
// Сырые данные наборов — собирает core/packs.js. Пустые, пока сервер читает старые данные
export const RAW_SOUVENIRS = casesData.souvenirs || [];
export const RAW_CHARMS = casesData.charms || [];
export const MAJORS = casesData.majors || {};

const caseById = new Map([...CASES, ...CAPSULES].map((c) => [c.id, c]));
export const getCase = (id) => caseById.get(id);
export const getItem = (id) => ITEMS[id];

// В каком кейсе впервые встречается предмет (для обычных скинов он один)
export const itemCase = {};
for (const c of CASES) for (const tier of c.pool) for (const id of tier) itemCase[id] ??= c.id;
// Капсула, из которой наклейка (отдельно, чтобы наклейки не попадали в рынок кейсов и коллекции)
export const itemCapsule = {};
for (const c of CAPSULES) for (const tier of c.pool) for (const id of tier) itemCapsule[id] ??= c.id;

// У наклеек свои названия редкостей (цвета те же)
export const STICKER_RARITIES = ['Высшего класса', 'Примечательная', 'Экзотичная', 'Необычайная'];
// Две младшие редкости бывают только у сувениров; в расчётах они идут как r = 0
const LOW = [null, { name: 'Ширпотреб', color: '#b0c3d9' }, { name: 'Промышленное', color: '#5e98d9' }];
const CONTRABAND = { name: 'Контрабанда', color: '#e4ae39' }; // Howl
export const rarityName = (it) => (it.cb ? CONTRABAND.name : it.lo ? LOW[it.lo].name : it.k >= 3 ? STICKER_RARITIES[it.r] : RARITIES[it.r].name);
export const rarityColor = (it) => (it.cb ? CONTRABAND.color : it.tour ? '#ffd700' : it.lo ? LOW[it.lo].color : RARITIES[it.r].color);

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

// Пересечение диапазона износа w с диапазоном флоата скина: [a, b] или null, если такого износа у скина нет
export function wearRange(it, w) {
  if (it.fmin < 0) return null;
  const a = Math.max(w ? WEARS[w - 1].max : 0, it.fmin), b = Math.min(WEARS[w].max, it.fmax);
  return b > a ? [a, b] : null;
}

export const wearIndex = (fl) => (fl < 0 ? -1 : WEARS.findIndex((w) => fl < w.max || w.max === 1));

export const imgUrl = (path, size = 256) =>
  path.startsWith('http') ? path : `${IMG_PREFIX}${path}/${size}fx${size}f`;

// "AK-47 | Redline" → { weapon: "AK-47", skin: "Redline" }
export function splitName(item) {
  const [weapon, skin = ''] = item.n.split(' | ');
  return { weapon, skin: skin + (item.ph ? ` (${item.ph})` : '') };
}

// --- Лоадаут: слоты и стороны (канон CS2) ---
export const LOADOUT_GROUPS = [
  { name: 'Нож и перчатки', slots: ['knife', 'gloves'] },
  { name: 'Пистолеты', slots: ['Glock-18', 'USP-S', 'P2000', 'Dual Berettas', 'P250', 'Five-SeveN', 'Tec-9', 'CZ75-Auto', 'Desert Eagle', 'R8 Revolver'] },
  { name: 'Пистолеты-пулемёты', slots: ['MAC-10', 'MP9', 'MP7', 'MP5-SD', 'UMP-45', 'P90', 'PP-Bizon'] },
  { name: 'Винтовки', slots: ['Galil AR', 'FAMAS', 'AK-47', 'M4A4', 'M4A1-S', 'SG 553', 'AUG', 'SSG 08', 'AWP', 'G3SG1', 'SCAR-20'] },
  { name: 'Тяжёлое', slots: ['Nova', 'XM1014', 'MAG-7', 'Sawed-Off', 'M249', 'Negev'] },
  { name: 'Снаряжение', slots: ['Zeus x27'] },
];
const T_ONLY = new Set(['Glock-18', 'Tec-9', 'MAC-10', 'Galil AR', 'AK-47', 'SG 553', 'G3SG1', 'Sawed-Off']);
const CT_ONLY = new Set(['USP-S', 'P2000', 'Five-SeveN', 'MP9', 'FAMAS', 'M4A4', 'M4A1-S', 'AUG', 'SCAR-20', 'MAG-7']);

export const SLOT_NAMES = { knife: 'Нож', gloves: 'Перчатки' };

// Слот предмета в лоадауте: 'knife', 'gloves' или название оружия
export function slotOf(id) {
  const it = getItem(id);
  if (it.k === 1) return 'knife';
  if (it.k === 2) return 'gloves';
  return it.n.split(' | ')[0];
}

// На какие стороны можно надеть слот: ['ct', 't'], ['ct'] или ['t']
export const slotSides = (slot) => (T_ONLY.has(slot) ? ['t'] : CT_ONLY.has(slot) ? ['ct'] : ['ct', 't']);

// Коллекция кейса — все обычные скины (редкости 0–3), без ножей и перчаток
export const collectionItems = (c) => c.pool.slice(0, 4).flat();
