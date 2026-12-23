// Лоадаут CT/T: какие скины надеты за каждую сторону. Другие видят его стендом в профиле (components/stand.js).
// Клик по пустому слоту — выбор из подходящих предметов инвентаря, по надетому — осмотр.

import { LOADOUT_GROUPS, SLOT_NAMES, slotOf, slotSides } from '../../core/catalog.js';
import { equip, isOnline, myBattleId, priceOf } from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { showItem } from '../components/inspect.js';
import { $, esc, money, openModal, toast } from '../dom.js';

const SIDES = [
  { id: 'ct', name: 'Спецназ (CT)' },
  { id: 't', name: 'Террористы (T)' },
];

let side = 'ct';

export function renderLoadout(root) {
  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px">
    <h2 style="margin:0">Лоадаут</h2>
    <div class="seg" id="side">${SIDES.map((s) => `<button data-side="${s.id}">${s.name}</button>`).join('')}</div>
  </div>
  <div id="lo"></div>`;

  const draw = () => {
    const st = getState();
    const lo = st.loadout[side];
    const inv = new Map(st.inv.map((x) => [x.uid, x]));
    root.querySelectorAll('#side button').forEach((b) => b.classList.toggle('on', b.dataset.side === side));
    let worth = 0;
    $('#lo', root).innerHTML = LOADOUT_GROUPS.map((g) => {
      const slots = g.slots.filter((slot) => slotSides(slot).includes(side));
      if (!slots.length) return '';
      return `<h3 style="margin-top:18px">${esc(g.name)}</h3><div class="items">${slots.map((slot) => {
        const inst = inv.get(lo[slot]);
        if (inst) {
          worth += priceOf(inst);
          return itemCard(inst, { price: priceOf(inst), cls: 'pick', attrs: `data-uid="${esc(inst.uid)}"` });
        }
        return `<div class="it pick empty-slot" data-slot="${esc(slot)}"><div class="plus">+</div><div class="n">${esc(SLOT_NAMES[slot] || slot)}</div><div class="s mute">Стандартный</div></div>`;
      }).join('')}</div>`;
    }).join('') + `<p class="mute" style="margin-top:18px">Стоимость лоадаута: <b>${money(worth)}</b>${isOnline() ? ` · <a class="lnk" href="#player/${myBattleId()}">Стенд в профиле</a>` : ''}</p>`;
  };
  draw();
  const unsub = subscribe(draw);

  $('#side', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-side]');
    if (b) { side = b.dataset.side; draw(); }
  });
  $('#lo', root).addEventListener('click', (e) => {
    const card = e.target.closest('[data-uid],[data-slot]');
    if (!card) return;
    if (card.dataset.uid) {
      const inst = getState().inv.find((x) => x.uid === card.dataset.uid);
      if (inst) showItem(inst);
    } else pickFor(card.dataset.slot);
  });
  return unsub;
}

// Выбор предмета для пустого слота
function pickFor(slot) {
  const l = getState().inv.filter((x) => slotOf(x.id) === slot).sort((a, b) => priceOf(b) - priceOf(a));
  const title = SLOT_NAMES[slot] || slot;
  openModal(`<h3>${esc(title)} · за ${side.toUpperCase()}</h3>
    ${l.length ? `<div class="items small">${l.map((x) => itemCard(x, { price: priceOf(x), cls: 'pick', attrs: `data-uid="${esc(x.uid)}"` })).join('')}</div>`
      : `<div class="empty">В инвентаре нет скинов на ${esc(title)}. <a href="#cases">Открыть кейсы</a></div>`}
    <div class="row"><button class="btn ghost" data-a="close">Закрыть</button></div>`,
  (box, close) => {
    box.addEventListener('click', async (e) => {
      if (e.target.closest('[data-a="close"]')) return close();
      const card = e.target.closest('[data-uid]');
      if (!card) return;
      try {
        await equip(card.dataset.uid, side);
        sfx.toggle();
        close();
      } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    });
  }, { wide: l.length > 4 });
}
