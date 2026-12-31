// Осмотр предмета: флоат на шкале износа, паттерн, разбор цены, история,
// избранное, замок от продажи, надеть за CT/T, продажа и выставление на рынок.

import { WEARS, getItem, imgUrl, itemCapsule, itemCase, rarityName, slotOf, slotSides, splitName, wearIndex, rarityColor } from '../../core/catalog.js';
import { patternInfo, rareSeeds } from '../../core/patterns.js';
import { WEAR_MULT, basePrice, itemPrice, stattrakMult, stickersValue } from '../../core/pricing.js';
import { lotChance } from '../../core/market.js';

const itemPriceNoMarket = (inst) => itemPrice(inst);
import { MARKET, NAME_TAG, STICKERS } from '../../config.js';
import { applySticker, attachCharm, detachCharm, equip, equippedSides, findCase, listItem, priceOf, profitOf, removeNameTag, scrapeSticker, sell, sellPrice, setNameTag, toggleFav, toggleLock, unequip } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { closeModal, esc, money, openModal, toast } from '../dom.js';
import { itemCard, specialTag } from './itemCard.js';

const signed = (d) => (d >= 0 ? '+' : '−') + money(Math.abs(d));
const x = (m) => `×${+m.toFixed(2)}`;

function html(inst) {
  const it = getItem(inst.id);
  const { weapon, skin } = splitName(it);
  const w = wearIndex(inst.fl);
  const price = priceOf(inst);
  const net = sellPrice(inst);
  const pi = patternInfo(inst);
  const src = findCase(inst.src?.id || itemCase[inst.id]);
  const sides = it.k < 3 ? slotSides(slotOf(inst.id)) : [];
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
  if (inst.stickers?.length && !it.sv) parts.push(`наклейки +${money(stickersValue(inst))}`);
  const charmNow = inst.charm ? priceOf({ id: inst.charm.id, fl: -1 }) : 0;
  const plain = { ...inst, charm: undefined }, mm = priceOf(plain) / itemPriceNoMarket(plain);
  if (Math.abs(mm - 1) > 0.005) parts.push(`рынок ${x(mm)}`);
  if (charmNow) parts.push(`брелок +${money(charmNow)}`);
  rows.push(['Цена', parts.join(' · ')]);
  const pr = profitOf(inst);
  if (pr) rows.push(['Прибыль', `<b class="${pr.diff >= 0 ? 'up' : 'down'}">${signed(pr.diff)}</b> (${pr.diff >= 0 ? '+' : '−'}${Math.abs(pr.pct).toFixed(1)}%) · ${['market', 'order'].includes(inst.src?.type) ? 'куплен за' : 'достался при цене'} ${money(pr.was)}`]);
  const how = inst.src?.type === 'admin' ? 'Подарок' : inst.src?.type === 'promo' ? 'Промокод' : inst.src?.type === 'market' ? 'Куплен на рынке' : inst.src?.type === 'order' ? 'Куплен по ордеру' : inst.src?.type === 'upgrade' ? 'Апгрейд'
    : src?.event ? `Ивент: ${esc(src.n)}` : src ? `Кейс: ${esc(src.n)}` : '—';
  rows.push(['Откуда', how]);
  rows.push(['Получен', new Date(inst.t).toLocaleString('ru')]);

  const sideBtn = (side) => sides.includes(side)
    ? `<button class="btn ghost sm ${on.includes(side) ? 'on' : ''}" data-a="side" data-side="${side}">${on.includes(side) ? 'Снять с' : 'Надеть за'} ${side.toUpperCase()}</button>`
    : '';

  // Наклейки на оружии и бирка
  const hasStickers = getState().inv.some((i) => getItem(i.id).k === 3);
  const cell = (id, attrs, x = '') => `<button class="stkcell" ${attrs}><img src="${esc(imgUrl(getItem(id)?.img || '', 128))}" alt="" onerror="this.style.visibility='hidden'">${x}</button>`;
  const hasCharms = getState().inv.some((i) => getItem(i.id).k === 4);
  const charmRow = it.k === 0 ? `<div class="stkrow">${inst.charm
    ? `${cell(inst.charm.id, `data-a="uncharm" title="Снять: ${esc(splitName(getItem(inst.charm.id)).skin)}"`, '<i>×</i>')}<span class="mute">Брелок ${esc(splitName(getItem(inst.charm.id)).skin)}</span>`
    : `<button class="stkcell add" data-a="charm" ${hasCharms ? '' : 'disabled title="Нет брелоков — открой набор"'}>+</button><span class="mute">${hasCharms ? 'Повесить брелок' : 'Брелока нет'}</span>`}</div>` : '';
  // У сувенира золотые наклейки турнира: не снять и не добавить
  const stk = it.sv ? `<div class="stkrow">${(inst.stickers || []).map((st) => `<span class="stkcell gold" title="${esc(getItem(st.id)?.n)}"><img src="${esc(imgUrl(getItem(st.id)?.img || '', 128))}" alt="" onerror="this.style.visibility='hidden'"></span>`).join('')}
      <span class="mute">${esc((inst.stickers || []).map((st) => getItem(st.id)?.n.split(' | ')[0]).join(' · '))}</span></div>` : it.k === 0 ? `<div class="stkrow">${(inst.stickers || []).map((st, i) => `<button class="stkcell" data-a="scrape" data-i="${i}" title="Соскоблить: ${esc(getItem(st.id)?.n)}">
      <img src="${esc(imgUrl(getItem(st.id)?.img, 128))}" alt="" onerror="this.style.visibility='hidden'"><i>×</i></button>`).join('')}
      ${(inst.stickers?.length || 0) < STICKERS.slots ? `<button class="stkcell add" data-a="stick" ${hasStickers ? '' : 'disabled title="Нет наклеек — открой капсулу"'}>+</button>` : ''}
      <span class="mute">Наклейки ${inst.stickers?.length || 0}/${STICKERS.slots}</span></div>` : '';
  const tagBtns = it.k === 3
    ? '<button class="btn ghost sm" data-a="stickon">Наклеить на оружие</button>' : it.k === 4 ? '<button class="btn ghost sm" data-a="charmon">Повесить на оружие</button>'
    : `<button class="btn ghost sm" data-a="tag">🏷 ${inst.name ? 'Сменить бирку' : `Бирка · ${money(NAME_TAG.price)}`}</button>${inst.name ? '<button class="btn ghost sm" data-a="untag">Снять бирку</button>' : ''}`;

  return `<div class="drop" style="--rc:${rarityColor(it)}">
      <img src="${esc(imgUrl(it.img, 360))}" alt="">
      <div class="dn">${specialTag(inst)}${esc(weapon)}<br>${inst.name ? `<span class="tagname">«${esc(inst.name)}»</span>` : esc(skin || '★ Ванильный')}</div>
      <div class="dw">${esc(rarityName(it))}${w >= 0 ? ` · ${esc(WEARS[w].name)}` : ''}${inst.name ? ` · ${esc(skin || 'Ванильный')}` : ''}</div>
    </div>
    ${bar}
    ${stk}${charmRow}
    <dl class="inspect">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    ${rare.length ? `<details class="rareseeds"><summary>Редкие паттерны этого скина (${rare.length})</summary>
      <div>${rare.map((r) => `<span class="${r.seed === inst.pat ? 'me' : ''}" title="${esc(r.label)}">#${r.seed}</span>`).join('')}</div></details>` : ''}
    <div class="dp">${money(price)}</div>
    <div class="row">
      <button class="btn ghost sm ${inst.fav ? 'on' : ''}" data-a="fav">♥ ${inst.fav ? 'В избранном' : 'В избранное'}</button>
      <button class="btn ghost sm ${inst.lock ? 'on' : ''}" data-a="lock">🔒 ${inst.lock ? 'Заблокирован' : 'Заблокировать'}</button>
      ${sideBtn('ct')}${sideBtn('t')}
      ${tagBtns}
    </div>
    <div class="row" style="margin-top:10px">
      <button class="btn ghost" data-a="close">Закрыть</button>
      <button class="btn ghost" data-a="list" ${inst.lock ? 'disabled' : ''}>На рынок</button>
      <button class="btn" data-a="sell" ${inst.lock ? 'disabled title="Сначала сними блокировку"' : ''}>Продать за ${money(net)}</button>
    </div>
    <div class="mute" style="font-size:12px;margin-top:6px">Моментальная продажа — рыночная цена минус комиссия ${MARKET.sellFee * 100}%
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
        if (a === 'list') return listForm(current(), box, redraw);
        if (a === 'tag') return tagForm(current(), box, redraw);
        if (a === 'untag') { await removeNameTag(uid); sfx.toggle(); }
        if (a === 'scrape') { await scrapeSticker(uid, +el.dataset.i); sfx.click(); toast('Наклейка соскоблена'); }
        if (a === 'stick') return pickForm(box, redraw, 'Выбери наклейку', (i) => getItem(i.id).k === 3 && !i.lock, (st) => applySticker(uid, st.uid));
        if (a === 'stickon') return pickForm(box, redraw, 'Выбери оружие', (i) => getItem(i.id).k === 0 && !getItem(i.id).sv && (i.stickers?.length || 0) < STICKERS.slots, (wp) => applySticker(wp.uid, uid), true);
        if (a === 'uncharm') { await detachCharm(uid); sfx.toggle(); toast('Брелок вернулся в инвентарь'); }
        if (a === 'charm') return pickForm(box, redraw, 'Выбери брелок', (i) => getItem(i.id).k === 4 && !i.lock, (c) => attachCharm(uid, c.uid), false, 'Брелок потом можно снять, он вернётся в инвентарь целым.');
        if (a === 'charmon') return pickForm(box, redraw, 'Выбери оружие', (i) => getItem(i.id).k === 0 && !i.charm, (wp) => attachCharm(wp.uid, uid), true, 'Брелок потом можно снять, он вернётся в инвентарь целым.');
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

// Форма выставления на рынок: цена и примерное время продажи
function listForm(inst, box, back) {
  const mp = priceOf(inst);
  const eta = (p) => {
    const ch = lotChance(p, mp);
    if (!(ch > 0)) return '—';
    const min = (MARKET.tickMs / 60000) / ch;
    return min < 60 ? `~${Math.max(2, Math.round(min))} мин` : min < 60 * 48 ? `~${Math.round(min / 60)} ч` : 'очень долго';
  };
  box.innerHTML = `<h3>Выставить на рынок</h3>
    <div class="mute">${esc(getItem(inst.id).n)} · рынок ${money(mp)}</div>
    <div class="row" style="margin:14px 0 6px;justify-content:center">
      <input id="lp" type="number" min="0.03" step="0.01" value="${(mp * 1.1).toFixed(2)}" style="width:140px">
    </div>
    <div class="mute" id="lpinfo" style="font-size:13px"></div>
    <div class="row" style="margin-top:14px">
      <button class="btn ghost" data-l="back">Назад</button><button class="btn" data-l="ok">Выставить</button>
    </div>`;
  const info = () => {
    const p = +box.querySelector('#lp').value;
    box.querySelector('#lpinfo').textContent = p > 0 ? `Получишь ${money(p * (1 - MARKET.listingFee))} (комиссия ${MARKET.listingFee * 100}%) · продастся примерно за ${eta(p)}` : '';
  };
  info();
  box.querySelector('#lp').addEventListener('input', info);
  box.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (b.dataset.l === 'back') return back();
    try {
      await listItem(inst.uid, box.querySelector('#lp').value);
      sfx.toggle();
      toast('Лот выставлен — смотри «Рынок → Мои лоты»');
      closeModal();
    } catch (err) { sfx.error(); toast(err.message, 'bad'); }
  }));
}

// Выбор предмета из инвентаря (наклейка для оружия или оружие для наклейки)
function pickForm(box, back, title, filter, apply, closeAfter = false, hint = 'Наклейку можно соскоблить, но тогда она пропадёт — как в CS2.') {
  const list = getState().inv.filter(filter).map((i) => ({ i, p: priceOf(i) })).sort((a, b) => b.p - a.p);
  box.innerHTML = `<h3>${esc(title)}</h3>
    <div class="pickgrid" style="max-height:55vh"><div class="items small">${list.length
      ? list.slice(0, 200).map(({ i, p }) => itemCard(i, { price: p, cls: 'pick', attrs: `data-p="${esc(i.uid)}"` })).join('')
      : '<div class="empty">Ничего подходящего</div>'}</div></div>
    <div class="mute" style="font-size:12px;margin:8px 0">${esc(hint)}</div>
    <div class="row"><button class="btn ghost" data-l="back">Назад</button></div>`;
  box.querySelector('[data-l="back"]').addEventListener('click', (e) => { e.stopPropagation(); back(); });
  box.querySelector('.items').addEventListener('click', async (e) => {
    const u = e.target.closest('[data-p]')?.dataset.p;
    if (!u) return;
    e.stopPropagation();
    try {
      await apply(getState().inv.find((i) => i.uid === u));
      sfx.toggle(); toast('Наклейка на месте');
      if (closeAfter) { const w = getState().inv.find((i) => i.uid === u); closeModal(); if (w) showItem(w); } else back();
    } catch (err) { sfx.error(); toast(err.message, 'bad'); }
  });
}

// Именная бирка
function tagForm(inst, box, back) {
  box.innerHTML = `<h3>Именная бирка</h3>
    <div class="mute">${esc(getItem(inst.id).n)} · стоит ${money(NAME_TAG.price)}, снять бесплатно</div>
    <div class="row" style="margin:14px 0 6px;justify-content:center">
      <input id="tg" maxlength="${NAME_TAG.maxLength}" value="${esc(inst.name || '')}" placeholder="Название" style="width:min(260px,100%)">
    </div>
    <div class="row" style="margin-top:14px">
      <button class="btn ghost" data-l="back">Назад</button><button class="btn" data-l="ok">Повесить · ${money(NAME_TAG.price)}</button>
    </div>`;
  box.querySelector('#tg').focus();
  box.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (b.dataset.l === 'back') return back();
    try { await setNameTag(inst.uid, box.querySelector('#tg').value); sfx.toggle(); toast('Бирка повешена'); back(); }
    catch (err) { sfx.error(); toast(err.message, 'bad'); }
  }));
}
