// Шапка: баланс, навигация, кнопка бонусов (+ модалка бонусов), звук.

import { GAME_NAME } from '../config.js';
import { bonusStatus, claimDaily, claimHourly, setSetting } from '../state/api.js';
import { getState, subscribe } from '../state/store.js';
import { activeEvent, eventCase } from '../core/events.js';
import { sfx } from '../audio/sfx.js';
import { $, duration, esc, money, openModal, toast } from './dom.js';

// Иконки нижнего меню на телефоне (простые контурные SVG)
const ICON = {
  cases: '<path d="M3 8h18v12H3zM3 8l2-4h14l2 4M10 12h4"/>',
  inventory: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  market: '<path d="M3 20h18M5 16l4-5 4 3 6-8"/>',
  collections: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  loadout: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[k]}</svg>`;

export const NAV = [
  { hash: 'cases', label: 'Кейсы' },
  { hash: 'inventory', label: 'Инвентарь' },
  { hash: 'market', label: 'Рынок' },
  { hash: 'collections', label: 'Коллекции' },
  { hash: 'loadout', label: 'Лоадаут' },
];

export function renderHeader() {
  $('#header').innerHTML = `<div class="bar">
    <a class="logo" href="#cases"><i></i>${esc(GAME_NAME.split(' ')[0])} <b>${esc(GAME_NAME.split(' ').slice(1).join(' '))}</b></a>
    <nav>${NAV.map((n) => `<button data-nav="${n.hash}">${svg(n.hash)}<span>${n.label}</span></button>`).join('')}</nav>
    <div class="wallet">
      <button class="iconbtn" id="soundBtn" title="Звук"></button>
      <button class="btn ghost bonusbtn" id="bonusBtn">Бонусы<i class="dot"></i></button>
      <div class="bal"><small>Баланс</small><span class="money" id="balance"></span></div>
    </div>
  </div>`;

  $('#header nav').addEventListener('click', (e) => {
    const n = e.target.closest('[data-nav]');
    if (n) location.hash = n.dataset.nav;
  });
  $('#bonusBtn').addEventListener('click', openBonuses);
  $('#soundBtn').addEventListener('click', () => setSetting('sound', !getState().settings.sound));

  const update = () => {
    const s = getState();
    $('#balance').textContent = money(s.balance);
    $('#soundBtn').textContent = s.settings.sound ? 'Звук: вкл' : 'Звук: выкл';
    const b = bonusStatus();
    $('#bonusBtn').classList.toggle('ready', b.hourlyIn === 0 || b.dailyIn === 0 || b.giftReady);
  };
  subscribe(update);
  update();
  setInterval(update, 5000);
}

export function setActiveNav(hash) {
  document.querySelectorAll('[data-nav]').forEach((b) => b.classList.toggle('on', b.dataset.nav === hash));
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
