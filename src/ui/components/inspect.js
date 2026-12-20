// Осмотр предмета: флоат на шкале износа, паттерн, разбор цены, история,
// избранное, замок от продажи, надеть за CT/T, продажа.

import { RARITIES, WEARS, getItem, imgUrl, itemCase, slotOf, slotSides, splitName, wearIndex } from '../../core/catalog.js';
import { patternInfo, rareSeeds } from '../../core/patterns.js';
import { WEAR_MULT, basePrice, stattrakMult } from '../../core/pricing.js';
import { equip, equippedSides, findCase, priceOf, sell, toggleFav, toggleLock, unequip } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { esc, money, openModal, toast } from '../dom.js';

const x = (m) => `×${+m.toFixed(2)}`;

function html(inst) {
  const it = getItem(inst.id);
  const { weapon, skin } = splitName(it);
  const w = wearIndex(inst.fl);
  const price = priceOf(inst);
  const pi = patternInfo(inst);
  const src = findCase(inst.src?.id || itemCase[inst.id]);
  const sides = slotSides(slotOf(inst.id));
  const on = equippedSides(inst.uid);
  const rare = rareSeeds(inst.id);

  const bar = inst.fl >= 0
    ? `<div class="wearbar"><div class="seg5">${WEARS.map((x, i) => `<i style="flex:${(x.max - (i ? WEARS[i - 1].max : 0)) * 100}">${x.short}</i>`).join('')}</div>
        <b class="mark" style="left:${inst.fl * 100}%"></b></div>`
    : '';

  const rows = [];
  if (inst.fl >= 0) rows.push(['Флоат', `<b class="mono">${inst.fl.toFixed(9)}</b>`]);
  if (pi) rows.push(['Паттерн', `<b class="mono">#${pi.seed}</b>${pi.label ? ` · <span class="pt ${pi.cls}">${esc(pi.label)}</span>` : ''}`]);
  // Разбор цены: из чего она складывается
  const parts = [`база ${money(basePrice(inst.id))}`];
  if (w > 0) parts.push(`износ ${x(WEAR_MULT[w])}`);
  if (inst.st) parts.push(`StatTrak ${x(stattrakMult(it))}`);
  if (pi && pi.mult !== 1) parts.push(`паттерн ${x(pi.mult)}`);
  rows.push(['Цена', parts.join(' · ')]);
  const how = src?.event ? `Ивент: ${esc(src.n)}` : src ? `Кейс: ${esc(src.n)}` : '—';
  rows.push(['Откуда', how]);
  rows.push(['Получен', new Date(inst.t).toLocaleString('ru')]);

  const sideBtn = (side) => sides.includes(side)
    ? `<button class="btn ghost sm ${on.includes(side) ? 'on' : ''}" data-a="side" data-side="${side}">${on.includes(side) ? 'Снять с' : 'Надеть за'} ${side.toUpperCase()}</button>`
    : '';

  return `<div class="drop" style="--rc:${RARITIES[it.r].color}">
      <img src="${esc(imgUrl(it.img, 360))}" alt="">
      <div class="dn">${inst.st ? '<span class="stt">StatTrak™</span> ' : ''}${esc(weapon)}<br>${esc(skin || '★ Ванильный')}</div>
      <div class="dw">${esc(RARITIES[it.r].name)}${w >= 0 ? ` · ${esc(WEARS[w].name)}` : ''}</div>
    </div>
    ${bar}
    <dl class="inspect">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    ${rare.length ? `<details class="rareseeds"><summary>Редкие паттерны этого скина (${rare.length})</summary>
      <div>${rare.map((r) => `<span class="${r.seed === inst.pat ? 'me' : ''}" title="${esc(r.label)}">#${r.seed}</span>`).join('')}</div></details>` : ''}
    <div class="dp">${money(price)}</div>
    <div class="row">
      <button class="btn ghost sm ${inst.fav ? 'on' : ''}" data-a="fav">♥ ${inst.fav ? 'В избранном' : 'В избранное'}</button>
      <button class="btn ghost sm ${inst.lock ? 'on' : ''}" data-a="lock">🔒 ${inst.lock ? 'Заблокирован' : 'Заблокировать'}</button>
      ${sideBtn('ct')}${sideBtn('t')}
    </div>
    <div class="row" style="margin-top:10px">
      <button class="btn ghost" data-a="close">Закрыть</button>
      <button class="btn" data-a="sell" ${inst.lock ? 'disabled title="Сначала сними блокировку"' : ''}>Продать за ${money(price)}</button>
    </div>`;
}

export function showItem(inst) {
  const uid = inst.uid;
  const current = () => getState().inv.find((i) => i.uid === uid);
  openModal(html(inst), (box, close) => {
    const redraw = () => { const i = current(); if (i) box.innerHTML = html(i); else close(); };
    box.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-a]');
      if (!el) return;
      const a = el.dataset.a;
      try {
        if (a === 'close') return close();
        if (a === 'fav') { await toggleFav(uid); sfx.toggle(); }
        if (a === 'lock') { await toggleLock(uid); sfx.toggle(); }
        if (a === 'side') {
          const side = el.dataset.side;
          if (equippedSides(uid).includes(side)) await unequip(side, slotOf(current().id));
          else { await equip(uid, side); toast(`Надето за ${side.toUpperCase()}`); }
          sfx.toggle();
        }
        if (a === 'sell') {
          const got = await sell([uid]);
          sfx.coin(got);
          toast(`Продано за ${money(got)}`);
          return close();
        }
        redraw();
      } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    });
  });
}
