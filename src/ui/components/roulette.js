// Лента открытия кейса. spinRoulette(container, caseObj, winInst, { fast }) → { done: Promise, skip() }
// Победная карточка стоит на позиции ROULETTE.winIndex, лента едет влево и тормозит на ней.
// «Пролёт»: иногда ставим ★ прямо перед победной карточкой и останавливаемся в паре пикселей за ней.

import { ROULETTE } from '../../config.js';
import { getItem, rarityColor } from '../../core/catalog.js';
import { fillerItem } from '../../core/drop.js';
import { rand } from '../../core/rng.js';
import { sfx } from '../../audio/sfx.js';
import { goldCard, itemCard } from './itemCard.js';
import { dressTape } from './tape.js';

export function spinRoulette(container, c, winInst, { fast = false, sound = true, look = null } = {}) {
  const { cards, winIndex: W, cardWidth, gap } = ROULETTE;
  const step = cardWidth + gap;
  // В кейсах CS2 нож прячется за золотой ★-карточкой (канон); в своих кейсах показываем сам предмет
  const hide = !c.custom;
  const winRare = hide && getItem(winInst.id).r === 4;
  const nearMiss = hide && !winRare && c.pool[4].length && rand() < ROULETTE.nearMissChance;

  const html = [];
  for (let i = 0; i < cards; i++) {
    if (i === W) html.push(winRare ? goldCard() : itemCard({ id: winInst.id }, { showFloat: false }));
    else if (nearMiss && i === W - 1) html.push(goldCard());
    else {
      const f = fillerItem(c);
      html.push(f.r === 4 && hide ? goldCard() : itemCard({ id: f.id }, { showFloat: false }));
    }
  }

  container.innerHTML = `<div class="strip">${html.join('')}</div>`;
  const strip = container.firstElementChild;
  dressTape(container, look); // линия, указатель и подложка игрока
  const center = container.clientWidth / 2;
  const offset = nearMiss ? 2 + rand() * 6 : 10 + rand() * (cardWidth - 20);
  const target = center - (W * step + offset);
  const dur = fast ? ROULETTE.fastDurationMs : ROULETTE.durationMs;

  strip.style.transform = `translateX(${center - step * 2}px)`;
  let finished = false, raf = 0, lastIdx = -1, resolveDone;
  const done = new Promise((r) => (resolveDone = r));

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    strip.style.transition = 'none';
    strip.style.transform = `translateX(${target}px)`;
    strip.children[W].classList.add('win');
    // Сцена окрашивается в цвет редкости выпавшего предмета
    container.style.setProperty('--rc', rarityColor(getItem(winInst.id)));
    container.classList.add('done');
    resolveDone();
  };

  const watch = () => {
    const x = new DOMMatrix(getComputedStyle(strip).transform).m41;
    const idx = Math.floor((center - x) / step);
    if (idx !== lastIdx) {
      lastIdx = idx;
      if (sound) sfx.tick();
    }
    if (!finished) raf = requestAnimationFrame(watch);
  };

  // Два кадра, чтобы браузер применил стартовую позицию, и только потом включаем переход
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (finished) return;
    strip.style.transition = `transform ${dur}ms cubic-bezier(.08,.6,.12,1)`;
    strip.style.transform = `translateX(${target}px)`;
    raf = requestAnimationFrame(watch);
    strip.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, dur + 400); // подстраховка, если transitionend не придёт
  }));

  return { done, skip: finish };
}
