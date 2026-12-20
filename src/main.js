// Точка входа: шапка, роутинг по хэшу (#cases, #case/<id>, #inventory, #collections, #collection/<id>, #loadout, #market/<вкладка>, #craft/<вкладка>, #games/<вкладка>, #profile/<вкладка>), ивенты, рынок.

import './styles/main.css';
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
import { renderProfile } from './ui/views/profile.js';
import { startProgressToasts } from './ui/components/progressToasts.js';
import { processMarket } from './state/api.js';
import { activeEvent } from './core/events.js';
import { attachRemote, getState } from './state/store.js';
import { cloudAvailable, cloudLoad, cloudSave, inTelegram, initTelegram, setBackButton, setVibroCheck, tgUser } from './platform/telegram.js';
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
};

let cleanup = null;

function route() {
  const [name, ...params] = (location.hash.slice(1) || 'cases').split('/');
  const view = ROUTES[name] || renderCases;
  cleanup?.();
  closeModal();
  const root = document.getElementById('app');
  cleanup = view(root, params.map(decodeURIComponent)) || null;
  setActiveNav(name === 'case' ? 'cases' : name === 'collection' ? 'collections' : name);
  setBackButton(!!ROUTES[name] && name !== 'cases');
  scrollTo(0, 0);
}

// Кнопка «Назад» в Telegram: закрывает окно, а со страницы — в родительский раздел
function goBack() {
  if (document.getElementById('modal').classList.contains('on')) return closeModal();
  const name = location.hash.slice(1).split('/')[0];
  location.hash = name === 'collection' ? 'collections' : 'cases';
}

async function start() {
  // Telegram кладёт данные запуска в хэш (#tgWebAppData=…); скрипт Telegram их уже прочитал — убираем, у нас хэш занят роутингом
  if (location.hash.includes('tgWebApp')) history.replaceState(null, '', location.pathname + location.search + '#cases');
  initTelegram({ onBack: goBack });
  setVibroCheck(() => getState().settings.vibro !== false);
  if (inTelegram && tgUser) {
    await attachRemote('tg' + tgUser.id, cloudAvailable ? { load: cloudLoad, save: cloudSave } : { load: async () => null, save() {} });
  }

  // Зимний ивент: лёгкий снег поверх фона (CSS, отключается при prefers-reduced-motion)
  if (activeEvent()?.snow) document.body.insertAdjacentHTML('afterbegin', '<div class="flakes" aria-hidden="true"></div>');

  renderHeader();
  startFeed(document.getElementById('feed'));
  initModal();
  startProgressToasts();
  addEventListener('hashchange', route);
  route();
}

// Рынок: раз в 20 секунд прогоняем тики — продаём лоты, исполняем ордера (и сразу при входе — за время оффлайна)
async function marketLoop() {
  const r = await processMarket();
  for (const lot of r.sold) { sfx.coin(lot.net); toast(`Лот продан: ${fullName(lot.inst)} · +${money(lot.net)}`); }
  for (const o of r.filled) { sfx.toggle(); toast(`Ордер исполнен: ${fullName(o.inst)}`); }
}

start().then(() => {
  marketLoop();
  setInterval(marketLoop, 20000);
});
