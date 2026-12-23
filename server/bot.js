// Сообщения от бота @cs2casesimbot: тексты, баннеры, отправка, напоминания по расписанию.
// Файл не трогает каталог предметов: его зовёт entry.js по расписанию ещё до загрузки данных игры.

import { DAY, NOTIFY, WEEKLY } from '../src/config.js';
import { dayKey, weekKey } from '../src/core/time.js';

export const GAME_URL = 'https://yotonick.github.io/cs2/';
const BANNER_V = 2; // поменял картинку в public/bot — подними, иначе Telegram возьмёт старую из кэша

export const h = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const usd = (n) => '$' + Number(n || 0).toFixed(2);
const quote = (lines) => (lines.length ? `<blockquote>${lines.join('\n')}</blockquote>` : '');

// Текст владельца: первая строка — заголовок, если после неё есть что-то ещё
export function ownerText(text) {
  const [a, ...rest] = String(text).trim().split('\n');
  const body = rest.join('\n').trim();
  return body ? `<b>${h(a.trim())}</b>\n\n${h(body)}` : h(a);
}

// Сообщения: { pic — баннер из public/bot, text — HTML для Telegram, button, go — куда ведёт кнопка }
// lines — готовые строки предметов (уже экранированы)
export const MSG = {
  friend: (n) => ({ pic: 'friend', text: `👋 <b>${h(n)} хочет к тебе в друзья</b>\n\nПрими заявку, и сможете звать друг друга на батлы и видеть, кто сейчас в игре.`, button: '👀 Посмотреть заявку', go: 'friends' }),
  accept: (n, id) => ({ pic: 'accept', text: `🤝 <b>${h(n)} теперь твой друг</b>\n\nСамое время проверить, кому из вас везёт больше.`, button: '⚔️ Вызвать на батл', go: `battles/new/${id}` }),
  battle: (n, cost, hours, id) => ({ pic: 'battle', text: `⚔️ <b>${h(n)} бросает тебе вызов!</b>\n\nБатл 1 на 1, вход <b>${usd(cost)}</b>. Победитель забирает всё.\n\n<i>Вызов ждёт ${hours} ч., потом сгорит.</i>`, button: '⚔️ Принять бой', go: `battle/${id}` }),
  call: (n, cost, size, id) => ({ pic: 'battle', text: `⚔️ <b>${h(n)} зовёт тебя в батл!</b>\n\nИгроков: ${size}, вход <b>${usd(cost)}</b>. Один забирает всё.\n\n<i>Место займёт тот, кто зайдёт первым.</i>`, button: '⚔️ Войти в батл', go: `battle/${id}` }),
  battleYes: (n, id) => ({ pic: 'result', text: `🔥 <b>${h(n)} принял твой вызов</b>\n\nКейсы уже открыты, победитель известен. Угадаешь кто?`, button: '🏆 Узнать итог', go: `battle/${id}` }),
  result: (cost, size, id) => ({ pic: 'result', text: `🏆 <b>Твой батл сыгран!</b>\n\nСоперники нашлись, пока тебя не было. Игроков: ${size}, вход <b>${usd(cost)}</b> с каждого. Один забрал всё. Вдруг это ты?`, button: '🏆 Узнать итог', go: `battle/${id}` }),
  trade: (n, get, give) => ({ pic: 'trade', text: `🔄 <b>${h(n)} предлагает обмен</b>\n\nТы получишь:\n${quote(get)}\nТы отдашь:\n${quote(give)}`, button: '🔄 Посмотреть обмен', go: 'trade/in' }),
  tradeYes: (n, get) => ({ pic: 'trade', text: `✅ <b>Обмен состоялся!</b>\n\n${h(n)} на всё согласен. Теперь это твоё:\n${quote(get)}`, button: '🎒 В инвентарь', go: 'inventory' }),
  gift: (n, get) => ({ pic: 'gift', text: `🎁 <b>${h(n)} дарит тебе подарок!</b>\n\n${quote(get)}\nВсё уже ждёт тебя в игре.`, button: '🎁 Забрать', go: 'inventory' }),
  weekly: () => ({ pic: 'weekly', text: `📦 <b>Твой недельный дроп сгорит в полночь</b>\n\nОн уже открыт, осталось выбрать ${WEEKLY.pick} предмета из ${WEEKLY.offers}. Это бесплатно и займёт десять секунд.`, button: '📦 Забрать дроп', go: 'profile/tasks', tip: true }),
  sleep: (knife, left, total) => ({ pic: 'limited', text: left > 0
    ? `🔪 <b>Сегодня охотимся на ${h(knife)}</b>\n\nОн лежит в лимитке дня. Осталось <b>${left}</b> на всех игроков, в полночь партия сменится. Успеешь?`
    : `🔪 <b>Лимитку сегодня разобрали</b>\n\nВнутри был шанс на ${h(knife)}. Новая партия с другим ножом появится в полночь, ${total} штук на всех. Будь первым!`, button: '🔪 К лимитке', go: 'case/x-limited', tip: true }),
};

const link = (go) => (go ? `${GAME_URL}?go=${encodeURIComponent(go)}` : GAME_URL);
const nightNow = () => { const hr = new Date(Date.now() + DAY.utcOffsetMs).getUTCHours(); return hr >= NOTIFY.quiet[0] || hr < NOTIFY.quiet[1]; };

async function tg(env, method, body) {
  try {
    const r = await fetch(`${env.TG_API || 'https://api.telegram.org'}/bot${env.BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await r.json();
  } catch { return { ok: false }; }
}

let noPics = 0; // баннеры не открылись (например, сайт ещё не обновился) — 10 минут шлём без них

// Почему не дошло: −2 — заблокировал бота, −1 — не давал доступ, 0 — другая причина (сбой, лимит), доступ тут ни при чём
export function whyNot(r) {
  const d = r.description || '';
  if (r.error_code === 403) return /blocked|deactivated|kicked/i.test(d) ? -2 : -1;
  return r.error_code === 400 && /chat not found|PEER_ID_INVALID/i.test(d) ? -1 : 0;
}
// Запоминаем в users.bot: при следующем входе игра попросит доступ
async function failed(env, chatId, r) {
  const why = whyNot(r);
  if (why) await env.DB.prepare('UPDATE users SET bot = ?1 WHERE id = ?2 AND bot != ?1').bind(why, chatId).run().catch(() => {});
  return false;
}
// Может ли бот писать → 1, −1, −2 или 0 (не узнали). Игроку ничего не приходит, только «печатает…» на пару секунд
export async function botCheck(env, chatId) {
  const r = await tg(env, 'sendChatAction', { chat_id: chatId, action: 'typing' });
  return r.ok ? 1 : whyNot(r);
}

// Бот может писать, только если игрок разрешил (нажал Start или согласился в игре), иначе Telegram вернёт ошибку,
// и игрок увидит всё только в игре. → номер сообщения (или true), false — не дошло
export async function botSend(env, chatId, { pic, text, button = '🎮 Открыть игру', go = '', tip = false }) {
  const rows = [[{ text: button, web_app: { url: link(go) }, style: 'success' }]];
  if (tip) rows.push([{ text: '🔕 Не напоминать', web_app: { url: `${GAME_URL}?off=tips` } }]);
  const base = { chat_id: chatId, parse_mode: 'HTML', disable_notification: nightNow(), reply_markup: { inline_keyboard: rows } };
  // Подпись к картинке у Telegram — до 1024 знаков (теги не считаются, но оставляем запас)
  if (pic && text.length <= 1000 && Date.now() > noPics) {
    const r = await tg(env, 'sendPhoto', { ...base, photo: `${GAME_URL}bot/${pic}.jpg?v=${BANNER_V}`, caption: text });
    if (r.ok) return r.result?.message_id || true;
    if (r.error_code !== 400 || !/photo|url|file|media|webp|image|content/i.test(r.description || '')) return failed(env, chatId, r); // дело не в картинке
    noPics = Date.now() + 600000;
  }
  const r = await tg(env, 'sendMessage', { ...base, text, link_preview_options: { is_disabled: true } });
  return r.ok === true ? r.result?.message_id || true : failed(env, chatId, r);
}

// Убрать своё сообщение (отмена выдачи). Не вышло — не страшно
export const botDelete = (env, chatId, id) => tg(env, 'deleteMessage', { chat_id: chatId, message_id: Number(id) });

// Учёт для админки: сколько сообщений какого вида ушло (n) и не дошло (minus)
export const pingStat = (env, kind, sent, failed) => env.DB.prepare(`INSERT INTO econ (day, kind, key, n, minus) VALUES (?1, 'ping', ?2, ?3, ?4)
  ON CONFLICT(day, kind, key) DO UPDATE SET n = n + ?3, minus = minus + ?4`).bind(dayKey(), kind, sent, failed).run();

const ON = (key) => `COALESCE(json_extract(s.state, '$.settings.${key}'), 1) = 1`;

// Сообщение о другом игроке: если получатель не выключил такие и от этого же игрока (ref) недавно не было такого же.
// Шлём, даже если он в игре: точно узнать, что игрок только что вышел, нельзя, а потерянная заявка хуже повтора.
// Итог батла — только ушедшим, иначе бот писал бы после каждого батла
export async function notify(env, to, kind, ref, msg) {
  try {
    const now = Date.now();
    const x = await env.DB.prepare(`SELECT 1 FROM users u LEFT JOIN states s ON s.id = u.id WHERE u.id = ?1 AND u.banned = 0 AND u.updated <= ?2 AND ${ON('pings')}`).bind(to, now - (kind === 'result' ? NOTIFY.hereMs : 0)).first();
    if (!x) return;
    const r = await env.DB.prepare(`INSERT INTO pings (user_id, kind, ref, t) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(user_id, kind, ref) DO UPDATE SET t = ?4 WHERE t <= ?4 - ?5`)
      .bind(to, kind, String(ref), now, NOTIFY.gapMs[kind] || 0).run();
    if (!r.meta.changes) return;
    const ok = await botSend(env, to, msg);
    await pingStat(env, kind, ok ? 1 : 0, ok ? 0 : 1);
  } catch (e) { console.error('Уведомление не ушло', e); } // само действие игрока уже выполнено, из-за сообщения не падаем
}

// ---------- напоминания по расписанию (каждый день с 18:00 по Москве, пачками) ----------

// Кому сегодня напомнить → [{ id, kind }]. Не больше одного напоминания игроку в день.
export async function dueReminders(env, now = Date.now()) {
  const week = weekKey(new Date(now)), sunday = new Date(now + DAY.utcOffsetMs).getUTCDay() === 0;
  const out = [];
  if (sunday) { // дроп сгорает в ночь на понедельник: напоминаем тем, кто его открыл и не забрал
    const { results } = await env.DB.prepare(`SELECT u.id FROM states s JOIN users u ON u.id = s.id
      WHERE u.banned = 0 AND u.updated < ?1 - 120000 AND ${ON('tips')} AND json_extract(s.state, '$.progress.weekly.week') = ?2
        AND json_extract(s.state, '$.progress.xp') - json_extract(s.state, '$.progress.weekly.xp0') >= ${WEEKLY.xpNeeded}
        AND COALESCE(json_extract(s.state, '$.progress.weekly.picked'), 0) = 0
        AND NOT EXISTS (SELECT 1 FROM pings p WHERE p.user_id = u.id AND p.kind = 'weekly' AND p.ref = ?2) LIMIT ${NOTIFY.batch}`).bind(now, week).all();
    out.push(...results.map((r) => ({ id: r.id, kind: 'weekly' })));
  }
  if (out.length < NOTIFY.batch) { // давно не заходил: один раз, пока не вернётся
    const { results } = await env.DB.prepare(`SELECT u.id FROM users u JOIN states s ON s.id = u.id
      WHERE u.banned = 0 AND u.updated >= ?1 AND u.updated < ?2 AND ${ON('tips')}
        AND NOT EXISTS (SELECT 1 FROM pings p WHERE p.user_id = u.id AND ((p.kind = 'sleep' AND p.t > u.updated) OR (p.kind = 'weekly' AND p.t > ?3))) LIMIT ${NOTIFY.batch}`)
      .bind(NOTIFY.since, now - NOTIFY.sleepMs, now - 20 * 3600 * 1000).all();
    const has = new Set(out.map((x) => x.id));
    out.push(...results.filter((r) => !has.has(r.id)).slice(0, NOTIFY.batch - out.length).map((r) => ({ id: r.id, kind: 'sleep' })));
  }
  return out;
}

// Сначала отмечаем, потом шлём: если что-то сорвётся, лучше промолчать, чем написать дважды
export async function sendReminders(env, due, { knife, left, total }, now = Date.now()) {
  const week = weekKey(new Date(now));
  await env.DB.batch([
    ...due.map((d) => env.DB.prepare(`INSERT INTO pings (user_id, kind, ref, t) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(user_id, kind, ref) DO UPDATE SET t = ?4`).bind(d.id, d.kind, d.kind === 'weekly' ? week : '', now)),
    env.DB.prepare(`DELETE FROM pings WHERE kind != 'sleep' AND t < ?`).bind(now - 30 * 86400000),
  ]);
  const ok = await Promise.all(due.map((d) => botSend(env, d.id, d.kind === 'weekly' ? MSG.weekly() : MSG.sleep(knife, left, total))));
  for (const kind of new Set(due.map((d) => d.kind))) {
    const sent = due.filter((d, i) => d.kind === kind && ok[i]).length;
    await pingStat(env, kind, sent, due.filter((d) => d.kind === kind).length - sent);
  }
}
