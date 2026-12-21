// Мини-игры на виртуальные деньги: краш, коинфлип, рулетка цветов, скретч-билеты; мины, башня и плинко — в gamesRounds.js. Исход решает state/api.js в момент ставки,
// здесь — только ставка и анимация. Пока крутится анимация, баланс в шапке не спойлерит результат.

import { CLICKER, GAMES } from '../../config.js';
import { minesView, plinkoView, towerView } from './gamesRounds.js';
import { autoStatus, buyClicker, claimAuto, click, clickAmount, clickerPrice, crashCashout, crashStart, crashState, playCoinflip, playRoulette, playScratch } from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { scratchLayer } from '../components/scratch.js';
import { sfx } from '../../audio/sfx.js';
import { holdBalance, releaseBalance } from '../header.js';
import { $, esc, money, toast } from '../dom.js';

const TABS = [
  { id: 'clicker', name: 'Кликер' },
  { id: 'crash', name: 'Краш' },
  { id: 'coinflip', name: 'Монетка' },
  { id: 'roulette', name: 'Рулетка' },
  { id: 'scratch', name: 'Скретч' },
  { id: 'mines', name: 'Мины' },
  { id: 'tower', name: 'Башня' },
  { id: 'plinko', name: 'Плинко' },
];

let bet = 1, autoCash = '';
const history = { crash: [], coinflip: [], roulette: [], scratch: [], mines: [], tower: [], plinko: [] };
const pushHist = (k, v) => { history[k].unshift(v); history[k].length = Math.min(history[k].length, 16); };

export function renderGames(root, [tab = 'crash']) {
  if (!TABS.some((t) => t.id === tab)) tab = 'crash';
  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px">
    <h2 style="margin:0">Игры</h2>
    <div class="mute" style="font-size:13px">Только виртуальные деньги симулятора</div>
  </div>
  <div class="tabs gtabs">${TABS.map((t) => `<button class="${t.id === tab ? 'on' : ''}" data-tab="${t.id}">${t.name}</button>`).join('')}</div>
  <div class="game" id="game"></div>`;
  root.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) location.hash = 'games/' + b.dataset.tab;
  });
  const el = $('#game', root);
  const stop = { clicker: clickerView, crash: crashView, coinflip: coinView, roulette: rouletteView, scratch: scratchView, mines: minesView, tower: towerView, plinko: plinkoView }[tab](el, { html: betHtml, bind: bindBet }, { push: pushHist, html: multHist });
  return () => { stop?.(); releaseBalance(); };
}

// Поле ставки с быстрыми кнопками
function betHtml() {
  return `<div class="betrow">
    <input id="bet" type="number" inputmode="decimal" min="${GAMES.minBet}" step="0.01" value="${bet}" aria-label="Ставка">
    <button class="q" data-q="half">½</button><button class="q" data-q="dbl">×2</button>
    <button class="q" data-q="1">+1</button><button class="q" data-q="10">+10</button><button class="q" data-q="max">Макс</button>
  </div>`;
}
function bindBet(el) {
  const input = $('#bet', el);
  const set = (v) => { bet = Math.max(GAMES.minBet, Math.round(v * 100) / 100); input.value = bet; };
  input.addEventListener('change', () => set(+input.value || GAMES.minBet));
  el.querySelector('.betrow').addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]')?.dataset.q;
    if (!q) return;
    const b = +input.value || 0;
    if (q === 'half') set(b / 2);
    else if (q === 'dbl') set(b * 2);
    else if (q === 'max') set(Math.floor(getState().balance * 100) / 100);
    else set(b + +q);
    sfx.click();
  });
  return () => { set(+input.value || GAMES.minBet); return bet; };
}
const multHist = (k) => histHtml(k, (m) => `<span style="color:${m >= 1 ? 'var(--good)' : 'var(--mute)'}">${m ? '×' + m : '—'}</span>`);
const histHtml = (k, fmt) => history[k].map(fmt).join('');

// ---------- Краш ----------

function crashView(el) {
  el.innerHTML = `<div class="panel">
    <div class="crash" id="cr"><svg viewBox="0 0 400 200" preserveAspectRatio="none"><path id="cpath" fill="none" stroke="var(--act)" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>
      <div class="m" id="cm">1.00×</div></div>
    <div class="hist" id="ch"></div>
    ${betHtml()}
    <div class="betrow"><label class="mute" for="auto">Автозабор на</label><input id="auto" type="number" inputmode="decimal" min="1.01" step="0.01" placeholder="×2.00" value="${esc(autoCash)}"></div>
    <button class="btn big" id="cgo" style="width:100%">Поставить</button>
    <div class="mute" style="font-size:12px;margin-top:8px;text-align:center">Множитель растёт, пока не взорвётся. Успей забрать ставку × множитель. Взрыв может случиться в любой момент, даже на 1.00×.</div>
  </div>`;
  const getBet = bindBet(el);
  const cr = $('#cr', el), cm = $('#cm', el), btn = $('#cgo', el), path = $('#cpath', el);
  $('#auto', el).addEventListener('change', (e) => { autoCash = e.target.value; });
  let timer = 0, lastTenth = 0;

  const drawCurve = (mult) => {
    const t = Math.log(Math.max(1, mult)) / GAMES.crash.growth; // секунды с начала
    const maxT = Math.max(8, t * 1.15), maxM = Math.max(2, mult * 1.15);
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const ti = (t * i) / 40, m = Math.exp(GAMES.crash.growth * ti);
      pts.push(`${((ti / maxT) * 400).toFixed(1)},${(200 - ((m - 1) / (maxM - 1)) * 190).toFixed(1)}`);
    }
    path.setAttribute('d', 'M' + pts.join(' L'));
  };
  const drawHist = () => { $('#ch', el).innerHTML = histHtml('crash', (h) => `<span style="color:${h.win ? 'var(--good)' : 'var(--bad)'}">${h.x.toFixed(2)}×</span>`); };

  const idle = () => {
    clearInterval(timer); timer = 0;
    btn.textContent = 'Поставить'; btn.className = 'btn big'; btn.disabled = false;
  };
  const poll = () => {
    const st = crashState();
    if (!st) return idle();
    cm.textContent = st.mult.toFixed(2) + '×';
    drawCurve(st.mult);
    if (!st.done) {
      const tenth = Math.floor(st.mult * 10);
      if (tenth !== lastTenth) { lastTenth = tenth; sfx.tick(); }
      btn.textContent = `Забрать ${money(st.bet * st.mult)}`;
      return;
    }
    clearInterval(timer); timer = 0;
    if (st.cashed) {
      cr.className = 'crash win'; sfx.coin(st.bet * st.cashed);
      toast(`Забрал ×${st.cashed.toFixed(2)} · +${money(st.bet * st.cashed)}`);
      pushHist('crash', { x: st.cashed, win: true });
    } else {
      cr.className = 'crash boom'; sfx.error();
      cm.textContent = `Взрыв ${st.point.toFixed(2)}×`;
      pushHist('crash', { x: st.point, win: false });
    }
    drawHist(); idle();
  };
  const run = () => { cr.className = 'crash'; lastTenth = 10; btn.className = 'btn big gold'; timer = setInterval(poll, GAMES.crash.tickMs); poll(); };

  btn.addEventListener('click', async () => {
    try {
      if (timer) { await crashCashout(); poll(); return; }
      await crashStart(getBet(), +$('#auto', el).value || 0);
      sfx.open(); run();
    } catch (err) { sfx.error(); toast(err.message, 'bad'); poll(); }
  });

  drawHist(); drawCurve(1);
  const st = crashState();
  if (st && !st.done) run(); // вернулись на вкладку посреди раунда
  return () => clearInterval(timer);
}

// ---------- Монетка ----------

function coinView(el) {
  let side = 'ct', busy = false, timer = 0;
  el.innerHTML = `<div class="panel" style="text-align:center">
    <div class="coin" id="coin">CT</div>
    <div class="hist" id="fh"></div>
    <div class="colors" style="grid-template-columns:1fr 1fr">
      <button class="c-ct" data-s="ct">CT<small>спецназ</small></button><button class="c-t" data-s="t">T<small>террористы</small></button>
    </div>
    ${betHtml()}
    <button class="btn big" id="fgo" style="width:100%">Подбросить · выигрыш ×${GAMES.coinflip.payout}</button>
  </div>`;
  const getBet = bindBet(el);
  const coin = $('#coin', el);
  const drawSide = () => el.querySelectorAll('[data-s]').forEach((b) => b.classList.toggle('sel', b.dataset.s === side));
  const drawHist = () => { $('#fh', el).innerHTML = histHtml('coinflip', (h) => `<span class="c-${h}">${h.toUpperCase()}</span>`); };
  drawSide(); drawHist();
  el.querySelector('.colors').addEventListener('click', (e) => {
    const s = e.target.closest('[data-s]')?.dataset.s;
    if (s && !busy) { side = s; sfx.toggle(); drawSide(); }
  });
  $('#fgo', el).addEventListener('click', async () => {
    if (busy) return;
    const before = getState().balance;
    let r;
    try { r = await playCoinflip(getBet(), side); } catch (err) { sfx.error(); return toast(err.message, 'bad'); }
    busy = true; $('#fgo', el).disabled = true;
    holdBalance(before - bet);
    sfx.open();
    coin.classList.remove('spin'); void coin.offsetWidth; coin.classList.add('spin');
    timer = setTimeout(() => {
      coin.textContent = r.result.toUpperCase();
      coin.className = 'coin' + (r.result === 't' ? ' t' : '');
      releaseBalance();
      if (r.win) { sfx.coin(r.payout); toast(`${r.result.toUpperCase()}! +${money(r.payout)}`); } else { sfx.error(); toast(`${r.result.toUpperCase()} — мимо`, 'bad'); }
      pushHist('coinflip', r.result); drawHist();
      busy = false; $('#fgo', el).disabled = false;
    }, 900);
  });
  return () => clearTimeout(timer);
}

// ---------- Рулетка цветов ----------

const COLOR_NAME = { ct: 'CT', t: 'T', gold: '★' };

function rouletteView(el) {
  const slots = GAMES.roulette.slots, P = GAMES.roulette.payout;
  const REPEAT = 10, CELL = 68; // 64px ячейка + 4px зазор
  let busy = false, raf = 0, offset = 0;
  el.innerHTML = `<div class="panel" style="text-align:center">
    <div class="rl" id="rl"><div class="tr" id="tr">${Array.from({ length: REPEAT }, () => slots.map((c) => `<i class="c-${c}">${COLOR_NAME[c]}</i>`).join('')).join('')}</div></div>
    <div class="hist" id="rh"></div>
    ${betHtml()}
    <div class="colors">${['ct', 'gold', 't'].map((c) => `<button class="c-${c}" data-c="${c}">${COLOR_NAME[c]} ×${P[c]}<small>${c === 'gold' ? '1 из 15' : '7 из 15'}</small></button>`).join('')}</div>
    <div class="mute" style="font-size:12px;margin-top:8px">Нажми на цвет — это и ставка, и запуск</div>
  </div>`;
  const getBet = bindBet(el);
  const tr = $('#tr', el), rl = $('#rl', el);
  const place = (x) => { offset = x; tr.style.transform = `translateX(${x}px)`; };
  const centerOf = (cell) => rl.clientWidth / 2 - (cell * CELL + 32);
  place(centerOf(slots.length * 2 + 7));
  const drawHist = () => { $('#rh', el).innerHTML = histHtml('roulette', (c) => `<span class="c-${c}">${COLOR_NAME[c]}</span>`); };
  drawHist();

  el.querySelector('.colors').addEventListener('click', async (e) => {
    const color = e.target.closest('[data-c]')?.dataset.c;
    if (!color || busy) return;
    const before = getState().balance;
    let r;
    try { r = await playRoulette(getBet(), color); } catch (err) { sfx.error(); return toast(err.message, 'bad'); }
    busy = true;
    el.querySelectorAll('[data-c]').forEach((b) => { b.disabled = true; b.classList.toggle('sel', b.dataset.c === color); });
    holdBalance(before - bet);
    // Едем к выпавшей ячейке в одном из дальних повторов, с небольшим случайным смещением внутри ячейки
    const startCell = slots.length * 2 + (((Math.round((rl.clientWidth / 2 - 32 - offset) / CELL)) % slots.length) + slots.length) % slots.length;
    place(centerOf(startCell));
    const from = offset, to = centerOf(slots.length * (REPEAT - 2) + r.index) + (Math.random() * 40 - 20);
    const t0 = performance.now();
    let lastCell = Math.round((rl.clientWidth / 2 - 32 - from) / CELL);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / GAMES.roulette.spinMs);
      place(from + (to - from) * (1 - Math.pow(1 - k, 4)));
      const cell = Math.round((rl.clientWidth / 2 - 32 - offset) / CELL);
      if (cell !== lastCell) { lastCell = cell; sfx.tick(); }
      if (k < 1) { raf = requestAnimationFrame(step); return; }
      releaseBalance();
      if (r.win) { sfx.coin(r.payout); toast(`${COLOR_NAME[r.color]}! +${money(r.payout)}`, r.color === 'gold' ? 'gold' : ''); } else { sfx.error(); toast(`Выпало ${COLOR_NAME[r.color]}`, 'bad'); }
      pushHist('roulette', r.color); drawHist();
      busy = false;
      el.querySelectorAll('[data-c]').forEach((b) => { b.disabled = false; b.classList.remove('sel'); });
    };
    raf = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(raf);
}

// ---------- Скретч-билет ----------

function scratchView(el) {
  const table = GAMES.scratch.table;
  let layer = null, alive = true;
  el.innerHTML = `<div class="panel" style="text-align:center">
    <div class="ticket" id="tk"><div class="tcells">${table.concat(table.slice(0, 2)).map(([m]) => `<span>×${m}</span>`).join('')}</div></div>
    <div class="wres" id="tres">Три одинаковых множителя — выигрыш</div>
    <div class="hist" id="th"></div>
    ${betHtml()}
    <button class="btn big" id="tgo" style="width:100%">Купить билет</button>
    <details class="wodds"><summary>Шансы</summary><div>${table.map(([m, p]) => `<span><b>×${m}</b><i>${+(p * 100).toFixed(2)}%</i></span>`).join('')}</div></details>
  </div>`;
  const getBet = bindBet(el), btn = $('#tgo', el), box = $('#tk', el), res = $('#tres', el);
  const drawHist = () => { $('#th', el).innerHTML = histHtml('scratch', (m) => `<span style="color:${m ? 'var(--good)' : 'var(--mute)'}">${m ? '×' + m : '—'}</span>`); };
  drawHist();
  btn.addEventListener('click', async () => {
    if (layer) return layer.skip(); // билет куплен — кнопка открывает его целиком
    const before = getState().balance, b = getBet();
    btn.disabled = true;
    let r;
    try { r = await playScratch(b); } catch (err) { btn.disabled = false; sfx.error(); return toast(err.message, 'bad'); }
    if (!alive) return;
    btn.disabled = false;
    holdBalance(Math.round((before - b) * 100) / 100); // выигрыш в шапке покажем, когда билет открыт
    sfx.open();
    box.className = 'ticket';
    box.innerHTML = `<div class="tcells">${r.cells.map((m) => `<span data-m="${m}">×${m}</span>`).join('')}</div>`;
    res.textContent = 'Стирай пальцем';
    btn.textContent = 'Открыть сразу';
    layer = scratchLayer(box);
    box.scrollIntoView({ behavior: 'smooth', block: 'center' }); // кнопка ниже билета, а стирать нужно видеть его целиком
    await layer.done;
    layer = null;
    if (!alive) return;
    releaseBalance();
    box.classList.add(r.mult ? 'win' : 'lose');
    box.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('hit', +x.dataset.m === r.mult));
    res.textContent = r.mult ? `×${r.mult}! Выигрыш ${money(r.payout)}` : 'Мимо, трёх одинаковых нет';
    if (r.mult > 1) sfx[r.mult >= 10 ? 'coins' : 'coin'](r.payout); else if (!r.mult) sfx.error();
    btn.textContent = 'Ещё билет';
    pushHist('scratch', r.mult); drawHist();
  });
  return () => { alive = false; };
}

// ---------- Кликер: копейки на ключ, когда деньги кончились ----------

function clickerView(el) {
  el.innerHTML = `<div class="panel clicker big">
    <b>Нет денег на кейс?</b><span class="mute" id="clickHint"></span>
    <button id="clickBtn" class="clickbtn" aria-label="Кликер"><span>+$</span></button>
    <span class="mute" id="clickStat"></span>
  </div>
  <div class="panel" style="margin-top:12px"><h3>Улучшения</h3><div id="cup"></div></div>`;
  const cents = (x) => `${(x * 100).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ¢`;
  const show = () => {
    const s = getState(), c = s.clicker, a = autoStatus();
    $('#clickStat', el).textContent = `Накликано: ${money(s.stats.clickEarned)}`;
    $('#clickHint', el).textContent = `Тапай по монете: каждый клик приносит ${cents(clickAmount())}`;
    const up = (kind, name, now, next) => {
      const p = clickerPrice(kind), max = CLICKER[kind].max;
      return `<div class="task"><div class="tx"><b>${name} <small class="mute">${c[kind]} / ${max}</small></b><span class="mute" style="font-size:13px">${now}${p === null ? '' : ` → ${next}`}</span></div>
        ${p === null ? '<span class="ok">Максимум</span>' : `<button class="btn sm" data-up="${kind}" ${s.balance + 1e-9 < p ? 'disabled' : ''}>${money(p)}</button>`}</div>`;
    };
    $('#cup', el).innerHTML = up('power', 'Сила клика', cents(clickAmount()), cents(clickAmount() + CLICKER.power.add))
      + up('auto', 'Автоклик', c.auto ? `${money(a.perHour)} в час` : 'сам приносит деньги', `${money(a.perHour + CLICKER.auto.perHour)} в час`)
      + (c.auto ? `<div class="task"><div class="tx"><b>Накопилось ${money(a.have)}</b><span class="mute" style="font-size:13px">Копится до ${money(a.cap)}, это ${CLICKER.autoHours} часов</span><div class="prog"><i style="width:${Math.min(100, (a.have / a.cap) * 100)}%"></i></div></div><button class="btn sm" id="cauto" ${a.have < 0.01 ? 'disabled' : ''}>Забрать</button></div>` : '');
  };
  show();
  const btn = $('#clickBtn', el);
  btn.addEventListener('click', async (e) => {
    const a = await click();
    if (!a) return;
    sfx.click();
    const f = document.createElement('i');
    f.className = 'float';
    f.textContent = '+' + cents(a);
    f.style.left = (e.offsetX || 40) + 'px';
    btn.appendChild(f);
    setTimeout(() => f.remove(), 700);
  });
  $('#cup', el).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-up], #cauto');
    if (!b) return;
    b.disabled = true;
    try {
      if (b.id === 'cauto') { const x = await claimAuto(); sfx.coin(); toast(`Автоклик · +${money(x)}`); }
      else { await buyClicker(b.dataset.up); sfx.coins(); toast('Улучшено'); }
    } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    show();
  });
  const unsub = subscribe(show), t = setInterval(show, 10000);
  return () => { unsub(); clearInterval(t); };
}
