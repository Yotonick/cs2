// Лента дропов под шапкой: новые карточки въезжают слева. Клик — к кейсу, из которого выпало.

import { RARITIES, getItem, imgUrl, splitName } from '../../core/catalog.js';
import { dropFeed } from '../../state/api.js';
import { subscribe } from '../../state/store.js';
import { esc } from '../dom.js';

const LIVE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="10" r="2"/><path d="M12 12v9M8 14a6 6 0 1 1 8 0M5.5 16.5a9.5 9.5 0 1 1 13 0"/></svg>';

export function startFeed(el) {
  el.innerHTML = `<div class="feedin"><div class="feedlbl" title="Сейчас открывают кейсы">${LIVE_ICON}<span id="online"></span><b>Live</b></div><div class="feedrow" id="feedrow"></div></div>`;
  const row = el.querySelector('#feedrow');
  // «Онлайн» — просто украшение: плавно гуляет в течение дня, одинаково у всех
  const online = () => {
    const t = Date.now() / 60000;
    el.querySelector('#online').textContent = Math.round(2600 + 900 * Math.sin(t / 240) + 120 * Math.sin(t / 7)).toLocaleString('ru-RU');
  };
  online();
  setInterval(online, 15000);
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
        <span>${esc(d.r === 4 ? '★ ' + weapon.replace('★ ', '') : weapon)}${skin ? ' | ' + esc(skin) : ''}</span></a>`;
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
