// Сувенирные наборы с мейджоров и наборы брелоков. Данные — cases.json → souvenirs, majors, charms; числа — config.js → SOUVENIR, CHARMS.
// Снаружи это обычные «свои кейсы» (custom): список предметов с шансами и фиксированная цена под окупаемость rtp.

import { CHARMS, SOUVENIR } from '../config.js';
import { ITEMS, MAJORS, RAW_CHARMS, RAW_SOUVENIRS } from './catalog.js';
import { itemEV } from './pricing.js';
import { hash01 } from './rng.js';

// tiers — предметы по редкостям, odds — их шансы. Пустые редкости пропускаем, остальные шансы растягиваем до 100%
function pack(base, tiers, { odds, rtp }) {
  const sum = odds.reduce((a, o, i) => a + (tiers[i].length ? o : 0), 0);
  const items = tiers.flatMap((t, i) => t.map((id) => ({ id, p: odds[i] / sum / t.length }))).sort((a, b) => itemEV(a.id) - itemEV(b.id));
  const ev = items.reduce((a, x) => a + x.p * itemEV(x.id), 0);
  const pool = [[], [], [], [], []];
  for (const x of items) pool[ITEMS[x.id].r].push(x.id);
  const top = items[items.length - 1].id;
  return { ...base, custom: true, pack: true, price: Math.max(0.05, Math.ceil((ev / rtp) * 100) / 100), rtp, items, pool, feature: top };
}

let souv = null, charm = null;
export const souvenirPacks = () => (souv ||= RAW_SOUVENIRS.map((c) => pack({ id: c.id, n: `${c.major}: ${c.map}`, major: c.major, img: c.img, sec: 'souvenir' }, c.tiers, SOUVENIR)));
export const charmPacks = () => (charm ||= RAW_CHARMS.map((c) => {
  const p = pack({ id: c.id, n: c.n, sec: 'charm' }, c.pool.slice(0, 4), CHARMS);
  return { ...p, img: ITEMS[p.feature].img }; // своей картинки у набора нет — показываем самый редкий брелок
}));
export const packById = (id) => souvenirPacks().find((c) => c.id === id) || charmPacks().find((c) => c.id === id) || null;

// Золотые наклейки на сувенире: событие и две разные команды. seed — чтобы у одного экземпляра всегда были одни и те же;
// caseId — набор, из которого выпал (иначе берём любой мейджор, где есть этот скин)
export function goldStickers(id, seed, caseId) {
  const from = RAW_SOUVENIRS.filter((c) => c.tiers.some((t) => t.includes(id)));
  const c = from.find((x) => x.id === caseId) || from[Math.floor(hash01('maj' + seed) * from.length)];
  if (!c) return [];
  const { event, teams } = MAJORS[c.major];
  const a = Math.floor(hash01('t1' + seed) * teams.length), b = (a + 1 + Math.floor(hash01('t2' + seed) * (teams.length - 1))) % teams.length;
  return [...event.slice(0, 1), teams[a], teams[b]].filter(Boolean).map((x) => ({ id: x }));
}
