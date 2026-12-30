// Инвентарь: статистика, поиск, сортировка, фильтр по редкости и избранному, выделение и массовая продажа.
// Заблокированные предметы не продаются; осмотр предмета — components/inspect.js.

import { RARITIES, getItem } from '../../core/catalog.js';
import { priceOf, profitOf, sell, sellPrice } from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { showItem } from '../components/inspect.js';
import { $, confirmModal, esc, money, openModal, toast } from '../dom.js';

const PAGE = 120;
const LIMITS = [1, 5, 10, 50, 100]; // быстрые суммы в «Продать до суммы»
let sellLimit = 5; // последняя введённая сумма
let sortMode = 'new', query = '', rarity = -1, favOnly = false;

const profitNote = (x) => { const p = profitOf(x); return p ? `<div class="pnote ${p.diff >= 0 ? 'up' : 'down'}">${p.diff >= 0 ? '+' : '−'}${money(Math.abs(p.diff))}</div>` : '<div class="pnote mute">—</div>'; };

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
      <option value="rar">По редкости</option><option value="gain">Больше прибыль</option><option value="loss">Больше убыток</option>
    </select>
    <select id="rar"><option value="-1">Все редкости</option>${RARITIES.map((r, i) => `<option value="${i}">${esc(r.name)}</option>`).join('')}</select>
    <label class="check"><input type="checkbox" id="fav" ${favOnly ? 'checked' : ''}> Избранное</label>
    <span style="flex:1"></span>
    <button class="btn ghost" id="selBtn">Выбрать</button>
    <button class="btn" id="sellSel" hidden>Продать выбранное</button>
    <button class="btn ghost" id="sellTo">Продать до суммы</button>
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
      return (rarity < 0 || it.r === rarity) && (!favOnly || x.fav) && it.n.toLowerCase().includes(query.toLowerCase());
    });
    const pr = new Map(l.map((x) => [x.uid, priceOf(x)]));
    if (sortMode === 'new') l.sort((a, b) => b.t - a.t);
    if (sortMode === 'old') l.sort((a, b) => a.t - b.t);
    if (sortMode === 'exp') l.sort((a, b) => pr.get(b.uid) - pr.get(a.uid));
    if (sortMode === 'cheap') l.sort((a, b) => pr.get(a.uid) - pr.get(b.uid));
    if (sortMode === 'rar') l.sort((a, b) => getItem(b.id).r - getItem(a.id).r || pr.get(b.uid) - pr.get(a.uid));
    if (sortMode === 'gain' || sortMode === 'loss') {
      // У старых предметов цена получения неизвестна — они в конце
      const k = sortMode === 'gain' ? -1 : 1, d = new Map(l.map((x) => [x.uid, profitOf(x)?.diff ?? null]));
      l.sort((a, b) => { const p = d.get(a.uid), q = d.get(b.uid); return (p === null) - (q === null) || k * (p - q); });
    }
    return { l, pr };
  };

  const draw = () => {
    const s = getState();
    const total = s.inv.reduce((a, x) => a + priceOf(x), 0);
    $('#invStats', root).innerHTML = `<span><b>${s.inv.length}</b> предм.</span><span>Стоимость <b>${money(total)}</b></span>`;
    const { l, pr } = list();
    $('#grid', root).innerHTML = l.length
      ? l.slice(0, shown).map((x) => itemCard(x, { price: pr.get(x.uid), note: sortMode === 'gain' || sortMode === 'loss' ? profitNote(x) : '', cls: 'pick' + (selected.has(x.uid) ? ' sel' : ''), attrs: `data-uid="${esc(x.uid)}"` })).join('')
      : `<div class="empty">${s.inv.length ? 'Ничего не найдено' : 'Пусто. <a href="#cases">Открой первый кейс</a>'}</div>`;
    $('#more', root).hidden = l.length <= shown;
    const locked = new Set(s.inv.filter((x) => x.lock).map((x) => x.uid));
    for (const u of locked) selected.delete(u);
    const byUid = new Map(s.inv.map((x) => [x.uid, x]));
    const selSum = [...selected].reduce((a, u) => a + (byUid.has(u) ? sellPrice(byUid.get(u)) : 0), 0);
    $('#selBtn', root).textContent = selectMode ? 'Отмена' : 'Выбрать';
    $('#sellSel', root).hidden = !selectMode;
    $('#sellSel', root).textContent = `Продать выбранное (${selected.size}) · ${money(selSum)}`;
    $('#sellSel', root).disabled = !selected.size;
    $('#sellAll', root).disabled = $('#sellTo', root).disabled = !l.some((x) => !x.lock);
  };
  draw();
  const unsub = subscribe(draw);

  $('#q', root).addEventListener('input', (e) => { query = e.target.value; shown = PAGE; draw(); });
  $('#sort', root).addEventListener('change', (e) => { sortMode = e.target.value; draw(); });
  $('#rar', root).addEventListener('change', (e) => { rarity = +e.target.value; shown = PAGE; draw(); });
  $('#fav', root).addEventListener('change', (e) => { favOnly = e.target.checked; shown = PAGE; draw(); });
  $('#more', root).addEventListener('click', () => { shown += PAGE; draw(); });
  $('#selBtn', root).addEventListener('click', () => { selectMode = !selectMode; selected.clear(); draw(); });

  $('#sellSel', root).addEventListener('click', async () => {
    const got = await sell([...selected]);
    selected.clear();
    selectMode = false;
    sfx.coin(got);
    toast(`Продано за ${money(got)}`);
  });

  $('#sellAll', root).addEventListener('click', async () => {
    const all = list().l;
    const l = all.filter((x) => !x.lock);
    const skipped = all.length - l.length;
    const net = l.reduce((a, x) => a + sellPrice(x), 0);
    const label = (query || rarity >= 0 || favOnly ? `Продать все показанные предметы (${l.length}) за ${money(net)}?` : `Продать весь инвентарь (${l.length}) за ${money(net)}?`)
      + (skipped ? ` Заблокированные (${skipped}) останутся.` : '');
    if (!(await confirmModal(label, 'Продать'))) return;
    const got = await sell(l.map((x) => x.uid));
    sfx.coin(got);
    toast(`Продано за ${money(got)}`);
  });

  // Продать всё, что стоит не дороже суммы. Замок и избранное не трогаем, фильтры экрана учитываем
  $('#sellTo', root).addEventListener('click', () => {
    const find = () => list().l.filter((x) => !x.lock && !x.fav && sellLimit > 0 && priceOf(x) <= sellLimit);
    const filtered = query || rarity >= 0 || favOnly;
    openModal(`<h3>Продать до суммы</h3>
      <div class="mute sellto-t">Продадим каждый предмет, который стоит не дороже этой суммы${filtered ? ', только среди показанных' : ''}. Избранное и предметы с замком останутся.</div>
      <div class="sellto"><input id="lim" type="number" inputmode="decimal" min="0" step="0.01" value="${sellLimit || ''}" placeholder="$0" aria-label="Сумма">
        ${LIMITS.map((v) => `<button class="chip" data-v="${v}">$${v}</button>`).join('')}</div>
      <div class="sellto-n" id="limN"></div>
      <div class="row" style="justify-content:center"><button class="btn ghost" data-a="no">Отмена</button><button class="btn" data-a="yes">Продать</button></div>`,
    (box, close) => {
      const upd = () => {
        const l = find();
        $('#limN', box).innerHTML = l.length ? `<b>${l.length}</b> предм. за <b>${money(l.reduce((a, x) => a + sellPrice(x), 0))}</b>` : '<span class="mute">Таких предметов нет</span>';
        $('[data-a=yes]', box).disabled = !l.length;
        box.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', +b.dataset.v === sellLimit));
      };
      upd();
      $('#lim', box).addEventListener('input', (e) => { sellLimit = Math.max(0, +e.target.value || 0); upd(); });
      box.addEventListener('click', async (e) => {
        const v = e.target.closest('[data-v]')?.dataset.v, a = e.target.closest('[data-a]')?.dataset.a;
        if (v) { sellLimit = +v; $('#lim', box).value = v; return upd(); }
        if (a === 'no') return close();
        if (a !== 'yes') return;
        const uids = find().map((x) => x.uid);
        close();
        if (!uids.length) return;
        try {
          const got = await sell(uids);
          sfx.coin(got);
          toast(`Продано за ${money(got)}`);
        } catch (err) { sfx.error(); toast(err.message, 'bad'); }
      });
    });
  });

  $('#grid', root).addEventListener('click', (e) => {
    const card = e.target.closest('[data-uid]');
    if (!card) return;
    const u = card.dataset.uid;
    if (selectMode) {
      if (getState().inv.find((x) => x.uid === u)?.lock) return toast('Предмет заблокирован от продажи', 'bad');
      selected.has(u) ? selected.delete(u) : selected.add(u);
      draw();
    } else {
      const inst = getState().inv.find((x) => x.uid === u);
      if (inst) showItem(inst);
    }
  });

  return unsub;
}
