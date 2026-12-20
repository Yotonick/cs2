// Точка входа: шапка, роутинг по хэшу (#cases, #case/<id>, #inventory, #collections, #collection/<id>, #loadout, #market/<вкладка>, #craft/<вкладка>, #games/<вкладка>, #profile/<вкладка>,
// #battles, #battles/new, #battle/<id>, #top/<вкладка>), ивенты, рынок, связь с сервером.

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
import { renderBattle, renderBattles } from './ui/views/battles.js';
import { renderTop } from './ui/views/top.js';
import { startProgressToasts } from './ui/components/progressToasts.js';
import { processMarket, reconcileBattles, refreshLiveDrops, syncProfile } from './state/api.js';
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
  battles: renderBattles,
  battle: renderBattle,
  top: renderTop,
};

const PARENT = { case: 'cases', collection: 'collections', battle: 'battles' };

let cleanup = null;

function route() {
  const [name, ...params] = (location.hash.slice(1) || 'cases').split('/');
  const view = ROUTES[name] || renderCases;
  cleanup?.();
  closeModal();
  const root = document.getElementById('app');
  cleanup = view(root, params.map(decodeURIComponent)) || null;
  setActiveNav(PARENT[name] || name);
  setBackButton(!!ROUTES[name] && name !== 'cases');
  scrollTo(0, 0);
}

// Кнопка «Назад» в Telegram: закрывает окно, а со страницы — в родительский раздел
function goBack() {
  if (document.getElementById('modal').classList.contains('on')) return closeModal();
  const name = location.hash.slice(1).split('/')[0];
  location.hash = name === 'collection' ? 'collections' : name === 'battle' ? 'battles' : 'cases';
}

async function start() {
  // Telegram кладёт данные запуска в хэш (#tgWebAppData=…); скрипт Telegram их уже прочитал — убираем, у нас хэш занят роутингом
  if (location.hash.includes('tgWebApp')) history.replaceState(null, '', location.pathname + location.search + '#cases');
  // Ссылка-приглашение t.me/<бот>?startapp=b_<id> открывает сразу комнату батла
  if (/^b_[\w-]+$/.test(startParam)) history.replaceState(null, '', location.pathname + location.search + '#battle/' + startParam.slice(2));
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

// Сервер: живая лента, профиль для топа, незакрытые батлы (вне Telegram всё это молча ничего не делает)
async function onlineLoop() {
  refreshLiveDrops();
  syncProfile();
}

start().then(async () => {
  marketLoop();
  setInterval(marketLoop, 20000);
  onlineLoop();
  setInterval(onlineLoop, 15000);
  for (const r of await reconcileBattles()) {
    if (r.refund) toast(`Батл не состоялся, вернули ${money(r.refund)}`);
    else if (r.won) toast(`Ты выиграл батл: +${money(r.pot)}`, 'gold');
  }
});
