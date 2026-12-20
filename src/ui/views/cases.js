// Главная: ивент-баннер, кликер, список кейсов с поиском и сортировкой.

import { CASES, imgUrl } from '../../core/catalog.js';
import { activeEvent, eventCase } from '../../core/events.js';
import { openCost } from '../../core/pricing.js';
import { bonusStatus, click } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { esc, money } from '../dom.js';

let sortMode = 'new', query = '';

export function renderCases(root) {
  const ev = activeEvent();
  const ec = eventCase(ev);
  const b = bonusStatus();

  root.innerHTML = `
  <section class="top">
    ${ec ? `<a class="eventbanner" href="#case/${esc(ec.id)}">
      <div><span class="tag">${esc(ev.title)} · до ${new Date(ev.to).toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</span>
      <h2>${esc(ec.n)}</h2>
      <p>Зимние скины из всех коллекций. ${b.giftReady ? '<b>Сегодня можно открыть бесплатно.</b>' : 'Бесплатное открытие — завтра снова.'}</p></div>
      <img src="${esc(imgUrl(ec.img, 360))}" alt="">
    </a>` : ''}
    <div class="clicker panel">
      <div><b class="cond">Нет денег на ключ?</b><span class="mute">Тапай по монете — каждый клик приносит пару центов</span></div>
      <button id="clickBtn" class="clickbtn" aria-label="Кликер"><span>+$</span></button>
      <div class="mute" id="clickStat"></div>
    </div>
  </section>
  <div class="row spread" style="margin:22px 0 12px">
    <h2 style="margin:0">Кейсы</h2>
    <div class="row">
      <input id="q" placeholder="Поиск кейса" value="${esc(query)}">
      <select id="sort">
        <option value="new">Сначала новые</option><option value="old">Сначала старые</option>
        <option value="cheap">Сначала дешёвые</option><option value="exp">Сначала дорогие</option>
      </select>
    </div>
  </div>
  <div class="grid" id="caseGrid"></div>`;

  const sortSel = root.querySelector('#sort');
  sortSel.value = sortMode;

  const draw = () => {
    let list = CASES.filter((c) => c.n.toLowerCase().includes(query.toLowerCase()));
    if (sortMode === 'old') list = list.slice().reverse();
    if (sortMode === 'cheap') list = list.slice().sort((a, b) => openCost(a) - openCost(b));
    if (sortMode === 'exp') list = list.slice().sort((a, b) => openCost(b) - openCost(a));
    root.querySelector('#caseGrid').innerHTML = list.length
      ? list.map((c) => `<a class="case" href="#case/${esc(c.id)}">
          <img src="${esc(imgUrl(c.img, 256))}" alt="" loading="lazy">
          <div class="nm">${esc(c.n)}</div>
          <div class="pr">${money(openCost(c))}</div>
        </a>`).join('')
      : '<div class="empty">Ничего не нашлось</div>';
  };
  draw();

  root.querySelector('#q').addEventListener('input', (e) => { query = e.target.value; draw(); });
  sortSel.addEventListener('change', (e) => { sortMode = e.target.value; draw(); });

  const stat = root.querySelector('#clickStat');
  const showStat = () => (stat.textContent = `Накликано: ${money(getState().stats.clickEarned)}`);
  showStat();
  const btn = root.querySelector('#clickBtn');
  btn.addEventListener('click', async (e) => {
    const a = await click();
    if (!a) return;
    sfx.click();
    showStat();
    const f = document.createElement('i');
    f.className = 'float';
    f.textContent = '+' + money(a);
    f.style.left = (e.offsetX || 40) + 'px';
    btn.appendChild(f);
    setTimeout(() => f.remove(), 700);
  });
}
