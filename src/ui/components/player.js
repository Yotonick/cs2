// Как выглядит игрок для других: аватар в рамке, ник своим цветом, значок и тег (клантег).
// p — строка игрока с сервера: { id, name, photo, bot, look: { f, c, b, t: { text, color } } }.
// Рамки рисует CSS (.avf.fr-<id>), список — config.js → COSMO.

import { RANKS, TELEGRAM_BOT } from '../../config.js';
import { getItem, imgUrl } from '../../core/catalog.js';
import { findCosmo } from '../../core/cosmo.js';
import { esc } from '../dom.js';

const HEX = /^#[0-9a-f]{6}$/i;

export function avatar(p, cls = '') {
  const name = p?.name || '?';
  const inner = p?.photo
    ? `<img class="av" src="${esc(p.photo)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('i'),{className:'av',textContent:this.dataset.l}))" data-l="${esc(name[0])}">`
    : `<i class="av ${p?.bot ? 'bot' : ''}">${p?.bot ? 'BOT' : esc(name[0])}</i>`;
  const f = p?.look?.f && findCosmo('frame', p.look.f) ? p.look.f : '';
  // Брелок висит только на крупной аватарке (big) и в батле (hang): в списках он был бы кашей
  const ch = p?.look?.h && /\b(big|hang)\b/.test(cls) ? getItem(p.look.h) : null;
  return `<span class="avf ${f ? 'fr-' + f : ''} ${cls}">${inner}${ch?.k === 4 ? `<img class="avch" src="${esc(imgUrl(ch.img, 128))}" alt="" onerror="this.remove()">` : ''}</span>`;
}

// Пилюля тега: [DEV]
export function tagHtml(t) {
  if (!t?.text) return '';
  const c = HEX.test(t.color || '') ? t.color : '#2fd66e';
  return `<span class="ptag" style="--tc:${c}">${esc(t.text)}</span>`;
}

// Тег + ник (цветом) + значок. tagName — обёртка ника (b по умолчанию, чтобы старые стили работали)
export function nameHtml(p, tagName = 'b') {
  const look = p?.look || {};
  const col = look.c ? findCosmo('color', look.c) : null;
  const style = col && HEX.test(col.c) ? ` style="color:${col.c}"` : '';
  const badge = look.b ? findCosmo('badge', look.b) : null;
  return `${tagHtml(look.t)}<${tagName} class="pnm ${col?.c === 'shine' ? 'shine' : ''}"${style}>${esc(p?.name || '')}</${tagName}>${look.p ? `<span class="pstar" title="Престиж ${look.p | 0}">✦${look.p | 0}</span>` : ''}${badge ? `<span class="pbadge" title="${esc(badge.n)}">${badge.icon}</span>` : ''}`;
}

// Шапка профиля с фоном игрока; inner — что лежит поверх
export function coverHtml(p, inner) {
  const g = p?.look?.g && findCosmo('bg', p.look.g) ? p.look.g : '';
  return `<div class="pcover ${g ? '' : 'bare'}"><div class="pbg ${g ? 'bg-' + g : ''}" aria-hidden="true"></div><div class="lookme">${inner}</div></div>`;
}

// Фон страницы профиля. Меняет общий фон, пока открыт экран; pageBg('') возвращает обычный
export const pageUrl = (id, small = false) => `${import.meta.env.BASE_URL}pages/${id}${small ? '-s' : ''}.webp`;
export function pageBg(id) {
  const ok = !!id && !!findCosmo('page', id), el = document.querySelector('.bg');
  document.body.classList.toggle('scene-page', ok);
  if (ok) el.style.setProperty('--page', `url(${pageUrl(id)})`); else el.style.removeProperty('--page');
}
export const pagePreview = (id) => `<span class="pbg" style="background-image:url(${pageUrl(id, true)});background-size:cover"></span>`;

// «В игре» или сколько назад заходил (сервер отдаёт это только друзьям)
export function seenText(r) {
  if (r.online) return 'В игре';
  const m = Math.max(1, Math.floor((Date.now() - r.seen) / 60000));
  if (m < 60) return `${m} мин назад`;
  if (m < 1440) return `${Math.floor(m / 60)} ч назад`;
  return `${Math.floor(m / 1440)} дн. назад`;
}

// Строка игрока в списке: ведёт в профиль (или по href), справа — tail
export const playerRow = (r, { href = `#player/${r.id}`, sub = '', tail = '' } = {}) => `<a class="trow" href="${href}">${avatar(r)}
  <span class="tnm">${nameHtml(r)}${sub || (r.username ? `<small class="mute">@${esc(r.username)}</small>` : '')}${rankBadge(r.rank)}</span>${tail}</a>`;

export const offlinePanel = (title, text) => `<div class="panel offline"><b>${esc(title)}</b><p class="mute">${esc(text)}</p>
  <a class="btn" href="https://t.me/${esc(TELEGRAM_BOT)}?startapp" target="_blank" rel="noopener">Открыть в Telegram</a></div>`;

// ---------- значки рангов: свои эмблемы (без картинок Valve), цвет — по группе рангов ----------

const SHIELD = 'M12 2.5l7.5 2.8v5.9c0 4.8-3.2 8.2-7.5 10.5-4.3-2.3-7.5-5.7-7.5-10.5V5.3z';
const STAR = (cx, cy, r) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="currentColor"/>`;
};
const chev = (y) => `<path d="M8 ${y + 3}l4-3 4 3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;

// Номер ранга внутри группы задаёт, сколько шевронов или звёзд
function emblem(rank) {
  const tier = RANKS.tier[rank];
  const k = rank - RANKS.tier.indexOf(tier);
  const shield = `<path d="${SHIELD}" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.4"/>`;
  let body;
  if (tier === 0) {
    const n = Math.min(3, 1 + Math.floor(k / 2));
    body = shield + Array.from({ length: n }, (_, i) => chev(8 + i * 3.6 - (n - 1) * 1.8)).join('');
  } else if (tier === 1) {
    const n = k + 1;
    const xs = { 1: [12], 2: [9.3, 14.7], 3: [8, 12, 16], 4: [7.6, 10.5, 13.5, 16.4] }[n];
    body = shield + xs.map((x, i) => STAR(x, n === 3 && i === 1 ? 10.2 : 11.5, n > 2 ? 2.4 : 3.2)).join('');
  } else if (tier === 2) {
    body = shield + `<path d="M12 6.5l4.2 4.9L12 16.3l-4.2-4.9z" fill="currentColor"/>`
      + (k >= 2 ? '<path d="M7 17.5h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' : '')
      + (k === 3 ? STAR(12, 4.6, 1.8) : '');
  } else if (tier === 3) {
    body = `<path d="M2 8.5c3.4-.4 6.8.9 10 4 3.2-3.1 6.6-4.4 10-4-.8 4.4-4.2 7.3-10 8.4C6.2 15.8 2.8 12.9 2 8.5z" fill="currentColor" fill-opacity=".85"/>`
      + `<path d="M12 12.5V6.5M10.2 8.3L12 6.5l1.8 1.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`
      + (k ? STAR(12, 19.6, 2) : '');
  } else if (tier === 4) {
    body = `<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.4"/>` + STAR(12, 12.3, 6);
  } else {
    body = `<circle cx="12" cy="12" r="8.6" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="1.5"/>`
      + '<path d="M3.6 12h16.8M12 3.4c2.6 2.4 3.6 5.3 3.6 8.6s-1 6.2-3.6 8.6M12 3.4C9.4 5.8 8.4 8.7 8.4 12s1 6.2 3.6 8.6M5 7.5h14M5 16.5h14" fill="none" stroke="currentColor" stroke-width="1.1"/>'
      + STAR(19.5, 4.5, 2.6);
  }
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

export function rankBadge(rank, cls = '') {
  rank = Math.max(0, Math.min(RANKS.names.length - 1, rank | 0));
  return `<span class="rk t${RANKS.tier[rank]} ${cls}" title="${esc(RANKS.names[rank])}">${emblem(rank)}<b>${esc(RANKS.short[rank])}</b></span>`;
}
