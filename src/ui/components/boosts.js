// Полоса ивентов под лентой: что сейчас действует (x2 опыт, скидка, счастливый час) и сколько осталось.

import { activeBoosts, caseName, checkLive } from '../../state/api.js';
import { duration, esc } from '../dom.js';

export function boostText(b) {
  if (b.kind === 'xp') return `Опыт x${b.x}`;
  if (b.kind === 'sale') return `Скидка ${b.x}% на кейсы`;
  return `${b.happy ? 'Счастливый час' : 'Удача'}: ${caseName(b.case)}`;
}
const ICON = { xp: '⚡', sale: '🏷', luck: '🍀' };
const link = (b) => (b.kind === 'luck' ? 'case/' + b.case : b.kind === 'sale' ? 'cases' : 'profile');

export function startBoosts(el) {
  const draw = () => {
    checkLive();
    const list = activeBoosts();
    el.hidden = !list.length;
    el.innerHTML = list.map((b) => `<a class="bst ${b.kind}" href="#${esc(link(b))}"><i>${ICON[b.kind]}</i><b>${esc(boostText(b))}</b><span>${duration(b.until - Date.now())}</span></a>`).join('');
  };
  draw();
  setInterval(draw, 1000);
}
