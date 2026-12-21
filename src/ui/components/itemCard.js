// Карточка предмета. Принимает экземпляр { id, fl, st, pat, uid } или просто { id }.

import { RARITIES, WEARS, getItem, imgUrl, splitName, wearIndex, rarityColor } from '../../core/catalog.js';
import { patternInfo } from '../../core/patterns.js';
import { equippedSides } from '../../state/api.js';
import { esc, money } from '../dom.js';

// Значки экземпляра: избранное, замок, надет за CT/T
function badges(inst) {
  if (!inst.uid) return '';
  const b = [];
  if (inst.fav) b.push('<i class="b-fav" title="Избранное">♥</i>');
  if (inst.lock) b.push('<i class="b-lock" title="Заблокирован от продажи">🔒</i>');
  for (const side of equippedSides(inst.uid)) b.push(`<i class="b-side ${side}" title="Надет">${side.toUpperCase()}</i>`);
  return b.length ? `<span class="badges">${b.join('')}</span>` : '';
}

export function itemCard(inst, { price = null, priceText = '', note = '', cls = '', showFloat = true, attrs = '' } = {}) {
  const it = getItem(inst.id);
  const { weapon, skin } = splitName(it);
  const w = inst.fl !== undefined ? wearIndex(inst.fl) : -2;
  const wear = it.k === 3 ? 'Наклейка' : it.k === 4 ? 'Набор брелоков' : w >= 0 ? WEARS[w].short : w === -1 ? 'Ванильный' : '';
  const pi = patternInfo(inst);
  return `<div class="it ${cls}" style="--rc:${rarityColor(it)}" ${attrs}>
    ${it.sv ? '<span class="st sv">Сувенир</span>' : inst.st ? '<span class="st">StatTrak™</span>' : ''}
    ${showFloat && inst.fl >= 0 ? `<span class="fl">${inst.fl.toFixed(4)}</span>` : ''}
    ${badges(inst)}
    <img src="${esc(imgUrl(it.img))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
    ${inst.charm ? `<img class="chm" src="${esc(imgUrl(getItem(inst.charm.id)?.img || '', 64))}" alt="" loading="lazy">` : ''}
    <div class="n">${esc(weapon)}</div>
    <div class="s">${inst.name ? `<i class="tagname">«${esc(inst.name)}»</i>` : esc(skin || '★')}</div>
    ${inst.stickers?.length ? `<span class="stk">${inst.stickers.map((s) => `<img src="${esc(imgUrl(getItem(s.id)?.img || '', 64))}" alt="" loading="lazy">`).join('')}</span>` : ''}
    ${wear ? `<div class="w">${esc(wear)}${pi?.cls ? ` · <span class="pt ${pi.cls}">${esc(pi.label)}</span>` : ''}</div>` : ''}
    ${price !== null ? `<div class="p">${money(price)}</div>` : priceText ? `<div class="p sm">${esc(priceText)}</div>` : ''}${note}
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

// Метка перед названием в больших карточках
export const specialTag = (inst) => (getItem(inst.id).sv ? '<span class="stt sv">Сувенирный</span> ' : inst.st ? '<span class="stt">StatTrak™</span> ' : '');

export function fullName(inst) {
  const it = getItem(inst.id);
  const w = wearIndex(inst.fl);
  return `${it.sv ? 'Сувенирный ' : inst.st ? 'StatTrak™ ' : ''}${it.n}${it.ph ? ` (${it.ph})` : ''}${w >= 0 ? ` (${WEARS[w].en})` : ''}`;

}
