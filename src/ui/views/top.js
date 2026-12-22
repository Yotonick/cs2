// Лидерборды: #top/<inv|best|knives|battles|elo>. Данные с сервера; тап по игроку — его профиль. #top/<вкладка>/friends — только друзья.

import { TELEGRAM_BOT } from '../../config.js';
import { getItem, imgUrl } from '../../core/catalog.js';
import { isOnline, topList } from '../../state/api.js';
import { eloBadge } from './battles.js';
import { avatar, nameHtml, rankBadge } from '../components/player.js';
import { $, esc, money } from '../dom.js';

const TABS = [
  { id: 'inv', name: 'Инвентарь', col: 'inv_value', fmt: money },
  { id: 'best', name: 'Лучший дроп', col: 'best_price', fmt: money },
  { id: 'knives', name: 'Ножи', col: 'knives', fmt: (n) => `${n} ★` },
  { id: 'battles', name: 'Батлы', col: 'battles_won', fmt: (n) => `${n} побед` },
  { id: 'elo', name: 'Рейтинг', col: 'elo', fmt: (n) => (n ? eloBadge(n) : '<small class="mute">не играл</small>') },
];


export function renderTop(root, [tab = 'inv', who]) {
  const t = TABS.find((x) => x.id === tab) || TABS[0], fr = who === 'friends';
  root.innerHTML = `<div class="sec"><h2>Топ игроков</h2></div>
  <div class="tabs seg4" id="twho"><button data-w="" class="${fr ? '' : 'on'}">Все игроки</button><button data-w="/friends" class="${fr ? 'on' : ''}">Друзья</button></div>
  <div class="tabs gtabs" id="ttabs">${TABS.map((x) => `<button data-t="${x.id}" class="${x.id === t.id ? 'on' : ''}">${x.name}</button>`).join('')}</div>
  <div id="tv"><div class="empty">Загружаем…</div></div>`;
  $('#ttabs', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (b) location.hash = 'top/' + b.dataset.t + (fr ? '/friends' : '');
  });
  $('#twho', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-w]');
    if (b) location.hash = 'top/' + t.id + b.dataset.w;
  });
  const el = $('#tv', root);
  if (!isOnline()) {
    el.innerHTML = `<div class="panel offline"><b>Топ общий для всех игроков, поэтому он работает только в Telegram</b>
      <p class="mute">Открой игру через бота, и ты появишься в списке.</p>
      <a class="btn" href="https://t.me/${esc(TELEGRAM_BOT)}?startapp" target="_blank" rel="noopener">Открыть в Telegram</a></div>`;
    return;
  }
  let alive = true;
  topList(t.id, fr).then(({ rows, me }) => {
    if (!alive) return;
    el.innerHTML = rows.length ? `<div class="tlist">${rows.map((r, i) => `<a class="trow ${i < 3 ? 'p' + (i + 1) : ''}" href="#player/${r.id}">
      <span class="tpl">${i + 1}</span>${avatar(r)}
      <span class="tnm">${nameHtml(r)}${rankBadge(r.rank)}</span>
      ${t.id === 'best' && r.best_item && getItem(r.best_item.id) ? `<img class="tbest" src="${esc(imgUrl(getItem(r.best_item.id).img, 128))}" alt="">` : ''}
      <span class="tv">${t.fmt(r[t.col])}</span>
    </a>`).join('')}</div>` : '<div class="empty">Тут пока пусто. Будь первым!</div>';
    if (fr && rows.length < 2) el.insertAdjacentHTML('beforeend', '<div class="empty">Добавь друзей, и они появятся здесь.<br><a class="btn" href="#friends" style="margin-top:14px">Найти друзей</a></div>');
    el.insertAdjacentHTML('beforeend', `<div class="tme">${me && (fr || me.v > 0) ? `Твоё место: <b>${me.place}</b> · ${t.fmt(me.v)}` : 'Тебя пока нет в этом топе'}</div>`);
  }).catch((err) => { if (alive) el.innerHTML = `<div class="empty">${esc(err.message)}</div>`; });

  return () => { alive = false; };
}
