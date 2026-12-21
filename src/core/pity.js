// Гарант от долгой полосы неудач. Два счётчика в сохранении (state.pity), оба в долларах, потраченных с последней удачи:
//  red — кейсы CS2: не позже PITY.red.opens открытий без «Тайного» и ножа красное выпадает точно;
//  own — свои кейсы: после PITY.own.opens открытий подряд дешевле кейса выпадает предмет не дешевле кейса.
// Считаем деньги, а не штуки: иначе можно 99 раз открыть самый дешёвый кейс и взять гарант на самом дорогом.
// Бесплатные открытия, капсулы, лимитка, сувениры, брелоки и батлы счётчик не двигают.

import { PITY } from '../config.js';
import { getItem } from './catalog.js';

export const pityKind = (c) => (c.capsule || c.limited || c.pack ? null : c.custom ? 'own' : 'red');

// Сколько открытий этого кейса осталось до гаранта: 1 — следующее точно удачное
export function pityLeft(sum, kind, cost) {
  const n = PITY[kind].opens;
  return Math.max(1, Math.min(n, n - Math.floor((sum || 0) / cost + 1e-6)));
}

// Удачный ли дроп: для кейсов CS2 — «Тайное» или ★, для своих — не дешевле кейса
export const isLuckyDrop = (kind, inst, price, cost) => (kind === 'red' ? getItem(inst.id).r >= 3 : price >= cost);

// Счётчик после открытия. Удача на дешёвом кейсе не сжигает накопленное на дорогих: вычитаем цену гаранта этого кейса
export const pityNext = (sum, kind, cost, lucky) => {
  const x = lucky ? Math.max(0, (sum || 0) - PITY[kind].opens * cost) : (sum || 0) + cost;
  return Math.round(x * 100) / 100;
};
