// Косметика профиля: что у игрока открыто и как это выглядит для других (рамка, цвет ника, значок, тег, ник).
// Чистые функции: состояние приходит параметром. Настройки — config.js → COSMO.

import { ACHIEVEMENTS, COSMO, RANKS } from '../config.js';
import { getItem } from './catalog.js';
import { dayKey } from './time.js';

export const KINDS = { frame: 'frames', color: 'colors', badge: 'badges', bg: 'bgs', page: 'pages', line: 'lines', pointer: 'pointers', tape: 'tapes' };
export const KIND_NAMES = { frame: 'Рамка', color: 'Цвет ника', badge: 'Значок', bg: 'Шапка профиля', page: 'Фон профиля', line: 'Линия ленты', pointer: 'Указатель', tape: 'Подложка ленты', tag: 'Тег' };
export const listOf = (kind) => COSMO[KINDS[kind]] || [];
export const findCosmo = (kind, id) => listOf(kind).find((x) => x.id === id) || null;

// Открыто ли: куплено/выбито/выдано (cosmo.owned) или выполнено условие (ранг, ножи)
export function isOwned(s, kind, id) {
  const it = findCosmo(kind, id);
  if (!it) return false;
  if (s.cosmo.owned[kind]?.includes(id)) return true;
  if (it.how === 'rank') return s.progress.rank >= it.rank || s.progress.prestige > 0; // после престижа открытое за ранги остаётся
  if (it.how === 'prestige') return s.progress.prestige >= it.prestige;
  if (it.how === 'knives') return s.stats.drops.knives >= it.knives;
  return false;
}

// Брелок на аватарке — настоящий, из инвентаря (сам по себе или на оружии). Продал или отдал — пропадёт и с аватарки
export const hasCharm = (s, id) => getItem(id)?.k === 4 && s.inv.some((x) => x.id === id || x.charm?.id === id);

// Праздничное: можно забрать сейчас
export const eventOpen = (it, day = dayKey()) => it.how === 'event' && day >= it.from && day <= it.to;

export function howText(it) {
  if (it.how === 'buy') return `Купить за $${it.price}`;
  if (it.how === 'rank') return `С ранга ${RANKS.short[it.rank]}`;
  if (it.how === 'knives') return it.knives === 1 ? 'Выбей нож' : `Выбей ${it.knives} ножа`;
  if (it.how === 'prestige') return `Престиж ${it.prestige}`;
  if (it.how === 'drop') return 'Выпадает из кейсов';
  if (it.how === 'event') return 'Праздник прошёл';
  return 'Выдаёт владелец игры';
}

// Что видят другие: { f, c, b, t: { text, color }, g: шапка профиля, w: фон страницы профиля,
// l, o, k: линия, указатель и подложка ленты, h: id брелка, a: [id ачивок в витрине], p: престиж } — только надетое и открытое
export function lookOf(s) {
  const e = s.cosmo.eq, out = {};
  if (e.frame && isOwned(s, 'frame', e.frame)) out.f = e.frame;
  if (e.color && isOwned(s, 'color', e.color)) out.c = e.color;
  if (e.badge && isOwned(s, 'badge', e.badge)) out.b = e.badge;
  if (e.bg && isOwned(s, 'bg', e.bg)) out.g = e.bg;
  if (e.page && isOwned(s, 'page', e.page)) out.w = e.page;
  if (e.line && isOwned(s, 'line', e.line)) out.l = e.line;
  if (e.pointer && isOwned(s, 'pointer', e.pointer)) out.o = e.pointer;
  if (e.tape && isOwned(s, 'tape', e.tape)) out.k = e.tape;
  if (e.charm && hasCharm(s, e.charm)) out.h = e.charm;
  if (s.progress.prestige) out.p = s.progress.prestige;
  const a = achShown(s);
  if (a.length) out.a = a;
  const t = e.tag != null ? s.cosmo.tags[e.tag] : null;
  if (t) out.t = { text: t.text, color: t.color };
  return out;
}

// Ачивки в витрине профиля: только полученные
export const achShown = (s) => (s.cosmo.ach || []).filter((id) => s.progress.ach[id] && ACHIEVEMENTS.some((x) => x.id === id)).slice(0, COSMO.achShow);

// Проверка ника: 2–16 символов, буквы/цифры/пробел/_.-, без служебных слов
export function checkNick(nick) {
  nick = String(nick || '').replace(/\s+/g, ' ').trim();
  if (nick.length < COSMO.nickMin || nick.length > COSMO.nickMax) throw new Error(`Ник: от ${COSMO.nickMin} до ${COSMO.nickMax} символов`);
  if (!/^[\p{L}\p{N} _.\-]+$/u.test(nick)) throw new Error('В нике можно только буквы, цифры, пробел, _ . -');
  if (COSMO.reservedTags.some((w) => nick.toUpperCase().split(/[ _.\-]/).includes(w))) throw new Error('Такой ник занят');
  return nick;
}
