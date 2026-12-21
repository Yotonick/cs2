// Рынок: кейсы и скины с графиками, покупка, свои лоты, ордера, портфель и лента новостей.
// #market/<вкладка>: cases | skins | lots | orders | portfolio

import { MARKET } from '../../config.js';
import { CASES, rarityName, WEARS, getItem, imgUrl, splitName, wearRange, rarityColor } from '../../core/catalog.js';
import {
  boxPrice, buyListing, cancelLot, cancelOrder, caseHistory, caseMarketStatus, itemHistory, listings, market,
  marketNews, placeOrder, portfolioHistory, priceOf, profitOf, searchSkins, wearPrice,
} from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { bigChart, changeHtml, sparkline } from '../components/chart.js';
import { fullName, itemCard } from '../components/itemCard.js';
import { $, esc, money, openModal, toast } from '../dom.js';

const TABS = [
  { id: 'cases', name: 'Кейсы' },
  { id: 'skins', name: 'Скины' },
  { id: 'lots', name: 'Мои лоты' },
  { id: 'orders', name: 'Ордера' },
  { id: 'portfolio', name: 'Портфель' },
];
const STATUS = { new: ['Новинка недели', 'up'], drop: ['В дропе', 'mute'], out: ['Не в дропе', 'down'] };
const TRADE = { sell: 'Продажа', buy: 'Покупка', lot: 'Лот продан', order: 'Ордер исполнен' };

let caseSel = null, skinQuery = '';

const nameOf = (id) => { const it = getItem(id); return it.n + (it.ph ? ` (${it.ph})` : ''); };

export function renderMarket(root, [tab = 'cases']) {
  if (!TABS.some((t) => t.id === tab)) tab = 'cases';
  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px">
    <h2 style="margin:0">Рынок</h2>
    <div class="mute" style="font-size:13px">Цены меняются каждые ${MARKET.tickMs / 60000} мин · комиссия: продажа ${MARKET.sellFee * 100}%, лот ${MARKET.listingFee * 100}%</div>
  </div>
  <div class="tabs">${TABS.map((t) => `<button class="${t.id === tab ? 'on' : ''}" data-tab="${t.id}">${t.name}</button>`).join('')}</div>
  <div class="mk">
    <div class="panel" id="main"></div>
    <div class="panel"><h3>Новости рынка</h3><div class="news" id="news"></div></div>
  </div>`;

  root.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) location.hash = 'market/' + b.dataset.tab;
  });

  const main = $('#main', root);
  let lastT = -1, lastNews = null;

  const drawNews = () => {
    const news = marketNews(30);
    if (lastNews !== null && news[0] && news[0].t !== lastNews) { sfx.news(); toast(news[0].text); }
    lastNews = news[0]?.t ?? null;
    $('#news', root).innerHTML = news.length ? news.map((n) => `<div style="border-left-color:${n.pct >= 0 ? 'var(--good)' : 'var(--bad)'}">
      <small>${new Date(n.t * MARKET.tickMs).toLocaleString('ru', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</small>${esc(n.text)}</div>`).join('')
      : '<div class="mute">Пока тихо</div>';
  };

  const VIEWS = { cases: drawCases, skins: drawSkins, lots: drawLots, orders: drawOrders, portfolio: drawPortfolio };
  const draw = (force = false) => {
    const T = market().T;
    if (T !== lastT) { drawNews(); lastT = T; force = true; }
    if (force) VIEWS[tab](main);
  };
  draw(true);
  // Состояние игрока меняется (продали лот, купили) — перерисовываем списки, но не поле поиска
  const unsub = subscribe(() => { if (tab !== 'skins' && tab !== 'cases') VIEWS[tab](main); });
  const timer = setInterval(() => draw(), 5000);
  return () => { unsub(); clearInterval(timer); };
}

// --- Кейсы ---

function drawCases(main) {
  const rows = CASES.map((c) => ({ c, h: caseHistory(c), st: caseMarketStatus(c) }));
  caseSel ??= rows[0].c.id;
  const sel = rows.find((r) => r.c.id === caseSel) || rows[0];
  const [label, cls] = STATUS[sel.st.status];
  main.innerHTML = `
    <div class="row spread"><h3 style="margin:0">${esc(sel.c.n)}</h3><span class="tag ${cls}">${label}${sel.st.status === 'out' ? ` · ${sel.st.weeksOut} нед.` : ''}</span></div>
    <div class="row" style="gap:16px;margin:6px 0"><b class="money" style="font-size:26px">${money(boxPrice(sel.c))}</b>${changeHtml(sel.h)} <span class="mute">за 12 ч</span>
      <a class="btn sm" href="#case/${esc(sel.c.id)}" style="margin-left:auto">Открыть кейс</a></div>
    ${bigChart(sel.h)}
    <p class="mute" style="font-size:13px">Ротация раз в неделю: ${MARKET.rotation.inDrop} кейсов в активном дропе дешевле, вне дропа кейс дорожает на ${MARKET.rotation.outGrowth * 100}% в неделю, «новинка недели» на пике спроса.</p>
    <div class="scroll-list">${rows.map(({ c, h, st }) => `
      <div class="series ${c.id === sel.c.id ? 'on' : ''}" data-case="${esc(c.id)}">
        <img src="${esc(imgUrl(c.img, 64))}" alt="" loading="lazy">
        <div><div>${esc(c.n)}</div><small class="${STATUS[st.status][1]}">${STATUS[st.status][0]}</small></div>
        ${sparkline(h)}
        <div style="text-align:right"><b class="money">${money(h[h.length - 1])}</b><br><small>${changeHtml(h)}</small></div>
      </div>`).join('')}</div>`;
  main.querySelector('.scroll-list').addEventListener('click', (e) => {
    const r = e.target.closest('[data-case]');
    if (!r) return;
    caseSel = r.dataset.case;
    const y = main.querySelector('.scroll-list').scrollTop;
    drawCases(main);
    main.querySelector('.scroll-list').scrollTop = y;
  });
}

// --- Скины ---

function drawSkins(main) {
  main.innerHTML = `
    <div class="row toolbar"><input id="sq" placeholder="Поиск скина, например Karambit или AK-47" value="${esc(skinQuery)}" style="flex:1"></div>
    <div class="scroll-list" id="sres"></div>`;
  const list = () => {
    const res = searchSkins(skinQuery, 60);
    $('#sres', main).innerHTML = res.length ? res.map(({ id, price }) => {
      const it = getItem(id), h = itemHistory({ id, fl: it.fmin < 0 ? -1 : (it.fmin + it.fmax) / 2 });
      return `<div class="series" data-id="${esc(id)}" style="--rc:${rarityColor(it)}">
        <img src="${esc(imgUrl(it.img, 64))}" alt="" loading="lazy">
        <div><div>${esc(nameOf(id))}</div><small style="color:var(--rc)">${esc(rarityName(it))}</small></div>
        ${sparkline(h)}
        <div style="text-align:right"><b class="money">${money(price)}</b><br><small>${changeHtml(h)}</small></div>
      </div>`;
    }).join('') : '<div class="empty">Ничего не нашлось</div>';
  };
  list();
  let deb;
  $('#sq', main).addEventListener('input', (e) => { skinQuery = e.target.value; clearTimeout(deb); deb = setTimeout(list, 200); });
  $('#sres', main).addEventListener('click', (e) => {
    const r = e.target.closest('[data-id]');
    if (r) showSkin(r.dataset.id);
  });
}

// Окно скина: график, предложения, ордер
export function showSkin(id) {
  const it = getItem(id);
  const { weapon, skin } = splitName(it);
  const wears = WEARS.map((w, i) => ({ i, w, r: wearRange(it, i) })).filter((x) => x.r);
  const html = () => {
    const ls = listings(id);
    const h = itemHistory({ id, fl: it.fmin < 0 ? -1 : (it.fmin + it.fmax) / 2 });
    return `<h3>${esc(weapon)} | ${esc(skin || '★')}</h3>
    ${bigChart(h, { h: 160 })}
    ${wears.length ? `<div class="wearprices">${wears.map(({ i, w }) => `<span><b>${w.short}</b> ${money(wearPrice(id, i))}</span>`).join('')}</div>` : ''}
    <h3 style="margin-top:14px;text-align:left">Предложения <small class="mute">обновляются раз в ${MARKET.listingsRefreshTicks * MARKET.tickMs / 60000} мин</small></h3>
    ${ls.length ? `<div class="items small">${ls.map((l) => itemCard(l.inst, { price: l.price, cls: 'pick', attrs: `data-buy="${esc(l.key)}"` })).join('')}</div>`
      : '<div class="empty">Всё раскупили, загляни позже</div>'}
    ${wears.length ? `<h3 style="margin-top:6px;text-align:left">Ордер на покупку</h3>
    <div class="row orderform">
      <select id="ow">${wears.map(({ i, w }) => `<option value="${i}">${esc(w.name)}</option>`).join('')}</select>
      <input id="op" type="number" min="0.03" step="0.01" placeholder="Цена">
      <button class="btn" data-a="order">Создать ордер</button>
    </div>
    <p class="mute" style="font-size:12.5px;text-align:left;margin:6px 0 0">Деньги резервируются сразу. Чем ближе цена к рынку, тем быстрее найдётся продавец. Отменить можно во вкладке «Ордера».</p>` : ''}
    <div class="row" style="margin-top:12px"><button class="btn ghost" data-a="close">Закрыть</button></div>`;
  };
  openModal(html(), (box, close) => {
    const setDefault = () => {
      const w = $('#ow', box), p = $('#op', box);
      if (w && p && !p.value) p.value = (wearPrice(id, +w.value) * 0.9).toFixed(2);
    };
    setDefault();
    box.addEventListener('change', (e) => { if (e.target.id === 'ow') { $('#op', box).value = ''; setDefault(); } });
    box.addEventListener('click', async (e) => {
      const buy = e.target.closest('[data-buy]');
      const a = e.target.closest('[data-a]')?.dataset.a;
      try {
        if (a === 'close') return close();
        if (buy) {
          const inst = await buyListing(id, buy.dataset.buy);
          sfx.coin();
          toast(`Куплено: ${fullName(inst)}`);
          box.innerHTML = html(); setDefault();
        }
        if (a === 'order') {
          await placeOrder(id, +$('#ow', box).value, $('#op', box).value);
          sfx.toggle();
          toast('Ордер создан');
          close();
        }
      } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    });
  }, { wide: true });
}

// --- Мои лоты ---

function drawLots(main) {
  const s = getState();
  main.innerHTML = `<h3>Мои лоты <span class="mute">(${s.lots.length}/${MARKET.lot.maxCount})</span></h3>
    <p class="mute" style="font-size:13px;margin-top:0">Выставить предмет можно из окна осмотра в инвентаре. Боты покупают тем охотнее, чем ближе цена к рынку. С проданного лота комиссия ${MARKET.listingFee * 100}%.</p>
    ${s.lots.length ? `<div class="trades">${s.lots.map((l) => {
      const mp = priceOf(l.inst), ratio = l.price / mp;
      return `<div class="trade"><span>${esc(fullName(l.inst))}</span>
        <span>${money(l.price)} <small class="${ratio <= 1.05 ? 'up' : ratio > 1.5 ? 'down' : 'mute'}">рынок ${money(mp)}</small></span>
        <button class="btn ghost sm" data-cancel="${esc(l.uid)}">Снять</button></div>`;
    }).join('')}</div>` : '<div class="empty">Лотов нет</div>'}`;
  main.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', async () => {
    try { await cancelLot(b.dataset.cancel); sfx.toggle(); toast('Лот снят, предмет вернулся в инвентарь'); } catch (err) { sfx.error(); toast(err.message, 'bad'); }
  }));
}

// --- Ордера ---

function drawOrders(main) {
  const s = getState();
  main.innerHTML = `<h3>Ордера на покупку <span class="mute">(${s.orders.length}/${MARKET.order.maxCount})</span></h3>
    <p class="mute" style="font-size:13px;margin-top:0">Создать ордер — во вкладке «Скины», в окне скина.</p>
    ${s.orders.length ? `<div class="trades">${s.orders.map((o) => `<div class="trade">
        <span>${esc(nameOf(o.id))} <small class="mute">${esc(WEARS[o.w].short)}</small></span>
        <span>${money(o.price)} <small class="mute">рынок ${money(wearPrice(o.id, o.w))}</small></span>
        <button class="btn ghost sm" data-cancel="${esc(o.uid)}">Отменить</button></div>`).join('')}</div>` : '<div class="empty">Ордеров нет</div>'}`;
  main.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', async () => {
    try { await cancelOrder(b.dataset.cancel); sfx.toggle(); toast('Ордер отменён, деньги вернулись'); } catch (err) { sfx.error(); toast(err.message, 'bad'); }
  }));
}

// --- Портфель ---

function drawPortfolio(main) {
  const s = getState();
  const h = portfolioHistory();
  const known = s.inv.map((x) => ({ x, p: profitOf(x) })).filter((v) => v.p);
  const sum = known.reduce((a, v) => a + v.p.diff, 0), was = known.reduce((a, v) => a + v.p.was, 0);
  const by = known.slice().sort((a, b) => b.p.diff - a.p.diff);
  const sg = (d) => `<span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : '−'}${money(Math.abs(d))}</span>`;
  const line = ({ x, p }) => `<div class="trade"><span>${esc(fullName(x))}</span>${sg(p.diff)}<small class="mute">было ${money(p.was)}, сейчас ${money(priceOf(x))}</small></div>`;
  const best = by.filter((v) => v.p.diff > 0).slice(0, 3), worst = by.filter((v) => v.p.diff < 0).slice(-3).reverse();
  main.innerHTML = `<h3>Стоимость инвентаря</h3>
    <div class="row" style="gap:16px;margin-bottom:6px"><b class="money" style="font-size:26px">${money(h[h.length - 1] || 0)}</b>${s.inv.length ? changeHtml(h) : ''} <span class="mute">за 12 ч, по текущему составу</span></div>
    ${s.inv.length ? bigChart(h) : '<div class="empty">Инвентарь пуст</div>'}
    ${known.length ? `<h3 style="margin-top:16px">Прибыль с момента получения</h3>
    <div class="row" style="gap:12px;margin-bottom:6px"><b style="font-size:22px">${sg(sum)}</b><span class="mute">${known.length} предм., было ${money(was)}</span></div>
    ${best.length ? `<h4>Выросли больше всего</h4><div class="trades">${best.map(line).join('')}</div>` : ''}
    ${worst.length ? `<h4>Подешевели больше всего</h4><div class="trades">${worst.map(line).join('')}</div>` : ''}` : ''}
    <h3 style="margin-top:16px">Последние сделки</h3>
    ${s.trades.length ? `<div class="trades">${s.trades.slice(0, 30).map((t) => `<div class="trade">
      <span>${TRADE[t.type]} · ${esc(nameOf(t.id))}</span>
      <span class="${t.type === 'buy' || t.type === 'order' ? 'down' : 'up'}">${t.type === 'buy' || t.type === 'order' ? '−' : '+'}${money(t.price)}</span>
      <small class="mute">${new Date(t.t).toLocaleString('ru', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</small></div>`).join('')}</div>`
      : '<div class="empty">Сделок пока не было</div>'}`;
}
