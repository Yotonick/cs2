// Главная в стиле кейс-сайта: вкладки «Кейсы / Капсулы», ивент (кейс + кликер), свои кейсы по разделам (их большинство),
// зелёная секция «Дроп недели» и кейсы CS2 с поиском.

import { CUSTOM, MARKET } from '../../config.js';
import { CAPSULES, CASES, imgUrl } from '../../core/catalog.js';
import { activeEvent, eventCase } from '../../core/events.js';
import { bonusStatus, caseCost, caseHistory, caseMarketStatus, click, customCases, market } from '../../state/api.js';
import { crateArt } from '../components/crate.js';
import { change } from '../components/chart.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { esc, money } from '../dom.js';

const PAGE = 12;
let sortMode = 'new', query = '', kind = 'cases', shown = PAGE;

const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>';

// «25д:13ч:7м» — как таймеры на кейс-сайтах
export function leftText(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? `${d}д:${h}ч:${mm}м` : `${h}ч:${mm}м`;
}
export const clockIcon = CLOCK;

function tile(c, { lim = '', limCls = '', timer = 0, snow = false, free = false } = {}) {
  if (c.custom) return ownTile(c);
  const ch = c.event || c.capsule ? null : change(caseHistory(c));
  return `<a class="cc ${snow ? 'snowcap' : ''}" href="#case/${esc(c.id)}">
    ${lim ? `<span class="lim ${limCls}">${esc(lim)}</span>` : ''}
    ${timer ? `<span class="tm">${CLOCK}${leftText(timer)}</span>` : ''}
    <div class="art"><img src="${esc(imgUrl(c.img, 256))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></div>
    <div class="info">
      <div class="nm">${esc(c.n)}</div>
      <div class="pr">${free ? `Бесплатно <s>${money(caseCost(c))}</s>` : money(caseCost(c))}${ch === null ? '' : `<small class="${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '+' : ''}${ch.toFixed(1)}%</small>`}</div>
    </div>
  </a>`;
}

// Свой кейс: нарисованный ящик цвета темы, цена без рыночных процентов
function ownTile(c) {
  const sec = CUSTOM.sections.find((x) => x.id === c.sec);
  return `<a class="cc" href="#case/${esc(c.id)}">
    ${sec?.tag ? `<span class="lim tier" style="background:${esc(sec.color)}">${esc(sec.tag)}</span>` : ''}
    <div class="art own" style="--cc:${esc(c.color || '#55606e')}">${crateArt(c)}</div>
    <div class="info"><div class="nm">${esc(c.n)}</div><div class="pr">${money(c.price)}</div></div>
  </a>`;
}

const ownSections = () => {
  const own = customCases();
  return CUSTOM.sections.map((s) => {
    const list = own.filter((c) => c.sec === s.id);
    return list.length ? `<div class="sec"><h2>${esc(s.name)}</h2></div><div class="grid">${list.map(ownTile).join('')}</div>` : '';
  }).join('');
};

const sorted = (list) => {
  list = list.filter((c) => c.n.toLowerCase().includes(query.toLowerCase()));
  if (sortMode === 'old') list = list.slice().reverse();
  if (sortMode === 'cheap') list = list.slice().sort((a, b) => caseCost(a) - caseCost(b));
  if (sortMode === 'exp') list = list.slice().sort((a, b) => caseCost(b) - caseCost(a));
  if (sortMode === 'up') list = list.slice().sort((a, b) => (b.custom ? -1e9 : change(caseHistory(b))) - (a.custom ? -1e9 : change(caseHistory(a))));
  return list;
};

export function renderCases(root) {
  const ev = activeEvent();
  const ec = eventCase(ev);
  const b = bonusStatus();
  const now = Date.now();
  const R = MARKET.rotation;
  const weekLeft = (market().w + 1) * R.periodMs - now;
  const hot = CASES.filter((c) => caseMarketStatus(c).status !== 'out')
    .sort((x, y) => (caseMarketStatus(y).status === 'new') - (caseMarketStatus(x).status === 'new'));

  root.innerHTML = `
  <div class="tabs pagetabs" id="kind"><button data-k="cases">Кейсы</button><button data-k="capsules">Капсулы</button></div>
  <div id="kindCases">
    ${ec ? `<a class="ban" href="#case/${esc(ec.id)}"><span>${esc(ev.title.split(' ')[0])} <em>${esc(ev.title.split(' ').slice(1).join(' ') || 'ивент')}</em></span><img src="${esc(imgUrl(ec.img, 256))}" alt=""></a>
    <div class="sec"><h2>${esc(ev.title)}</h2><span class="sub">до ${new Date(ev.to).toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</span></div>
    <div class="grid">
      ${tile(ec, { lim: b.giftReady ? 'Подарок' : 'Limited', limCls: b.giftReady ? 'free' : '', timer: new Date(ev.to + 'T23:59:59') - now, snow: true, free: b.giftReady })}
      ${clickerTile()}
    </div>` : `<div class="grid" style="margin-top:14px">${clickerTile()}</div>`}
    ${ownSections()}
    <div class="green">
      <div class="sec"><h2>Дроп недели</h2><span class="flag">−${Math.round((1 - R.dropMult) * 100)}%</span></div>
      <div class="grid">${hot.map((c) => caseMarketStatus(c).status === 'new'
        ? tile(c, { lim: 'Новинка', limCls: 'new', timer: weekLeft })
        : tile(c, { lim: `−${Math.round((1 - R.dropMult) * 100)}%`, limCls: 'sale', timer: weekLeft })).join('')}</div>
    </div>
  </div>
  <div class="sec"><h2 id="listTitle"></h2></div>
  <div class="findrow toolbar">
    <input id="q" placeholder="Поиск" value="${esc(query)}" aria-label="Поиск">
    <select id="sort" aria-label="Сортировка">
      <option value="new">Сначала новые</option><option value="old">Сначала старые</option>
      <option value="cheap">Сначала дешёвые</option><option value="exp">Сначала дорогие</option><option value="up">Растут на рынке</option>
    </select>
  </div>
  <div class="grid" id="caseGrid"></div>
  <button class="more" id="more">Показать ещё ${DOWN}</button>`;

  const sortSel = root.querySelector('#sort');
  sortSel.value = sortMode;

  const draw = () => {
    root.querySelectorAll('#kind button').forEach((x) => x.classList.toggle('on', x.dataset.k === kind));
    root.querySelector('#kindCases').hidden = kind !== 'cases' || !!query;
    root.querySelector('#listTitle').textContent = kind === 'capsules' ? 'Капсулы' : query ? 'Найдено' : 'Кейсы CS2';
    const list = sorted(kind === 'cases' ? (query ? customCases().concat(CASES) : CASES) : CAPSULES);
    root.querySelector('#caseGrid').innerHTML = list.length ? list.slice(0, shown).map((c) => tile(c)).join('') : '<div class="empty">Ничего не нашлось</div>';
    root.querySelector('#more').hidden = list.length <= shown;
  };
  draw();

  root.querySelector('#q').addEventListener('input', (e) => { query = e.target.value; shown = PAGE; draw(); });
  sortSel.addEventListener('change', (e) => { sortMode = e.target.value; draw(); });
  root.querySelector('#more').addEventListener('click', () => { shown += PAGE; sfx.click(); draw(); });
  root.querySelector('#kind').addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k && k !== kind) { kind = k; shown = PAGE; sfx.click(); draw(); }
  });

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

function clickerTile() {
  return `<div class="cc clicker">
    <b>Нет денег на ключ?</b><span class="mute">Тапай по монете: каждый клик приносит пару центов</span>
    <button id="clickBtn" class="clickbtn" aria-label="Кликер"><span>+$</span></button>
    <span class="mute" id="clickStat"></span>
  </div>`;
}
