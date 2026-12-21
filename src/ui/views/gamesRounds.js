// Мини-игры с несколькими шагами и плинко: мины, башня, плинко. Исход каждого шага решает state/api.js.
// betUi = { html, bind } — общее поле ставки из games.js; hist — история исходов.

import { GAMES } from '../../config.js';
import { minesMult, plinkoTable, towerLevel, towerMult } from '../../core/games.js';
import { minesCashout, minesOpen, minesStart, playPlinko, towerCashout, towerPick, towerStart } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { holdBalance, releaseBalance } from '../header.js';
import { $, money, toast } from '../dom.js';

const chips = (list, on, attr) => list.map(([v, n]) => `<button class="chip ${v === on ? 'on' : ''}" data-${attr}="${v}">${n}</button>`).join('');
const winToast = (r) => { sfx[r.mult >= 10 ? 'coins' : 'coin'](r.payout); toast(`×${r.mult} · +${money(r.payout)}`, r.mult >= 10 ? 'gold' : ''); };

// ---------- мины ----------

let minesCount = 3;
export function minesView(el, betUi, hist) {
  const M = GAMES.mines;
  let end = null, busy = false, alive = true; // end — итог последнего раунда: показываем расклад, пока не начали новый
  el.innerHTML = `<div class="panel" style="text-align:center">
    <div class="achips gopt" id="mc"></div>
    <div class="mfield" id="mf"></div>
    <div class="wres" id="mr" aria-live="polite"></div>
    <div class="hist" id="mh"></div>
    <div id="mbet">${betUi.html()}</div>
    <button class="btn big" id="mgo" style="width:100%"></button>
    <div class="mute" style="font-size:12px;margin-top:8px">Открывай клетки: каждая без мины поднимает множитель. Забрать можно в любой момент, мина сжигает ставку.</div>
  </div>`;
  const getBet = betUi.bind(el), f = $('#mf', el), go = $('#mgo', el), res = $('#mr', el);
  const draw = () => {
    const g = getState().mines, open = g ? g.open : end?.open || [], mines = g ? [] : end?.mines || [];
    if (g) minesCount = g.count;
    $('#mc', el).innerHTML = `<span class="mute">Мин</span>${chips(M.counts.map((n) => [n, n]), minesCount, 'mc')}`;
    $('#mc', el).classList.toggle('off', !!g);
    $('#mbet', el).hidden = !!g;
    f.className = 'mfield' + (g ? ' live' : end ? ' over' : '');
    f.innerHTML = Array.from({ length: M.cells }, (_, i) => {
      const o = open.includes(i), m = mines.includes(i);
      return `<button data-cell="${i}" class="${o ? 'safe' : m ? 'mine' : ''} ${end?.at === i ? 'boom' : ''}" ${g && !o ? '' : 'disabled'} aria-label="Клетка ${i + 1}">${o ? '◆' : m ? '✸' : ''}</button>`;
    }).join('');
    if (g) {
      const k = g.open.length;
      go.className = 'btn big gold'; go.disabled = !k;
      go.textContent = k ? `Забрать ${money(g.bet * minesMult(g.count, k))}` : 'Выбери клетку';
      res.textContent = `${k ? `Сейчас ×${minesMult(g.count, k)}, следующая` : 'Первая клетка'} ×${minesMult(g.count, k + 1)}`;
    } else {
      go.className = 'btn big'; go.disabled = false; go.textContent = end ? 'Ещё раунд' : 'Начать';
      res.textContent = end ? (end.cashed ? `Забрал ×${end.mult} · ${money(end.payout)}` : 'Мина! Ставка сгорела') : `Первая клетка даст ×${minesMult(minesCount, 1)}`;
    }
    $('#mh', el).innerHTML = hist.html('mines');
  };
  const finish = (r, at = -1) => {
    end = { ...r, at };
    if (r.cashed) winToast(r); else sfx.error();
    hist.push('mines', r.cashed ? r.mult : 0);
  };
  const step = async (fn) => {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    busy = false;
    if (alive) draw();
  };
  el.addEventListener('click', (e) => {
    const c = e.target.closest('[data-mc]');
    if (c && !getState().mines) { minesCount = +c.dataset.mc; end = null; sfx.toggle(); return draw(); }
    const cell = e.target.closest('[data-cell]');
    if (cell && getState().mines) return step(async () => {
      const i = +cell.dataset.cell, r = await minesOpen(i);
      if (r.hit || r.cashed) finish(r, r.hit ? i : -1); else sfx.click();
    });
    if (e.target.closest('#mgo')) step(async () => {
      if (getState().mines) return finish(await minesCashout());
      const b = getBet();
      end = null;
      await minesStart(b, minesCount);
      sfx.open();
    });
  });
  draw();
  return () => { alive = false; };
}

// ---------- башня ----------

let level = 'mid';
export function towerView(el, betUi, hist) {
  const T = GAMES.tower;
  let end = null, busy = false, alive = true;
  el.innerHTML = `<div class="panel" style="text-align:center">
    <div class="achips gopt" id="tl"></div>
    <div class="tower" id="tw"></div>
    <div class="wres" id="tr2" aria-live="polite"></div>
    <div class="hist" id="th2"></div>
    <div id="tbet">${betUi.html()}</div>
    <button class="btn big" id="tgo2" style="width:100%"></button>
    <div class="mute" style="font-size:12px;margin-top:8px">На каждом этаже одна ловушка. Поднимайся снизу вверх и забирай, пока не поздно.</div>
  </div>`;
  const getBet = betUi.bind(el), go = $('#tgo2', el), res = $('#tr2', el);
  const draw = () => {
    const g = getState().tower, picks = g ? g.picks : end?.picks || [];
    if (g) level = g.level;
    const n = towerLevel(level).tiles, now = g ? picks.length : -1;
    $('#tl', el).innerHTML = chips(T.levels.map((l) => [l.id, l.n]), level, 'tl');
    $('#tl', el).classList.toggle('off', !!g);
    $('#tbet', el).hidden = !!g;
    $('#tw', el).innerHTML = Array.from({ length: T.floors }, (_, i) => T.floors - 1 - i).map((fl) => {
      const p = picks[fl];
      return `<div class="tfl ${fl === now ? 'now' : p ? 'past' : ''}"><small>×${towerMult(level, fl + 1)}</small><div style="--n:${n}">${Array.from({ length: n }, (_, t) => {
        const mine = p && p.trap === t, chosen = p && p.tile === t;
        return `<button data-tile="${t}" class="${chosen ? (mine ? 'boom' : 'safe') : mine ? 'mine' : ''}" ${fl === now ? '' : 'disabled'} aria-label="Этаж ${fl + 1}, плитка ${t + 1}">${mine ? '✸' : chosen ? '◆' : ''}</button>`;
      }).join('')}</div></div>`;
    }).join('');
    if (g) {
      const k = picks.length;
      go.className = 'btn big gold'; go.disabled = !k;
      go.textContent = k ? `Забрать ${money(g.bet * towerMult(level, k))}` : 'Выбери плитку';
      res.textContent = `Этаж ${k + 1} из ${T.floors}`;
    } else {
      go.className = 'btn big'; go.disabled = false; go.textContent = end ? 'Ещё раунд' : 'Начать';
      res.textContent = end ? (end.cashed ? `Забрал ×${end.mult} · ${money(end.payout)}` : `Ловушка на ${picks.length}-м этаже`) : `Вершина даст ×${towerMult(level, T.floors)}`;
    }
    $('#th2', el).innerHTML = hist.html('tower');
  };
  const finish = (r) => { end = r; if (r.cashed) winToast(r); else sfx.error(); hist.push('tower', r.cashed ? r.mult : 0); };
  const step = async (fn) => {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    busy = false;
    if (alive) draw();
  };
  el.addEventListener('click', (e) => {
    const l = e.target.closest('[data-tl]');
    if (l && !getState().tower) { level = l.dataset.tl; end = null; sfx.toggle(); return draw(); }
    const t = e.target.closest('[data-tile]');
    if (t && getState().tower) return step(async () => { const r = await towerPick(+t.dataset.tile); if (r.hit || r.cashed) finish(r); else sfx.click(); });
    if (e.target.closest('#tgo2')) step(async () => {
      if (getState().tower) return finish(await towerCashout());
      const b = getBet();
      end = null;
      await towerStart(b, level);
      sfx.open();
    });
  });
  draw();
  return () => { alive = false; };
}

// ---------- плинко ----------

let risk = 'mid';
export function plinkoView(el, betUi, hist) {
  const P = GAMES.plinko, R = P.rows;
  const W = 340, DX = W / (R + 1), DY = 25, TOP = 26, H = TOP + R * DY + 8; // R+1 лунок, гвозди между ними
  let raf = 0, balls = [], waiting = 0, closed = false;
  el.innerHTML = `<div class="panel" style="text-align:center">
    <div class="achips gopt" id="pr"></div>
    <div class="plk"><canvas id="pc" aria-label="Поле плинко"></canvas><div class="pslots" id="ps"></div></div>
    <div class="hist" id="ph"></div>
    ${betUi.html()}
    <button class="btn big" id="pgo" style="width:100%">Бросить шарик</button>
    <div class="mute" style="font-size:12px;margin-top:8px">Можно бросать до ${P.maxBalls} шариков подряд. Чем дальше от центра лунка, тем реже она и тем больше множитель.</div>
  </div>`;
  const getBet = betUi.bind(el), cv = $('#pc', el), g = cv.getContext('2d');
  const k = Math.min(2, devicePixelRatio || 1);
  cv.width = W * k; cv.height = H * k;
  const pegX = (row, i) => W / 2 + (i - row / 2) * DX;
  const color = (m) => (m >= 10 ? '#b9821f' : m >= 2 ? '#8a6a24' : m >= 1 ? '#2f6f78' : '#4b4e55');
  const drawOpts = () => {
    $('#pr', el).innerHTML = chips(P.levels.map((l) => [l.id, l.n]), risk, 'pr');
    $('#ps', el).innerHTML = plinkoTable(risk).map((m, i) => `<span data-sl="${i}" style="background:${color(m)}">${m}</span>`).join('');
  };
  const drawHist = () => { $('#ph', el).innerHTML = hist.html('plinko'); };
  const field = () => {
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#9a9ea6';
    for (let r = 0; r < R; r++) for (let i = 0; i <= r; i++) { g.beginPath(); g.arc(pegX(r, i), TOP + r * DY, 3, 0, 7); g.fill(); }
  };
  // Баланс в шапке: без выигрышей шариков, которые ещё летят
  const hold = () => {
    const fly = balls.reduce((a, b) => a + b.payout, 0);
    if (balls.length || waiting) holdBalance(Math.round((getState().balance - fly) * 100) / 100); else releaseBalance();
  };
  const land = (b) => {
    const s = $(`[data-sl="${b.slot}"]`, el);
    s?.classList.remove('hit'); if (s) { void s.offsetWidth; s.classList.add('hit'); }
    if (b.mult >= 2) winToast(b); else sfx[b.mult >= 1 ? 'coin' : 'click'](b.payout);
    hist.push('plinko', b.mult); drawHist();
  };
  const frame = (now) => {
    field();
    const left = [];
    for (const b of balls) {
      const t = (now - b.t0) / P.stepMs, r = Math.floor(t), q = t - r;
      if (r >= R + 1) { b.done = true; continue; }
      if (r !== b.row) { b.row = r; if (r > 0 && r <= R) sfx.tick(); }
      // Между рядами — прыжок по дуге: x к следующему гвоздю, y с подскоком
      const at = (row) => { const right = b.path.slice(0, row).reduce((a, x) => a + x, 0); return [W / 2 + (right - row / 2) * DX, TOP + row * DY - 8]; };
      const [x0, y0] = r === 0 ? [W / 2, 4] : at(r - 1), [x1, y1] = r === 0 ? at(0) : at(r);
      const x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q * q - (r ? Math.sin(q * Math.PI) * 5 : 0);
      g.fillStyle = '#f3b13a'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x - 2, y - 2, 2, 0, 7); g.fill();
      left.push(b);
    }
    const done = balls.filter((b) => b.done);
    balls = left;
    if (done.length) { done.forEach(land); hold(); btn(); }
    raf = balls.length ? requestAnimationFrame(frame) : 0;
    if (!raf) field();
  };
  const btn = () => { $('#pgo', el).disabled = balls.length + waiting >= P.maxBalls; };
  el.addEventListener('click', async (e) => {
    const l = e.target.closest('[data-pr]');
    if (l) { if (balls.length || waiting) return toast('Дождись, пока шарики упадут'); risk = l.dataset.pr; sfx.toggle(); return drawOpts(); }
    if (!e.target.closest('#pgo') || balls.length + waiting >= P.maxBalls) return;
    const b = getBet();
    if (getState().balance - balls.reduce((a, x) => a + x.payout, 0) + 1e-9 < b) { sfx.error(); return toast('Недостаточно средств', 'bad'); }
    holdBalance(Math.round((getState().balance - balls.reduce((a, x) => a + x.payout, 0) - b) * 100) / 100);
    waiting++; btn();
    try {
      const r = await playPlinko(b, risk);
      if (closed) return;
      balls.push({ ...r, t0: performance.now(), row: -1 });
      raf ||= requestAnimationFrame(frame);
    } catch (err) { sfx.error(); toast(err.message, 'bad'); } finally { waiting--; if (!closed) { hold(); btn(); } }
  });
  drawOpts(); drawHist(); field();
  return () => { closed = true; cancelAnimationFrame(raf); balls = []; };
}
