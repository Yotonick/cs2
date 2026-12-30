// Страница кейса: шапка, выбор количества (x1–x5), быстрый режим, ленты открытия, окно дропа, содержимое.

import { AUTOSELL, ECONOMY, MARKET, PITY } from '../../config.js';
import { msToNextDay } from '../../core/time.js';
import { showCalc } from '../components/dropCalc.js';
import { activeEvent } from '../../core/events.js';
import { clockIcon, leftText } from './cases.js';
import { RARITIES, STICKER_RARITIES, WEARS, getItem, imgUrl, rarityName, splitName, wearIndex, rarityColor } from '../../core/catalog.js';
import { itemPrice } from '../../core/pricing.js';
import { patternInfo } from '../../core/patterns.js';
import { bonusStatus, boxPrice, caseCost, caseFullCost, caseHistory, activeBoosts, caseMarketStatus, casePity, favCases, limitedLeft, limitedRules, priceOf, toggleFavCase, findCase, market, openCase, sell, sellPrice, setSetting } from '../../state/api.js';
import { changeHtml } from '../components/chart.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { holdProgress, releaseProgress } from '../components/progressToasts.js';
import { lookOf } from '../../core/cosmo.js';
import { spinRoulette } from '../components/roulette.js';
import { itemCard, specialTag } from '../components/itemCard.js';
import { crateArt } from '../components/crate.js';
import { $, esc, money, openModal, toast } from '../dom.js';

// Полоса статуса под картинкой кейса: ивент (LIMITED), новинка, в дропе, вне дропа
function statusBar(c) {
  const now = Date.now();
  if (c.limited) return `<div class="limbar"><div>Новая партия через ${clockIcon}${leftText(msToNextDay())}</div></div>`;
  if (c.lucky) {
    const b = activeBoosts().find((x) => x.kind === 'luck' && x.case === c.id);
    return `<div class="limbar orange"><div>${b?.happy ? 'Счастливый час' : 'Удача'} · шансы выше${b ? ` ${clockIcon}${leftText(b.until - now)}` : ''}</div></div>`;
  }
  if (c.capsule || c.custom) return '';
  if (c.event) {
    const ev = activeEvent();
    return ev ? `<div class="limbar"><div>Limited ${clockIcon}${leftText(new Date(ev.to + 'T23:59:59') - now)}</div></div>` : '';
  }
  const st = caseMarketStatus(c);
  const left = leftText((market().w + 1) * MARKET.rotation.periodMs - now);
  if (st.status === 'new') return `<div class="limbar orange"><div>Новинка недели ${clockIcon}${left}</div></div>`;
  if (st.status === 'drop') return `<div class="limbar green"><div>В дропе −${Math.round((1 - MARKET.rotation.dropMult) * 100)}% ${clockIcon}${left}</div></div>`;
  return `<div class="limbar grey"><div>Не в дропе ${st.weeksOut} нед.</div></div>`;
}

const SND = '<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8a5 5 0 0 1 0 8M18.5 5.5a8.5 8.5 0 0 1 0 13" stroke="#fff" stroke-width="2" fill="none"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

const pct = (x) => (x * 100 >= 1 ? (x * 100).toFixed(2) : (x * 100).toFixed(3)) + '%';

export function renderCase(root, [caseId]) {
  const c = findCase(caseId);
  if (!c) {
    root.innerHTML = `<a class="back" href="#cases">${BACK}К кейсам</a><div class="empty">Кейс не найден</div>`;
    return;
  }
  document.body.classList.add('scene-case');

  let spinning = false, skips = [];
  const st = getState().settings;
  let count = Math.min(st.openCount || 1, ECONOMY.maxOpenAtOnce);
  const names = c.capsule ? STICKER_RARITIES : RARITIES.map((r) => r.name);

  root.innerHTML = `
  <div class="ctop">
    <a class="back" href="#cases">${BACK}К кейсам</a>
    ${c.limited || c.event ? '<span style="flex:1"></span>' : '<span style="flex:1"></span><button class="snd favc" id="favc"></button>'}
    <button class="snd ${st.sound ? '' : 'off'}" id="snd" aria-label="Звук">${SND}</button>
  </div>
  <div class="stage" id="stage">
    <div class="cimg ${c.custom ? 'custom' : ''}">${c.custom ? crateArt(c, { size: 512 }) : `<img src="${esc(imgUrl(c.img, 512))}" alt="" onerror="this.style.visibility='hidden'">`}</div>
    <div id="rolls"></div>
  </div>
  ${statusBar(c)}
  <div class="cname">${esc(c.n)}</div>
  <div class="cmeta">${c.sec === 'souvenir' ? `Ключ не нужен · ${c.items.length} скинов карты, на каждом золотые наклейки турнира` : c.sec === 'charm' ? `Ключ не нужен · ${c.items.length} брелоков, вешаются на любое оружие` : c.custom ? `Ключ не нужен · ${c.items.length} предметов, шанс у каждого свой` : c.capsule ? `Капсула ${money(boxPrice(c))}, ключ не нужен` : `Кейс ${money(boxPrice(c))} + ключ ${money(ECONOMY.keyPrice)}`}${c.event || c.capsule || c.custom ? '' : ` · ${changeHtml(caseHistory(c))} за 12 ч · <a href="#market/cases">график</a>`}</div>
  <div class="mult" id="count">${Array.from({ length: ECONOMY.maxOpenAtOnce }, (_, i) => `<button data-n="${i + 1}">x${i + 1}</button>`).join('')}</div>
  <div class="openrow">
    <button class="btn gold" id="ticketBtn" hidden></button>
    <button class="btn big" id="openBtn"></button>
    <button class="btn big ghost" id="skipBtn" hidden>Пропустить</button>
    <div class="sub">
      ${c.event ? `<button class="btn gold" id="giftBtn">Открыть бесплатно</button>` : ''}
      <label class="check"><input type="checkbox" id="fast" ${st.fast ? 'checked' : ''}> Быстрое открытие</label>
      <label class="check">Продавать сразу <select id="asell" aria-label="Автопродажа">${AUTOSELL.map((x) => `<option value="${x}" ${x === st.autosell ? 'selected' : ''}>${x ? `дешевле ${money(x)}` : 'выкл'}</option>`).join('')}</select></label>
    </div>
  </div>
  <div class="pity" id="pity" hidden></div>
  <div class="csec row spread" id="cont"><h2>${c.capsule ? 'Содержимое капсулы' : c.pack ? 'Содержимое набора' : 'Содержимое кейса'}</h2><span class="mute" style="font-size:13px">Нажми на предмет: сколько его выбивать</span></div>
  <div class="odds">${c.custom ? '' : RARITIES.map((r, i) => c.pool[i].length ? `<span style="border-color:${r.color}">${esc(names[i])} · ${pct(ECONOMY.rarityOdds[i])}</span>` : '').join('')}</div>
  <div class="cgrid" id="contents"></div>
  ${c.pool[4].length && !c.custom ? `<div class="csec"><h2>Редкие предметы <span class="mute">(${c.pool[4].length})</span></h2></div>
  <div class="cgrid" id="rares"></div>` : ''}`;

  // Содержимое: от дорогих редкостей к дешёвым; шанс предмета = шанс редкости / число предметов в ней; диапазон цен (BS – FN)
  const range = (id) => {
    const it = getItem(id);
    const mk = market();
    if (it.fmin < 0) return money(itemPrice({ id, fl: -1 }, mk));
    return `${money(itemPrice({ id, fl: it.fmax - 1e-6 }, mk))} – ${money(itemPrice({ id, fl: it.fmin }, mk))}`;
  };
  const ci = (id, chance) => {
    const it = getItem(id);
    const { weapon, skin } = splitName(it);
    return `<button class="ci" data-calc="${esc(id)}" data-p="${chance}" style="--rc:${rarityColor(it)}">
      <div class="t"><img src="${esc(imgUrl(it.img))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">${chance ? `<span class="ch">${pct(chance)}</span>` : ''}</div>
      <div class="w">${esc(weapon)}</div><div class="s">${esc(skin || '★ Ванильный')}</div><div class="p">${range(id)}</div>
    </button>`;
  };
  const contents = [];
  if (c.custom) {
    // Свой кейс: все предметы с их шансами, дорогие сверху
    for (const x of c.items.slice().reverse()) contents.push(ci(x.id, x.p));
  } else if (c.pool[4].length) contents.push(`<div class="ci gold" style="--rc:${RARITIES[4].color}"><div class="t">★<span class="ch">${pct(ECONOMY.rarityOdds[4])}</span></div><div class="w">Редкий особый предмет</div><div class="s">Нож или перчатки</div></div>`);
  if (!c.custom) for (let r = 3; r >= 0; r--) for (const id of c.pool[r]) contents.push(ci(id, ECONOMY.rarityOdds[r] / c.pool[r].length));
  $('#contents', root).innerHTML = contents.join('');
  if (c.pool[4].length && !c.custom) $('#rares', root).innerHTML = c.pool[4].map((id) => ci(id, ECONOMY.rarityOdds[4] / c.pool[4].length)).join('');

  $('#snd', root).addEventListener('click', async () => {
    const on = !getState().settings.sound;
    await setSetting('sound', on);
    $('#snd', root).classList.toggle('off', !on);
  });

  root.querySelectorAll('.cgrid').forEach((g) => g.addEventListener('click', (e) => {
    const x = e.target.closest('[data-calc]');
    if (x) { sfx.click(); showCalc(c, x.dataset.calc, +x.dataset.p); }
  }));
  const favBtn = $('#favc', root);
  const drawFav = () => {
    if (!favBtn) return;
    const on = favCases().some((x) => x.id === c.id);
    favBtn.classList.toggle('on', on);
    favBtn.textContent = on ? '★' : '☆';
    favBtn.setAttribute('aria-label', on ? 'Убрать из избранного' : 'В избранное');
  };
  drawFav();
  favBtn?.addEventListener('click', async () => {
    try { const on = await toggleFavCase(c.id); sfx.toggle(); toast(on ? 'Кейс в избранном' : 'Убран из избранного'); drawFav(); } catch (err) { sfx.error(); toast(err.message, 'bad'); }
  });

  const openBtn = $('#openBtn', root), giftBtn = $('#giftBtn', root), ticketBtn = $('#ticketBtn', root), skipBtn = $('#skipBtn', root);

  const refresh = () => {
    root.querySelectorAll('#count button').forEach((b) => b.classList.toggle('on', +b.dataset.n === count));
    const cost = caseCost(c) * count, full = caseFullCost(c) * count;
    $('.openrow', root).classList.toggle('busy', spinning);
    openBtn.innerHTML = `Открыть${count > 1 ? ' ' + count + ' шт' : ''} <b>${money(cost)}</b>${full > cost + 0.004 ? ` <s>${money(full)}</s>` : ''}`;
    openBtn.disabled = spinning || getState().balance + 1e-9 < cost;
    if (c.limited) {
      const left = limitedLeft(), { perDay, perHand, mine } = limitedRules();
      openBtn.disabled ||= left === null || left < count || mine + count > perHand;
      if (left === null) openBtn.textContent = 'Только в Telegram';
      else if (!left) openBtn.textContent = 'Разобрали, приходи завтра';
      else if (mine >= perHand) openBtn.textContent = 'Твой лимит на сегодня исчерпан';
      $('#pity', root).hidden = false;
      $('#pity', root).innerHTML = left === null ? 'Партия одна на всех игроков, поэтому открыть её можно только в Telegram.' : `<div class="row spread"><span>Осталось на сегодня</span><b>${left} из ${perDay}</b></div><div class="prog"><i style="width:${(left / perDay) * 100}%"></i></div><div class="row spread" style="margin-top:8px"><span>Ты открыл сегодня</span><b>${mine} из ${perHand}</b></div>`;
    }
    // Гарант: пока крутится лента, прежнее значение, чтобы не выдать результат
    const pt = !spinning && casePity(c);
    if (pt) {
      const n = pt.kind === 'red' ? PITY.red.opens : PITY.own.opens;
      const what = pt.kind === 'red' ? 'красное' : 'предмет дороже кейса';
      $('#pity', root).hidden = false;
      $('#pity', root).innerHTML = `<div class="row spread"><span>Гарант: ${what}</span><b>${pt.left === 1 ? 'следующий!' : `до ${pt.left} открытий`}</b></div><div class="prog"><i style="width:${((n - pt.left + 1) / n) * 100}%"></i></div>`;
    }
    if (giftBtn) {
      const ready = bonusStatus().giftReady;
      giftBtn.disabled = spinning || !ready;
      giftBtn.textContent = ready ? 'Открыть бесплатно' : 'Бесплатно — завтра';
    }
    const left = getState().cases[c.id] || 0;
    ticketBtn.hidden = !left || spinning;
    const n = Math.min(count, left);
    ticketBtn.textContent = `${n > 1 ? `Бесплатно ${n} шт` : 'Открыть бесплатно'}${left > n ? ` · есть ${left}` : ''}`;
  };
  refresh();

  $('#count', root).addEventListener('click', (e) => {
    const n = e.target.closest('[data-n]');
    if (!n || spinning) return;
    count = +n.dataset.n;
    setSetting('openCount', count);
    stageOff();
    refresh();
  });
  $('#fast', root).addEventListener('change', (e) => setSetting('fast', e.target.checked));
  $('#asell', root).addEventListener('change', (e) => setSetting('autosell', +e.target.value));
  skipBtn.addEventListener('click', () => skips.forEach((f) => f()));

  // Один кейс крутится на месте картинки: высоту сцены держим, чтобы кнопка под ней не прыгала.
  // Два и больше — поверх всего экрана (.spin): ленты крупные, с названиями, и листать не нужно
  const stage = $('#stage', root);
  let full = null;
  function stageOn(n) {
    if (n > 1) {
      if (!full) {
        full = document.createElement('div');
        full.innerHTML = '<div class="spinrolls"></div><button class="btn big ghost">Пропустить</button>';
        full.querySelector('button').onclick = () => skipBtn.click();
        document.body.appendChild(full);
      }
      full.className = 'spin';
      full.style.setProperty('--n', n);
      return full.firstElementChild;
    }
    dropFull();
    if (!stage.classList.contains('on')) stage.style.minHeight = stage.offsetHeight + 'px';
    stage.className = 'stage on';
    stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); // если сцена и так на экране, ничего не двигается
    return $('#rolls', root);
  }
  function dropFull() { full?.remove(); full = null; }
  function stageOff() {
    dropFull();
    stage.className = 'stage';
    stage.style.minHeight = '';
    $('#rolls', root).innerHTML = '';
  }

  // how: '' — за деньги, 'gift' — подарок ивента (один в день), 'ticket' — бесплатные открытия; n — сколько штук
  async function doOpen(how = '', n = count) {
    if (spinning) return;
    if (how === 'gift') n = 1;
    if (how === 'ticket') n = Math.min(n, getState().cases[c.id] || 0);
    sfx.unlock();
    let res;
    holdProgress(); // ачивки и ранг — после ленты, чтобы не спойлерить дроп
    try {
      res = await openCase(c.id, n, { free: how === 'gift', ticket: how === 'ticket' });
    } catch (err) {
      releaseProgress();
      stageOff();
      sfx.error();
      toast(err.message, 'bad');
      return;
    }
    spinning = true;
    refresh();
    sfx.open();
    const rolls = stageOn(res.drops.length);
    rolls.innerHTML = res.drops.map(() => `<div class="roll"></div>`).join('');
    const fast = getState().settings.fast;
    const look = lookOf(getState());
    const spins = res.drops.map((d, i) => spinRoulette(rolls.children[i], c, d.inst, { fast, sound: i === 0, look }));
    skips = spins.map((s) => s.skip);
    skipBtn.hidden = false; // встаёт на место «Открыть», палец никуда не двигается
    openBtn.hidden = true;
    await Promise.all(spins.map((s) => s.done));
    skipBtn.hidden = true;
    openBtn.hidden = false;
    spinning = false;
    refresh();
    const maxR = Math.max(...res.drops.map((d) => getItem(d.inst.id).r));
    sfx.reveal(maxR);
    if (res.drops.some((d) => patternInfo(d.inst)?.cls === 'gem')) setTimeout(() => sfx.gem(), 350);
    await autosell(res.drops, maxR, how);
    setTimeout(releaseProgress, 1200);
  }

  openBtn.addEventListener('click', () => doOpen());
  giftBtn?.addEventListener('click', () => doOpen('gift'));
  ticketBtn.addEventListener('click', () => doOpen('ticket'));

  // Автопродажа: дешевле порога — сразу в деньги (редкие паттерны не трогаем). Если ушло всё, окно не показываем
  async function autosell(drops, maxR, how) {
    const n = drops.length;
    const lim = getState().settings.autosell;
    const cheap = lim ? drops.filter((d) => priceOf(d.inst) < lim && !patternInfo(d.inst)?.cls) : [];
    if (cheap.length) {
      try {
        const got = await sell(cheap.map((d) => d.inst.uid));
        sfx.coin(got);
        toast(`${cheap.length > 1 ? `Продано сразу: ${cheap.length} шт` : 'Продано сразу'} · +${money(got)}`);
        drops = drops.filter((d) => !cheap.includes(d));
      } catch (err) { toast(err.message, 'bad'); }
    }
    if (drops.length) showResult(drops, maxR, how, n);
    else if (full) setTimeout(() => { if (!spinning) stageOff(); }, 1500); // всё продалось само: дать рассмотреть и вернуть кейс
  }

  // «Ещё раз» повторяет то, что открывали: есть ещё бесплатные — бесплатно, кончились — предлагаем купить один
  function nextOpen(how, n) {
    const left = getState().cases[c.id] || 0;
    if (how === 'ticket' && left) {
      const k = Math.min(n, left);
      return { how, n: k, text: `Ещё ${k > 1 ? `${k} шт` : 'раз'} бесплатно · есть ${left}` };
    }
    if (how) return { how: '', n: 1, text: `Открыть за ${money(caseCost(c))}` };
    return { how, n, text: `Ещё ${n > 1 ? `${n} шт` : 'раз'} · ${money(caseCost(c) * n)}` };
  }

  function showResult(drops, maxR, how, n) {
    const next = nextOpen(how, n);
    let again = false;
    const total = drops.reduce((s, d) => s + d.price, 0);
    const net = drops.reduce((s, d) => s + sellPrice(d.inst), 0);
    const uids = drops.map((d) => d.inst.uid);
    let html;
    if (drops.length === 1) {
      const { inst, price } = drops[0];
      const it = getItem(inst.id);
      const { weapon, skin } = splitName(it);
      const w = wearIndex(inst.fl);
      const pi = patternInfo(inst);
      html = `<div class="drop ${it.r === 4 ? 'rare' : ''}" style="--rc:${rarityColor(it)}">
          <img src="${esc(imgUrl(it.img, 360))}" alt="">
          <div class="dn">${specialTag(inst)}${esc(weapon)}<br>${esc(skin || '★ Ванильный')}</div>
          <div class="dw">${esc(rarityName(it))}${w >= 0 ? ` · ${esc(WEARS[w].name)} · ${inst.fl.toFixed(6)}` : ''}${pi ? ` · паттерн #${pi.seed}` : ''}</div>
          ${pi?.cls ? `<div class="pt big ${pi.cls}">${esc(pi.label)}</div>` : ''}
          <div class="dp">${money(price)}</div>
        </div>`;
    } else {
      html = `<h3>Дроп: ${drops.length} шт</h3>
        <div class="items small">${drops.map((d) => itemCard(d.inst, { price: d.price })).join('')}</div>
        <div class="dp">Итого ${money(total)}</div>`;
    }
    html += `<div class="row">
        <button class="btn ghost" data-a="sell">Продать за ${money(net)}</button>
        <button class="btn ghost" data-a="keep">В инвентарь</button>
        <button class="btn" data-a="again">${next.text}</button>
      </div>`;
    openModal(html, (box, close) => {
      box.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        if (a === 'sell') {
          const got = await sell(uids);
          sfx.coin(got);
          toast(`Продано за ${money(got)}`);
          close();
        }
        if (a === 'keep') close();
        if (a === 'again') { again = true; close(); doOpen(next.how, next.n); }
      });
    }, { wide: drops.length > 1, onClose: () => { if (!again) stageOff(); } }); // закрыл окно — кейс возвращается
    const gem = drops.map((d) => patternInfo(d.inst)).find((p) => p?.cls === 'gem');
    if (gem) toast(`Редкий паттерн: ${gem.label}!`, 'gold');
    else if (maxR === 4) toast('★ Редкий особый предмет!', 'gold');
  }

  return () => { skips.forEach((f) => f()); dropFull(); document.body.classList.remove('scene-case'); };
}
