// Заставка перед батлом: карточки игроков на их фонах, лучшие скины и счёт встреч.
// Идёт, пока сервер и так держит паузу до первого раунда (BATTLE.startDelayMs), поэтому батл не удлиняет.
// showVs(b, meId, ms) → функция «убрать». Нажал — закрылась.

import { getItem, imgUrl, rarityColor, splitName } from '../../core/catalog.js';
import { findCosmo } from '../../core/cosmo.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { esc, money } from '../dom.js';
import { avatar, nameHtml, pageUrl, rankBadge } from './player.js';

const rounds = (n) => `${n} ${n === 1 ? 'раунд' : n < 5 ? 'раунда' : 'раундов'}`;

export function showVs(b, me, ms) {
  if (document.getElementById('modal').classList.contains('on')) return () => {};
  const intro = b.result?.intro || {}, walls = getState().settings.walls !== false;
  // Я всегда первый (слева или сверху)
  const list = [...b.players].sort((x, y) => (y.id === me) - (x.id === me));
  const card = (p, i) => {
    const x = intro[p.id] || {}, it = x.item && getItem(x.item.id);
    const wall = (walls || p.id === me) && findCosmo('page', p.look?.w) ? ` style="background-image:url(${pageUrl(p.look.w)})"` : '';
    return `<div class="vsc s${i % 2}"><i class="vsbg"${wall}></i><div class="vsin">
      ${avatar(p, 'big')}<div class="vsn">${nameHtml(p, 'span')}</div>${x.rank == null ? '' : rankBadge(x.rank)}
      ${it ? `<div class="vsi" style="--rc:${rarityColor(it)}"><img src="${esc(imgUrl(it.img, 256))}" alt=""><small>${esc(splitName(it).skin || splitName(it).weapon)}</small></div>` : ''}
    </div></div>`;
  };
  const [a, c] = list.map((p) => intro[p.id]?.w);
  const score = list.length === 2 && a != null && c != null ? (a + c ? `<b>${a} : ${c}</b><small>счёт встреч</small>` : '<small>Первая встреча</small>') : '';
  const el = document.createElement('div');
  el.className = `vs n${list.length}`;
  el.innerHTML = `${list.map(card).join('')}<div class="vsm"><span>VS</span>${score ? `<div class="vss">${score}</div>` : ''}</div>
    <div class="vsf">${money(b.cost * b.size)} на кону · ${rounds(b.cases.length)}</div>`;
  document.body.appendChild(el);
  sfx.open();
  let gone = false;
  const close = () => {
    if (gone) return;
    gone = true;
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  };
  el.addEventListener('click', close);
  setTimeout(close, Math.max(0, ms - 260)); // к первому раунду экран уже чистый
  return close;
}
