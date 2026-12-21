// Калькулятор: сколько в среднем открывать кейс, чтобы выбить конкретный предмет, и не дешевле ли купить его на рынке.

import { RARITIES, getItem, imgUrl, splitName } from '../../core/catalog.js';
import { caseCost, wearPrice } from '../../state/api.js';
import { itemPrice } from '../../core/pricing.js';
import { esc, money, openModal } from '../dom.js';

const num = (n) => Math.round(n).toLocaleString('ru-RU');
const times = (n) => { const x = Math.round(n), a = x % 10, b = x % 100; return `${num(x)} ${a === 1 && b !== 11 ? 'раз' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'раза' : 'раз'}`; };
// Сколько открытий нужно, чтобы предмет выпал с вероятностью q
export const opensFor = (p, q) => (p >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - q) / Math.log(1 - p))));

export function showCalc(c, id, p) {
  const it = getItem(id), { weapon, skin } = splitName(it), cost = caseCost(c);
  // Цена обычного экземпляра: средний доступный износ
  const w = it.fmin < 0 ? null : [2, 1, 3, 0, 4].map((x) => wearPrice(id, x)).find((x) => x !== null);
  const price = w ?? itemPrice({ id, fl: -1 });
  const avg = 1 / p, n50 = opensFor(p, 0.5), n90 = opensFor(p, 0.9);
  const pct = p * 100 >= 1 ? (p * 100).toFixed(2) : (p * 100).toPrecision(2);
  openModal(`<div class="calc" style="--rc:${RARITIES[it.r].color}">
    <img src="${esc(imgUrl(it.img, 256))}" alt="">
    <h3>${esc(weapon)}<br><span>${esc(skin || '★ Ванильный')}</span></h3>
    <div class="cbig"><small>В среднем открыть</small><b>${times(avg)}</b><small>это ${money(avg * cost)}</small></div>
    <table class="etab"><tr><td>Шанс за одно открытие</td><td>${pct}%</td></tr>
      <tr><td>Выпадет у половины игроков за</td><td>${times(n50)} · ${money(n50 * cost)}</td></tr>
      <tr><td>У девяти из десяти за</td><td>${times(n90)} · ${money(n90 * cost)}</td></tr>
      ${it.k === 3 ? '' : `<tr><td>Купить такой на рынке</td><td>около ${money(price)}</td></tr>`}</table>
    ${it.k === 3 ? '' : `<a class="btn wide" href="#market/skins">Открыть рынок</a>`}</div>`,
  (box, close) => box.addEventListener('click', (e) => { if (e.target.closest('a')) close(); }));
}
