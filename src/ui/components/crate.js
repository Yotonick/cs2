// Картинка своего кейса: ящик своей отрисовки (SVG, цвет темы) и главный скин набора спереди.
// Никаких чужих артов: форма и узор — свои.

import { imgUrl } from '../../core/catalog.js';
import { esc } from '../dom.js';

// Готовая картинка кейса из public/cases (если есть)
export const casePic = (c) => (c.pic ? import.meta.env.BASE_URL + c.pic : '');

export function crateArt(c, { size = 256 } = {}) {
  // Лимитка дня: ящик всегда один, а поверх — главный нож сегодняшнего набора
  if (c.limited) return `<div class="crate pic lim-day"><img src="${import.meta.env.BASE_URL}cases/limited.webp" alt=""><img class="kn" src="${esc(imgUrl(c.img, 256))}" alt="" loading="lazy" onerror="this.remove()"></div>`;
  // Сувенирный набор — настоящая картинка из CS2, у брелоков — самый редкий брелок набора
  if (c.pack) return `<div class="crate pic"><img src="${esc(imgUrl(c.img, size))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></div>`;
  if (c.pic) return `<div class="crate pic"><img src="${esc(casePic(c))}" alt="" loading="lazy"></div>`;
  const id = 'g' + c.id.replace(/[^\w]/g, '');
  const col = esc(c.color || '#55606e');
  return `<div class="crate" style="--cc:${col}">
    <svg viewBox="0 0 200 150" aria-hidden="true">
      <defs>
        <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${col}" stop-opacity=".55"/></linearGradient>
        <linearGradient id="${id}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <pattern id="${id}p" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="8" height="8" fill="none"/><line x1="0" y1="0" x2="0" y2="8" stroke="#000" stroke-opacity=".12" stroke-width="3"/></pattern>
      </defs>
      <ellipse cx="100" cy="138" rx="86" ry="8" fill="#000" opacity=".35"/>
      <path d="M26 34 L38 14 H162 L174 34 Z" fill="${col}"/>
      <path d="M26 34 L38 14 H162 L174 34 Z" fill="url(#${id}l)"/>
      <rect x="18" y="34" width="164" height="98" fill="#1b1d21"/>
      <rect x="20" y="34" width="160" height="96" fill="url(#${id}b)"/>
      <rect x="20" y="34" width="160" height="96" fill="url(#${id}p)"/>
      <rect x="20" y="34" width="160" height="24" fill="#000" opacity=".28"/>
      <rect x="20" y="57" width="160" height="2" fill="#fff" opacity=".18"/>
      <g fill="#c9ced6" opacity=".9">
        <rect x="18" y="32" width="16" height="16"/><rect x="166" y="32" width="16" height="16"/>
        <rect x="18" y="116" width="16" height="16"/><rect x="166" y="116" width="16" height="16"/>
        <rect x="56" y="40" width="14" height="22"/><rect x="130" y="40" width="14" height="22"/>
      </g>
      <g fill="#6c727c"><rect x="59" y="52" width="8" height="6"/><rect x="133" y="52" width="8" height="6"/></g>
      <rect x="20" y="126" width="160" height="4" fill="#000" opacity=".3"/>
      <rect x="40" y="70" width="120" height="50" fill="#000" opacity=".18"/>
    </svg>
    ${c.img ? `<img src="${esc(imgUrl(c.img, size))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : ''}
  </div>`;
}
