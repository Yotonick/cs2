// Точка входа: шапка, роутинг по хэшу (#cases, #case/<id>, #inventory, #collections, #collection/<id>, #loadout, #market/<вкладка>, #craft/<вкладка>, #games/<вкладка>, #profile/<вкладка>, #daily,
// #battles, #battles/new, #battle/<id>, #top/<вкладка>, #trade/<вкладка>[/<игрок>]), ивенты, рынок, связь с сервером.

import './styles/main.css';
import { checkVersion, watchVersion } from './platform/version.js';
import { renderHeader, setActiveNav } from './ui/header.js';
import { initModal, closeModal } from './ui/dom.js';
import { startFeed } from './ui/components/feed.js';
import { renderCases } from './ui/views/cases.js';
import { renderCase } from './ui/views/case.js';
import { renderInventory } from './ui/views/inventory.js';
import { renderCollection, renderCollections } from './ui/views/collections.js';
import { renderLoadout } from './ui/views/loadout.js';
import { renderMarket } from './ui/views/market.js';
import { renderCraft } from './ui/views/craft.js';
import { renderGames } from './ui/views/games.js';
import { startBoosts } from './ui/components/boosts.js';
import { renderDaily } from './ui/views/daily.js';
import { renderProfile } from './ui/views/profile.js';
import { renderBattle, renderBattles } from './ui/views/battles.js';
import { renderTop } from './ui/views/top.js';
import { renderAdmin } from './ui/views/admin.js';
import { showAdminCard, showChallenge, showNews } from './ui/components/news.js';
import { renderPlayer } from './ui/views/player.js';
import { renderFriends } from './ui/views/friends.js';
import { renderHistory } from './ui/views/history.js';
import { renderUpdates } from './ui/views/updates.js';
import { renderTrade } from './ui/views/trade.js';
import { accessGate } from './ui/components/access.js';
import { startProgressToasts } from './ui/components/progressToasts.js';
import { connectServer, isOnline, onLive, onNotices, poll, processMarket, setSetting, takeNotices } from './state/api.js';
import { ONLINE } from './config.js';
import { activeEvent } from './core/events.js';
import { attachRemote, getState } from './state/store.js';
import { cloudAvailable, cloudLoad, cloudSave, inTelegram, initTelegram, setBackButton, setVibroCheck, startParam, tgUser } from './platform/telegram.js';
import { fullName } from './ui/components/itemCard.js';
import { sfx } from './audio/sfx.js';
import { money, toast } from './ui/dom.js';

const ROUTES = {
  cases: renderCases,
  case: renderCase,
  inventory: renderInventory,
  collections: renderCollections,
  collection: renderCollection,
  loadout: renderLoadout,
  market: renderMarket,
  craft: renderCraft,
  games: renderGames,
  profile: renderProfile,
  daily: renderDaily,
  battles: renderBattles,
  battle: renderBattle,
  top: renderTop,
  admin: renderAdmin,
  trade: renderTrade,
  player: renderPlayer,
  friends: renderFriends,
  history: renderHistory,
  updates: renderUpdates,
};

const PARENT = { case: 'cases', collection: 'collections', battle: 'battles', player: 'top', friends: 'profile', history: 'profile', updates: 'profile' };

let cleanup = null, beforePlayer = 'cases'; // откуда зашли в профиль игрока — туда и «Назад»

function route(keep = false) {
  const [name, ...params] = (location.hash.slice(1) || 'cases').split('/');
  const view = ROUTES[name] || renderCases;
  cleanup?.();
  if (name !== 'player') beforePlayer = location.hash.slice(1) || 'cases';
  closeModal();
  // Каждый экран получает новый элемент: обработчики прошлого экрана уходят вместе с ним и не срабатывают второй раз
  const root = document.createElement('div');
  document.getElementById('app').replaceChildren(root);
  const off = view(root, params.map(decodeURIComponent));
  cleanup = typeof off === 'function' ? off : null; // экран мог вернуть что-то другое (например, промис) — тогда убирать нечего
  setActiveNav(PARENT[name] || name);
  setBackButton(!!ROUTES[name] && name !== 'cases');
  if (keep !== true) scrollTo(0, 0);
}

// Кнопка «Назад» в Telegram: закрывает окно, а со страницы — в родительский раздел
function goBack() {
  if (document.getElementById('modal').classList.contains('on')) return closeModal();
  const name = location.hash.slice(1).split('/')[0];
  location.hash = name === 'collection' ? 'collections' : name === 'battle' ? 'battles' : name === 'player' ? beforePlayer : name === 'friends' || name === 'history' || name === 'updates' ? 'profile' : 'cases';
}

async function connectWithRetry() {
  for (;;) {
    try { await connectServer(); return; } catch (e) {
      const app = document.getElementById('app');
      app.innerHTML = `<div class="panel offline" style="margin-top:30px"><b>Нет связи с сервером игры</b>
        <p class="mute">${e.message.replace(/[<>&]/g, '')}</p><button class="btn" id="retry">Повторить</button></div>`;
      await new Promise((r) => document.getElementById('retry').addEventListener('click', r, { once: true }));
      app.innerHTML = '';
    }
  }
}

async function start() {
  // Telegram кладёт данные запуска в хэш (#tgWebAppData=…); скрипт Telegram их уже прочитал — убираем, у нас хэш занят роутингом
  if (location.hash.includes('tgWebApp')) history.replaceState(null, '', location.pathname + location.search + '#cases');
  // Ссылка-приглашение t.me/<бот>?startapp=b_<id> открывает сразу комнату батла
  if (/^b_[\w-]+$/.test(startParam)) history.replaceState(null, '', location.pathname + location.search + '#battle/' + startParam.slice(2));
  // ?b=<id> — кнопка в сообщении бота о вызове на батл
  const call = new URLSearchParams(location.search).get('b');
  if (/^[\w-]{1,32}$/.test(call || '')) history.replaceState(null, '', location.pathname + '#battle/' + call);
  // ?go=<экран> — кнопки в остальных сообщениях бота, ?off=tips — «Не напоминать»
  const q = new URLSearchParams(location.search), go = q.get('go'), off = q.get('off') === 'tips';
  if (/^[a-z]+(\/[\w-]+){0,2}$/.test(go || '')) history.replaceState(null, '', location.pathname + '#' + go);
  else if (off) history.replaceState(null, '', location.pathname + '#profile');
  // u_<id> — профиль игрока
  if (/^u_\d+$/.test(startParam)) history.replaceState(null, '', location.pathname + location.search + '#player/' + startParam.slice(2));
  initTelegram({ onBack: goBack });
  setVibroCheck(() => getState().settings.vibro !== false);
  if (inTelegram && tgUser) {
    await attachRemote('tg' + tgUser.id, cloudAvailable ? { load: cloudLoad, save: cloudSave } : { load: async () => null, save() {} });
  }
  // Онлайн: баланс и инвентарь живут на сервере. Первый вход переносит туда текущее сохранение.
  if (isOnline()) await connectWithRetry();

  // Зимний ивент: лёгкий снег поверх фона (CSS, отключается при prefers-reduced-motion)
  // и украшения: гирлянда под шапкой, снег на кейсах и стенде (body.ny). Кончился ивент — всё исчезает само
  if (activeEvent()?.snow) {
    document.body.classList.add('ny');
    document.body.insertAdjacentHTML('afterbegin', '<div class="flakes" aria-hidden="true"></div>');
  }

  renderHeader();
  if (activeEvent()?.snow) document.getElementById('header').insertAdjacentHTML('beforeend', '<div class="glnd" aria-hidden="true"><i></i><i></i></div>');
  startFeed(document.getElementById('feed'));
  startBoosts(document.getElementById('boosts'));
  // Ивент начался или кончился: цены и шансы другие, перерисовываем кейсы (если не крутится лента и не открыто окно)
  onLive(() => {
    const name = location.hash.slice(1).split('/')[0] || 'cases';
    const busy = document.getElementById('modal').classList.contains('on') || document.querySelector('.openrow.busy') || document.activeElement?.tagName === 'INPUT';
    if ((name === 'cases' || name === 'case') && !busy) route(true);
  });
  initModal();
  startProgressToasts();
  if (off) setSetting('tips', false).then(() => toast('Напоминаний больше не будет. Вернуть можно в Профиле')).catch((e) => toast(e.message, 'bad'));
  addEventListener('hashchange', route);
  route();
}

// Рынок: раз в 20 секунд прогоняем тики — продаём лоты, исполняем ордера (и сразу при входе — за время оффлайна)
async function marketLoop() {
  if (document.hidden) return; // за время в фоне сервер досчитает сам
  const r = await processMarket();
  for (const lot of r.sold) { sfx.coin(lot.net); toast(`Лот продан: ${fullName(lot.inst)} · +${money(lot.net)}`); }
  for (const o of r.filled) { sfx.toggle(); toast(`Ордер исполнен: ${fullName(o.inst)}`); }
}

// Сервер: живая лента и свежее состояние — подарки, обмены, итоги батлов (вне Telegram всё это молча ничего не делает)
function showNotices() {
  for (const n of takeNotices()) {
    // Ответ на вызов пришёл, пока ты и так смотришь эту комнату
    if (n.battle && location.hash === '#battle/' + n.battle.battle) continue;
    sfx.coin();
    if (n.battle && !document.getElementById('modal').classList.contains('on')) { showChallenge(n.battle); continue; }
    // Выдача от владельца — карточкой, если сейчас не открыто другое окно; иначе просто уведомлением
    if (n.card && !document.getElementById('modal').classList.contains('on')) showAdminCard(n.card);
    else toast(n.text, n.kind || '');
  }
}
let lastPoll = 0, lastInput = Date.now();
async function onlineLoop() {
  lastPoll = Date.now();
  await poll();
  showNotices();
}
// Когда спрашивать сервер: свёрнута — никогда, играет — раз в 15 секунд, отошёл — раз в минуту (config.js → ONLINE)
function pollTick() {
  if (document.hidden) return;
  const now = Date.now(), every = now - lastInput > ONLINE.idleAfterMs ? ONLINE.idleMs : ONLINE.pollMs;
  if (now - lastPoll >= every) onlineLoop();
}
// Вернулся к игре — сразу свежие данные
function wake() { lastInput = Date.now(); if (Date.now() - lastPoll >= ONLINE.pollMs) onlineLoop(); }

checkVersion(); // старая копия из кэша — сразу перезагрузиться на свежую
watchVersion();
start().then(async () => {
  await accessGate(); // бот должен иметь право писать; всё остальное — после
  marketLoop();
  setInterval(marketLoop, 20000);
  showNotices();
  setTimeout(showNews, 600); // «Что нового» — после того как открылся экран
  onNotices(() => setTimeout(showNotices, 0));
  onlineLoop();
  setInterval(pollTick, 3000);
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
  addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); marketLoop(); } });
});
