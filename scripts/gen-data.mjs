// Генератор игровых данных из открытой базы ByMykel/CSGO-API.
// Запуск: npm run data
// Пишет src/data/cases.json и src/data/items.json.
//
// Формат предмета (items.json, ключ — id предмета из API):
//   { n: имя, ph: фаза (Doppler и т.п.) или "", r: редкость 0..4, img: путь картинки без префикса,
//     fmin, fmax: диапазон флоата (-1, если у предмета нет износа — ванильные ножи),
//     st: может ли быть StatTrak (1/0), k: тип (0 оружие, 1 нож, 2 перчатки) }
// Редкость: 0 Mil-Spec, 1 Restricted, 2 Classified, 3 Covert, 4 Rare Special (нож/перчатки)

import { writeFileSync, mkdirSync } from 'node:fs';

const API = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/';
const IMG_PREFIX = 'https://community.akamai.steamstatic.com/economy/image/';
const RARITY = {
  rarity_rare_weapon: 0,
  rarity_mythical_weapon: 1,
  rarity_legendary_weapon: 2,
  rarity_ancient_weapon: 3,
};

const get = async (f) => {
  const res = await fetch(API + f);
  if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
  return res.json();
};

const img = (u) => (u && u.startsWith(IMG_PREFIX) ? u.slice(IMG_PREFIX.length) : u || '');

const [crates, skins] = await Promise.all([get('crates.json'), get('skins.json')]);

const skinByKey = new Map();
for (const s of skins) skinByKey.set(`${s.name}|${s.phase || ''}`, s);
const findSkin = (i) => skinByKey.get(`${i.name}|${i.phase || ''}`) || skinByKey.get(`${i.name}|`);

const items = {};
const cases = [];

const caseList = crates
  .filter((c) => c.type === 'Case')
  .sort((a, b) => (b.first_sale_date || '').localeCompare(a.first_sale_date || ''));

for (const c of caseList) {
  const pool = [[], [], [], [], []];
  for (const i of c.contains) {
    const r = RARITY[i.rarity.id];
    if (r === undefined) continue;
    const s = findSkin(i);
    pool[r].push(i.id);
    items[i.id] = {
      n: i.name, ph: '', r, img: img(i.image),
      fmin: s ? s.min_float : 0, fmax: s ? s.max_float : 1,
      st: !s || s.stattrak ? 1 : 0, k: 0,
    };
  }
  for (const i of c.contains_rare) {
    const s = findSkin(i);
    const glove = i.rarity.id === 'rarity_ancient' || /Gloves|Wraps/.test(i.name);
    const vanilla = i.paint_index == null;
    pool[4].push(i.id);
    items[i.id] = {
      n: i.name, ph: i.phase || '', r: 4, img: img(i.image),
      fmin: vanilla ? -1 : s ? s.min_float : 0,
      fmax: vanilla ? -1 : s ? s.max_float : 1,
      st: glove ? 0 : 1, k: glove ? 2 : 1,
    };
  }
  cases.push({ id: c.id, n: c.name, img: img(c.image), date: c.first_sale_date, pool });
}

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/cases.json', JSON.stringify({ imgPrefix: IMG_PREFIX, cases }));
writeFileSync('src/data/items.json', JSON.stringify(items));
console.log(`Кейсов: ${cases.length}, предметов: ${Object.keys(items).length}`);
