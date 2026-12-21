// Ивенты «здесь и сейчас»: x2 опыт, скидка на кейсы, повышенные шансы в одном кейсе.
// Часть запускает владелец из админки (сервер хранит их в таблице settings и раздаёт всем), а «счастливый час»
// включается сам раз в день — время и кейс считаются по дате, поэтому одинаковы у всех игроков и на сервере.

import { BOOSTS, CUSTOM, DAY, HAPPY } from '../config.js';
import { hash01 } from './rng.js';
import { dayKey } from './time.js';

// boosts: [{ id, kind: 'xp' | 'sale' | 'luck', x, case, from, until }]; x — во сколько раз опыт или скидка в процентах
let boosts = [];
export function setLive(live) { boosts = Array.isArray(live?.boosts) ? live.boosts : []; }
export const getLive = () => ({ boosts });

// Счастливый час этого дня: { case, from, until }
export function happyHour(now = Date.now()) {
  const day = dayKey(new Date(now));
  const pool = CUSTOM.cases.filter((c) => HAPPY.sections.includes(c.sec));
  const c = pool[Math.floor(hash01(`happy:${day}`) * pool.length)];
  const [a, b] = HAPPY.hours;
  const hour = a + Math.floor(hash01(`happyh:${day}`) * (b - a + 1));
  const from = Date.parse(day + 'T00:00:00Z') - DAY.utcOffsetMs + hour * 3600000;
  return { id: 'happy', kind: 'luck', happy: true, case: 'x-' + c.id, from, until: from + HAPPY.minutes * 60000 };
}

// Всё, что действует сейчас
export function activeBoosts(now = Date.now()) {
  const h = happyHour(now);
  return boosts.filter((b) => b.from <= now && now < b.until).concat(now >= h.from && now < h.until ? [h] : []);
}

export const xpMult = (now) => activeBoosts(now).reduce((m, b) => (b.kind === 'xp' ? Math.max(m, b.x) : m), 1);
export const isLucky = (caseId, now) => activeBoosts(now).some((b) => b.kind === 'luck' && b.case === caseId);
// Скидка на кейс, доля 0..1. На кейс с повышенными шансами не действует: вместе они сделали бы его прибыльным
export const caseSale = (caseId, now) => (isLucky(caseId, now) ? 0 : activeBoosts(now).reduce((m, b) => (b.kind === 'sale' ? Math.max(m, b.x / 100) : m), 0));

// Проверка нового ивента из админки → готовая запись или ошибка
export function makeBoost({ kind, x, case: caseId, minutes }, now = Date.now()) {
  if (!BOOSTS[kind]) throw new Error('Нет такого ивента');
  minutes = Math.floor(+minutes);
  if (!(minutes >= 5 && minutes <= BOOSTS.maxMinutes)) throw new Error(`Длительность от 5 минут до ${BOOSTS.maxMinutes / 1440} дней`);
  const b = { id: now.toString(36), kind, from: now, until: now + minutes * 60000 };
  if (kind === 'luck') {
    if (!CUSTOM.cases.some((c) => 'x-' + c.id === caseId)) throw new Error('Выбери кейс');
    return { ...b, case: caseId };
  }
  if (!BOOSTS[kind].x.includes(+x)) throw new Error('Неверное значение');
  return { ...b, x: +x };
}
