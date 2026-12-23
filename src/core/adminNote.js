// Что игрок увидит о выдаче из админки: общий текст для карточки в игре, сообщения бота и предпросмотра в самой админке.
// → { icon, kind: gift | info, title, sub, item | case (что нарисовать на карточке) }

import { COSMO } from '../config.js';
import { getItem } from './catalog.js';

const KIND_ACC = { frame: 'рамку', color: 'цвет ника', badge: 'значок', bg: 'шапку профиля', page: 'фон профиля' };
const KIND_NAME = { frame: 'рамка', color: 'цвет ника', badge: 'значок', bg: 'шапка профиля', page: 'фон профиля' };
const cosmoName = (kind, id) => (COSMO[{ frame: 'frames', color: 'colors', badge: 'badges', bg: 'bgs', page: 'pages' }[kind]] || []).find((x) => x.id === id)?.n || id;

export const itemName = (inst) => { const it = getItem(inst.id); return `${it.sv ? 'Сувенирный ' : inst.st ? 'StatTrak™ ' : ''}${it.n}${it.ph ? ` (${it.ph})` : ''}`; };

// b — тело запроса выдачи; к нему добавлены inst (что выдали или забрали) и caseName
export function adminNote(b) {
  const m = Math.abs(+b.amount || 0).toFixed(2);
  const gift = (icon, title, sub, more) => ({ icon, kind: 'gift', title, sub, ...more }), info = (icon, title) => ({ icon, kind: 'info', title });
  switch (b.act) {
    case 'money': return +b.amount >= 0 ? gift('💰', `+$${m} на баланс`, 'Уже на счету. На какой кейс спустишь?') : info('💸', `С баланса списано $${m}`);
    case 'grant': return gift('✨', `Открыли ${KIND_ACC[b.kind] || 'награду'} «${cosmoName(b.kind, b.id)}»`, 'Примерь в Профиле, на вкладке «Стиль».');
    case 'revoke': return info('📦', `Больше нет: ${KIND_NAME[b.kind] || 'награда'} «${cosmoName(b.kind, b.id)}»`);
    case 'tag': return gift('🏷', `Твой новый тег: ${String(b.text || '').trim().toUpperCase().slice(0, 8)}`, 'Теперь его видят все рядом с твоим ником.');
    case 'untag': return info('🏷', `Тег ${String(b.text || '').toUpperCase()} снят`);
    case 'item': return gift('🔫', itemName(b.inst), 'Уже лежит в твоём инвентаре.', { item: b.inst });
    case 'take': return info('📦', `Больше нет в инвентаре: ${itemName(b.inst)}`);
    case 'case': return gift('📦', `Кейс «${b.caseName}»${b.n > 1 ? ` ×${Math.floor(b.n)}` : ''}`, 'Открывай бесплатно, он ждёт на своей странице.', { case: String(b.case) });
    default: return info('✏️', b.nick ? `Твой ник теперь «${String(b.nick).trim()}»` : 'Твой ник снова как в Telegram');
  }
}
