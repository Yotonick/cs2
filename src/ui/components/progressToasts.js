// Уведомления прогрессии (новый ранг, ачивка). Пока крутится лента, апгрейд или игра, держим их,
// чтобы ачивка «Выбей нож» не выдала дроп раньше рулетки.

import { takeProgressEvents } from '../../state/api.js';
import { subscribe } from '../../state/store.js';
import { RANKS } from '../../config.js';
import { sfx } from '../../audio/sfx.js';
import { money, toast } from '../dom.js';

let held = false, queue = [], timer = 0;

export function holdProgress() { held = true; }
export function releaseProgress() { held = false; pump(); }

function text(e) {
  if (e.type === 'achs') return `Новые ачивки: ${e.n} · +${money(e.money)}`;
  if (e.type === 'cosmo') return `${e.kind === 'frame' ? 'Выпала рамка' : e.kind === 'color' ? 'Выпал цвет ника' : e.kind === 'bg' ? 'Выпала шапка профиля' : e.kind === 'page' ? 'Выпал фон профиля' : e.kind === 'line' ? 'Выпала линия ленты' : e.kind === 'pointer' ? 'Выпал указатель' : e.kind === 'tape' ? 'Выпала подложка ленты' : 'Выпал значок'} «${e.name}»! Надень в Профиль → Стиль`;
  if (e.type === 'rank') return `Новый ранг: ${RANKS.names[e.rank]}${e.money ? ` · +${money(e.money)}` : ''}${e.box ? `${e.money ? ' и' : ' ·'} кейс «${e.box}»` : ''}`;
  if (e.type === 'guide') return `${e.name}: готово · +${money(e.money)}`;
  if (e.type === 'guideEnd') return `Обучение пройдено! Держи кейс «${e.box}»`;
  return `Ачивка «${e.name}» · +${money(e.money)}`;
}

function pump() {
  queue.push(...takeProgressEvents());
  if (held || timer || !queue.length) return;
  // Много ачивок разом (например, после обновления) — одним уведомлением
  const achs = queue.filter((x) => x.type === 'ach');
  if (achs.length > 2) queue = [...queue.filter((x) => x.type !== 'ach'), { type: 'achs', n: achs.length, money: achs.reduce((a, x) => a + x.money, 0) }];
  const e = queue.shift();
  sfx.coins?.();
  toast(text(e), 'gold');
  timer = setTimeout(() => { timer = 0; pump(); }, 2800);
}

export function startProgressToasts() {
  subscribe(() => pump());
  pump();
}
