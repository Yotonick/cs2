// Крафт: контракты 10→1, контракт 5 «Тайных» → нож/перчатки, апгрейд с колесом шанса, наклейки (капсулы, крафт 5→1).
// Вся логика — в state/api.js; здесь только выбор предметов и анимации.

import { holdProgress, releaseProgress } from '../components/progressToasts.js';
import { RARITIES, WEARS, getItem, imgUrl, rarityName, splitName, wearIndex, wearRange, rarityColor } from '../../core/catalog.js';
import { outcomeFloat } from '../../core/craft.js';
import { STICKERS, TRADEUP, UPGRADE } from '../../config.js';
import {
  capsules, caseCost, craftStickers, priceOf, signTradeup, stickerCraftPreview, targetPrice,
  tradeupEligible, tradeupIdeas, tradeupPreview, upgrade, upgradeOdds, upgradeTarget, upgradeTargets,
} from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard, specialTag } from '../components/itemCard.js';
import { showItem } from '../components/inspect.js';
import { $, $$, esc, money, openModal, toast } from '../dom.js';

const TABS = [
  { id: 'upgrade', name: 'Апгрейд' },
  { id: 'tradeup', name: 'Контракт' },
  { id: 'covert', name: 'Нож' },
  { id: 'stickers', name: 'Наклейки' },
];

// Выбор сохраняется между перерисовками и переходами по вкладкам
const picked = { tradeup: [], covert: [], upgrade: [], stickers: [] };
let upMult = 2, upTarget = null;

const nameOf = (id) => { const it = getItem(id); return it.n + (it.ph ? ` (${it.ph})` : ''); };
const pct = (p) => (p >= 0.1 ? (p * 100).toFixed(1) : (p * 100).toFixed(2)).replace(/\.?0+$/, '') + '%';

export function renderCraft(root, [tab = 'upgrade']) {
  if (!TABS.some((t) => t.id === tab)) tab = 'upgrade';
  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px"><h2 style="margin:0">Крафт</h2></div>
  <div class="tabs seg4">${TABS.map((t) => `<button class="${t.id === tab ? 'on' : ''}" data-tab="${t.id}">${t.name}</button>`).join('')}</div>
  <div id="craft"></div>`;
  root.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) location.hash = 'craft/' + b.dataset.tab;
  });
  const el = $('#craft', root);
  if (tab === 'tradeup' || tab === 'covert') return tradeupView(el, tab === 'covert');
  if (tab === 'upgrade') return upgradeView(el);
  return stickersView(el);
}

// Модалка с результатом крафта — как окно дропа
function resultModal(inst, price, title, again) {
  const it = getItem(inst.id);
  const { weapon, skin } = splitName(it);
  const w = wearIndex(inst.fl);
  sfx.reveal(Math.min(it.r, 4));
  openModal(`<div class="mute" style="text-align:center">${esc(title)}</div>
    <div class="drop ${it.r === 4 && it.k !== 3 ? 'rare' : ''}" style="--rc:${rarityColor(it)}">
      <img src="${esc(imgUrl(it.img, 360))}" alt="">
      <div class="dn">${specialTag(inst)}${esc(weapon)}<br>${esc(skin || '★ Ванильный')}</div>
      <div class="dw">${esc(rarityName(it))}${w >= 0 ? ` · ${esc(WEARS[w].name)} · ${inst.fl.toFixed(6)}` : ''}</div>
      <div class="dp">${money(price)}</div>
    </div>
    <div class="row"><button class="btn ghost" data-a="look">Осмотреть</button><button class="btn" data-a="ok">${esc(again)}</button></div>`,
  (box, close) => box.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'ok') close();
    if (a === 'look') { const i = getState().inv.find((x) => x.uid === inst.uid); close(); if (i) showItem(i); }
  }));
  if (it.r === 4 && it.k !== 3) toast('★ Нож или перчатки!', 'gold');
}

// Слоты: заполненные — картинка с рамкой редкости, пустые — номер
function slotsHtml(insts, need) {
  return `<div class="slots">${Array.from({ length: need }, (_, i) => {
    const x = insts[i];
    if (!x) return `<div class="slot">${i + 1}</div>`;
    const it = getItem(x.id);
    const w = wearIndex(x.fl);
    return `<div class="slot full" style="--rc:${rarityColor(it)}" data-rm="${esc(x.uid)}" title="${esc(nameOf(x.id))}">
      <img src="${esc(imgUrl(it.img, 128))}" alt="" onerror="this.style.visibility='hidden'"><small>${w >= 0 ? WEARS[w].short : ''}${x.st ? ' ST' : ''}</small></div>`;
  }).join('')}</div>`;
}

// Список исходов с шансами и ценами
function outcomesHtml(outcomes, priceFn, wearFn = () => '') {
  return `<div class="outcomes">${outcomes.map((o) => {
    const it = getItem(o.id);
    return `<div style="--rc:${rarityColor(it)}"><span title="${esc(nameOf(o.id))}">${esc(nameOf(o.id))}${wearFn(o.id)}</span>
      <span class="zt">${money(priceFn(o.id))}</span><b>${pct(o.p)}</b></div>`;
  }).join('')}</div>`;
}

// ---------- Контракты ----------

function tradeupView(el, covert) {
  const key = covert ? 'covert' : 'tradeup';
  const need = covert ? TRADEUP.covertCount : TRADEUP.count;
  let rarity = -1;

  el.innerHTML = `<div class="craft">
    <div class="panel">
      <div class="row spread"><h3 style="margin:0">Твои предметы</h3>
        ${covert ? '' : `<select id="rar"><option value="-1">Все редкости</option>${[0, 1, 2].map((r) => `<option value="${r}">${esc(RARITIES[r].name)}</option>`).join('')}</select>`}
      </div>
      <div class="mute" style="font-size:13px;margin:6px 0 10px">${covert
        ? 'Пять «Тайных» предметов из кейсов → нож или перчатки из тех же кейсов.'
        : 'Десять предметов одной редкости → один предмет следующей редкости из их коллекций.'} Нажми на предмет, чтобы положить его в контракт.</div>
      <div class="pickgrid"><div class="items" id="pick"></div></div>
    </div>
    <div class="panel">
      <h3>${covert ? 'Нож из «Тайных»' : 'Контракт'}</h3>
      <div id="slots"></div>
      <div class="stat-row" id="stats"></div>
      <div class="row" style="margin-bottom:10px">
        <button class="btn sm" id="ideasBtn">Подобрать</button>
        <button class="btn ghost sm" id="auto">Дешёвыми</button>
        <button class="btn ghost sm" id="clear">Очистить</button>
      </div>
      <div id="ideas"></div>
      <div id="outs"></div>
      <div class="mute" id="err" style="margin:10px 0;font-size:14px"></div>
      <button class="btn big" id="sign" style="width:100%">Подписать контракт</button>
    </div>
  </div>`;

  const invMap = () => new Map(getState().inv.map((x) => [x.uid, x]));
  const current = () => { const m = invMap(); picked[key] = picked[key].filter((u) => m.has(u) && !m.get(u).lock); return picked[key].map((u) => m.get(u)); };

  // Подходящие для добавления: та же редкость и тот же StatTrak, что у первого
  const candidates = () => {
    const cur = current();
    const used = new Set(picked[key]);
    const first = cur[0] && getItem(cur[0].id);
    return getState().inv.filter((x) => {
      if (used.has(x.uid) || !tradeupEligible(x, covert)) return false;
      const it = getItem(x.id);
      if (first) return it.r === first.r && !!x.st === !!cur[0].st;
      return rarity < 0 || it.r === rarity;
    });
  };

  const draw = () => {
    const cur = current();
    const check = tradeupPreview(picked[key], covert);
    const cand = candidates().map((x) => ({ x, p: priceOf(x) })).sort((a, b) => a.p - b.p);
    $('#pick', el).innerHTML = cand.length
      ? cand.slice(0, 200).map(({ x, p }) => itemCard(x, { price: p, cls: 'pick', attrs: `data-uid="${esc(x.uid)}"` })).join('')
      : `<div class="empty">${cur.length ? 'Больше подходящих предметов нет' : covert ? 'Нет «Тайных» предметов из кейсов. <a href="#cases">Открой кейсы</a>' : 'Нет подходящих предметов. <a href="#cases">Открой кейсы</a>'}</div>`;
    $('#slots', el).innerHTML = slotsHtml(cur, need);
    const cost = cur.reduce((a, x) => a + priceOf(x), 0);
    const outPrice = (id) => priceOf({ id, fl: outcomeFloat(id, check.norm), st: check.st && !!getItem(id).st });
    const ev = check.outcomes.reduce((a, o) => a + o.p * outPrice(o.id), 0);
    const profit = check.outcomes.reduce((a, o) => a + (outPrice(o.id) > cost ? o.p : 0), 0);
    $('#stats', el).innerHTML = cur.length
      ? `<span>Вклад <b>${money(cost)}</b></span><span>В среднем <b>${money(ev)}</b></span><span>Шанс окупиться <b>${pct(profit)}</b></span>`
      : '';
    const wearFn = (id) => { const f = outcomeFloat(id, check.norm); const w = wearIndex(f); return w >= 0 ? ` · ${WEARS[w].short} ${f.toFixed(3)}` : ''; };
    $('#outs', el).innerHTML = check.outcomes.length ? outcomesHtml(check.outcomes, outPrice, wearFn) : '';
    $('#err', el).textContent = check.ok ? '' : check.error;
    $('#sign', el).disabled = !check.ok;
    $('#clear', el).disabled = !cur.length;
  };
  draw();
  const unsub = subscribe(draw);

  $('#rar', el)?.addEventListener('change', (e) => { rarity = +e.target.value; draw(); });
  $('#pick', el).addEventListener('click', (e) => {
    const u = e.target.closest('[data-uid]')?.dataset.uid;
    if (!u) return;
    if (picked[key].length >= need) { sfx.error(); return toast(`В контракте уже ${need} предметов`, 'bad'); }
    picked[key].push(u); sfx.click(); draw();
  });
  $('#slots', el).addEventListener('click', (e) => {
    const u = e.target.closest('[data-rm]')?.dataset.rm;
    if (u) { picked[key] = picked[key].filter((x) => x !== u); sfx.click(); draw(); }
  });
  $('#clear', el).addEventListener('click', () => { picked[key] = []; draw(); });
  // Подбор: до трёх готовых наборов из инвентаря, тап кладёт набор в контракт
  let ideas = [];
  const WHY = { profit: 'Выгоднее всего', chance: 'Выше шанс окупиться', cheap: 'Самый дешёвый' };
  const showIdeas = (on) => {
    $('#ideas', el).innerHTML = !on ? '' : ideas.length ? `<div class="ideas">${ideas.map((x, i) => `<button data-i="${i}" style="--rc:${RARITIES[x.r].color}">
        <b>${WHY[x.why]}</b><small class="mute">${esc(RARITIES[x.r].name)}${x.st ? ' · StatTrak™' : ''}</small>
        <span>Вклад ${money(x.cost)} → в среднем <i class="${x.ev >= x.cost ? 'up' : 'down'}">${money(x.ev)}</i></span><span>Окупится: ${pct(x.win)}</span></button>`).join('')}</div>`
      : `<div class="mute" style="margin-bottom:10px;font-size:14px">Пока не из чего: нужно ${need} ${covert ? '«Тайных» предметов' : 'предметов одной редкости'} без замка и избранного.</div>`;
  };
  $('#ideasBtn', el).addEventListener('click', () => { ideas = tradeupIdeas(covert); sfx.click(); showIdeas(true); });
  $('#ideas', el).addEventListener('click', (e) => {
    const x = ideas[e.target.closest('[data-i]')?.dataset.i];
    if (!x) return;
    picked[key] = [...x.uids]; sfx.toggle(); showIdeas(false); draw();
  });
  $('#auto', el).addEventListener('click', () => {
    let cand = candidates().map((x) => ({ x, p: priceOf(x) })).sort((a, b) => a.p - b.p);
    if (!picked[key].length && cand.length) {
      // Без выбранных — берём редкость и StatTrak самого дешёвого предмета, у которого хватает пары
      const groups = new Map();
      for (const c of cand) { const k = getItem(c.x.id).r + '|' + !!c.x.st; (groups.get(k) || groups.set(k, []).get(k)).push(c); }
      const full = [...groups.values()].filter((g) => g.length >= need);
      cand = full.length ? full.sort((a, b) => a[0].p - b[0].p)[0] : cand;
    }
    const first = cand[0]?.x;
    for (const c of cand) {
      if (picked[key].length >= need) break;
      if (!picked[key].length || (getItem(c.x.id).r === getItem(first.id).r && !!c.x.st === !!first.st)) picked[key].push(c.x.uid);
    }
    sfx.click(); draw();
  });
  $('#sign', el).addEventListener('click', async () => {
    try {
      $('#sign', el).disabled = true;
      sfx.open();
      const res = await signTradeup(picked[key], covert);
      picked[key] = [];
      resultModal(res.inst, res.price, 'Контракт подписан', 'Ещё контракт');
    } catch (err) { sfx.error(); toast(err.message, 'bad'); draw(); }
  });
  return unsub;
}

// ---------- Апгрейд ----------
// Как на кейс-сайтах: слева ставка, справа цель, большое кольцо шанса: сектор победы снизу, в его середине золотой «0»; ниже — «Мои предметы» и «Выбрать цель».

const RING_C = 2 * Math.PI * 40; // длина окружности дорожки кольца
// Сектор шириной share круга, серединой ровно внизу (0° у SVG-круга — справа, низ — 90°)
const arcTo = (el, share) => {
  el.setAttribute('stroke-dasharray', `${(RING_C * share).toFixed(3)} ${RING_C.toFixed(3)}`);
  el.setAttribute('transform', `rotate(${(90 - share * 180).toFixed(3)} 50 50)`);
  el.style.opacity = share ? 1 : 0;
};
const TICKS = Array.from({ length: 72 }, (_, i) => `<line x1="50" y1="${i % 6 ? 1.6 : 0.6}" x2="50" y2="3.6" transform="rotate(${i * 5} 50 50)"/>`).join('');

function upSlot(x, label, hint, extra = '') {
  if (!x) return `<div class="t">${label}</div><div class="hint">${hint}</div>`;
  const it = getItem(x.id);
  const { weapon, skin } = splitName(it);
  return `<div class="t">${label}</div>${extra}
    <div class="im" style="--rc:${rarityColor(it)}"><img src="${esc(imgUrl(it.img, 256))}" alt="" onerror="this.style.visibility='hidden'"></div>
    <div class="w">${it.sv ? 'Сувенир · ' : ''}${esc(weapon)}</div><div class="k">${esc(skin || '★ Ванильный')}</div><div><span class="p">${money(x.price)}</span></div>`;
}

function upgradeView(el) {
  let spinning = false, angle = 0, invQuery = '', tgQuery = '', invCheap = false, tgDesc = false, tab = 'inv', shownT = 60, cash = 0, lastResult = '', lastChance = 0;
  // lastChance — шанс последней прокрутки: сектор остаётся на кольце, чтобы было видно, куда попала стрелка
  const clearResult = () => { lastResult = ''; lastChance = 0; };

  el.innerHTML = `<div class="up-arena">
    <div class="duel">
      <div class="ring" id="ring">
        <svg viewBox="0 0 100 100">
          <defs><linearGradient id="rg" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="92"><stop offset="0" stop-color="#45e383"/><stop offset="1" stop-color="#14703a"/></linearGradient></defs>
          <g class="ticks">${TICKS}</g>
          <circle cx="50" cy="50" r="45.2" class="rim"/>
          <circle cx="50" cy="50" r="40" class="track"/>
          <circle id="arc" cx="50" cy="50" r="40" class="arc" stroke="url(#rg)"/>
          <circle id="zero" cx="50" cy="50" r="40" class="arc zero"/>
          <circle cx="50" cy="50" r="34.6" class="rim"/>
        </svg>
        <div class="ptr" id="ptr"><svg viewBox="0 0 20 22"><path d="M10 0 L20 22 L10 17 L0 22 Z"/></svg></div>
        <div class="c"><b id="pct">0%</b><small id="cap">шанс</small></div>
      </div>
      <button class="btn big upgo" id="go">Апгрейд</button>
      <div class="upres" id="res"></div>
      <div class="upslot" id="mine"></div>
      <div class="upslot" id="tgt"></div>
    </div>
    <div class="wears" id="wears"></div>
    <div class="mults" id="mults">${UPGRADE.multipliers.map((m) => `<button data-m="${m}">×${m}</button>`).join('')}</div>
    <div class="upcash" id="cash" hidden><span class="mute">Доплатить</span><input id="cashIn" type="number" inputmode="decimal" min="0" step="0.01" placeholder="$0" aria-label="Доплата">
      <button class="chip" data-to="0.5">до 50%</button><button class="chip" data-to="${UPGRADE.maxChance}">до ${UPGRADE.maxChance * 100}%</button><button class="chip" data-to="0">без</button></div>
  </div>
  <div class="tabs uptabs" id="utabs"><button data-t="inv">Мои предметы</button><button data-t="tg">Выбрать цель</button></div>
  <div class="uplists">
    <div class="uplist" data-l="inv"><h3>Мои предметы <span class="mute" id="invcnt"></span></h3>
      <div class="row toolbar"><input id="iq" placeholder="Поиск" style="flex:1"><button class="btn ghost sm" id="isort"></button></div>
      <div class="items small" id="inv"></div></div>
    <div class="uplist" data-l="tg"><h3>Выбрать цель</h3>
      <div class="row toolbar"><input id="tq" placeholder="Поиск скина" style="flex:1"><button class="btn ghost sm" id="tsort"></button></div>
      <div class="items small" id="tg"></div>
      <div class="row" style="justify-content:center;margin-top:10px"><button class="btn ghost sm" id="tmore" hidden>Показать ещё</button></div></div>
  </div>
  <div class="mute" style="font-size:12px;margin-top:12px;text-align:center">Шанс = ставка ÷ цена цели × ${Math.round((1 - UPGRADE.houseEdge) * 100)}%, не больше ${UPGRADE.maxChance * 100}%. У скинов с редкими паттернами (Case Hardened и т.п.) шанс чуть ниже. При проигрыше предметы и доплата сгорают.<br>Золотая полоска внизу — «0»: приз твой, и кольцо крутится ещё раз, уже на скин вдвое дороже. Попал — приз меняется на него, и снова крутим. Промах ничего не отнимает.</div>`;

  const ptr = $('#ptr', el);
  const setPtr = (a) => { ptr.style.transform = `rotate(${a}deg)`; };

  const current = () => {
    const m = new Map(getState().inv.map((x) => [x.uid, x]));
    picked.upgrade = picked.upgrade.filter((u) => m.has(u) && !m.get(u).lock);
    return picked.upgrade.map((u) => m.get(u));
  };
  const stake = () => current().reduce((a, x) => a + priceOf(x), 0);

  // Сколько доплатить, чтобы шанс стал c (не больше баланса и не дороже самой цели)
  const cashFor = (c) => {
    const items = stake(), tp = upTarget ? targetPrice(upTarget.id, upTarget.w) : 0;
    if (!tp || !items) return 0;
    const perDollar = upgradeOdds(tp / 1000, tp, upTarget.id) / (tp / 1000);
    return Math.max(0, Math.floor(Math.min(c / perDollar - items, tp - items - 0.01, getState().balance) * 100) / 100);
  };

  // «0» рисуем ровно по его шансу: 5% от зелёного сектора
  const drawRing = (chance) => {
    arcTo($('#arc', el), chance);
    arcTo($('#zero', el), chance * UPGRADE.zero.share);
    $('#cap', el).textContent = 'шанс';
    $('#pct', el).textContent = chance ? pct(chance) : '0%';
  };

  const drawArena = () => {
    const cur = current().map((x) => ({ x, p: priceOf(x) })).sort((a, b) => b.p - a.p);
    const items = cur.reduce((a, c) => a + c.p, 0);
    if (items > 0 && (!upTarget || upTarget.auto)) {
      const t = upgradeTarget(items, upMult);
      upTarget = t ? { id: t.id, w: t.w, auto: true } : null;
    }
    if (!items && upTarget?.auto) upTarget = null;
    $('#cash', el).hidden = !items || !upTarget;
    if (!items || !upTarget) cash = 0;
    const s = items ? items + cash : 0;
    const tp = upTarget ? targetPrice(upTarget.id, upTarget.w) : 0;
    const chance = s > 0 && tp > s ? upgradeOdds(s, tp, upTarget.id) : 0;
    const ok = chance >= UPGRADE.minChance;
    $('#mine', el).className = 'upslot' + (cur.length ? '' : ' empty');
    $('#mine', el).innerHTML = upSlot(cur[0] && { id: cur[0].x.id, price: s }, cash ? `Ставка + ${money(cash)}` : cur.length > 1 ? `Ставка · ${cur.length} шт` : "Ваша ставка", 'Выбери предметы ниже');
    const it = upTarget && getItem(upTarget.id);
    const wears = it && it.fmin >= 0 ? [0, 1, 2, 3, 4].filter((w) => wearRange(it, w)) : [];
    $('#tgt', el).className = 'upslot' + (upTarget ? '' : ' empty');
    $('#tgt', el).innerHTML = upSlot(upTarget && { id: upTarget.id, price: tp }, 'Цель', 'Выбери цель или множитель');
    $('#wears', el).innerHTML = wears.length > 1 ? `<span class="mute">Износ цели</span>${wears.map((w) => `<button class="${w === upTarget.w ? 'on' : ''}" data-w="${w}">${WEARS[w].short}</button>`).join('')}` : '';
    drawRing(ok ? chance : lastChance);
    $$('#mults button', el).forEach((b) => b.classList.toggle('on', !!upTarget?.auto && +b.dataset.m === upMult));
    $('#go', el).disabled = !ok || spinning;
    $('#go', el).textContent = ok ? `Апгрейд · ${pct(chance)}` : !s ? 'Выбери предметы' : !upTarget ? 'Выбери цель' : tp <= s ? 'Цель должна быть дороже ставки' : `Шанс меньше ${UPGRADE.minChance * 100}%`;
    $('#res', el).innerHTML = lastResult;
  };

  const drawInv = () => {
    const sel = new Set(picked.upgrade);
    const q = invQuery.toLowerCase();
    const list = getState().inv.filter((x) => !x.lock && getItem(x.id).n.toLowerCase().includes(q))
      .map((x) => ({ x, p: priceOf(x) })).sort((a, b) => (invCheap ? a.p - b.p : b.p - a.p));
    $('#invcnt', el).textContent = picked.upgrade.length ? `${picked.upgrade.length} / ${UPGRADE.maxItems}` : '';
    $('#isort', el).textContent = invCheap ? 'Цена ↑' : 'Цена ↓';
    $('#inv', el).innerHTML = list.length
      ? list.slice(0, 240).map(({ x, p }) => itemCard(x, { price: p, cls: 'pick' + (sel.has(x.uid) ? ' sel' : ''), attrs: `data-uid="${esc(x.uid)}"` })).join('')
      : `<div class="empty">${getState().inv.length ? 'Ничего не найдено' : 'Инвентарь пуст. <a href="#cases">Открой кейс</a>'}</div>`;
  };

  const drawTargets = () => {
    const s = stake();
    const all = upgradeTargets(s, tgQuery);
    if (tgDesc) all.reverse();
    $('#tsort', el).textContent = tgDesc ? 'Шанс ↑' : 'Шанс ↓';
    const list = all.slice(0, shownT);
    $('#tg', el).innerHTML = list.length ? list.map((t) => {
      const on = upTarget && upTarget.id === t.id;
      return itemCard({ id: t.id, fl: t.w >= 0 ? (wearRange(getItem(t.id), t.w)[0] + wearRange(getItem(t.id), t.w)[1]) / 2 : -1 },
        { price: t.price, showFloat: false, cls: 'pick' + (on ? ' sel' : ''), attrs: `data-t="${esc(t.id)}" data-w="${t.w}"` })
        .replace('<img', s ? `<span class="chip">${pct(t.chance)}</span><img` : '<img');
    }).join('') : `<div class="empty">${s ? 'Нет подходящих целей' : 'Сначала выбери предметы для ставки'}</div>`;
    $('#tmore', el).hidden = all.length <= shownT;
  };

  const drawTabs = () => {
    $$('#utabs button', el).forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    $$('.uplist', el).forEach((l) => l.classList.toggle('on', l.dataset.l === tab));
  };

  const draw = () => { if (spinning) return; drawArena(); drawInv(); drawTargets(); };
  drawTabs(); draw();
  const unsub = subscribe(draw);

  const setCash = (v) => { cash = Math.max(0, Math.min(getState().balance, Math.round((+v || 0) * 100) / 100)); clearResult(); $('#ring', el).className = 'ring'; drawArena(); };
  $('#cashIn', el).addEventListener('input', (e) => { if (!spinning) setCash(e.target.value); });
  $('#cash', el).addEventListener('click', (e) => {
    const t = e.target.closest('[data-to]');
    if (!t || spinning) return;
    setCash(+t.dataset.to ? cashFor(+t.dataset.to) : 0);
    $('#cashIn', el).value = cash || '';
    sfx.click();
  });
  $('#utabs', el).addEventListener('click', (e) => { const t = e.target.closest('[data-t]')?.dataset.t; if (t) { tab = t; sfx.click(); drawTabs(); } });
  $('#iq', el).addEventListener('input', (e) => { invQuery = e.target.value; drawInv(); });
  $('#isort', el).addEventListener('click', () => { invCheap = !invCheap; drawInv(); });
  $('#tq', el).addEventListener('input', (e) => { tgQuery = e.target.value; shownT = 60; drawTargets(); });
  $('#tsort', el).addEventListener('click', () => { tgDesc = !tgDesc; shownT = 60; drawTargets(); });
  $('#tmore', el).addEventListener('click', () => { shownT += 60; drawTargets(); });
  $('#inv', el).addEventListener('click', (e) => {
    const u = e.target.closest('[data-uid]')?.dataset.uid;
    if (!u || spinning) return;
    if (picked.upgrade.includes(u)) picked.upgrade = picked.upgrade.filter((x) => x !== u);
    else if (picked.upgrade.length >= UPGRADE.maxItems) { sfx.error(); return toast(`Не больше ${UPGRADE.maxItems} предметов`, 'bad'); }
    else picked.upgrade.push(u);
    if (upTarget?.auto) upTarget = null;
    clearResult(); $('#ring', el).className = 'ring';
    sfx.click(); draw();
  });
  $('#tg', el).addEventListener('click', (e) => {
    const c = e.target.closest('[data-t]');
    if (!c || spinning) return;
    upTarget = { id: c.dataset.t, w: +c.dataset.w, auto: false };
    clearResult(); $('#ring', el).className = 'ring';
    sfx.click(); draw();
    if (matchMedia('(max-width:900px)').matches) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#mults', el).addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (!m || spinning) return;
    if (!stake()) { sfx.error(); return toast('Сначала выбери предметы для ставки', 'bad'); }
    upMult = +m; upTarget = null; clearResult(); sfx.click(); draw();
  });
  $('#wears', el).addEventListener('click', (e) => {
    const w = e.target.closest('[data-w]')?.dataset.w;
    if (w === undefined || spinning) return;
    upTarget = { ...upTarget, w: +w, auto: false }; sfx.click(); draw();
  });

  let raf = 0, timer = 0;
  // Стрелка: turns оборотов и остановка на угле to (от низа кольца по часовой); тик на каждые 15°
  const spinTo = (to, turns, ms, done) => {
    const from = ((angle % 360) + 360) % 360, end = 360 * turns + to, t0 = performance.now();
    let last = Math.floor(from / 15);
    const step = (now) => {
      const k = Math.min(1, Math.max(0, now - t0) / ms);
      angle = from + (end - from) * (1 - Math.pow(1 - k, 3));
      setPtr(angle);
      const st = Math.floor(angle / 15);
      if (st !== last) { last = st; sfx.tick(); }
      if (k < 1) raf = requestAnimationFrame(step); else done();
    };
    raf = requestAnimationFrame(step);
  };
  $('#go', el).addEventListener('click', async () => {
    if (spinning || !upTarget) return;
    let res;
    const target = { ...upTarget };
    spinning = true; // до вызова api: иначе подписчик стора перерисует пустую арену посреди прокрутки
    holdProgress();
    try { res = await upgrade(picked.upgrade, target.id, target.w, cash); } catch (err) { spinning = false; releaseProgress(); sfx.error(); return toast(err.message, 'bad'); }
    picked.upgrade = [];
    cash = 0; $('#cashIn', el).value = '';
    $('#go', el).disabled = true;
    $('#ring', el).className = 'ring';
    clearResult();
    $('#res', el).textContent = '';
    lastChance = res.chance;
    drawRing(res.chance); // сектор — ровно по шансу, с которым считали: рыночная цена могла сдвинуться после выбора
    const ring = $('#ring', el);
    const ups = (res.series || []).filter((x) => x.win).length;
    const finish = () => {
      spinning = false;
      ring.className = 'ring ' + (res.win ? 'win' : 'lose');
      if (res.win) {
        lastResult = `<span class="up">Апгрейд удался!</span>`;
        upTarget = null;
        resultModal(res.inst, res.price, res.copies > 1 ? 'Выпал «0» · забираешь две такие' : ups ? `«0» и ${ups} ${ups === 1 ? 'докрутка' : 'докрутки'} подряд` : res.zero ? 'Выпал «0» · приз твой' : `Апгрейд удался · шанс был ${pct(res.chance)}`, 'Дальше');
      } else {
        sfx.error();
        lastResult = `<span class="down">Не повезло · шанс был ${pct(res.chance)}</span>`;
        upTarget = target.auto ? null : target;
      }
      draw();
      setTimeout(releaseProgress, 1200);
    };
    // Серия после «0»: в слоте цели — новый скин вдвое дороже, в слоте ставки — то, что уже выиграно. cur — выигранное
    const slot = (id, x, label) => { $(id, el).className = 'upslot'; $(id, el).innerHTML = upSlot(x, label, ''); };
    const respin = (i, cur) => {
      const r = res.series?.[i];
      if (!r) return finish();
      ring.className = 'ring zrun';
      arcTo($('#arc', el), UPGRADE.zero.chance); arcTo($('#zero', el), 0);
      $('#pct', el).textContent = pct(UPGRADE.zero.chance);
      $('#cap', el).textContent = 'шанс';
      slot('#mine', cur, 'Уже твоё');
      slot('#tgt', r, r.copy ? 'Вторая такая же' : 'Крутим на');
      $('#wears', el).innerHTML = '';
      $('#res', el).innerHTML = `<span class="zt">${r.copy ? 'Вдвое дороже ничего нет. Крутим на вторую такую же' : `Крутим на скин за ${money(r.price)}`}</span>`;
      spinTo(r.angle, 3, UPGRADE.zero.spinMs, () => {
        ring.className = 'ring zrun ' + (r.win ? 'win' : 'lose');
        if (r.win) { sfx.reveal(3); slot('#mine', r, 'Уже твоё'); $('#res', el).innerHTML = `<span class="up">${r.copy ? 'Есть! Забираешь две' : 'Есть! Приз стал дороже'}</span>`; } else { sfx.error(); $('#res', el).innerHTML = '<span class="zt">Мимо. Выигранное остаётся</span>'; }
        timer = setTimeout(() => respin(i + 1, r.win ? r : cur), 1100);
      });
    };
    const first = { id: target.id, price: targetPrice(target.id, target.w) };
    spinTo(res.angle, 4, UPGRADE.spinMs, () => {
      if (!res.zero) return finish();
      sfx.reveal(4);
      ring.className = 'ring zhit';
      $('#pct', el).textContent = '0'; $('#cap', el).textContent = 'крутим дальше';
      $('#res', el).innerHTML = '<span class="zt">Выпал «0»!</span>';
      timer = setTimeout(() => respin(0, first), 1100);
    });
  });

  return () => { unsub(); clearTimeout(timer); cancelAnimationFrame(raf); spinning = false; releaseProgress(); };
}

// ---------- Наклейки ----------

function stickersView(el) {
  const need = STICKERS.craftCount;
  el.innerHTML = `
  <div class="panel" style="margin-bottom:12px">
    <h3>Капсулы с наклейками</h3>
    <div class="mute" style="font-size:13px;margin-bottom:10px">Открываются без ключа. Наклейки клеятся на оружие в окне осмотра предмета — до ${STICKERS.slots} штук, каждая добавляет к цене оружия часть своей стоимости.</div>
    <div class="grid">${capsules().map((c) => `<a class="case" href="#case/${esc(c.id)}">
      <img src="${esc(imgUrl(c.img, 256))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <div class="nm">${esc(c.n)}</div><div class="pr">${money(caseCost(c))}</div></a>`).join('')}</div>
  </div>
  <div class="craft">
    <div class="panel">
      <h3>Твои наклейки</h3>
      <div class="mute" style="font-size:13px;margin-bottom:10px">Нажми, чтобы положить в крафт. Долгое нажатие или «Осмотреть» — чтобы наклеить.</div>
      <div class="pickgrid"><div class="items" id="pick"></div></div>
    </div>
    <div class="panel">
      <h3>Крафт наклеек ${need} → 1</h3>
      <div class="mute" style="font-size:13px;margin-bottom:10px">${need} наклеек одной редкости → одна наклейка следующей редкости из тех же капсул.</div>
      <div id="slots"></div>
      <div id="outs"></div>
      <div class="mute" id="err" style="margin:10px 0;font-size:14px"></div>
      <div class="row"><button class="btn ghost" id="look">Осмотреть первую</button><button class="btn" id="go" style="flex:1">Скрафтить</button></div>
    </div>
  </div>`;

  const current = () => {
    const m = new Map(getState().inv.map((x) => [x.uid, x]));
    picked.stickers = picked.stickers.filter((u) => m.has(u) && !m.get(u).lock);
    return picked.stickers.map((u) => m.get(u));
  };

  const draw = () => {
    const cur = current();
    const used = new Set(picked.stickers);
    const first = cur[0] && getItem(cur[0].id);
    const list = getState().inv.filter((x) => getItem(x.id).k === 3 && !used.has(x.uid))
      .map((x) => ({ x, p: priceOf(x), dim: first && getItem(x.id).r !== first.r })).sort((a, b) => a.dim - b.dim || a.p - b.p);
    $('#pick', el).innerHTML = list.length
      ? list.map(({ x, p, dim }) => itemCard(x, { price: p, cls: 'pick' + (dim ? ' used' : ''), attrs: `data-uid="${esc(x.uid)}"` })).join('')
      : '<div class="empty">Наклеек пока нет — открой капсулу выше</div>';
    $('#slots', el).innerHTML = slotsHtml(cur, need);
    const check = stickerCraftPreview(picked.stickers);
    $('#outs', el).innerHTML = check.outcomes.length ? outcomesHtml(check.outcomes, (id) => priceOf({ id, fl: -1 })) : '';
    $('#err', el).textContent = check.ok ? '' : check.error;
    $('#go', el).disabled = !check.ok;
    $('#look', el).disabled = !cur.length;
  };
  draw();
  const unsub = subscribe(draw);

  $('#pick', el).addEventListener('click', (e) => {
    const u = e.target.closest('[data-uid]')?.dataset.uid;
    if (!u) return;
    if (picked.stickers.length >= need) { sfx.error(); return toast(`Уже ${need} наклеек`, 'bad'); }
    picked.stickers.push(u); sfx.click(); draw();
  });
  $('#pick', el).addEventListener('contextmenu', (e) => {
    const u = e.target.closest('[data-uid]')?.dataset.uid;
    const inst = u && getState().inv.find((x) => x.uid === u);
    if (inst) { e.preventDefault(); showItem(inst); }
  });
  $('#slots', el).addEventListener('click', (e) => {
    const u = e.target.closest('[data-rm]')?.dataset.rm;
    if (u) { picked.stickers = picked.stickers.filter((x) => x !== u); sfx.click(); draw(); }
  });
  $('#look', el).addEventListener('click', () => { const c = current()[0]; if (c) showItem(c); });
  $('#go', el).addEventListener('click', async () => {
    try {
      const res = await craftStickers(picked.stickers);
      picked.stickers = [];
      resultModal(res.inst, res.price, 'Крафт наклеек', 'Дальше');
    } catch (err) { sfx.error(); toast(err.message, 'bad'); }
  });
  return unsub;
}


