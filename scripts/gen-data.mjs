// Генератор игровых данных из открытой базы ByMykel/CSGO-API.
// Запуск: npm run data
// Пишет src/data/cases.json и src/data/items.json.
//
// Формат предмета (items.json, ключ — id предмета из API):
//   { n: имя, ph: фаза (Doppler и т.п.) или "", r: редкость 0..4, img: путь картинки без префикса,
//     fmin, fmax: диапазон флоата (-1, если у предмета нет износа — ванильные ножи),
//     st: может ли быть StatTrak (1/0), k: тип (0 оружие, 1 нож, 2 перчатки, 3 наклейка, 4 брелок),
//     sv: 1 — сувенирный скин, lo: 1 ширпотреб / 2 промышленное (r у них 0), tour: 1 — золотая наклейка мейджора }
// Сувенирные наборы (cases.json → souvenirs) — последние мейджоры MAJORS; брелоки (charms) — по коллекциям.
// Капсулы с наклейками (cases.json → capsules): обычные капсулы, без турнирных и коллекций операций.
// Редкость: 0 Mil-Spec, 1 Restricted, 2 Classified, 3 Covert, 4 Rare Special (нож/перчатки)

import { writeFileSync, mkdirSync } from 'node:fs';
import { addLegends } from './legends.mjs';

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

const [crates, skins, stickers, keychains] = await Promise.all(['crates.json', 'skins.json', 'stickers.json', 'keychains.json'].map(get));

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

// Наклейки: редкости High Grade → Remarkable → Exotic → Extraordinary = 0..3, как у оружия
const STICKER_RARITY = { rarity_rare: 0, rarity_mythical: 1, rarity_legendary: 2, rarity_ancient: 3 };
const SKIP_CAPSULE = /Collection|Legends|Challengers|Contenders|RMR|Team Sticker|Autograph|\b20\d\d\b(?! Community)/;
const capsules = [];
const capList = crates
  .filter((c) => c.type === 'Sticker Capsule' && !SKIP_CAPSULE.test(c.name) && c.contains.length <= 80)
  .sort((a, b) => (b.first_sale_date || '').localeCompare(a.first_sale_date || ''))
  .filter((c) => new Set(c.contains.map((i) => i.rarity.id)).size >= 3)
  .slice(0, 12);
for (const c of capList) {
  const pool = [[], [], [], [], []];
  for (const i of c.contains) {
    const r = STICKER_RARITY[i.rarity.id];
    if (r === undefined) continue;
    pool[r].push(i.id);
    items[i.id] = { n: i.name.replace(/^Sticker \| /, ''), ph: '', r, img: img(i.image), fmin: -1, fmax: -1, st: 0, k: 3 };
  }
  capsules.push({ id: c.id, n: c.name, img: img(c.image), date: c.first_sale_date, pool, capsule: true });
}

// Сувенирные наборы: скины карт с золотыми наклейками турнира и двух команд
const MAJORS = ['Budapest 2025', 'Austin 2025', 'Shanghai 2024', 'Copenhagen 2024'];
const TIER = { rarity_common_weapon: 0, rarity_uncommon_weapon: 1, rarity_rare_weapon: 2, rarity_mythical_weapon: 3, rarity_legendary_weapon: 4, rarity_ancient_weapon: 5 };
const souvenirs = [], majors = {};
for (const m of MAJORS) {
  const gold = stickers.filter((x) => x.name.endsWith(`(Gold) | ${m}`) && x.type !== 'Autograph');
  for (const x of gold) items[x.id] = { n: `${x.name.split(' | ')[1].replace(' (Gold)', '')} | ${m}`, ph: '', r: 3, img: img(x.image), fmin: -1, fmax: -1, st: 0, k: 3, tour: 1 };
  majors[m] = { event: gold.filter((x) => x.type === 'Event').map((x) => x.id), teams: gold.filter((x) => x.type === 'Team').map((x) => x.id) };
  for (const c of crates.filter((x) => x.type === 'Souvenir' && x.name.startsWith(m + ' '))) {
    const tiers = [[], [], [], [], [], []];
    for (const i of c.contains) {
      const t = TIER[i.rarity.id], s = findSkin(i);
      if (t === undefined) continue;
      tiers[t].push(i.id);
      items[i.id] = { n: i.name, ph: '', r: Math.max(0, t - 2), img: img(i.image), fmin: s ? s.min_float : 0, fmax: s ? s.max_float : 1, st: 0, k: 0, sv: 1, ...(t < 2 ? { lo: t + 1 } : {}) };
    }
    souvenirs.push({ id: c.id, major: m, map: c.name.slice(m.length + 1).replace(' Souvenir Package', ''), img: img(c.image), tiers });
  }
}

// Брелоки: наборы по коллекциям, редкости как у наклеек
const charmSets = new Map();
for (const x of keychains) {
  const r = STICKER_RARITY[x.rarity?.id], col = x.collections?.[0];
  if (r === undefined || !col) continue;
  items[x.id] = { n: x.name.replace('Charm |', 'Брелок |'), ph: '', r, img: img(x.image), fmin: -1, fmax: -1, st: 0, k: 4 };
  if (!charmSets.has(col.id)) charmSets.set(col.id, { id: 'charm-' + col.id.replace('collection-set-kc-', ''), n: col.name.replace(' Charm Collection', ''), pool: [[], [], [], [], []] });
  charmSets.get(col.id).pool[r].push(x.id);
}
const charms = [...charmSets.values()];

addLegends(items, skins); // дорогие скины не из кейсов

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/cases.json', JSON.stringify({ imgPrefix: IMG_PREFIX, cases, capsules, souvenirs, majors, charms }));
writeFileSync('src/data/items.json', JSON.stringify(items));
console.log(`Кейсов: ${cases.length}, капсул: ${capsules.length}, сувенирных: ${souvenirs.length}, наборов брелоков: ${charms.length}, предметов: ${Object.keys(items).length}`);
