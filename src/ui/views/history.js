// История открытий: #history. График «сколько выпало по дням» и последние 100 дропов.
// Плюс и минус тут нарочно не считаем: кто сколько слил, видит только владелец в админке.

import { HISTORY_DAYS } from '../../config.js';
import { getItem } from '../../core/catalog.js';
import { caseName, openDays } from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { itemCard } from '../components/itemCard.js';
import { $, esc, money } from '../dom.js';

const FILTERS = [
  { id: 'all', n: 'Все', ok: () => true },
  { id: 'rare', n: 'Редкие', ok: (it) => it.r >= 2 },
  { id: 'knife', n: 'Ножи', ok: (it) => it.r >= 4 },
];
const short = (d) => new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
const long = (d) => new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const opens = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'кейс' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'кейса' : 'кейсов'}`;

export function renderHistory(root) {
  let span = 7, sel = null, filter = 'all';
  root.innerHTML = `<div class="row spread" style="margin-bottom:14px"><h2 style="margin:0">История открытий</h2><a class="btn ghost sm" href="#profile">Профиль</a></div>
    <div class="panel"><div class="tabs seg4" id="hs"><button data-n="7">7 дней</button><button data-n="${HISTORY_DAYS}">${HISTORY_DAYS} дней</button></div><div id="hg"></div></div>
    <div class="panel"><h3>Последние дропы</h3><div class="tabs seg4" id="hf">${FILTERS.map((f) => `<button data-f="${f.id}">${f.n}</button>`).join('')}</div><div id="hl"></div></div>`;

  const graph = () => {
    const days = openDays(span), max = Math.max(...days.map((d) => d.got)) || 1;
    const n = days.reduce((a, d) => a + d.n, 0), got = days.reduce((a, d) => a + d.got, 0);
    const cur = days.find((d) => d.day === sel) || [...days].reverse().find((d) => d.n) || days[days.length - 1];
    $('#hs', root).querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.n === span));
    $('#hg', root).innerHTML = `<div class="pstats"><div><small class="mute">Открыто</small><b>${opens(n)}</b></div><div><small class="mute">Выпало на</small><b>${money(got)}</b></div></div>
      <div class="hbars" role="group" aria-label="Сколько выпало по дням">${days.map((d) => `<button data-day="${d.day}" class="${d.day === cur.day ? 'on' : ''}" aria-label="${long(d.day)}: ${opens(d.n)}, ${money(d.got)}"><i style="height:${d.got ? Math.max(3, (d.got / max) * 100) : 0}%"></i></button>`).join('')}</div>
      <div class="hax mute"><span>${short(days[0].day)}</span><span>макс ${money(days.reduce((a, d) => Math.max(a, d.got), 0))}</span><span>сегодня</span></div>
      <div class="hday"><div><b>${long(cur.day)}</b><span class="mute">${cur.n ? `${opens(cur.n)}, выпало на ${money(cur.got)}` : 'Кейсы не открывались'}</span></div>
        ${cur.top && getItem(cur.top.id) ? `<div class="items small">${itemCard(cur.top, { price: cur.top.price })}</div><small class="mute">Лучшее за день</small>` : ''}</div>`;
  };
  const list = () => {
    const f = FILTERS.find((x) => x.id === filter);
    const rows = getState().history.filter((x) => getItem(x.id) && f.ok(getItem(x.id)));
    $('#hf', root).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    $('#hl', root).innerHTML = rows.length ? `<div class="items small">${rows.map((x) => `<div class="hit">${itemCard(x, { price: x.price })}<small class="mute">${esc(x.caseId ? caseName(x.caseId) : 'Крафт')}</small></div>`).join('')}</div>`
      : '<div class="empty">Пока пусто</div>';
  };
  root.onclick = (e) => {
    const n = e.target.closest('[data-n]'), d = e.target.closest('[data-day]'), f = e.target.closest('[data-f]');
    if (n) { span = +n.dataset.n; graph(); } else if (d) { sel = d.dataset.day; graph(); } else if (f) { filter = f.dataset.f; list(); }
  };
  graph(); list();
  let last = getState().history[0]?.uid;
  const un = subscribe(() => { const u = getState().history[0]?.uid; if (u !== last) { last = u; graph(); list(); } });
  return () => { un(); root.onclick = null; };
}
