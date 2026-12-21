// Обмен и подарки: #trade (входящие), #trade/out (мои предложения), #trade/new (найти игрока), #trade/new/<id> (собрать обмен или подарок).
// Всё проходит через сервер: вещи списываются сразу, получатель забирает их при следующем заходе.

import { TELEGRAM_BOT, TRADE } from '../../config.js';
import { getItem } from '../../core/catalog.js';
import {
  findPlayers, friendList, isOnline, myBattleId, playerCard, playerInventory, priceOf, sendGift, tradeAccept, tradeCancel, tradeCreate, tradeList, tradable,
} from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { avatar, nameHtml, playerRow, rankBadge } from '../components/player.js';
import { $, confirmModal, esc, money, toast } from '../dom.js';

const TABS = [
  { id: 'in', name: 'Входящие' },
  { id: 'out', name: 'Мои' },
  { id: 'new', name: 'Создать' },
];


async function run(fn, ok) {
  try { const r = await fn(); ok?.(r); return r; } catch (err) { sfx.error(); toast(err.message, 'bad'); return null; }
}

export function renderTrade(root, [tab = 'in', partner]) {
  if (!TABS.some((t) => t.id === tab)) tab = 'in';
  root.innerHTML = `<div class="sec"><h2>Обмен</h2><span class="sub">Подарки и обмен скинами с друзьями</span></div>
  <div class="tabs" id="xtabs">${TABS.map((t) => `<button data-t="${t.id}" class="${t.id === tab ? 'on' : ''}">${t.name}<i class="dot"></i></button>`).join('')}</div>
  <div id="xv"></div>`;
  $('#xtabs', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (b) location.hash = b.dataset.t === 'in' ? 'trade' : 'trade/' + b.dataset.t;
  });
  const el = $('#xv', root);
  if (!isOnline()) {
    el.innerHTML = `<div class="panel offline"><b>Обмен работает только в Telegram</b>
      <p class="mute">Вещи передаются через общий сервер, а он узнаёт игроков по аккаунту Telegram.</p>
      <a class="btn" href="https://t.me/${esc(TELEGRAM_BOT)}?startapp" target="_blank" rel="noopener">Открыть в Telegram</a></div>`;
    return;
  }
  if (tab === 'new') return partner ? composeView(el, Number(partner)) : searchView(el);
  return listView(el, tab, root);
}

// ---------- списки предложений ----------

const STATUS = { open: 'Ждёт ответа', accepted: 'Состоялся', declined: 'Отклонён', cancelled: 'Отменён', expired: 'Истёк' };

function side(title, part) {
  const items = part.items || [];
  return `<div class="xside"><small class="mute">${title}</small>
    ${items.length ? `<div class="items small">${items.filter((x) => getItem(x.id)).map((x) => itemCard(x, { price: priceOf(x) })).join('')}</div>` : ''}
    ${part.money ? `<div class="xmoney">${money(part.money)}</div>` : ''}
    ${!items.length && !part.money ? '<div class="mute">Ничего</div>' : ''}
    <div class="xsum mute">Итого по рынку: ${money(items.reduce((a, x) => a + (getItem(x.id) ? priceOf(x) : 0), 0) + (part.money || 0))}</div></div>`;
}

function tradeCard(t, me) {
  const incoming = t.to.id === me;
  const other = incoming ? t.from : t.to;
  return `<div class="panel xcard ${t.status}">
    <div class="xhead"><b>${incoming ? `${esc(other.name)} предлагает обмен` : `Тебе → ${esc(other.name)}`}</b><span class="tag ${t.status === 'accepted' ? 'up' : t.status === 'open' ? '' : 'mute'}">${STATUS[t.status] || esc(t.status)}</span></div>
    <div class="xsides">
      ${side(incoming ? 'Ты получишь' : 'Ты отдаёшь', t.give)}
      <div class="xarrow" aria-hidden="true">⇄</div>
      ${side(incoming ? 'Ты отдашь' : 'Ты получишь', t.want)}
    </div>
    ${t.status === 'open' ? `<div class="row xbtns">${incoming
      ? `<button class="btn" data-acc="${esc(t.id)}">Принять</button><button class="btn red" data-dec="${esc(t.id)}">Отклонить</button>`
      : `<button class="btn ghost" data-dec="${esc(t.id)}">Отменить</button>`}</div>` : ''}
  </div>`;
}

function listView(el, tab, root) {
  el.innerHTML = '<div class="empty">Загружаем…</div>';
  const me = myBattleId();
  let alive = true;
  const load = async () => {
    if (document.hidden) return;
    try {
      const { rows } = await tradeList();
      if (!alive) return;
      const inc = rows.filter((t) => t.to.id === me), out = rows.filter((t) => t.from.id === me);
      root.querySelector('[data-t="in"]').classList.toggle('ready', inc.some((t) => t.status === 'open'));
      const list = tab === 'out' ? out : inc;
      el.innerHTML = list.length ? list.map((t) => tradeCard(t, me)).join('')
        : `<div class="empty">${tab === 'out' ? 'Ты пока ничего не предлагал.' : 'Предложений пока нет.'}<br><a class="btn" href="#trade/new" style="margin-top:14px">Новый обмен</a></div>`;
    } catch (err) { if (alive) el.innerHTML = `<div class="empty">${esc(err.message)}</div>`; }
  };
  el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-acc]');
    if (a) {
      if (!(await confirmModal('Принять обмен? Вещи поменяются сразу.', 'Принять'))) return;
      await run(() => tradeAccept(a.dataset.acc), () => { sfx.coins(); toast('Обмен состоялся', 'gold'); });
      return load();
    }
    const d = e.target.closest('[data-dec]');
    if (d) { await run(() => tradeCancel(d.dataset.dec), () => { sfx.toggle(); toast(tab === 'out' ? 'Предложение отменено, вещи вернулись' : 'Отклонено'); }); load(); }
  });
  load();
  const t = setInterval(load, 10000);
  return () => { alive = false; clearInterval(t); };
}

// ---------- выбор игрока ----------

function searchView(el) {
  el.innerHTML = `<div class="panel">
    <p class="mute" style="margin:0 0 10px">Найди друга по нику в Telegram или по имени. Он должен хоть раз открыть игру.</p>
    <div class="findrow toolbar"><input id="xq" placeholder="@ник или имя" aria-label="Ник или имя" autocomplete="off"></div>
    <div id="xres"></div>
  </div>`;
  let timer = 0, friends = '';
  const pickRows = (rows) => `<div class="tlist">${rows.map((r) => playerRow(r, { href: `#trade/new/${r.id}`, tail: '<span class="btn sm">Выбрать</span>' })).join('')}</div>`;
  // Пока ничего не ищут — друзья под рукой
  friendList().then((d) => {
    if (d.friends.length) friends = `<h3>Друзья</h3>${pickRows(d.friends)}`;
    if (!$('#xq', el)?.value.trim() && $('#xres', el)) $('#xres', el).innerHTML = friends;
  }).catch(() => {});
  $('#xq', el).addEventListener('input', (e) => {
    clearTimeout(timer);
    const q = e.target.value.trim();
    timer = setTimeout(async () => {
      if (q.replace(/^@/, '').length < 2) { $('#xres', el).innerHTML = friends; return; }
      try {
        const rows = await findPlayers(q);
        $('#xres', el).innerHTML = rows.length ? pickRows(rows)
          : '<div class="empty">Никого не нашли</div>';
      } catch (err) { $('#xres', el).innerHTML = `<div class="empty">${esc(err.message)}</div>`; }
    }, 300);
  });
  $('#xq', el).focus();
}

// ---------- собрать обмен или подарок ----------

function composeView(el, partnerId) {
  const give = new Set(), want = new Set();
  let theirs = null, who = null, giveMoney = 0, wantMoney = 0, qMine = '', qTheirs = '';
  el.innerHTML = '<div class="empty">Загружаем инвентарь…</div>';

  const match = (x, q) => !q || getItem(x.id).n.toLowerCase().includes(q.toLowerCase());
  const grid = (list, set, attr, q) => {
    const shown = list.filter((x) => getItem(x.id) && match(x, q));
    return shown.length
      ? `<div class="items small xpick">${shown.slice(0, 120).map((x) => itemCard(x, { price: x.price ?? priceOf(x), cls: 'pick ' + (set.has(x.uid) ? 'sel' : ''), attrs: `${attr}="${esc(x.uid)}"` })).join('')}</div>`
      : '<div class="mute xempty">Пусто</div>';
  };

  const total = (list, set, m) => list.filter((x) => set.has(x.uid)).reduce((a, x) => a + (x.price ?? priceOf(x)), 0) + m;

  const draw = () => {
    if (!theirs) return;
    const mine = tradable().sort((a, b) => priceOf(b) - priceOf(a));
    const gift = !want.size && !wantMoney;
    const empty = !give.size && !giveMoney;
    el.innerHTML = `<div class="panel xwho">${avatar(who)}<div><span class="tnm">${nameHtml(who)}</span><div>${rankBadge(who.rank)}</div></div><a class="btn sm ghost" href="#trade/new">Другой игрок</a></div>
    <div class="xcompose">
      <div class="panel">
        <div class="row spread"><h3 style="margin:0">Ты отдаёшь</h3><span class="mute">${give.size}/${TRADE.maxItems} · ${money(total(mine, give, giveMoney))}</span></div>
        <div class="row xm"><span class="mute">Деньги</span><input id="gm" type="number" min="0" step="0.01" inputmode="decimal" value="${giveMoney || ''}" placeholder="0"><small class="mute">у тебя ${money(getState().balance)}</small></div>
        <div class="findrow toolbar"><input id="qm" placeholder="Поиск" value="${esc(qMine)}" aria-label="Поиск в своём инвентаре"></div>
        ${grid(mine, give, 'data-g', qMine)}
      </div>
      <div class="panel">
        <div class="row spread"><h3 style="margin:0">Ты получаешь</h3><span class="mute">${want.size}/${TRADE.maxItems} · ${money(total(theirs, want, wantMoney))}</span></div>
        <div class="row xm"><span class="mute">Деньги</span><input id="wm" type="number" min="0" step="0.01" inputmode="decimal" value="${wantMoney || ''}" placeholder="0"></div>
        <div class="findrow toolbar"><input id="qt" placeholder="Поиск" value="${esc(qTheirs)}" aria-label="Поиск в инвентаре друга"></div>
        ${grid(theirs, want, 'data-w', qTheirs)}
      </div>
    </div>
    <div class="xgo panel">
      <p class="mute">${gift ? 'Ничего не просишь взамен — это подарок, он придёт другу сразу.' : 'Твои вещи уйдут сразу и будут ждать ответа. Если друг откажется или не ответит за 3 дня, они вернутся.'}</p>
      <button class="btn big" id="xsend" ${empty ? 'disabled' : ''}>${gift ? 'Подарить' : 'Предложить обмен'}</button>
    </div>`;
  };

  // Перерисовка без потери фокуса в полях поиска и сумм
  const redraw = (focusId) => {
    const pos = focusId && document.getElementById(focusId)?.selectionStart;
    draw();
    if (focusId) { const f = document.getElementById(focusId); f?.focus(); try { f?.setSelectionRange(pos, pos); } catch { /* number input */ } }
  };

  el.addEventListener('click', async (e) => {
    const g = e.target.closest('[data-g]'), w = e.target.closest('[data-w]');
    const toggle = (set, u) => {
      if (set.has(u)) set.delete(u);
      else if (set.size >= TRADE.maxItems) { sfx.error(); return toast(`Не больше ${TRADE.maxItems} предметов`, 'bad'); }
      else set.add(u);
      sfx.toggle();
      draw();
    };
    if (g) return toggle(give, g.dataset.g);
    if (w) return toggle(want, w.dataset.w);
    if (e.target.closest('#xsend')) {
      const gift = !want.size && !wantMoney;
      const what = `${give.size ? `${give.size} шт.` : ''}${give.size && giveMoney ? ' и ' : ''}${giveMoney ? money(giveMoney) : ''}`;
      if (!(await confirmModal(gift ? `Подарить ${who.name}: ${what}?` : `Отправить ${who.name} предложение обмена?`, gift ? 'Подарить' : 'Отправить'))) return;
      const btn = $('#xsend', el);
      btn.disabled = true;
      const r = gift
        ? await run(() => sendGift(partnerId, [...give], giveMoney), () => { sfx.coins(); toast(`Подарок отправлен: ${who.name}`, 'gold'); })
        : await run(() => tradeCreate(partnerId, { uids: [...give], money: giveMoney }, { uids: [...want], money: wantMoney }), () => { sfx.coin(); toast('Предложение отправлено'); });
      if (r) location.hash = gift ? 'trade' : 'trade/out';
      else btn.disabled = false;
    }
  });
  el.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'gm') giveMoney = Math.max(0, Math.round((+e.target.value || 0) * 100) / 100);
    else if (id === 'wm') wantMoney = Math.max(0, Math.round((+e.target.value || 0) * 100) / 100);
    else if (id === 'qm') qMine = e.target.value;
    else if (id === 'qt') qTheirs = e.target.value;
    else return;
    redraw(id);
  });

  Promise.all([playerCard(partnerId), playerInventory(partnerId)]).then(([p, inv]) => {
    who = p; theirs = inv;
    draw();
  }).catch((err) => { el.innerHTML = `<div class="empty">${esc(err.message)}</div>`; });

  const unsub = subscribe(() => {
    // Своё состояние поменялось (например, пришёл подарок) — убираем пропавшие предметы из выбора
    const have = new Set(tradable().map((x) => x.uid));
    for (const u of give) if (!have.has(u)) give.delete(u);
  });
  return () => unsub();
}
