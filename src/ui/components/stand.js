// Стенд лоадаута в профиле игрока: нож и перчатки в центре, вокруг главное оружие, остальное мелко снизу.
// Нажал на предмет — под стендом подробности. lo — { ct, t } из core/loadout.js

import { WEARS, getItem, imgUrl, rarityColor, slotOf, splitName, wearIndex } from '../../core/catalog.js';
import { patternInfo } from '../../core/patterns.js';
import { priceOf } from '../../state/api.js';
import { sfx } from '../../audio/sfx.js';
import { $, esc, money } from '../dom.js';
import { fullName } from './itemCard.js';

// Место на стенде → какое оружие туда встаёт (надето несколько — берём самое дорогое, остальное уходит вниз)
const PLACES = {
  ct: { rifle: ['M4A1-S', 'M4A4'], awp: ['AWP'], knife: ['knife'], gloves: ['gloves'], pistol: ['USP-S', 'P2000'], deagle: ['Desert Eagle'] },
  t: { rifle: ['AK-47'], awp: ['AWP'], knife: ['knife'], gloves: ['gloves'], pistol: ['Glock-18'], deagle: ['Desert Eagle'] },
};
const EMPTY = { rifle: { ct: 'M4', t: 'AK-47' }, awp: 'AWP', knife: 'Нож', gloves: 'Перчатки', pistol: { ct: 'USP-S', t: 'Glock-18' }, deagle: 'Desert Eagle' };
const worth = (l) => l.reduce((a, x) => a + priceOf(x), 0);

export function standHtml(lo, mine) {
  if (!lo.ct.length && !lo.t.length) {
    return mine ? '<div class="panel mute">Собери <a class="lnk" href="#loadout">лоадаут</a>, и он появится здесь стендом: его увидят все, кто зайдёт в профиль.</div>' : '';
  }
  return `<section class="stand" id="stand"><div class="sthead"><h3>Лоадаут</h3>
    <div class="seg"><button data-side="ct">CT</button><button data-side="t">T</button></div></div>
    <div id="stbody"></div></section>`;
}

export function mountStand(root, lo, mine) {
  const el = $('#stand', root);
  if (!el) return;
  let side = worth(lo.ct) > worth(lo.t) ? 'ct' : 't', sel = null; // сначала показываем сторону подороже

  const card = (x, cls = '', style = '', small = false) => {
    const it = getItem(x.id), { weapon, skin } = splitName(it);
    return `<button class="stslot ${cls} ${x.uid === sel ? 'on' : ''}" data-x="${esc(x.uid)}" aria-label="${esc(fullName(x))}" style="--rc:${rarityColor(it)};${style}">
      <img src="${esc(imgUrl(it.img, small ? 128 : 360))}" alt="" onerror="this.style.visibility='hidden'">
      ${small ? '' : `<b>${esc(skin || '★ Ванильный')}</b><small>${esc(weapon)}</small>`}</button>`;
  };

  const draw = () => {
    const list = lo[side].slice().sort((a, b) => priceOf(b) - priceOf(a)), used = new Set();
    const cells = Object.entries(PLACES[side]).map(([place, slots]) => {
      const x = list.find((i) => slots.includes(slotOf(i.id)));
      const hero = place === 'knife' || place === 'gloves' ? 'hero' : '';
      if (x) { used.add(x.uid); return card(x, hero, `grid-area:${place}`); }
      const name = EMPTY[place][side] || EMPTY[place];
      return `<${mine ? 'a href="#loadout"' : 'div'} class="stslot none ${hero}" style="grid-area:${place}"><small>${esc(name)}</small><small>${mine ? '+ надеть' : 'стандарт'}</small></${mine ? 'a' : 'div'}>`;
    });
    const rest = list.filter((x) => !used.has(x.uid)), cur = list.find((x) => x.uid === sel);
    el.querySelectorAll('[data-side]').forEach((b) => b.classList.toggle('on', b.dataset.side === side));
    $('#stbody', el).innerHTML = `<div class="stgrid">${cells.join('')}</div>
      ${rest.length ? `<div class="strest">${rest.map((x) => card(x, '', '', true)).join('')}</div>` : ''}
      <div class="stinfo">${cur ? info(cur) : `Весь лоадаут: <b>${money(worth(list))}</b><br><span class="mute">Нажми на предмет, чтобы рассмотреть</span>`}</div>
      ${mine ? '<a class="lnk" href="#loadout">Изменить лоадаут</a>' : ''}`;
  };

  el.addEventListener('click', (e) => {
    const s = e.target.closest('[data-side]'), x = e.target.closest('[data-x]');
    if (s) { side = s.dataset.side; sel = null; } else if (x) sel = sel === x.dataset.x ? null : x.dataset.x; else return;
    sfx.click();
    draw();
  });
  draw();
}

function info(x) {
  const w = wearIndex(x.fl), pi = patternInfo(x);
  return `<b>${esc(fullName(x))}</b> · ${money(priceOf(x))}<br><span class="mute">${[
    x.name ? `«${esc(x.name)}»` : '', w >= 0 ? `${esc(WEARS[w].name)}, флоат ${x.fl.toFixed(6)}` : '', pi ? `паттерн #${pi.seed}${pi.cls ? ` ${esc(pi.label)}` : ''}` : '',
    x.stickers?.length ? `наклеек: ${x.stickers.length}` : '',
  ].filter(Boolean).join(' · ')}</span>`;
}
