// Инвентарь: статистика, поиск, сортировка, фильтр по редкости, выделение и массовая продажа, карточка предмета.

import { RARITIES, WEARS, getItem, imgUrl, itemCase, splitName, wearIndex } from '../../core/catalog.js';
import { priceOf, findCase, sell } from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { $, confirmModal, esc, money, openModal, toast } from '../dom.js';

const PAGE = 120;
let sortMode = 'new', query = '', rarity = -1;

export function renderInventory(root) {
  let selectMode = false, shown = PAGE;
  const selected = new Set();

  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px">
    <h2 style="margin:0">Инвентарь</h2>
    <div class="invstats" id="invStats"></div>
  </div>
  <div class="row toolbar">
    <input id="q" placeholder="Поиск по названию" value="${esc(query)}">
    <select id="sort">
      <option value="new">Сначала новые</option><option value="old">Сначала старые</option>
      <option value="exp">Сначала дорогие</option><option value="cheap">Сначала дешёвые</option>
      <option value="rar">По редкости</option>
    </select>
    <select id="rar"><option value="-1">Все редкости</option>${RARITIES.map((r, i) => `<option value="${i}">${esc(r.name)}</option>`).join('')}</select>
    <span style="flex:1"></span>
    <button class="btn ghost" id="selBtn">Выбрать</button>
    <button class="btn" id="sellSel" hidden>Продать выбранное</button>
    <button class="btn ghost" id="sellAll">Продать всё</button>
  </div>
  <div class="items" id="grid"></div>
  <div class="row" style="justify-content:center;margin-top:16px"><button class="btn ghost" id="more" hidden>Показать ещё</button></div>`;

  $('#sort', root).value = sortMode;
  $('#rar', root).value = rarity;

  const list = () => {
    const s = getState();
    let l = s.inv.filter((x) => {
      const it = getItem(x.id);
      return (rarity < 0 || it.r === rarity) && it.n.toLowerCase().includes(query.toLowerCase());
    });
    const pr = new Map(l.map((x) => [x.uid, priceOf(x)]));
    if (sortMode === 'new') l.sort((a, b) => b.t - a.t);
    if (sortMode === 'old') l.sort((a, b) => a.t - b.t);
    if (sortMode === 'exp') l.sort((a, b) => pr.get(b.uid) - pr.get(a.uid));
    if (sortMode === 'cheap') l.sort((a, b) => pr.get(a.uid) - pr.get(b.uid));
    if (sortMode === 'rar') l.sort((a, b) => getItem(b.id).r - getItem(a.id).r || pr.get(b.uid) - pr.get(a.uid));
    return { l, pr };
  };

  const draw = () => {
    const s = getState();
    const total = s.inv.reduce((a, x) => a + priceOf(x), 0);
    $('#invStats', root).innerHTML = `<span><b>${s.inv.length}</b> предм.</span><span>Стоимость <b>${money(total)}</b></span>`;
    const { l, pr } = list();
    $('#grid', root).innerHTML = l.length
      ? l.slice(0, shown).map((x) => itemCard(x, { price: pr.get(x.uid), cls: 'pick' + (selected.has(x.uid) ? ' sel' : ''), attrs: `data-uid="${esc(x.uid)}"` })).join('')
      : `<div class="empty">${s.inv.length ? 'Ничего не найдено' : 'Пусто. <a href="#cases">Открой первый кейс</a>'}</div>`;
    $('#more', root).hidden = l.length <= shown;
    const selSum = [...selected].reduce((a, u) => a + (pr.get(u) || 0), 0);
    $('#selBtn', root).textContent = selectMode ? 'Отмена' : 'Выбрать';
    $('#sellSel', root).hidden = !selectMode;
    $('#sellSel', root).textContent = `Продать выбранное (${selected.size}) · ${money(selSum)}`;
    $('#sellSel', root).disabled = !selected.size;
    $('#sellAll', root).disabled = !s.inv.length;
  };
  draw();
  const unsub = subscribe(draw);

  $('#q', root).addEventListener('input', (e) => { query = e.target.value; shown = PAGE; draw(); });
  $('#sort', root).addEventListener('change', (e) => { sortMode = e.target.value; draw(); });
  $('#rar', root).addEventListener('change', (e) => { rarity = +e.target.value; shown = PAGE; draw(); });
  $('#more', root).addEventListener('click', () => { shown += PAGE; draw(); });
  $('#selBtn', root).addEventListener('click', () => { selectMode = !selectMode; selected.clear(); draw(); });

  $('#sellSel', root).addEventListener('click', async () => {
    const got = await sell([...selected]);
    selected.clear();
    selectMode = false;
    sfx.coin();
    toast(`Продано за ${money(got)}`);
  });

  $('#sellAll', root).addEventListener('click', async () => {
    const { l } = list();
    const label = query || rarity >= 0 ? `Продать все показанные предметы (${l.length})?` : `Продать весь инвентарь (${l.length})?`;
    if (!(await confirmModal(label, 'Продать'))) return;
    const got = await sell(l.map((x) => x.uid));
    sfx.coin();
    toast(`Продано за ${money(got)}`);
  });

  $('#grid', root).addEventListener('click', (e) => {
    const card = e.target.closest('[data-uid]');
    if (!card) return;
    const u = card.dataset.uid;
    if (selectMode) {
      selected.has(u) ? selected.delete(u) : selected.add(u);
      draw();
    } else {
      const inst = getState().inv.find((x) => x.uid === u);
      if (inst) showItem(inst);
    }
  });

  return unsub;
}

// Карточка предмета с флоатом на шкале износа
export function showItem(inst) {
  const it = getItem(inst.id);
  const { weapon, skin } = splitName(it);
  const w = wearIndex(inst.fl);
  const price = priceOf(inst);
  const src = findCase(inst.src?.id || itemCase[inst.id]);
  const bar = inst.fl >= 0
    ? `<div class="wearbar"><div class="seg5">${WEARS.map((x, i) => `<i style="flex:${(x.max - (i ? WEARS[i - 1].max : 0)) * 100}">${x.short}</i>`).join('')}</div>
        <b class="mark" style="left:${inst.fl * 100}%"></b></div>`
    : '';
  openModal(`<div class="drop" style="--rc:${RARITIES[it.r].color}">
      <img src="${esc(imgUrl(it.img, 360))}" alt="">
      <div class="dn">${inst.st ? '<span class="stt">StatTrak™</span> ' : ''}${esc(weapon)}<br>${esc(skin || '★ Ванильный')}</div>
      <div class="dw">${esc(RARITIES[it.r].name)}${w >= 0 ? ` · ${esc(WEARS[w].name)}` : ''}</div>
    </div>
    ${inst.fl >= 0 ? `<div class="flval">Флоат <b>${inst.fl.toFixed(9)}</b></div>${bar}` : ''}
    <div class="meta">${src ? `Из: ${esc(src.n)}<br>` : ''}Получен: ${new Date(inst.t).toLocaleString('ru')}</div>
    <div class="dp">${money(price)}</div>
    <div class="row"><button class="btn ghost" data-a="close">Закрыть</button><button class="btn" data-a="sell">Продать за ${money(price)}</button></div>`,
  (box, close) => {
    box.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'close') close();
      if (a === 'sell') {
        const got = await sell([inst.uid]);
        sfx.coin();
        toast(`Продано за ${money(got)}`);
        close();
      }
    });
  });
}
