// Окно «Кого позвать»: друзья списком (сначала кто в игре) и кнопка у каждого. Используют батлы.
// onPick(друг) → true, если получилось: кнопка станет «Позвал», окно остаётся открытым (можно позвать ещё).
// share — необязательная кнопка «Ссылка в Telegram» для тех, кого ещё нет в друзьях.

import { friendList } from '../../state/api.js';
import { sfx } from '../../audio/sfx.js';
import { playerRow, seenText } from './player.js';
import { $, esc, openModal } from '../dom.js';

export function pickFriend({ title = 'Кого позвать', action = 'Позвать', skip = [], onPick, share }) {
  let rows = [], alive = true;
  return openModal(`<h3>${esc(title)}</h3><div id="fpk"><div class="empty">Загружаем…</div></div>
    ${share ? '<button class="btn ghost wide" id="fpshare" style="margin-top:12px">Отправить ссылку в Telegram</button>' : ''}`, (box, close) => {
    friendList().then((r) => {
      if (!alive) return;
      rows = r.friends.filter((f) => !skip.includes(f.id)).sort((a, b) => b.online - a.online);
      $('#fpk', box).innerHTML = rows.length
        ? `<div class="tlist">${rows.map((f) => playerRow(f, { sub: `<small class="seen ${f.online ? 'on' : ''}">${seenText(f)}</small>`, tail: `<button class="btn sm" data-pick="${f.id}">${esc(action)}</button>` })).join('')}</div>`
        : `<div class="empty">${r.friends.length ? 'Все друзья уже в комнате.' : 'Друзей пока нет.<br><button class="btn" id="fpfind" style="margin-top:14px">Найти друзей</button>'}</div>`;
    }).catch((err) => { if (alive) $('#fpk', box).innerHTML = `<div class="empty">${esc(err.message)}</div>`; });
    box.addEventListener('click', async (e) => {
      if (e.target.closest('.trow')) e.preventDefault(); // строка — ссылка на профиль, а здесь только кнопка
      if (e.target.closest('#fpfind')) { close(); location.hash = 'friends'; return; }
      if (e.target.closest('#fpshare')) { share(); return; }
      const b = e.target.closest('[data-pick]');
      if (!b || b.disabled) return;
      b.disabled = true;
      if (await onPick(rows.find((f) => String(f.id) === b.dataset.pick))) { sfx.coin(); b.textContent = 'Позвал'; b.classList.add('ghost'); } else b.disabled = false;
    });
  }, { onClose: () => { alive = false; } });
}
