// Своя лента: линия, указатель и подложка игрока (COSMO.lines, pointers, tapes).
// dressTape(el, look) одевает готовую ленту: кейс (.roll, едет вбок) или батл (.reel, едет вниз).

import { findCosmo } from '../../core/cosmo.js';

// Вид косметики → ключ в look
export const TAPE_KEY = { line: 'l', pointer: 'o', tape: 'k' };

// Указатели смотрят вниз, на карточки; снизу ленты — тот же рисунок зеркально. scope — один по центру
const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
const POINTERS = {
  arrows: svg(26, 16, '<path d="M1 0h24L13 15z" fill="currentColor" stroke="#14161a" stroke-width="1.5"/>'),
  rhomb: svg(22, 22, '<path d="M11 1l9 10-9 10L2 11z" fill="currentColor" stroke="#14161a" stroke-width="1.5"/><path d="M11 5l5 6h-10z" fill="#fff" fill-opacity=".45"/>'),
  bullet: svg(18, 34, '<path d="M3 1h12v3H3z" fill="#8a6a2a"/><path d="M2 4h14v15H2z" fill="#d9a441"/><path d="M4 4h3v15H4z" fill="#fff" fill-opacity=".35"/><path d="M3 19h12c0 7-3 11-6 14-3-3-6-7-6-14z" fill="currentColor" stroke="#14161a"/>'),
  scope: svg(64, 64, '<g fill="none" stroke="currentColor"><circle cx="32" cy="32" r="24" stroke-width="3"/><path d="M32 2v18M32 44v18M2 32h18M44 32h18" stroke-width="2.500"/></g><circle cx="32" cy="32" r="2.500" fill="currentColor"/>'),
  blade: svg(20, 44, '<path d="M6 0h8v12H6z" fill="#2b2320"/><path d="M8 2h4v2H8zM8 6h4v2H8z" fill="#6b5a4c"/><path d="M2 12h16v3H2z" fill="currentColor"/><path d="M5 15h10v14L10 43 5 29z" fill="#dfe5ea" stroke="#14161a"/><path d="M10 15h5v14l-5 14z" fill="#9aa5af"/>'),
  crown: svg(34, 24, '<path d="M2 3l8 8 7-10 7 10 8-8-3 18H5z" fill="#f3b13a" stroke="#5a3b08" stroke-width="1.5"/><circle cx="17" cy="15" r="2.800" fill="currentColor"/>'),
  bolt: svg(24, 36, '<path d="M14 0L3 19h7L8 36l13-22h-8z" fill="currentColor" stroke="#14161a" stroke-width="1.5"/>'),
  candy: svg(24, 40, '<defs><pattern id="cdy" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="8" height="8" fill="#fff"/><rect width="4" height="8" fill="#e2323c"/></pattern></defs><path d="M17 38V12a6 6 0 0 0-12 0v3" fill="none" stroke="#14161a" stroke-width="8" stroke-linecap="round"/><path d="M17 38V12a6 6 0 0 0-12 0v3" fill="none" stroke="url(#cdy)" stroke-width="6" stroke-linecap="round"/>'),
};

function parts(look) {
  const line = findCosmo('line', look?.l), ptr = POINTERS[look?.o] ? look.o : '', tape = findCosmo('tape', look?.k);
  return {
    style: line ? { '--ln': line.c, '--lns': line.s } : {},
    html: (tape ? `<i class="pbg bg-${tape.bg} tpbg"></i>` : '') + (ptr ? `<i class="tptr pt-${ptr}" aria-hidden="true">${POINTERS[ptr]}${ptr === 'scope' ? '' : POINTERS[ptr]}</i>` : ''),
    tape: !!tape,
  };
}

export function dressTape(el, look) {
  const p = parts(look);
  el.querySelectorAll('.tpbg,.tptr').forEach((x) => x.remove());
  for (const k of ['--ln', '--lns']) if (p.style[k]) el.style.setProperty(k, p.style[k]); else el.style.removeProperty(k);
  el.classList.toggle('taped', p.tape);
  el.insertAdjacentHTML('beforeend', p.html);
}

// Маленькая лента для магазина стиля и админки
export function tapePreview(look, cls = '') {
  const p = parts(look), css = Object.entries(p.style).map(([k, v]) => `${k}:${v}`).join(';');
  return `<span class="mroll ${cls} ${p.tape ? 'taped' : ''}" style="${css}"><span class="mcards">${['#4b69ff', '#8847ff', '#d32ce6', '#4b69ff', '#eb4b4b', '#8847ff', '#4b69ff'].map((c) => `<b style="--rc:${c}"></b>`).join('')}</span>${p.html}</span>`;
}
