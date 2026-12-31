// Легенды CS2: дорогие скины из старых коллекций, которых нет ни в одном кейсе игры. Список и цены — config.js → LEGENDS.
// Дописывает их в src/data/items.json с флагом leg: 1 (cb: 1 — «Контрабанда»), остальные данные не трогает.
// Запуск: npm run legends. Полный npm run data зовёт addLegends сам.

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LEGENDS } from '../src/config.js';

const IMG_PREFIX = 'https://community.akamai.steamstatic.com/economy/image/';
const RARITY = { rarity_rare_weapon: 0, rarity_mythical_weapon: 1, rarity_legendary_weapon: 2, rarity_ancient_weapon: 3, rarity_contraband_weapon: 3 };

export function addLegends(items, skins) {
  for (const id of Object.keys(items)) if (items[id].leg) delete items[id];
  for (const key of Object.keys(LEGENDS)) {
    const sv = key.startsWith('SV '), full = sv ? key.slice(3) : key;
    const s = skins.find((x) => x.name + (x.phase ? ` (${x.phase})` : '') === full);
    if (!s) throw new Error(`Нет в базе: ${key}`);
    if (!(s.rarity.id in RARITY)) throw new Error(`${key}: редкость ${s.rarity.id}`);
    const id = s.id + (sv ? '-sv' : '');
    if (items[id]) throw new Error(`${key} уже есть в игре`);
    items[id] = {
      n: s.name, ph: s.phase || '', r: RARITY[s.rarity.id], img: s.image.replace(IMG_PREFIX, ''),
      fmin: s.min_float, fmax: s.max_float, st: 0, k: 0, leg: 1,
      ...(sv ? { sv: 1 } : {}), ...(s.rarity.id === 'rarity_contraband_weapon' ? { cb: 1 } : {}),
    };
  }
  return items;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const F = 'src/data/items.json';
  const res = await fetch('https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins.json');
  if (!res.ok) throw new Error(`skins.json: HTTP ${res.status}`);
  writeFileSync(F, JSON.stringify(addLegends(JSON.parse(readFileSync(F, 'utf8')), await res.json())));
  console.log(`Легенд: ${Object.keys(LEGENDS).length}`);
}
