// Админка: журнал — кому, что и когда выдали, и отмена. Используется вкладкой «Журнал» и карточкой игрока.

import { adminAct, adminLog, adminUndoAll } from '../../state/api.js';
import { sfx } from '../../audio/sfx.js';
import { avatar, nameHtml } from '../components/player.js';
import { confirmModal, esc, toast } from '../dom.js';

// Заголовки написаны для игрока («Твой ник…»), владельцу — без обращения
const own = (t) => t.replace(/^Твой новый тег/, 'Тег').replace(/^Твой ник/, 'Ник');
const players = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'игроку' : 'игрокам'}`;
export const failText = (fail) => (fail.length ? `. Не вышло: ${fail.slice(0, 3).map((f) => f.name).join(', ')}${fail.length > 3 ? ` и ещё ${fail.length - 3}` : ''}` : '');

// user — id игрока (только его записи) или 0; onUndo — что обновить после отмены
export function logView(el, { user = 0, onUndo } = {}) {
  let rows = [], more = false, busy = false;
  const when = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const state = (r) => {
    if (r.un >= r.n) return '<span class="mute">Отменено</span>';
    if (!r.can) return '';
    return `<button class="btn ghost sm" data-undo="${esc(r.nid)}">${r.n > 1 ? 'Отменить всем' : 'Отменить'}</button>`;
  };
  const who = (r) => (r.n > 1 ? `<b>${players(r.n)}</b>${r.un ? ` <span class="mute">у ${r.un} отменено</span>` : ''}` : r.user ? `<a class="lgu" href="#admin/${r.user.id}">${avatar(r.user)}${nameHtml(r.user, 'span')}</a>` : '<b>Всем</b>');
  const draw = () => {
    el.innerHTML = rows.length ? `${rows.map((r) => `<div class="lg ${r.un >= r.n ? 'off' : ''}"><i>${esc(r.icon)}</i><div>
        <div class="lgt">${esc(own(r.title))}</div>${user ? '' : `<div class="lgw">${who(r)}</div>`}
        ${r.comment ? `<div class="mute lgc">💬 ${esc(r.comment)}</div>` : ''}<small class="mute">${when(r.t)}${r.quiet && r.can ? ' · молча' : ''}</small></div>${state(r)}</div>`).join('')}
      ${more ? '<button class="btn ghost wide" data-more style="margin-top:10px">Показать ещё</button>' : ''}` : '<span class="mute">Пока пусто. Записи появляются с этого обновления.</span>';
  };
  const load = async (add) => {
    try {
      const r = await adminLog(user, add ? rows.at(-1).t : 0);
      rows = add ? rows.concat(r.rows) : r.rows; more = r.more;
      if (el.isConnected) draw();
    } catch (e) { if (el.isConnected) el.innerHTML = `<span class="mute">${esc(e.message)}</span>`; }
  };
  el.addEventListener('click', async (e) => {
    if (busy) return;
    if (e.target.closest('[data-more]')) { busy = true; await load(true); busy = false; return; }
    const b = e.target.closest('[data-undo]'), r = b && rows.find((x) => x.nid === b.dataset.undo);
    if (!r) return;
    if (!(await confirmModal(r.n > 1 ? `Отменить у всех (${r.n - r.un}): ${r.title}?` : `Отменить: ${r.title}?`, 'Да, отменить'))) return;
    busy = true; b.disabled = true;
    try {
      if (r.n > 1) { const x = await adminUndoAll(r.batch); toast(`Отменили у ${x.n}${failText(x.fail)}`, x.fail.length ? 'bad' : ''); }
      else { await adminAct(r.user.id, { act: 'undo', nid: r.nid }); toast('Отменено'); }
      sfx.toggle(); onUndo?.();
    } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    busy = false;
    if (el.isConnected) load();
  });
  el.innerHTML = '<span class="mute">Загружаем…</span>';
  load();
}
