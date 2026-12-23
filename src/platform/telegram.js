// Telegram Mini App: определение, внешний вид, кнопка «Назад», вибрация и облачное сохранение (CloudStorage).
// Вне Telegram всё здесь молча ничего не делает — игра работает как обычный сайт.
// Скрипт telegram-web-app.js подключён в index.html до наших модулей.

import { TELEGRAM_BOT } from '../config.js';

const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;

// initData не пустая только когда страница реально открыта как Mini App
export const inTelegram = !!(tg && tg.initData);
export const tgUser = inTelegram ? tg.initDataUnsafe?.user || null : null;
// Подписанные данные запуска — их проверяет наш сервер (заголовок Authorization: tma …)
export const initData = inTelegram ? tg.initData : '';
// Параметр из ссылки t.me/<бот>?startapp=… (например b_<id> — приглашение в батл)
export const startParam = inTelegram ? tg.initDataUnsafe?.start_param || '' : '';
const at = (v) => inTelegram && tg.isVersionAtLeast?.(v);

// ---------- внешний вид ----------

export function initTelegram({ onBack }) {
  if (!inTelegram) return;
  document.documentElement.classList.add('tg');
  tg.ready();
  tg.expand?.();
  if (at('6.1')) { tg.setHeaderColor('#33363b'); tg.setBackgroundColor('#3b4250'); }
  if (at('7.10')) tg.setBottomBarColor('#2c2f34');
  // Списки и ленты листаются вертикально — без этого свайп вниз сворачивает игру
  if (at('7.7')) tg.disableVerticalSwipes();
  if (at('6.1')) tg.BackButton.onClick(onBack);
}

// Окно Telegram «Разрешить боту писать?» → true / false, null — ответа нет: старый Telegram или окно не открылось.
// Ждём недолго: Telegram на компьютере при повторном запросе может не ответить вовсе
export function requestWrite() {
  return new Promise((resolve) => {
    if (!at('6.9') || !tg.requestWriteAccess) return resolve(null);
    setTimeout(() => resolve(null), 20000);
    try { tg.requestWriteAccess((ok) => resolve(!!ok)); } catch { resolve(null); }
  });
}
// Чат с ботом: там можно нажать «Запустить» или «Разблокировать»
export function openBot() {
  const url = `https://t.me/${TELEGRAM_BOT}?start=access`;
  if (at('6.1')) tg.openTelegramLink(url); else window.open(url, '_blank');
}

export function setBackButton(visible) {
  if (!at('6.1')) return;
  if (visible) tg.BackButton.show(); else tg.BackButton.hide();
}

// Поделиться ссылкой: в Telegram — окно выбора чата, в браузере — системное меню или копирование
export async function shareLink(url, text) {
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  if (at('6.1')) return tg.openTelegramLink(share), 'shared';
  if (navigator.share) { try { await navigator.share({ url, text }); return 'shared'; } catch { return ''; } }
  await navigator.clipboard?.writeText(url);
  return 'copied';
}

// ---------- вибрация ----------

let vibro = () => true;
export function setVibroCheck(fn) { vibro = fn; }

export const haptic = {
  light() { if (at('6.1') && vibro()) tg.HapticFeedback.impactOccurred('light'); },
  tick() { if (at('6.1') && vibro()) tg.HapticFeedback.selectionChanged(); },
  heavy() { if (at('6.1') && vibro()) tg.HapticFeedback.impactOccurred('heavy'); },
  success() { if (at('6.1') && vibro()) tg.HapticFeedback.notificationOccurred('success'); },
  error() { if (at('6.1') && vibro()) tg.HapticFeedback.notificationOccurred('error'); },
};

// ---------- облачное сохранение ----------
// Лимиты Telegram: до 1024 ключей на пользователя, значение до 4096 символов.
// Сохранение режем на куски по 4000 символов. Два слота (a/b) по очереди: сначала пишем куски в свободный слот,
// потом ключ meta указывает на него. Если запись оборвётся, meta всё ещё смотрит на целый старый слот.

export const cloudAvailable = at('6.9');
const CHUNK = 4000;
const MAX_CHUNKS = 500; // 2 слота × 500 = 1000 ключей, ~2 МБ на сохранение

const call = (method, ...args) => new Promise((resolve, reject) => {
  tg.CloudStorage[method](...args, (err, val) => (err ? reject(err) : resolve(val)));
});

let meta = null; // { slot, n, t }

// → { json, t } или null, если в облаке пусто
export async function cloudLoad() {
  if (!cloudAvailable) return null;
  const raw = await call('getItem', 'meta');
  if (!raw) return null;
  meta = JSON.parse(raw);
  const keys = Array.from({ length: meta.n }, (_, i) => `${meta.slot}${i}`);
  let json = '';
  for (let i = 0; i < keys.length; i += 50) {
    const part = await call('getItems', keys.slice(i, i + 50));
    for (const k of keys.slice(i, i + 50)) json += part[k] || '';
  }
  return { json, t: meta.t };
}

let pending = null, timer = 0, writing = false;

async function flush() {
  clearTimeout(timer);
  if (writing || !pending) return;
  writing = true;
  const { json, t } = pending;
  pending = null;
  try {
    const n = Math.ceil(json.length / CHUNK) || 1;
    if (n > MAX_CHUNKS) throw new Error('Сохранение слишком большое для облака Telegram');
    const slot = meta?.slot === 'a' ? 'b' : 'a';
    await Promise.all(Array.from({ length: n }, (_, i) => call('setItem', `${slot}${i}`, json.slice(i * CHUNK, (i + 1) * CHUNK))));
    const m = { slot, n, t };
    await call('setItem', 'meta', JSON.stringify(m));
    meta = m;
  } catch (e) {
    console.warn('Облачное сохранение не удалось', e);
  } finally {
    writing = false;
    if (pending) timer = setTimeout(flush, 1000);
  }
}

// Пишем не чаще раза в 2.5 с; при сворачивании — сразу
export function cloudSave(json, t) {
  if (!cloudAvailable) return;
  pending = { json, t };
  clearTimeout(timer);
  timer = setTimeout(flush, 2500);
}

if (inTelegram) {
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  tg.onEvent?.('deactivated', flush);
}
