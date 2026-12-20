// Карточка предмета. Принимает экземпляр { id, fl, st, uid } или просто { id }.

import { RARITIES, WEARS, getItem, imgUrl, splitName, wearIndex } from '../../core/catalog.js';
import { esc, money } from '../dom.js';

export function itemCard(inst, { price = null, priceText = '', cls = '', showFloat = true, attrs = '' } = {}) {
  const it = getItem(inst.id);
  const { weapon, skin } = splitName(it);
  const w = inst.fl !== undefined ? wearIndex(inst.fl) : -2;
  const wear = w >= 0 ? WEARS[w].short : w === -1 ? 'Ванильный' : '';
  return `<div class="it ${cls}" style="--rc:${RARITIES[it.r].color}" ${attrs}>
    ${inst.st ? '<span class="st">StatTrak™</span>' : ''}
    ${showFloat && inst.fl >= 0 ? `<span class="fl">${inst.fl.toFixed(4)}</span>` : ''}
    <img src="${esc(imgUrl(it.img))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
    <div class="n">${esc(weapon)}</div>
    <div class="s">${esc(skin || '★')}</div>
    ${wear ? `<div class="w">${esc(wear)}</div>` : ''}
    ${price !== null ? `<div class="p">${money(price)}</div>` : priceText ? `<div class="p sm">${esc(priceText)}</div>` : ''}
  </div>`;
}

// Золотая карточка «★ Редкий особый предмет» — канон: в ленте не показывают, какой именно нож
export function goldCard(cls = '') {
  return `<div class="it gold ${cls}" style="--rc:${RARITIES[4].color}">
    <div class="goldcard">★</div>
    <div class="n">Редкий особый предмет</div>
    <div class="s">Нож или перчатки</div>
  </div>`;
}

export function fullName(inst) {
  const it = getItem(inst.id);
  const w = wearIndex(inst.fl);
  return `${inst.st ? 'StatTrak™ ' : ''}${it.n}${it.ph ? ` (${it.ph})` : ''}${w >= 0 ? ` (${WEARS[w].en})` : ''}`;
}
