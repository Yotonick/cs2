// Бонусы: #daily — бесплатные кейсы, календарь на 7 дней, колесо фортуны, часовой бонус и подарок ивента.

import { CALENDAR, WHEEL } from '../../config.js';
import { activeEvent, eventCase } from '../../core/events.js';
import { bonusStatus, caseName, claimDaily, claimGoal, claimHourly, findCase, freeCases, goalStatus, goalWho, myBattleId, happyHour, spinWheel } from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { crateArt } from '../components/crate.js';
import { avatar, nameHtml } from '../components/player.js';
import { holdBalance, releaseBalance } from '../header.js';
import { $, duration, esc, money, toast } from '../dom.js';

const N = WHEEL.sectors.length, STEP = 360 / N;
const what = (r) => [r.money && money(r.money), r.xp && `${r.xp} XP`, r.case && `кейс «${caseName(r.case)}»`].filter(Boolean).join(' и ');
const short = (r) => (r.money ? '$' + r.money : r.xp ? r.xp + ' XP' : 'Кейс');

// Плитка бесплатного кейса: ведёт на страницу кейса, там кнопка «Открыть бесплатно»
export const freeTile = ({ c, n }) => `<a class="cc" href="#case/${esc(c.id)}">
  <span class="lim free">Бесплатно${n > 1 ? ` ×${n}` : ''}</span>
  <div class="art own">${crateArt(c)}</div>
  <div class="info"><div class="nm">${esc(c.n)}</div><div class="pr">Открыть <s>${money(c.price)}</s></div></div>
</a>`;

function wheelSvg() {
  const pt = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`; };
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="99" fill="#23262d"/>${WHEEL.sectors.map((s, i) => {
    const mid = i * STEP;
    const fill = s.top ? '#b9821f' : s.case ? '#2f6f78' : i % 2 ? '#4b4e55' : '#5d6067';
    return `<path d="M100 100 L${pt(mid - STEP / 2, 95)} A95 95 0 0 1 ${pt(mid + STEP / 2, 95)} Z" fill="${fill}" stroke="#23262d" stroke-width="1.5"/>
      <text x="100" y="33" transform="rotate(${mid} 100 100)" text-anchor="middle" class="${s.top ? 'top' : ''}">${esc(short(s))}</text>`;
  }).join('')}</svg>`;
}

export function renderDaily(root) {
  let who = [], goalHtml = '', alive = true; // who — кто сколько внёс в общую цель
  let angle = 0, spinning = false, raf = 0, last = null;
  root.innerHTML = `<div class="sec"><h2>Бонусы</h2></div>
    <div id="free"></div>
    <div class="panel"><div class="row spread"><h3 style="margin:0">Календарь</h3><span class="mute" id="calSub"></span></div><div class="cal" id="cal"></div><button class="btn wide" id="calBtn"></button></div>
    <div id="goal"></div>
    <div class="panel wheelbox">
      <h3>Колесо фортуны</h3>
      <div class="wheel"><div class="disc" id="disc">${wheelSvg()}</div><i class="wptr"></i><i class="hub"></i></div>
      <div class="wres" id="wres" aria-live="polite"></div>
      <button class="btn wide" id="spin"></button>
      <details class="wodds"><summary>Шансы</summary><div>${WHEEL.sectors.slice().sort((a, b) => b.w - a.w).map((s) => `<span><b>${esc(what(s))}</b><i>${s.w}%</i></span>`).join('')}</div></details>
    </div>
    <div class="panel"><div class="bonuses" id="other"></div></div>
    <p class="mute" style="font-size:13px;margin:12px 2px 0">Новый день начинается в полночь по Москве. Деньги закончились совсем? В «Играх» есть кликер.</p>`;

  const drawFree = () => {
    const list = freeCases();
    $('#free', root).innerHTML = list.length ? `<div class="grid" style="margin-bottom:16px">${list.map(freeTile).join('')}</div>` : '';
  };
  const drawGoal = () => {
    const g = goalStatus(), top = g?.tiers[g.tiers.length - 1].n;
    const html = !g ? '' : `<div class="panel goal"><div class="row spread"><h3 style="margin:0">Общая цель недели</h3><span class="mute" style="font-size:13px">До понедельника</span></div>
      <p class="mute" style="font-size:14px;margin:6px 0 0">Открываем кейсы все вместе, боты не считаются. Награды получают те, кто открыл сам хотя бы ${g.min}.</p>
      <div class="gnum"><b>${g.total.toLocaleString('ru-RU')}</b><span class="mute">из ${top.toLocaleString('ru-RU')} · твоих ${g.mine}</span></div>
      <div class="prog"><i style="width:${Math.min(1, g.total / top) * 100}%"></i></div>
      ${g.tiers.map((t) => `<div class="task ${t.claimed ? 'claimed' : ''}"><div class="tx"><b>${t.n.toLocaleString('ru-RU')} кейсов</b><span class="money" style="font-size:13px">${esc(what(t))}</span></div>
        ${t.claimed ? '<span class="mute ok">Получено</span>' : t.done && !t.ready ? `<span class="mute" style="font-size:13px">Открой ещё ${g.min - g.mine}</span>` : `<button class="btn sm" data-goal="${t.i}" ${t.ready ? '' : 'disabled'}>Забрать</button>`}</div>`).join('')}${whoHtml(g)}</div>`;
    if (html !== goalHtml) $('#goal', root).innerHTML = goalHtml = html; // не перерисовываем зря: аватары мигали бы
  };
  // Свою строку берём из своего счётчика (он свежее), чужие — с сервера
  const whoHtml = (g) => {
    const me = myBattleId(), rows = who.map((r) => (r.id === me ? { ...r, n: g.mine } : r)).sort((a, b) => b.n - a.n);
    if (!rows.length) return '';
    return `<h4 class="gwh">Кто сколько внёс</h4><div class="gwho">${rows.map((r, i) => `<a href="#player/${r.id}" class="${r.id === me ? 'me' : ''}"><i>${i + 1}</i>${avatar(r)}<span class="gwn">${nameHtml(r)}<em style="width:${Math.max(2, (r.n / rows[0].n) * 100)}%"></em></span><b>${r.n.toLocaleString('ru-RU')}</b></a>`).join('')}</div>`;
  };
  const loadWho = () => goalWho().then((r) => { who = r; if (alive) drawGoal(); }).catch(() => {}); // не вышло — цель видна и без списка
  const drawTimers = () => {
    const b = bonusStatus();
    $('#calSub', root).textContent = b.dailyIn ? `Следующий через ${duration(b.dailyIn)}` : `День ${b.nextStreak} из ${CALENDAR.length}`;
    const cb = $('#calBtn', root);
    cb.disabled = !!b.dailyIn;
    cb.textContent = b.dailyIn ? 'Приходи завтра' : `Забрать: ${what(b.dailyReward)}`;
    const sp = $('#spin', root);
    sp.disabled = spinning || !!b.wheelIn;
    sp.textContent = spinning ? 'Крутится…' : b.wheelIn ? `Снова через ${duration(b.wheelIn)}` : 'Крутить бесплатно';
    const ev = activeEvent(), ec = eventCase(ev);
    const h = happyHour(), t = Date.now(), hm = (x) => new Date(x).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' });
    const hs = t < h.from ? `Сегодня в ${hm(h.from)} МСК` : t < h.until ? `Идёт, ещё ${duration(h.until - t)}` : 'На сегодня закончился, завтра будет новый';
    $('#other', root).innerHTML = `<div class="bonus happy"><b>Счастливый час</b><span class="mute">${hs}${t < h.until ? `. В кейсе «${esc(caseName(h.case))}» шансы выше` : ''}</span>
        <a class="btn ${t >= h.from && t < h.until ? '' : 'ghost'}" href="#case/${esc(h.case)}" ${t >= h.until ? 'hidden' : ''}>${t < h.from ? 'Кейс' : 'Открыть'}</a></div>
      <div class="bonus"><b>Часовой бонус</b><span class="mute">${money(b.hourlyAmount)} каждый час</span>
        <button class="btn" data-b="hourly" ${b.hourlyIn ? 'disabled' : ''}>${b.hourlyIn ? duration(b.hourlyIn) : 'Забрать'}</button></div>
      ${ec ? `<div class="bonus event"><b>${esc(ev.title)}</b><span class="mute">Бесплатный «${esc(ec.n)}» раз в день</span>
        <button class="btn" data-b="gift" ${b.giftReady ? '' : 'disabled'}>${b.giftReady ? 'Открыть' : 'Завтра'}</button></div>` : ''}`;
  };
  const drawCal = () => {
    const b = bonusStatus();
    const got = b.dailyIn ? b.streak : b.nextStreak - 1;
    $('#cal', root).innerHTML = CALENDAR.map((r, i) => {
      const c = r.case && findCase(r.case);
      const st = i < got ? 'got' : i === got && !b.dailyIn ? 'now' : '';
      return `<div class="cday ${st} ${c ? 'big' : ''}"><small>День ${i + 1}</small>${c ? `<div class="cpic">${crateArt(c)}</div><b>${esc(c.n)}</b><em>+${money(r.money)}</em>` : `<b>$${r.money}</b>`}${i < got ? '<i class="ck">✓</i>' : ''}</div>`;
    }).join('');
  };
  const draw = () => { if (spinning) return; drawFree(); drawCal(); drawGoal(); drawTimers(); };

  let busy = false; // быстрый двойной тап не должен слать второй запрос
  root.addEventListener('click', async (e) => {
    if (busy) return;
    busy = true;
    try {
      if (e.target.closest('#calBtn')) {
        const r = await claimDaily();
        sfx.coin();
        toast(r.box ? `Кейс «${r.box}» твой · +${money(r.amount)}` : `День ${r.streak}: +${money(r.amount)}`, r.box ? 'gold' : '');
      }
      if (e.target.closest('[data-b="hourly"]')) { const a = await claimHourly(); sfx.coin(); toast(`+${money(a)}`); }
      if (e.target.closest('[data-b="gift"]')) location.hash = 'case/' + eventCase(activeEvent()).id;
      const gb = e.target.closest('[data-goal]');
      if (gb) { const r = await claimGoal(+gb.dataset.goal); sfx.coins(); toast(r.box ? `Кейс «${r.box}» твой` : `+${money(r.money)}`, 'gold'); }
      if (e.target.closest('#spin') && !spinning) await spin();
    } catch (err) { sfx.error(); toast(err.message, 'bad'); } finally { busy = false; }
  });

  async function spin() {
    sfx.unlock();
    spinning = true;
    drawTimers();
    holdBalance(getState().balance); // чтобы баланс в шапке не выдал результат раньше колеса
    let res;
    try { res = await spinWheel(); } catch (err) { spinning = false; releaseBalance(); drawTimers(); throw err; }
    $('#wres', root).textContent = '';
    // Останавливаемся внутри выпавшего сектора, не у самой границы
    const from = angle % 360, jitter = (Math.random() - 0.5) * STEP * 0.7;
    const to = 360 * WHEEL.turns + 360 - res.index * STEP + jitter, t0 = performance.now();
    let mark = Math.floor(from / STEP);
    last = () => {
      cancelAnimationFrame(raf);
      last = null;
      spinning = false;
      releaseBalance();
    };
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / WHEEL.spinMs));
      angle = from + (to - from) * (1 - Math.pow(1 - k, 3));
      $('#disc', root).style.transform = `rotate(${angle}deg)`;
      const m = Math.floor((angle + STEP / 2) / STEP);
      if (m !== mark) { mark = m; sfx.tick(); }
      if (k < 1) { raf = requestAnimationFrame(step); return; }
      last();
      const s = res.sector;
      if (s.top || s.case) sfx.coins(); else sfx.coin();
      $('#wres', root).textContent = `Выпало: ${what(s)}`;
      draw();
    };
    raf = requestAnimationFrame(step);
  }

  draw();
  loadWho();
  const whoTimer = setInterval(() => { if (!document.hidden) loadWho(); }, 60000);
  const unsub = subscribe(draw);
  const timer = setInterval(drawTimers, 1000);
  let day = bonusStatus().nextStreak + ':' + !!bonusStatus().dailyIn;
  const dayTimer = setInterval(() => { const d = bonusStatus().nextStreak + ':' + !!bonusStatus().dailyIn; if (d !== day) { day = d; draw(); } else drawGoal(); }, 5000);
  return () => { alive = false; clearInterval(whoTimer); unsub(); clearInterval(timer); clearInterval(dayTimer); last?.(); };
}
