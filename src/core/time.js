// Игровой день и неделя. Считаем по одному часовому поясу (config.js → DAY), а не по часам телефона:
// иначе сервер (UTC) и игрок ночью живут в разных днях, и задания расходятся.

import { DAY } from '../config.js';

const shifted = (d) => new Date(+d + DAY.utcOffsetMs); // дальше читаем только UTC-поля

// Игровой день, YYYY-MM-DD
export const dayKey = (d = new Date()) => shifted(d).toISOString().slice(0, 10);

// Неделя по ISO (понедельник — начало), строкой YYYY-Www
export function weekKey(d = new Date()) {
  const s = shifted(d);
  const t = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}

// Сколько мс до следующего игрового дня
export const msToNextDay = (now = Date.now()) => 86400000 - ((now + DAY.utcOffsetMs) % 86400000);
