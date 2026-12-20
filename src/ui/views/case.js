// Страница кейса: шапка, выбор количества (x1–x5), быстрый режим, ленты открытия, окно дропа, содержимое.

import { ECONOMY } from '../../config.js';
import { RARITIES, STICKER_RARITIES, WEARS, getItem, imgUrl, rarityName, splitName, wearIndex } from '../../core/catalog.js';
import { itemPrice } from '../../core/pricing.js';
import { patternInfo } from '../../core/patterns.js';
import { bonusStatus, boxPrice, caseCost, caseHistory, caseMarketStatus, findCase, market, openCase, sell, sellPrice, setSetting } from '../../state/api.js';
import { changeHtml } from '../components/chart.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { holdProgress, releaseProgress } from '../components/progressToasts.js';
import { spinRoulette } from '../components/roulette.js';
import { goldCard, itemCard } from '../components/itemCard.js';
import { $, esc, money, openModal, toast } from '../dom.js';

const statusText = (c) => {
  const st = caseMarketStatus(c);
  return st.status === 'new' ? '<span class="up">новинка недели</span>' : st.status === 'drop' ? 'в активном дропе' : `<span class="down">не в дропе ${st.weeksOut} нед.</span>`;
};

export function renderCase(root, [caseId]) {
  const c = findCase(caseId);
  if (!c) {
    root.innerHTML = `<a class="back" href="#cases">← Кейсы</a><div class="empty">Кейс не найден</div>`;
    return;
  }

  let spinning = false, skips = [];
  const st = getState().settings;
  let count = Math.min(st.openCount || 1, ECONOMY.maxOpenAtOnce);

  root.innerHTML = `
  <a class="back" href="#cases">← Кейсы</a>
  <section class="casehead">
    <img src="${esc(imgUrl(c.img, 360))}" alt="">
    <div>
      <h2>${esc(c.n)}</h2>
      <div class="mute">${c.capsule ? `Капсула ${money(boxPrice(c))}, ключ не нужен` : `Кейс ${money(boxPrice(c))} + ключ ${money(ECONOMY.keyPrice)}`}${c.event || c.capsule ? '' : ` · ${changeHtml(caseHistory(c))} за 12 ч · ${statusText(c)} · <a href="#market/cases">график</a>`}</div>
      <div class="odds">${RARITIES.map((r, i) => c.pool[i].length ? `<span style="border-color:${r.color}">${esc(c.capsule ? STICKER_RARITIES[i] : r.name)} · ${(ECONOMY.rarityOdds[i] * 100).toFixed(2)}%</span>` : '').join('')}</div>
      <div class="row">
        <div class="seg" id="count">${Array.from({ length: ECONOMY.maxOpenAtOnce }, (_, i) => `<button data-n="${i + 1}">x${i + 1}</button>`).join('')}</div>
        <label class="check"><input type="checkbox" id="fast" ${st.fast ? 'checked' : ''}> Быстро</label>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="btn big" id="openBtn"></button>
        ${c.event ? `<button class="btn big ghost" id="giftBtn">Открыть бесплатно</button>` : ''}
        <button class="btn ghost" id="skipBtn" hidden>Пропустить</button>
      </div>
    </div>
  </section>
  <div id="rolls"></div>
  <h3>${c.capsule ? 'Содержимое капсулы' : 'Содержимое кейса'}</h3>
  <div class="items" id="contents"></div>
  ${c.pool[4].length ? `<h3 style="margin-top:22px">Возможные редкие предметы <span class="mute">(${c.pool[4].length})</span></h3>
  <div class="items" id="rares"></div>` : ''}`;

  // Содержимое: от дорогих редкостей к дешёвым, с диапазоном цен (BS – FN)
  const range = (id) => {
    const it = getItem(id);
    const mk = market();
    if (it.fmin < 0) return money(itemPrice({ id, fl: -1 }, mk));
    return `${money(itemPrice({ id, fl: it.fmax - 1e-6 }, mk))} – ${money(itemPrice({ id, fl: it.fmin }, mk))}`;
  };
  const contents = [];
  if (c.pool[4].length) contents.push(goldCard());
  for (let r = 3; r >= 0; r--) for (const id of c.pool[r]) contents.push(itemCard({ id }, { priceText: range(id) }));
  $('#contents', root).innerHTML = contents.join('');
  if (c.pool[4].length) $('#rares', root).innerHTML = c.pool[4].map((id) => itemCard({ id }, { priceText: range(id) })).join('');

  const openBtn = $('#openBtn', root), giftBtn = $('#giftBtn', root), skipBtn = $('#skipBtn', root);

  const refresh = () => {
    root.querySelectorAll('#count button').forEach((b) => b.classList.toggle('on', +b.dataset.n === count));
    const cost = caseCost(c) * count;
    openBtn.textContent = `Открыть ${count > 1 ? count + ' шт · ' : ''}${money(cost)}`;
    openBtn.disabled = spinning || getState().balance + 1e-9 < cost;
    if (giftBtn) {
      const ready = bonusStatus().giftReady;
      giftBtn.disabled = spinning || !ready;
      giftBtn.textContent = ready ? 'Открыть бесплатно' : 'Бесплатно — завтра';
    }
  };
  refresh();

  $('#count', root).addEventListener('click', (e) => {
    const n = e.target.closest('[data-n]');
    if (!n || spinning) return;
    count = +n.dataset.n;
    setSetting('openCount', count);
    refresh();
  });
  $('#fast', root).addEventListener('change', (e) => setSetting('fast', e.target.checked));
  skipBtn.addEventListener('click', () => skips.forEach((f) => f()));

  async function doOpen(free = false) {
    if (spinning) return;
    sfx.unlock();
    let res;
    holdProgress(); // ачивки и ранг — после ленты, чтобы не спойлерить дроп
    try {
      res = await openCase(c.id, free ? 1 : count, { free });
    } catch (err) {
      releaseProgress();
      sfx.error();
      toast(err.message, 'bad');
      return;
    }
    spinning = true;
    refresh();
    sfx.open();
    const rolls = $('#rolls', root);
    rolls.innerHTML = res.drops.map(() => `<div class="roll"></div>`).join('');
    rolls.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const fast = getState().settings.fast;
    const spins = res.drops.map((d, i) => spinRoulette(rolls.children[i], c, d.inst, { fast, sound: i === 0 }));
    skips = spins.map((s) => s.skip);
    skipBtn.hidden = false;
    await Promise.all(spins.map((s) => s.done));
    skipBtn.hidden = true;
    spinning = false;
    refresh();
    const maxR = Math.max(...res.drops.map((d) => getItem(d.inst.id).r));
    sfx.reveal(maxR);
    if (res.drops.some((d) => patternInfo(d.inst)?.cls === 'gem')) setTimeout(() => sfx.gem(), 350);
    showResult(res.drops, maxR);
    setTimeout(releaseProgress, 1200);
  }

  openBtn.addEventListener('click', () => doOpen(false));
  giftBtn?.addEventListener('click', () => doOpen(true));

  function showResult(drops, maxR) {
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
      html = `<div class="drop ${it.r === 4 ? 'rare' : ''}" style="--rc:${RARITIES[it.r].color}">
          <img src="${esc(imgUrl(it.img, 360))}" alt="">
          <div class="dn">${inst.st ? '<span class="stt">StatTrak™</span> ' : ''}${esc(weapon)}<br>${esc(skin || '★ Ванильный')}</div>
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
        <button class="btn" data-a="again">Ещё раз · ${money(caseCost(c) * count)}</button>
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
        if (a === 'again') { close(); doOpen(false); }
      });
    }, { wide: drops.length > 1 });
    const gem = drops.map((d) => patternInfo(d.inst)).find((p) => p?.cls === 'gem');
    if (gem) toast(`Редкий паттерн: ${gem.label}!`, 'gold');
    else if (maxR === 4) toast('★ Редкий особый предмет!', 'gold');
  }

  return () => skips.forEach((f) => f());
}
