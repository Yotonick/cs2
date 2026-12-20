// Шапка: баланс, навигация, кнопка бонусов (+ модалка бонусов), звук.

import { GAME_NAME } from '../config.js';
import { bonusStatus, claimDaily, claimHourly, isOwner, progressStatus, setSetting } from '../state/api.js';
import { rankBadge } from './views/profile.js';
import { getState, subscribe } from '../state/store.js';
import { activeEvent, eventCase } from '../core/events.js';
import { sfx } from '../audio/sfx.js';
import { $, duration, esc, money, openModal, toast } from './dom.js';
import { holdProgress, releaseProgress } from './components/progressToasts.js';

// Иконки нижнего меню на телефоне (простые контурные SVG)
const ICON = {
  cases: '<path d="M3 8h18v12H3zM3 8l2-4h14l2 4M10 12h4"/>',
  inventory: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  market: '<path d="M3 20h18M5 16l4-5 4 3 6-8"/>',
  collections: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  loadout: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  craft: '<path d="M14 4l6 6-9 9H5v-6zM12 6l6 6"/>',
  games: '<rect x="3" y="7" width="18" height="11" rx="3"/><path d="M8 11v3M6.5 12.5h3M15 12h.01M17 14h.01"/>',
  battles: '<path d="M4 4l9 9M4 4v3M4 4h3M20 4l-9 9M20 4v3M20 4h-3M8 15l-3 3 1 1 3-3M16 15l3 3-1 1-3-3M7 12l5 5M17 12l-5 5"/>',
  trade: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  top: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8 21h8M9 21l1-4h4l1 4"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
  admin: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  gift: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3.5-5-1.5S10 7 12 7zM12 7c1.5-3 5-3.5 5-1.5S14 7 12 7z"/>',
  sndOn: '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  sndOff: '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>',
};
export const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[k]}</svg>`;

// more: true — на телефоне пункт уезжает в меню «Ещё», чтобы нижняя панель не была тесной
export const NAV = [
  { hash: 'cases', label: 'Кейсы' },
  { hash: 'inventory', label: 'Инвентарь' },
  { hash: 'battles', label: 'Батлы' },
  { hash: 'craft', label: 'Крафт' },
  { hash: 'market', label: 'Рынок', more: true },
  { hash: 'top', label: 'Топ', more: true },
  { hash: 'trade', label: 'Обмен', more: true },
  { hash: 'games', label: 'Игры', more: true },
  { hash: 'collections', label: 'Коллекции', more: true },
  { hash: 'loadout', label: 'Лоадаут', more: true },
  { hash: 'profile', label: 'Профиль', more: true },
];

export function renderHeader() {
  $('#header').innerHTML = `<div class="bar">
    <a class="logo" href="#cases"><i></i>${esc(GAME_NAME.split(' ')[0])} <b>${esc(GAME_NAME.split(' ').slice(1).join(' '))}</b></a>
    <nav>${NAV.map((n) => `<button data-nav="${n.hash}" class="${n.more ? 'deskonly' : ''}">${svg(n.hash)}<span>${n.label}</span></button>`).join('')}<button class="navmore" id="navMore">${svg('more')}<span>Ещё</span></button></nav>
    <div class="wallet">
      <button class="iconbtn" id="soundBtn" title="Звук"></button>
      <button class="rankbtn" id="rankBtn" title="Ранг и задания"></button>
      <button class="iconbtn bonusbtn" id="bonusBtn" title="Бонусы" aria-label="Бонусы">${svg('gift')}<i class="dot"></i></button>
      <div class="bal"><small>Баланс</small><span class="money" id="balance"></span></div>
    </div>
  </div>`;

  $('#header nav').addEventListener('click', (e) => {
    const n = e.target.closest('[data-nav]');
    if (n) location.hash = n.dataset.nav;
    if (e.target.closest('#navMore')) openMore();
  });
  $('#bonusBtn').addEventListener('click', openBonuses);
  $('#rankBtn').addEventListener('click', () => { location.hash = 'profile'; });
  $('#soundBtn').addEventListener('click', () => setSetting('sound', !getState().settings.sound));

  const update = () => {
    const s = getState();
    if (heldBalance === null) $('#balance').textContent = money(s.balance);
    $('#soundBtn').innerHTML = svg(s.settings.sound ? 'sndOn' : 'sndOff');
    $('#soundBtn').setAttribute('aria-label', s.settings.sound ? 'Выключить звук' : 'Включить звук');
    const b = bonusStatus();
    $('#bonusBtn').classList.toggle('ready', b.hourlyIn === 0 || b.dailyIn === 0 || b.giftReady);
    const p = progressStatus();
    $('#rankBtn').innerHTML = `${rankBadge(p.rank.rank)}<span class="xpbar"><i style="width:${p.rank.progress * 100}%"></i></span>${p.claimable ? '<i class="dot"></i>' : ''}`;
  };
  subscribe(update);
  update();
  setInterval(update, 5000);
  refresh = update;
}

// Мини-игры: пока крутится анимация, в шапке показываем баланс до результата, чтобы не спойлерить исход
let heldBalance = null, refresh = () => {};
export function holdBalance(value) { heldBalance = value; $('#balance').textContent = money(value); holdProgress(); }
export function releaseBalance() { heldBalance = null; refresh(); releaseProgress(); }

export function setActiveNav(hash) {
  document.querySelectorAll('[data-nav]').forEach((b) => b.classList.toggle('on', b.dataset.nav === hash));
  $('#navMore')?.classList.toggle('on', NAV.some((n) => n.more && n.hash === hash));
}

// Меню «Ещё» на телефоне
function openMore() {
  openModal(`<h3>Ещё</h3><div class="morenav">${NAV.filter((n) => n.more).concat(isOwner() ? [{ hash: 'admin', label: 'Админка' }] : []).map((n) => `<button data-go="${n.hash}">${svg(n.hash)}${n.label}</button>`).join('')}</div>`,
    (box, close) => box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-go]');
      if (b) { close(); location.hash = b.dataset.go; }
    }));
}

function bonusHtml() {
  const b = bonusStatus();
  const ev = activeEvent();
  const ec = eventCase(ev);
  return `<h3>Бонусы</h3>
  <div class="bonuses">
    <div class="bonus">
      <b>Часовой бонус</b><span class="mute">${money(b.hourlyAmount)} каждый час</span>
      <button class="btn" data-b="hourly" ${b.hourlyIn ? 'disabled' : ''}>${b.hourlyIn ? duration(b.hourlyIn) : 'Забрать'}</button>
    </div>
    <div class="bonus">
      <b>Ежедневный бонус</b><span class="mute">Серия: ${b.streak} · сегодня ${money(b.dailyAmount)}</span>
      <div class="streak">${Array.from({ length: 7 }, (_, i) => `<i class="${i < (b.dailyIn ? b.streak : b.nextStreak - 1) ? 'on' : ''}"></i>`).join('')}</div>
      <button class="btn" data-b="daily" ${b.dailyIn ? 'disabled' : ''}>${b.dailyIn ? duration(b.dailyIn) : 'Забрать'}</button>
    </div>
    ${ec ? `<div class="bonus event">
      <b>${esc(ev.title)}</b><span class="mute">Бесплатный «${esc(ec.n)}» раз в день</span>
      <button class="btn" data-b="gift" ${b.giftReady ? '' : 'disabled'}>${b.giftReady ? 'Открыть' : 'Завтра'}</button>
    </div>` : ''}
  </div>
  <p class="mute" style="font-size:13px;margin:12px 0 0">Деньги закончились совсем? На главной есть кликер.</p>`;
}

export function openBonuses() {
  openModal(bonusHtml(), (box, close) => {
    const timer = setInterval(() => { if (box.isConnected && box.querySelector('.bonuses')) box.innerHTML = bonusHtml(); }, 1000);
    box.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-b]')?.dataset.b;
      if (!k) return;
      try {
        if (k === 'hourly') { const a = await claimHourly(); sfx.coin(); toast(`+${money(a)}`); }
        if (k === 'daily') { const r = await claimDaily(); sfx.coin(); toast(`+${money(r.amount)} · серия ${r.streak}`); }
        if (k === 'gift') { close(); location.hash = 'case/' + eventCase(activeEvent()).id; return; }
        box.innerHTML = bonusHtml();
      } catch (err) { sfx.error(); toast(err.message, 'bad'); }
    });
    const obs = new MutationObserver(() => { if (!box.isConnected || !$('#modal').classList.contains('on')) { clearInterval(timer); obs.disconnect(); } });
    obs.observe($('#modal'), { attributes: true });
  });
}
