// Лента дропов под шапкой: новые карточки въезжают слева. Клик — к кейсу, из которого выпало.

import { RARITIES, getItem, imgUrl, splitName } from '../../core/catalog.js';
import { dropFeed } from '../../state/api.js';
import { subscribe } from '../../state/store.js';
import { esc } from '../dom.js';

export function startFeed(el) {
  el.innerHTML = `<div class="feedin"><div class="feedlbl"><b>Live</b>дропы</div><div class="feedrow" id="feedrow"></div></div>`;
  const row = el.querySelector('#feedrow');
  let shown = new Set();
  const draw = () => {
    const list = dropFeed();
    const first = !shown.size;
    row.innerHTML = list.map((d) => {
      const it = getItem(d.id);
      const { weapon, skin } = splitName(it);
      const isNew = !first && !shown.has(d.key);
      return `<a class="fd ${d.me ? 'me' : ''} ${isNew ? 'new' : ''}" href="#case/${esc(d.caseId)}" style="--rc:${RARITIES[d.r].color}" title="${esc(d.nick)}: ${esc(it.n)}">
        <img src="${esc(imgUrl(it.img, 128))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <span><b>${esc(d.r === 4 ? '★ ' + weapon.replace('★ ', '') : weapon)}</b> ${esc(skin)}</span>
        <span>${esc(d.nick)}</span></a>`;
    }).join('');
    shown = new Set(list.map((d) => d.key));
  };
  draw();
  const top = () => dropFeed()[0]?.key;
  let last = top();
  const check = () => { const k = top(); if (k !== last) { last = k; draw(); } };
  subscribe(check);
  setInterval(check, 1000);
}
