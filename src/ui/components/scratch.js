// Скретч-карта вместо ленты: предмет под слоем краски, стираешь пальцем. Тот же интерфейс, что у spinRoulette: { done, skip }.

import { SCRATCH } from '../../config.js';
import { RARITIES, getItem } from '../../core/catalog.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from './itemCard.js';

export function scratchCard(container, c, winInst) {
  container.className = 'scratch';
  container.innerHTML = `${itemCard({ id: winInst.id }, { showFloat: false })}<canvas aria-label="Сотри слой, чтобы увидеть предмет"></canvas>`;
  const cv = container.querySelector('canvas'), box = container.getBoundingClientRect();
  const k = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(box.width * k); cv.height = Math.round(box.height * k);
  const g = cv.getContext('2d', { willReadFrequently: true });
  const grad = g.createLinearGradient(0, 0, cv.width, cv.height);
  grad.addColorStop(0, '#8b8f97'); grad.addColorStop(0.5, '#b9bdc4'); grad.addColorStop(1, '#7c8088');
  g.fillStyle = grad; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 6 * k;
  for (let x = -cv.height; x < cv.width; x += 18 * k) { g.beginPath(); g.moveTo(x, cv.height); g.lineTo(x + cv.height, 0); g.stroke(); }
  g.fillStyle = '#2b2e34'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 ${Math.round(Math.min(30, box.width / 6) * k)}px "Fira Sans Condensed", sans-serif`;
  g.fillText('СОТРИ', cv.width / 2, cv.height / 2);
  g.globalCompositeOperation = 'destination-out';
  g.strokeStyle = '#000'; // стираем полностью: полупрозрачная кисть только затирала бы
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = SCRATCH.brush * k;

  let finished = false, last = null, moves = 0, resolveDone;
  const done = new Promise((r) => (resolveDone = r));
  const finish = () => {
    if (finished) return;
    finished = true;
    cv.classList.add('gone');
    // Цвет редкости — только когда открыто: полоса под карточкой выдала бы предмет раньше времени
    container.style.setProperty('--rc', RARITIES[getItem(winInst.id).r].color);
    container.classList.add('done');
    resolveDone();
  };
  // Доля стёртого: смотрим каждый 16-й пиксель
  const cleared = () => {
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0, all = 0;
    for (let i = 3; i < d.length; i += 64) { all++; if (d[i] < 40) n++; }
    return n / all;
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height]; };
  const rub = (e) => {
    if (!last || finished) return;
    const p = at(e);
    g.beginPath(); g.moveTo(...last); g.lineTo(p[0] + 0.01, p[1]); g.stroke();
    last = p;
    if (++moves % 6 === 0) { sfx.tick(); if (cleared() > SCRATCH.reveal) finish(); }
  };
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture?.(e.pointerId); last = at(e); rub(e); });
  cv.addEventListener('pointermove', rub);
  const up = () => { if (last && !finished && cleared() > SCRATCH.reveal) finish(); last = null; };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  return { done, skip: finish };
}
