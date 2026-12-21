// Друзья: #friends. Кто в игре, заявки, поиск игроков. Заявка взаимная: дружба — когда добавили друг друга.

import { findPlayers, friendAdd, friendList, friendRemove, isOnline, myBattleId } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { offlinePanel, playerRow, seenText } from '../components/player.js';
import { $, esc, toast } from '../dom.js';
import { shareProfile } from './player.js';

export function renderFriends(root) {
  root.innerHTML = '<div class="row spread" style="margin-bottom:14px"><h2 style="margin:0">Друзья</h2><a class="btn ghost sm" href="#top/inv/friends">Топ друзей</a></div><div id="fv"></div>';
  const el = $('#fv', root);
  if (!isOnline()) { el.innerHTML = offlinePanel('Друзья есть только в Telegram', 'Открой игру через бота, чтобы добавлять друзей и видеть, кто сейчас играет.'); return; }
  el.innerHTML = `<div class="panel">
      <div class="findrow toolbar" style="margin:0"><input id="fq" placeholder="@ник или имя" aria-label="Найти игрока" autocomplete="off"></div>
      <div id="fres"></div>
      <div class="row spread" style="margin-top:12px"><span class="mute" style="font-size:13px;flex:1">Друг ещё не играет? Скинь ему свою ссылку.</span><button class="btn sm" id="fshare">Поделиться</button></div>
    </div><div id="flist"><div class="empty">Загружаем…</div></div>`;

  let alive = true, data = null, timer = 0;
  const btn = (act, id, text, cls = '') => `<button class="btn sm ${cls}" data-act="${act}" data-id="${id}">${text}</button>`;
  const relOf = (id) => (['friends', 'incoming', 'outgoing'].find((k) => data?.[k].some((r) => r.id === id)) || '');
  const block = (title, rows, row) => (rows.length ? `<div class="fblock"><h3>${title} <span class="mute">${rows.length}</span></h3><div class="tlist">${rows.map(row).join('')}</div></div>` : '');

  const draw = () => {
    const on = data.friends.filter((r) => r.online), off = data.friends.filter((r) => !r.online);
    const fr = (r) => playerRow(r, { sub: `<small class="seen ${r.online ? 'on' : ''}">${seenText(r)}</small>`, tail: `<button class="btn sm" data-call="${r.id}">Вызвать</button>` });
    $('#flist', el).innerHTML = block('Хотят в друзья', data.incoming, (r) => playerRow(r, { tail: btn('add', r.id, 'Принять') + btn('remove', r.id, '×', 'ghost') }))
      + block('Сейчас в игре', on, fr) + block('Не в игре', off, fr)
      + block('Ждут ответа', data.outgoing, (r) => playerRow(r, { tail: btn('remove', r.id, 'Отменить', 'ghost') }))
      || '<div class="empty">Друзей пока нет. Найди их по нику или отправь ссылку.</div>';
  };
  const load = async () => {
    try { data = await friendList(); if (alive) draw(); } catch (err) { if (alive && !data) $('#flist', el).innerHTML = `<div class="empty">${esc(err.message)}</div>`; }
  };
  const search = async () => {
    const q = $('#fq', el).value.trim(), out = $('#fres', el);
    if (q.replace(/^@/, '').length < 2) { out.innerHTML = ''; return; }
    try {
      const rows = await findPlayers(q);
      if (!alive || q !== $('#fq', el).value.trim()) return;
      out.innerHTML = rows.length ? `<div class="tlist" style="margin-top:10px">${rows.map((r) => {
        const rel = relOf(r.id);
        return playerRow(r, { tail: rel === 'friends' ? '<span class="mute ok">Друг</span>' : rel === 'outgoing' ? '<span class="mute">Ждёт</span>' : btn('add', r.id, rel ? 'Принять' : 'Добавить') });
      }).join('')}</div>` : '<div class="empty">Никого не нашли</div>';
    } catch (err) { if (alive) out.innerHTML = `<div class="empty">${esc(err.message)}</div>`; }
  };
  $('#fq', el).addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 300); });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('#fshare')) return shareProfile(myBattleId(), getState().cosmo.nick);
    const c = e.target.closest('[data-call]');
    if (c) { e.preventDefault(); location.hash = 'battles/new/' + c.dataset.call; return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.preventDefault(); // кнопка лежит внутри строки-ссылки
    b.disabled = true;
    try {
      const rel = await (b.dataset.act === 'add' ? friendAdd : friendRemove)(b.dataset.id);
      sfx.toggle();
      if (rel) toast(rel === 'friend' ? 'Теперь вы друзья' : 'Заявка отправлена', rel === 'friend' ? 'gold' : '');
    } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    await load();
    if (alive) search();
  });
  load();
  const poll = setInterval(() => { if (!document.hidden) load(); }, 20000);
  return () => { alive = false; clearInterval(poll); clearTimeout(timer); };
}
