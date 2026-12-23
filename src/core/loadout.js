// Лоадаут для стенда в профиле. Чистая функция: её зовут и сервер (чужой профиль), и игра (свой).

import { getItem } from './catalog.js';

// Состояние игрока → { ct: [экземпляры], t: [...] } без личных пометок (за сколько куплено, замок, откуда)
export function loadoutOf(s) {
  const inv = new Map((s.inv || []).map((x) => [x.uid, x]));
  const side = (k) => Object.values(s.loadout?.[k] || {}).map((u) => inv.get(u)).filter((x) => x && getItem(x.id))
    .map(({ b, fav, lock, src, ...x }) => x);
  return { ct: side('ct'), t: side('t') };
}
