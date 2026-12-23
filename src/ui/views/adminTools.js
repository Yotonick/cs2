// Админка: вкладки «Ивенты», «Рассылка», «Экономика», «Слив». Только владельцу, всё считает сервер.

import { BOOSTS } from '../../config.js';
import { activeBoosts, adminEcon, adminLimit, adminLive, adminLiveStart, adminLiveStop, adminLosers, adminPings, broadcast, broadcastCount, caseName, findCase, happyHour, limitedLeft, limitedRules, todayLimited } from '../../state/api.js';
import { avatar, nameHtml } from '../components/player.js';
import { crateArt } from '../components/crate.js';
import { boostText } from '../components/boosts.js';
import { sfx } from '../../audio/sfx.js';
import { caseOptions } from './adminGive.js';
import { $, confirmModal, duration, esc, money, toast } from '../dom.js';

const fail = (el) => (e) => { el.innerHTML = `<div class="panel"><span class="mute">${esc(e.message)}</span></div>`; };
const clock = (t) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' });
const TIMES = [[30, '30 минут'], [60, '1 час'], [180, '3 часа'], [720, '12 часов'], [1440, '1 день'], [4320, '3 дня'], [10080, '7 дней']];

// ---------- ивенты ----------

export function eventsTab(el) {
  let kind = 'xp', x = 2;
  const h = happyHour();
  el.innerHTML = `<div class="panel"><h3>Сейчас идёт</h3><div id="bl"></div></div>
    <div class="panel"><h3>Запустить ивент</h3>
      <div class="achips" id="bk"><button class="chip" data-k="xp">⚡ Больше опыта</button><button class="chip" data-k="sale">🏷 Скидка на кейсы</button><button class="chip" data-k="luck">🍀 Удача в кейсе</button></div>
      <div id="bx" style="margin-top:10px"></div>
      <label class="fl">Сколько длится<select id="bm">${TIMES.map(([m, t]) => `<option value="${m}" ${m === 60 ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="check" style="margin-top:12px"><input type="checkbox" id="bs"> Рассказать всем сообщением</label>
      <button class="btn wide" id="bgo">Запустить</button></div>
    <div class="panel" id="alim"></div>
    <div class="panel"><h3>Счастливый час</h3><p class="mute" style="margin:0">Включается сам каждый день. Сегодня: ${clock(h.from)}–${clock(h.until)} по Москве, кейс «${esc(caseName(h.case))}».</p></div>`;
  const drawLimit = () => {
    const { perDay, perHand } = limitedRules(), left = limitedLeft() ?? perDay, c = todayLimited();
    $('#alim', el).innerHTML = `<h3>Лимитка дня</h3><div class="alim">${crateArt(c)}<div><b>${esc(c.n)}</b><div class="mute">Открыли ${perDay - left} из ${perDay}</div><div class="prog"><i style="width:${((perDay - left) / perDay) * 100}%"></i></div></div></div>
      <form class="alimf" id="alf" autocomplete="off"><label class="fl">Партия на день<input name="perDay" type="number" inputmode="numeric" min="1" max="10000" value="${perDay}" required></label>
      <label class="fl">В одни руки<input name="perHand" type="number" inputmode="numeric" min="1" max="10000" value="${perHand}" required></label><button class="btn">Сохранить</button></form>
      <div class="mute" style="font-size:12px;margin-top:8px">Действует сразу, и на сегодня тоже. Меняется в полночь по Москве.</div>`;
  };
  el.addEventListener('submit', async (e) => {
    if (e.target.id !== 'alf') return;
    e.preventDefault();
    try { await adminLimit(+e.target.perDay.value, +e.target.perHand.value); sfx.coin(); toast('Лимитка обновлена', 'gold'); drawLimit(); } catch (err) { sfx.error(); toast(err.message, 'bad'); }
  });
  const drawList = () => {
    const l = activeBoosts();
    $('#bl', el).innerHTML = l.length ? l.map((b) => `<div class="prow b3"><b>${esc(boostText(b))}</b><span class="mute">ещё ${duration(b.until - Date.now())}</span>${b.happy ? '<span class="mute">сам</span>' : `<button class="btn ghost sm" data-stop="${esc(b.id)}">Стоп</button>`}</div>`).join('') : '<div class="mute">Ничего не запущено</div>';
  };
  const drawForm = () => {
    el.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === kind));
    $('#bx', el).innerHTML = kind === 'luck' ? `<label class="fl">Кейс<select id="bc">${caseOptions()}</select></label><div class="mute" style="font-size:13px;margin-top:6px">Предмет дороже кейса выпадает чаще: примерно 35% вместо 29%.</div>`
      : `<div class="achips">${BOOSTS[kind].x.map((v) => `<button class="chip ${v === x ? 'on' : ''}" data-x="${v}">${kind === 'xp' ? 'x' + v : v + '%'}</button>`).join('')}</div>`;
  };
  el.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k) { kind = k; x = BOOSTS[k].x?.[0]; return drawForm(); }
    const v = e.target.closest('[data-x]')?.dataset.x;
    if (v) { x = +v; return drawForm(); }
    try {
      const stop = e.target.closest('[data-stop]')?.dataset.stop;
      if (stop) { await adminLiveStop(stop); sfx.toggle(); toast('Ивент остановлен'); return drawList(); }
      const go = e.target.closest('#bgo');
      if (!go) return;
      go.disabled = true;
      try {
        const minutes = +$('#bm', el).value, c = $('#bc', el)?.value, tell = $('#bs', el).checked;
        await adminLiveStart({ kind, x, case: c, minutes });
        sfx.coins(); drawList();
        const name = boostText({ kind, x, case: c });
        toast(`Запущено: ${name}`, 'gold');
        if (tell) {
          const r = await broadcast('all', `${name}!\nДействует ${TIMES.find(([m]) => m === minutes)[1]}. Заходи, пока не закончилось.`);
          toast(`Рассказали: ${r.n}, из них бот написал ${r.bot}`, 'gold');
        }
      } finally { go.disabled = false; }
    } catch (err) { sfx.error(); toast(err.message, 'bad'); }
  });
  drawForm(); drawList(); drawLimit();
  adminLive().then(drawList).catch((e) => toast(e.message, 'bad'));
  const t = setInterval(() => { if (el.isConnected && $('#bl', el)) drawList(); else clearInterval(t); }, 1000);
}

// ---------- рассылка ----------

// Как сообщение будет выглядеть у игрока в Telegram (первая строка жирная — как в server/bot.js → ownerText)
export function botPreview(pic, text, comment = '', button = '🎮 Открыть игру') {
  if (!text.trim()) return '';
  const [a, ...rest] = text.trim().split('\n'), body = rest.join('\n').trim();
  return `<div class="tgp">${pic ? `<img src="${import.meta.env.BASE_URL}bot/${pic}.jpg" alt="">` : ''}<p>${body ? `<b>${esc(a.trim())}</b>\n\n${esc(body)}` : esc(a)}</p>${comment ? `<q>💬 ${esc(comment)}</q>` : ''}</div><div class="tgb">${esc(button)}</div>`;
}

const PINGS = { friend: 'Заявки в друзья', accept: 'Заявку приняли', battle: 'Вызовы на батл', result: 'Батл сыгран', trade: 'Предложения обмена', tradeYes: 'Обмен состоялся', gift: 'Подарки', weekly: 'Недельный дроп', sleep: 'Скучаем', admin: 'Твои выдачи и письма', news: 'Рассылки' };
const pingsHtml = ({ rows, off }) => `<h3>Сколько написал бот</h3>
  ${rows.length ? `<div class="png mute"><span></span><small>сегодня</small><small>7 дней</small><small>не дошло</small></div>${rows.map((r) => `<div class="png"><b>${esc(PINGS[r.key] || r.key)}</b><span>${r.today}</span><span>${r.n}</span><span class="${r.failed ? 'down' : 'mute'}">${r.failed}</span></div>`).join('')}` : '<div class="mute">Пока ничего</div>'}
  <div class="mute" style="font-size:13px;margin-top:10px">Выключили: от друзей ${off.pings || 0}, напоминания ${off.tips || 0} из ${off.total}. «Не дошло» — игрок не разрешил боту писать или заблокировал его.</div>`;

const GROUPS = [['all', 'Все'], ['new', 'Новички', 'пришли за 7 дней'], ['sleep', 'Пропали', 'не заходили 7 дней'], ['top', 'Топ-10', 'самые дорогие инвентари']];

export function sendTab(el) {
  let group = 'all', n = null;
  el.innerHTML = `<div class="panel amsg"><h3>Рассылка</h3>
    <div class="achips" id="sg">${GROUPS.map(([id, t, d]) => `<button class="chip" data-g="${id}">${t}${d ? ` <small class="mute">${d}</small>` : ''}</button>`).join('')}</div>
    <textarea id="st" maxlength="1000" placeholder="Первая строка станет заголовком" style="margin-top:12px"></textarea><div id="spv"></div>
    <div class="mute" id="sn" style="font-size:13px;margin-top:6px">Считаем…</div>
    <button class="btn wide" id="sgo">Отправить</button>
    <div class="mute" style="font-size:12px;margin-top:8px">Каждый получит сообщение от бота и карточку в игре. Бот может писать только тем, кто это разрешил.</div></div>
    <div class="panel" id="spg"><h3>Сколько написал бот</h3><span class="mute">Загружаем…</span></div>`;
  $('#st', el).addEventListener('input', (e) => { $('#spv', el).innerHTML = botPreview('news', e.target.value); });
  adminPings().then((r) => { $('#spg', el).innerHTML = pingsHtml(r); }).catch((e) => { $('#spg .mute', el).textContent = e.message; });
  const count = async () => {
    el.querySelectorAll('[data-g]').forEach((b) => b.classList.toggle('on', b.dataset.g === group));
    n = null; $('#sn', el).textContent = 'Считаем…';
    const g = group;
    try { const k = await broadcastCount(g); if (g === group) { n = k; $('#sn', el).textContent = `Получателей: ${k}`; } } catch (e) { $('#sn', el).textContent = e.message; }
  };
  let busy = false;
  el.addEventListener('click', async (e) => {
    const g = e.target.closest('[data-g]')?.dataset.g;
    if (g && !busy) { group = g; return count(); }
    if (!e.target.closest('#sgo') || busy) return;
    const text = $('#st', el).value.trim();
    if (!text) return toast('Напиши текст сообщения', 'bad');
    if (!n) return toast('В этой группе никого нет', 'bad');
    if (!(await confirmModal(`Отправить сообщение игрокам: ${n}? Вернуть его будет нельзя.`, 'Отправить'))) return;
    const btn = $('#sgo', el);
    busy = true; btn.disabled = true;
    let done = 0;
    try {
      const r = await broadcast(group, text, (k) => { done = k; $('#sn', el).textContent = `Отправлено ${k} из ${n}`; });
      sfx.coins(); toast(`Готово: ${r.n}, из них бот написал ${r.bot}`, 'gold'); $('#st', el).value = ''; $('#spv', el).innerHTML = '';
    } catch (err) { sfx.error(); toast(`${err.message}. Успели отправить: ${done}`, 'bad'); }
    busy = false; btn.disabled = false; count();
  });
  count();
}

// ---------- экономика ----------

const FLOW = {
  Кейсы: ['openCase'], Рынок: ['sell', 'buyListing', 'processMarket', 'placeOrder', 'cancelOrder'],
  'Мини-игры': ['playCoinflip', 'playRoulette', 'playScratch', 'playPlinko', 'minesStart', 'minesOpen', 'minesCashout', 'towerStart', 'towerPick', 'towerCashout', 'crashStart', 'crashPoll', 'crashCashout'],
  Бонусы: ['claimHourly', 'claimDaily', 'spinWheel', 'claimDailyTask', 'claimDailyBonus', 'claimWeekTask', 'claimWeekBonus', 'claimSeasonLevel', 'claimNews', 'claimAccess', 'claimCollection', 'claimGoal', 'prestige', 'rewards'],
  Кликер: ['clickBatch', 'claimAuto', 'buyClicker'], 'Доплата в апгрейде': ['upgrade'], Промокоды: ['promo', 'redeemPromo'], 'Стиль и бирки': ['buyCosmo', 'setNameTag'], Админка: ['admin'],
};
// Переводы между игроками и входы в батлы: деньги не появляются и не сгорают, показываем отдельно
const MOVES = ['gift', 'trade', 'battle'];

export function econTab(el) {
  let days = 7;
  el.innerHTML = `<div class="tabs seg4" id="ed" style="margin-bottom:12px"><button data-d="1">Сегодня</button><button data-d="7">7 дней</button><button data-d="30">30 дней</button></div><div id="ev"></div>`;
  const box = $('#ev', el);
  const draw = async () => {
    el.querySelectorAll('[data-d]').forEach((b) => b.classList.toggle('on', +b.dataset.d === days));
    box.innerHTML = '<div class="mute">Загружаем…</div>';
    try {
      const r = await adminEcon(days);
      if (!r.flows.length) { box.innerHTML = '<div class="panel"><span class="mute">Пока пусто. Учёт начинается с этого обновления.</span></div>'; return; }
      const known = Object.values(FLOW).flat();
      const groups = Object.entries(FLOW).concat([['Прочее', r.flows.map((f) => f.key).filter((k) => !known.includes(k) && !MOVES.includes(k))]]);
      const rows = groups.map(([name, keys]) => {
        const l = r.flows.filter((f) => keys.includes(f.key));
        return { name, plus: l.reduce((a, f) => a + f.plus, 0), minus: l.reduce((a, f) => a + f.minus, 0) };
      }).filter((x) => x.plus || x.minus);
      const P = rows.reduce((a, x) => a + x.plus, 0), M = rows.reduce((a, x) => a + x.minus, 0);
      const cases = r.cases.sort((a, b) => b.n - a.n);
      const sum = cases.reduce((a, c) => ({ n: a.n + c.n, minus: a.minus + c.minus, plus: a.plus + c.plus }), { n: 0, minus: 0, plus: 0 });
      const rtp = (c) => `${Math.round((c.plus / c.minus) * 100)}%`;
      const mv = r.flows.filter((f) => MOVES.includes(f.key)).reduce((a, f) => a + f.minus, 0);
      box.innerHTML = `<div class="stats">
          <div class="sc"><span>Пришло игрокам</span><b class="up">+${money(P)}</b></div><div class="sc"><span>Ушло у игроков</span><b class="down">−${money(M)}</b></div>
          <div class="sc"><span>Денег в игре стало</span><b>${P >= M ? 'больше' : 'меньше'} на ${money(Math.abs(P - M))}</b></div><div class="sc"><span>Подарки, обмены, батлы</span><b>${money(mv)}</b></div></div>
        <div class="panel"><h3>Откуда и куда</h3><table class="etab"><tr><th></th><th>Пришло</th><th>Ушло</th></tr>${rows.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.plus ? money(x.plus) : '—'}</td><td>${x.minus ? money(x.minus) : '—'}</td></tr>`).join('')}</table></div>
        <div class="panel"><h3>Окупаемость кейсов</h3>${cases.length ? `<table class="etab"><tr><th></th><th>Открыто</th><th>Потрачено</th><th>Вернулось</th></tr>
          <tr class="tot"><td>Все</td><td>${sum.n}</td><td>${money(sum.minus)}</td><td>${rtp(sum)}</td></tr>
          ${cases.slice(0, 40).map((c) => `<tr><td>${esc(caseName(c.key) || findCase(c.key)?.n || c.key)}</td><td>${c.n}</td><td>${money(c.minus)}</td><td>${rtp(c)}</td></tr>`).join('')}</table>
          <div class="mute" style="font-size:12px;margin-top:8px">Пока открытий мало, проценты скачут: один нож меняет всё. Верить можно примерно от 300 открытий.</div>` : '<span class="mute">Кейсы ещё не открывали</span>'}</div>
        ${r.byDay.length > 1 ? `<div class="panel"><h3>По дням</h3><table class="etab"><tr><th></th><th>Пришло</th><th>Ушло</th></tr>${r.byDay.slice().reverse().map((d) => `<tr><td>${esc(d.day.slice(8) + '.' + d.day.slice(5, 7))}</td><td>${money(d.plus)}</td><td>${money(d.minus)}</td></tr>`).join('')}</table></div>` : ''}`;
    } catch (e) { fail(box)(e); }
  };
  $('#ed', el).addEventListener('click', (e) => { const d = e.target.closest('[data-d]')?.dataset.d; if (d) { days = +d; draw(); } });
  draw();
}

// ---------- кто сколько слил ----------

const KINDS = { case: 'кейсы', upgrade: 'апгрейд', craft: 'крафт', game: 'мини-игры', battle: 'батлы', fee: 'комиссия' };
export const lossLine = (by) => Object.entries(KINDS).filter(([k]) => by[k]).sort((a, b) => Math.abs(by[b[0]]) - Math.abs(by[a[0]]))
  .map(([k, t]) => `${t} ${by[k] > 0 ? '−' : '+'}${money(Math.abs(by[k]))}`).join(' · ') || 'пока ничего';
export const lossSum = (x) => !x ? '<b class="mute">$0.00</b>' : `<b class="${x > 0 ? 'down' : 'up'}">${x > 0 ? '−' : '+'}${money(Math.abs(x))}</b>`;

export function losersTab(el) {
  el.innerHTML = '<div class="mute">Загружаем…</div>';
  adminLosers().then(({ rows }) => {
    el.innerHTML = `<div class="mute" style="margin-bottom:10px;font-size:13px">Сколько стоимости ушло в минус. Мини-игры посчитаны за всё время, остальное — с этого обновления. Видишь только ты.</div>
      <div class="tlist">${rows.map((r, i) => `<a class="trow ltop" href="#admin/${r.id}"><span class="tpl">${i + 1}</span>${avatar(r)}<span class="tnm">${nameHtml(r)}<small class="mute lk">${esc(lossLine(r.by))}</small></span><span class="tv">${lossSum(r.total)}</span></a>`).join('')}</div>`;
  }).catch(fail(el));
}
