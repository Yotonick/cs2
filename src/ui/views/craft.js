// Крафт: контракты 10→1, контракт 5 «Тайных» → нож/перчатки, апгрейд с колесом шанса, наклейки (капсулы, крафт 5→1).
// Вся логика — в state/api.js; здесь только выбор предметов и анимации.

import { RARITIES, WEARS, getItem, imgUrl, rarityName, splitName, wearIndex, wearRange } from '../../core/catalog.js';
import { outcomeFloat } from '../../core/craft.js';
import { STICKERS, TRADEUP, UPGRADE } from '../../config.js';
import {
  capsules, caseCost, craftStickers, priceOf, searchSkins, signTradeup, stickerCraftPreview, targetPrice,
  tradeupEligible, tradeupPreview, upgrade, upgradeOdds, upgradeTarget,
} from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { showItem } from '../components/inspect.js';
import { $, $$, esc, money, openModal, toast } from '../dom.js';

const TABS = [
  { id: 'tradeup', name: 'Контракт 10→1' },
  { id: 'covert', name: 'Контракт на нож' },
  { id: 'upgrade', name: 'Апгрейд' },
  { id: 'stickers', name: 'Наклейки' },
];

// Выбор сохраняется между перерисовками и переходами по вкладкам
const picked = { tradeup: [], covert: [], upgrade: [], stickers: [] };
let upMult = 2, upTarget = null;

const nameOf = (id) => { const it = getItem(id); return it.n + (it.ph ? ` (${it.ph})` : ''); };
const pct = (p) => (p >= 0.1 ? (p * 100).toFixed(1) : (p * 100).toFixed(2)).replace(/\.?0+$/, '') + '%';

export function renderCraft(root, [tab = 'tradeup']) {
  if (!TABS.some((t) => t.id === tab)) tab = 'tradeup';
  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px"><h2 style="margin:0">Крафт</h2></div>
  <div class="tabs">${TABS.map((t) => `<button class="${t.id === tab ? 'on' : ''}" data-tab="${t.id}">${t.name}</button>`).join('')}</div>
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
    <div class="drop ${it.r === 4 && it.k !== 3 ? 'rare' : ''}" style="--rc:${RARITIES[it.r].color}">
      <img src="${esc(imgUrl(it.img, 360))}" alt="">
      <div class="dn">${inst.st ? '<span class="stt">StatTrak™</span> ' : ''}${esc(weapon)}<br>${esc(skin || '★ Ванильный')}</div>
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
    return `<div class="slot full" style="--rc:${RARITIES[it.r].color}" data-rm="${esc(x.uid)}" title="${esc(nameOf(x.id))}">
      <img src="${esc(imgUrl(it.img, 128))}" alt="" onerror="this.style.visibility='hidden'"><small>${w >= 0 ? WEARS[w].short : ''}${x.st ? ' ST' : ''}</small></div>`;
  }).join('')}</div>`;
}

// Список исходов с шансами и ценами
function outcomesHtml(outcomes, priceFn, wearFn = () => '') {
  return `<div class="outcomes">${outcomes.map((o) => {
    const it = getItem(o.id);
    return `<div style="--rc:${RARITIES[it.r].color}"><span title="${esc(nameOf(o.id))}">${esc(nameOf(o.id))}${wearFn(o.id)}</span>
      <span class="gold">${money(priceFn(o.id))}</span><b>${pct(o.p)}</b></div>`;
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
      <h3>Контракт ${covert ? '5 «Тайных» → ★' : '10 → 1'}</h3>
      <div id="slots"></div>
      <div class="stat-row" id="stats"></div>
      <div class="row" style="margin-bottom:10px">
        <button class="btn ghost sm" id="auto">Заполнить дешёвыми</button>
        <button class="btn ghost sm" id="clear">Очистить</button>
      </div>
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

function dialSvg(chance) {
  const r = 46, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="${r}" fill="none" stroke="#2c3136" stroke-width="7"/>
    <circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--act)" stroke-width="7" stroke-dasharray="${(c * chance).toFixed(2)} ${c.toFixed(2)}"/>
  </svg>`;
}

function upgradeView(el) {
  let spinning = false, angle = 0, query = '', sortCheap = false;

  el.innerHTML = `<div class="craft">
    <div class="panel">
      <div class="row spread"><h3 style="margin:0">Ставка</h3><button class="btn ghost sm" id="usort">Сначала дорогие</button></div>
      <div class="mute" style="font-size:13px;margin:6px 0 10px">Выбери до ${UPGRADE.maxItems} предметов. Чем дороже цель относительно ставки, тем меньше шанс. При проигрыше предметы сгорают.</div>
      <div class="pickgrid"><div class="items" id="pick"></div></div>
    </div>
    <div class="panel" style="text-align:center">
      <div class="dial" id="dial"><div id="arc"></div><div class="needle" id="needle"></div><div class="ctr"><span id="chance">0%</span><small>шанс</small></div></div>
      <div class="stat-row" style="justify-content:center" id="ustats"></div>
      <div class="mults" id="mults">${UPGRADE.multipliers.map((m) => `<button data-m="${m}">×${m}</button>`).join('')}</div>
      <div id="target"></div>
      <details style="margin:8px 0;text-align:left"><summary class="mute">Выбрать цель вручную</summary>
        <input id="tq" placeholder="Поиск скина" style="width:100%;margin:8px 0">
        <div class="outcomes" id="tlist"></div>
      </details>
      <button class="btn big" id="go" style="width:100%;margin-top:8px">Апгрейд</button>
    </div>
  </div>`;

  const needle = $('#needle', el);
  const setNeedle = (a) => { needle.style.transform = `rotate(${180 + a}deg)`; };
  setNeedle(angle);

  const current = () => {
    const m = new Map(getState().inv.map((x) => [x.uid, x]));
    picked.upgrade = picked.upgrade.filter((u) => m.has(u) && !m.get(u).lock);
    return picked.upgrade.map((u) => m.get(u));
  };
  const stake = () => current().reduce((a, x) => a + priceOf(x), 0);

  const draw = () => {
    if (spinning) return;
    const sel = new Set(picked.upgrade);
    const list = getState().inv.filter((x) => !x.lock).map((x) => ({ x, p: priceOf(x) })).sort((a, b) => (sortCheap ? a.p - b.p : b.p - a.p));
    $('#pick', el).innerHTML = list.length
      ? list.slice(0, 240).map(({ x, p }) => itemCard(x, { price: p, cls: 'pick' + (sel.has(x.uid) ? ' sel' : ''), attrs: `data-uid="${esc(x.uid)}"` })).join('')
      : '<div class="empty">Инвентарь пуст. <a href="#cases">Открой кейс</a></div>';
    $('#usort', el).textContent = sortCheap ? 'Сначала дешёвые' : 'Сначала дорогие';
    const s = stake();
    if (s > 0 && (!upTarget || upTarget.auto)) {
      const t = upgradeTarget(s, upMult);
      upTarget = t ? { id: t.id, w: t.w, auto: true } : null;
    }
    const tp = upTarget ? targetPrice(upTarget.id, upTarget.w) : 0;
    const chance = s > 0 && tp > s ? upgradeOdds(s, tp) : 0;
    const ok = chance >= UPGRADE.minChance;
    $('#arc', el).innerHTML = dialSvg(chance);
    $('#chance', el).textContent = ok ? pct(chance) : '—';
    $('#ustats', el).innerHTML = `<span>Ставка <b>${money(s)}</b></span>${upTarget ? `<span>Цель <b>${money(tp)}</b></span><span>×<b>${s ? (tp / s).toFixed(2) : '—'}</b></span>` : ''}`;
    $$('#mults button', el).forEach((b) => b.classList.toggle('on', !!upTarget?.auto && +b.dataset.m === upMult));
    if (upTarget) {
      const it = getItem(upTarget.id);
      const { weapon, skin } = splitName(it);
      const wears = it.fmin >= 0 ? [0, 1, 2, 3, 4].filter((w) => wearRange(it, w)) : [];
      $('#target', el).innerHTML = `<div class="target" style="--rc:${RARITIES[it.r].color}">
        <img src="${esc(imgUrl(it.img, 128))}" alt="">
        <div><div class="mute" style="font-size:13px">${esc(weapon)}</div><b>${esc(skin || '★ Ванильный')}</b>
          <div class="gold">${money(tp)}</div>
          ${wears.length > 1 ? `<div class="mults" style="justify-content:flex-start;margin:6px 0 0">${wears.map((w) => `<button class="${w === upTarget.w ? 'on' : ''}" data-w="${w}">${WEARS[w].short}</button>`).join('')}</div>` : ''}
        </div></div>`;
    } else $('#target', el).innerHTML = '<div class="mute">Выбери предметы для ставки</div>';
    $('#go', el).disabled = !ok;
    $('#go', el).textContent = ok ? `Апгрейд · ${pct(chance)}` : !s ? 'Апгрейд' : tp <= s ? 'Цель должна быть дороже ставки' : `Шанс меньше ${UPGRADE.minChance * 100}% — выбери цель дешевле`;
  };

  const drawTargets = () => {
    const s = stake();
    const l = searchSkins(query, 40).filter((r) => r.price > s && getItem(r.id).k !== 3 && (!s || upgradeOdds(s, r.price) >= UPGRADE.minChance));
    $('#tlist', el).innerHTML = l.length ? l.map((r) => {
      const it = getItem(r.id);
      return `<div style="--rc:${RARITIES[it.r].color};cursor:pointer" data-t="${esc(r.id)}"><span>${esc(nameOf(r.id))}</span><span class="gold">${money(r.price)}</span><b>${s ? pct(upgradeOdds(s, r.price)) : ''}</b></div>`;
    }).join('') : '<div class="mute">Ничего не найдено</div>';
  };

  draw();
  drawTargets();
  const unsub = subscribe(draw);

  $('#usort', el).addEventListener('click', () => { sortCheap = !sortCheap; draw(); });
  $('#pick', el).addEventListener('click', (e) => {
    const u = e.target.closest('[data-uid]')?.dataset.uid;
    if (!u || spinning) return;
    if (picked.upgrade.includes(u)) picked.upgrade = picked.upgrade.filter((x) => x !== u);
    else if (picked.upgrade.length >= UPGRADE.maxItems) { sfx.error(); return toast(`Не больше ${UPGRADE.maxItems} предметов`, 'bad'); }
    else picked.upgrade.push(u);
    if (upTarget?.auto) upTarget = null;
    sfx.click(); draw(); drawTargets();
  });
  $('#mults', el).addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (!m || spinning) return;
    upMult = +m; upTarget = null; sfx.click(); draw();
  });
  $('#target', el).addEventListener('click', (e) => {
    const w = e.target.closest('[data-w]')?.dataset.w;
    if (w === undefined || spinning) return;
    upTarget = { ...upTarget, w: +w, auto: false }; sfx.click(); draw();
  });
  $('#tq', el).addEventListener('input', (e) => { query = e.target.value; drawTargets(); });
  $('#tlist', el).addEventListener('click', (e) => {
    const id = e.target.closest('[data-t]')?.dataset.t;
    if (!id || spinning) return;
    const it = getItem(id);
    upTarget = { id, w: it.fmin < 0 ? -1 : [2, 1, 0, 3, 4].find((w) => wearRange(it, w)), auto: false };
    sfx.click(); draw();
  });

  let raf = 0;
  $('#go', el).addEventListener('click', async () => {
    if (spinning || !upTarget) return;
    let res;
    try { res = await upgrade(picked.upgrade, upTarget.id, upTarget.w); } catch (err) { sfx.error(); return toast(err.message, 'bad'); }
    picked.upgrade = [];
    spinning = true;
    $('#go', el).disabled = true;
    // Стрелка: несколько оборотов и остановка на выпавшем угле, с тиками на каждые 15°
    const from = angle % 360, to = 360 * 4 + res.angle, t0 = performance.now();
    let lastStep = Math.floor(from / 15);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / UPGRADE.spinMs);
      const e = 1 - Math.pow(1 - k, 3);
      angle = from + (to - from) * e;
      setNeedle(angle);
      const st = Math.floor(angle / 15);
      if (st !== lastStep) { lastStep = st; sfx.tick(); }
      if (k < 1) { raf = requestAnimationFrame(step); return; }
      spinning = false;
      upTarget = null;
      if (res.win) resultModal(res.inst, res.price, `Апгрейд удался · шанс был ${pct(res.chance)}`, 'Дальше');
      else { sfx.error(); toast(`Не повезло · шанс был ${pct(res.chance)}`, 'bad'); }
      draw(); drawTargets();
    };
    raf = requestAnimationFrame(step);
  });

  return () => { unsub(); cancelAnimationFrame(raf); spinning = false; };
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


