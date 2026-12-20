// Графики цен на SVG: маленький «спарклайн» для списков и большой график с осями.

import { MARKET } from '../../config.js';
import { money } from '../dom.js';

const color = (arr) => (arr[arr.length - 1] >= arr[0] ? 'var(--good)' : 'var(--bad)');

function path(arr, w, h, pad = 2) {
  const min = Math.min(...arr), max = Math.max(...arr), span = max - min || 1;
  const step = (w - pad * 2) / Math.max(1, arr.length - 1);
  return arr.map((v, i) => `${(pad + i * step).toFixed(1)},${(h - pad - ((v - min) / span) * (h - pad * 2)).toFixed(1)}`).join(' ');
}

export function sparkline(arr, w = 90, h = 30) {
  if (!arr.length) return '';
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${path(arr, w, h)}" fill="none" stroke="${color(arr)}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}

// Изменение в процентах от первой точки до последней
export function change(arr) {
  if (arr.length < 2 || !arr[0]) return 0;
  return (arr[arr.length - 1] / arr[0] - 1) * 100;
}

export const changeHtml = (arr) => {
  const c = change(arr);
  return `<span class="${c >= 0 ? 'up' : 'down'}">${c >= 0 ? '+' : ''}${c.toFixed(1)}%</span>`;
};

// Большой график: линия, заливка, мин/макс и подписи времени
export function bigChart(arr, { h = 220 } = {}) {
  if (!arr.length) return '';
  const w = 800;
  const min = Math.min(...arr), max = Math.max(...arr);
  const pts = path(arr, w, h, 8);
  const hours = Math.round((arr.length * MARKET.tickMs) / 3600000);
  return `<div class="bigchart">
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="8,${h - 8} ${pts} ${w - 8},${h - 8}" fill="${color(arr)}" opacity=".12"/>
      <polyline points="${pts}" fill="none" stroke="${color(arr)}" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>
    <div class="ax"><span>${hours} ч назад</span><span>макс ${money(max)} · мин ${money(min)}</span><span>сейчас</span></div>
  </div>`;
}
