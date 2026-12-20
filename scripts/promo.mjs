// Хэш промокода для config.js → PROMO: npm run promo -- КОД
import { createHash } from 'node:crypto';

const code = (process.argv[2] || '').trim().toUpperCase();
if (!code) {
  console.log('Использование: npm run promo -- КОД');
  process.exit(1);
}
console.log(createHash('sha256').update(code).digest('hex'));
