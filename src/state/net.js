// Запросы к серверу игры (Cloudflare Worker cs2-sim, см. docs/SERVER.md).
// Сервер узнаёт игрока по подписанным данным Telegram, поэтому вне Telegram онлайн-разделы недоступны.
// Для локальной разработки адрес сервера можно подменить: VITE_SERVER_URL=http://localhost:8787 npm run dev

import { SERVER_URL } from '../config.js';
import { initData } from '../platform/telegram.js';

const BASE = import.meta.env?.VITE_SERVER_URL || SERVER_URL;

export const online = !!initData;

export async function req(path, { method = 'GET', body } = {}) {
  if (!online) throw new Error('Это работает только в Telegram: открой игру через бота');
  let r;
  try {
    r = await fetch(BASE + path, {
      method,
      headers: { Authorization: 'tma ' + initData, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Нет связи с сервером, попробуй ещё раз');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Ошибка сервера');
  return data;
}
