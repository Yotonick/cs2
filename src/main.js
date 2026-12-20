// Точка входа: шапка, роутинг по хэшу (#cases, #case/<id>, #inventory, #collections, #collection/<id>, #loadout), ивенты.

import './styles/main.css';
import { activeEvent } from './core/events.js';
import { renderHeader, setActiveNav } from './ui/header.js';
import { initModal, closeModal } from './ui/dom.js';
import { startSnow } from './ui/components/snow.js';
import { renderCases } from './ui/views/cases.js';
import { renderCase } from './ui/views/case.js';
import { renderInventory } from './ui/views/inventory.js';
import { renderCollection, renderCollections } from './ui/views/collections.js';
import { renderLoadout } from './ui/views/loadout.js';

const ROUTES = {
  cases: renderCases,
  case: renderCase,
  inventory: renderInventory,
  collections: renderCollections,
  collection: renderCollection,
  loadout: renderLoadout,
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
  scrollTo(0, 0);
}

renderHeader();
initModal();
if (activeEvent()?.snow) startSnow();
addEventListener('hashchange', route);
route();
