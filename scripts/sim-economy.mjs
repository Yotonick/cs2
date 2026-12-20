// Проверка баланса: цена открытия, ожидаемый возврат (EV) и окупаемость по каждому кейсу,
// плюс Монте-Карло для одного кейса. Запуск: npm run sim [число открытий]

import { CASES } from '../src/core/catalog.js';
import { caseEV, itemPrice, openCost } from '../src/core/pricing.js';
import { rollCase } from '../src/core/drop.js';

console.log('Кейс'.padEnd(34), 'Открытие', '   EV', '  RTP');
for (const c of CASES) {
  const cost = openCost(c), ev = caseEV(c);
  console.log(c.n.padEnd(34), ('$' + cost.toFixed(2)).padStart(8), ev.toFixed(2).padStart(6), (ev / cost).toFixed(2).padStart(5));
}

const n = +process.argv[2] || 200000;
const c = CASES[0];
let sum = 0;
for (let i = 0; i < n; i++) sum += itemPrice(rollCase(c));
console.log(`\nМонте-Карло, ${c.n}, ${n} открытий: средний дроп $${(sum / n).toFixed(2)}, RTP ${(sum / n / openCost(c)).toFixed(3)}`);
