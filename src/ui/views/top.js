// Лидерборды: #top/<inv|best|knives|battles|elo>. Данные с сервера; тап по игроку — карточка с витриной.

import { TELEGRAM_BOT } from '../../config.js';
import { getItem, imgUrl } from '../../core/catalog.js';
import { isOnline, myBattleId, playerCard, topList } from '../../state/api.js';
import { itemCard } from '../components/itemCard.js';
import { eloBadge } from './battles.js';
import { avatar, nameHtml, rankBadge } from '../components/player.js';
import { $, esc, money, openModal, toast } from '../dom.js';

const TABS = [
  { id: 'inv', name: 'Инвентарь', col: 'inv_value', fmt: money },
  { id: 'best', name: 'Лучший дроп', col: 'best_price', fmt: money },
  { id: 'knives', name: 'Ножи', col: 'knives', fmt: (n) => `${n} ★` },
  { id: 'battles', name: 'Батлы', col: 'battles_won', fmt: (n) => `${n} побед` },
  { id: 'elo', name: 'Рейтинг', col: 'elo', fmt: eloBadge },
];


export function renderTop(root, [tab = 'inv']) {
  const t = TABS.find((x) => x.id === tab) || TABS[0];
  root.innerHTML = `<div class="sec"><h2>Топ игроков</h2></div>
  <div class="tabs gtabs" id="ttabs">${TABS.map((x) => `<button data-t="${x.id}" class="${x.id === t.id ? 'on' : ''}">${x.name}</button>`).join('')}</div>
  <div id="tv"><div class="empty">Загружаем…</div></div>`;
  $('#ttabs', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (b) location.hash = 'top/' + b.dataset.t;
  });
  const el = $('#tv', root);
  if (!isOnline()) {
    el.innerHTML = `<div class="panel offline"><b>Топ общий для всех игроков, поэтому он работает только в Telegram</b>
      <p class="mute">Открой игру через бота, и ты появишься в списке.</p>
      <a class="btn" href="https://t.me/${esc(TELEGRAM_BOT)}?startapp" target="_blank" rel="noopener">Открыть в Telegram</a></div>`;
    return;
  }
  let alive = true;
  topList(t.id).then(({ rows, me }) => {
    if (!alive) return;
    el.innerHTML = rows.length ? `<div class="tlist">${rows.map((r, i) => `<button class="trow ${i < 3 ? 'p' + (i + 1) : ''}" data-u="${r.id}">
      <span class="tpl">${i + 1}</span>${avatar(r)}
      <span class="tnm">${nameHtml(r)}${rankBadge(r.rank)}</span>
      ${t.id === 'best' && r.best_item && getItem(r.best_item.id) ? `<img class="tbest" src="${esc(imgUrl(getItem(r.best_item.id).img, 128))}" alt="">` : ''}
      <span class="tv">${t.fmt(r[t.col])}</span>
    </button>`).join('')}</div>` : '<div class="empty">Тут пока пусто. Будь первым!</div>';
    el.insertAdjacentHTML('beforeend', `<div class="tme">${me && me.v > 0 ? `Твоё место: <b>${me.place}</b> · ${t.fmt(me.v)}` : 'Тебя пока нет в этом топе'}</div>`);
  }).catch((err) => { if (alive) el.innerHTML = `<div class="empty">${esc(err.message)}</div>`; });

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-u]');
    if (!b) return;
    try {
      const p = await playerCard(b.dataset.u);
      openModal(`<div class="pcard">${avatar(p)}<div><h3 class="pname">${nameHtml(p, 'span')}</h3>${rankBadge(p.rank)}</div></div>
        <div class="pstats">
          <div><small class="mute">Инвентарь</small><b>${money(p.inv_value)}</b></div>
          <div><small class="mute">Открыто кейсов</small><b>${p.opened}</b></div>
          <div><small class="mute">Ножей</small><b>${p.knives}</b></div>
          <div><small class="mute">Побед в батлах</small><b>${p.battles_won}</b></div>
          ${p.elo_games ? `<div><small class="mute">Рейтинг батлов</small>${eloBadge(p.elo)}</div>` : ''}
        </div>
        ${p.best_item && getItem(p.best_item.id) ? `<h4>Лучший дроп</h4><div class="items small">${itemCard(p.best_item, { price: p.best_price })}</div>` : ''}
        ${p.showcase.length ? `<h4>Витрина</h4><div class="items small">${p.showcase.filter((x) => getItem(x.id)).map((x) => itemCard(x)).join('')}</div>` : ''}
        ${p.id !== myBattleId() && p.id > 0 ? `<div class="row" style="margin-top:14px"><a class="btn" href="#trade/new/${p.id}" data-close>Обмен или подарок</a></div>` : ''}`,
      (box, close) => box.addEventListener('click', (ev) => { if (ev.target.closest('[data-close]')) close(); }), { wide: true });
    } catch (err) { toast(err.message, 'bad'); }
  });
  return () => { alive = false; };
}
