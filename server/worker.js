// Сервер игры: Cloudflare Worker «cs2-sim» + база D1 (binding DB). Секрет BOT_TOKEN — токен бота @cs2casesimbot,
// нужен, чтобы проверять подпись Telegram initData (заголовок Authorization: tma <initData>).
//
// Источник правды по балансу и инвентарю — сервер (таблица states). Любое действие игрока выполняется здесь тем же кодом,
// что в игре (src/state/actions.js): берём состояние из базы, подставляем, вызываем действие, сохраняем.
// Сохранение условное (rev), а всё, что затрагивает других игроков (батлы, подарки, обмен), идёт в той же транзакции
// D1 и проверяется «токеном записи» — если состояние не сохранилось, ничего другого тоже не случится.
// Другим игрокам вещи и деньги приходят через inbox: их забирает следующий запрос получателя.
// Сборка: npm run server:build → server/dist/worker.js. Выкатка описана в docs/SERVER.md.

import { BATTLE, COSMO, ELO, FRIENDS, GOAL, LEADERBOARD, LIMITED, ONLINE, TRADE } from '../src/config.js';
import { getItem } from '../src/core/catalog.js';
import { battleExpiresAt, battleSetup, eloDeltas, rollBattle } from '../src/core/battle.js';
import { marketAt } from '../src/core/market.js';
import { makeBoost, setLive } from '../src/core/live.js';
import { dayKey, weekKey } from '../src/core/time.js';
import { uid } from '../src/core/rng.js';
import { botById, botProfiles, botsOnline, isBotId } from '../src/core/bots.js';
import * as A from '../src/state/actions.js';
import { cleanSettings, fresh, getState, migrate, useState } from '../src/state/store.js';
import { adminNote, itemName } from '../src/core/adminNote.js';
import { loadoutOf } from '../src/core/loadout.js';
import { limitedCase } from '../src/core/custom.js';
import { checkInitData } from './auth.js';
import { MSG, botCheck, botDelete, botSend, h, notify, ownerText, pingStat, sendReminders } from './bot.js';

const ORIGINS = ['https://yotonick.github.io', 'http://localhost:5173', 'http://localhost:4173'];

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function cors(req) {
  const o = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const json = (req, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(req) } });

async function auth(req, env) {
  if (!env.BOT_TOKEN) throw new HttpError(503, 'Сервер ещё не настроен: нет токена бота');
  const h = req.headers.get('Authorization') || '';
  const u = h.startsWith('tma ') ? await checkInitData(h.slice(4), env.BOT_TOKEN) : null;
  if (!u) throw new HttpError(401, 'Открой игру через Telegram');
  const now = Date.now();
  // Записи в базу дороже чтения и кончаются первыми, поэтому «был в игре» обновляем раз в ONLINE.touchMs, а не на каждый запрос
  let r = await env.DB.prepare('SELECT nick, look, banned, bot, name, username, photo, updated FROM users WHERE id = ?').bind(u.id).first();
  if (!r || now - r.updated > ONLINE.touchMs || r.name !== u.name || r.username !== u.username || r.photo !== u.photo) {
    r = await env.DB.prepare(`INSERT INTO users (id, name, username, photo, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
      ON CONFLICT(id) DO UPDATE SET name = ?2, username = ?3, photo = ?4, updated = ?5 RETURNING nick, look, banned, bot`).bind(u.id, u.name, u.username, u.photo, now).first();
  }
  u.owner = isOwner(env, u.id);
  if (r?.banned && !u.owner) throw new HttpError(403, 'Аккаунт заблокирован');
  u.tgName = u.name;
  u.name = r?.nick || u.name; // ник из игры важнее имени в Telegram
  u.look = parseLook(r?.look);
  u.bot = r?.bot || 0;
  return u;
}

const isOwner = (env, id) => !!env.OWNER_ID && String(id) === String(env.OWNER_ID);
const parseLook = (x) => { try { return x ? JSON.parse(x) : {}; } catch { return {}; } };
// Строка users → то, что видят другие: имя = ник из игры или имя в Telegram, плюс рамка/цвет/значок/тег
const pub = ({ nick, look, ...r }) => ({ ...r, name: nick || r.name, look: parseLook(look) });

async function body(req) {
  const t = await req.text();
  if (t.length > 3_000_000) throw new HttpError(413, 'Слишком большой запрос');
  try { return JSON.parse(t || '{}'); } catch { throw new HttpError(400, 'Неверный запрос'); }
}

// Клиенту не отдаём поля с «_» (точка краша и т.п.)
const publicState = (s) => JSON.parse(JSON.stringify(s, (k, v) => (k.startsWith('_') ? undefined : v)));

// ---------- ивенты ----------

// Что запущено из админки. Каждый изолят перечитывает раз в 10 секунд, чтобы не ходить в базу на каждый запрос
let live = { boosts: [] }, liveAt = 0;
async function loadLive(env, force = false) {
  if (force || Date.now() - liveAt > 10000) {
    const r = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'live'`).first();
    live = r ? JSON.parse(r.value) : { boosts: [] };
    liveAt = Date.now();
    setLive(live);
  }
  return live;
}
async function saveLive(env, boosts) {
  boosts = boosts.filter((b) => b.until > Date.now());
  await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('live', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1`).bind(JSON.stringify({ boosts })).run();
  return loadLive(env, true);
}

// ---------- общая цель недели ----------

// Сколько кейсов открыли все вместе: settings, key = 'goal:<неделя>'
const goalKey = () => 'goal:' + weekKey();
let goalList = null; // «Кто сколько внёс»: { week, at, rows }
async function loadGoal(env) {
  const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(goalKey()).first();
  const x = { week: weekKey(), n: Number(r?.value) || 0 };
  A.setGoal(x);
  return x;
}
// Прибавить n к счётчику в settings — в той же транзакции, что и открытие
const countStmt = (env, key, n, G) => env.DB.prepare(`INSERT INTO settings (key, value) SELECT ?1, CAST(?2 AS TEXT) WHERE ${G}
  ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + ?2 AS TEXT)`).bind(key, n);

// ---------- лимитка дня ----------

// Счётчик партии лежит в settings: key = 'limited:<день>', value — сколько открыто.
// Размер партии и сколько можно в одни руки владелец меняет в админке: key = 'limitcfg' (нет записи — числа из config.js)
const limitKey = () => 'limited:' + dayKey();
async function loadLimited(env) {
  const { results } = await env.DB.prepare(`SELECT key, value FROM settings WHERE key IN (?, 'limitcfg')`).bind(limitKey()).all();
  const get = (k) => results.find((r) => r.key === k)?.value;
  const { perDay, perHand } = { ...LIMITED, ...JSON.parse(get('limitcfg') || '{}') };
  const x = { day: dayKey(), left: Math.max(0, perDay - (Number(get(limitKey())) || 0)), perDay, perHand };
  A.setLimited(x);
  return x;
}

// ---------- общее для всех ----------

// Лента, онлайн, цель и лимитка одинаковы для всех игроков: читаем из базы раз в ONLINE.sharedMs на изолят
let shared = null;
async function loadShared(env) {
  const now = Date.now();
  if (shared && now - shared.at < ONLINE.sharedMs && shared.day === dayKey()) return shared;
  const [drops, on, goal, limited] = await Promise.all([
    env.DB.prepare(`SELECT d.id, d.user_id, COALESCE(NULLIF(u.nick, ''), d.name) AS name, u.look, d.item, d.price, d.case_id, d.t
      FROM drops d LEFT JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT ?`).bind(LEADERBOARD.feedSize).all(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE updated > ?').bind(now - 5 * 60 * 1000).first(), // кто заходил за 5 минут
    loadGoal(env), loadLimited(env),
  ]);
  // Кладём только готовое: чужой незавершённый запрос ждать нельзя — оборвётся тот, оборвёмся и мы
  shared = { at: now, day: dayKey(), rows: drops.results.map((r) => ({ ...r, look: parseLook(r.look), item: JSON.parse(r.item) })), on: on?.n || 0, goal, limited };
  return shared;
}

// ---------- экономика ----------

// Что действие сделало с деньгами → строки таблицы econ. a, b — баланс и бонусы до и после.
function econRows(tag, a, b, result) {
  const cents = (x) => Math.round(x * 100) / 100;
  const bonus = cents(b.bonus - a.bonus), main = cents(b.balance - a.balance - bonus), rows = [];
  if (main) rows.push(['flow', tag, 1, main < 0 ? -main : 0, main > 0 ? main : 0]);
  if (bonus) rows.push(['flow', /^(claim|spin|promo|redeem)/.test(tag) ? tag : 'rewards', 1, 0, bonus]); // rewards — ранги и ачивки посреди другого действия
  if (tag === 'openCase' && result?.cost) rows.push(['case', String(result.caseId).slice(0, 64), result.drops.length, result.cost, cents(result.drops.reduce((s, d) => s + d.price, 0))]);
  return rows;
}
const econStmt = (env, rows, G) => env.DB.prepare(`INSERT INTO econ (day, kind, key, n, minus, plus) SELECT * FROM (VALUES ${rows.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}) WHERE ${G}
  ON CONFLICT(day, kind, key) DO UPDATE SET n = n + excluded.n, minus = minus + excluded.minus, plus = plus + excluded.plus`).bind(...rows.flatMap((x) => [dayKey(), ...x]));

// ---------- состояние игрока ----------

// Действия выполняются по одному на изолят: модуль store хранит одно «текущее» состояние
let chain = Promise.resolve();
function exclusive(fn) {
  const p = chain.then(fn);
  chain = p.catch(() => {});
  return p;
}

const parseInbox = (rows) => rows.map((r) => ({ id: r.id, kind: r.kind, payload: JSON.parse(r.payload) }));

/**
 * Выполнить fn над состоянием игрока и сохранить.
 * opts.cond   — { sql, binds }: дополнительное условие к сохранению (например, «комната ещё открыта»); не выполнилось → 409
 * opts.tag    — имя действия для статистики экономики
 * opts.extra  — (G, out) => [statements]: что ещё записать в той же транзакции; G — SQL-условие «наше сохранение прошло»
 * → { result, events, notices, state, rev, changed }
 */
async function withState(env, id, fn, opts = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await env.DB.prepare('SELECT state, rev FROM states WHERE id = ?').bind(id).first();
    if (!row) throw new HttpError(409, 'Сохранение ещё не перенесено на сервер, перезапусти игру');
    // skipInbox: действие над чужим состоянием (админка) — почту игрока не трогаем, её заберёт он сам
    const inbox = opts.skipInbox ? [] : parseInbox((await env.DB.prepare('SELECT id, kind, payload FROM inbox WHERE user_id = ? AND avail_at <= ? ORDER BY id')
      .bind(id, Date.now()).all()).results);

    const out = await exclusive(async () => {
      useState(migrate(JSON.parse(row.state)));
      const start = JSON.stringify(getState());
      A.takeProgressEvents();
      const notices = inbox.length ? A.applyInbox(inbox) : [];
      if (isOwner(env, id)) A.ensureOwnerPerks();
      const mid = JSON.stringify(getState());
      const purse = () => ({ balance: getState().balance, bonus: getState().stats.bonusEarned });
      const before = purse();
      let result, error = null;
      try { result = fn ? await fn() : undefined; } catch (e) { error = e; }
      const events = A.takeProgressEvents();
      const end = error ? mid : JSON.stringify(getState());
      const econ = error || !opts.tag ? [] : econRows(opts.tag, before, purse(), result);
      if (error) useState(JSON.parse(mid));
      return { result, error, econ, events, notices, json: end, changed: end !== start, profile: A.publicProfile(), state: getState() };
    });
    if (out.error && !inbox.length) throw out.error;

    const tok = crypto.randomUUID();
    const G = `(SELECT tok FROM states WHERE id = ${Number(id)}) = '${tok}'`;
    const extra = out.error || !opts.extra ? [] : opts.extra(G, out);
    if (!out.changed && !extra.length) {
      if (out.error) throw out.error;
      return { ...out, rev: row.rev };
    }
    const now = Date.now();
    const cond = !out.error && opts.cond ? opts.cond : null;
    const p = out.profile;
    const stmts = [
      env.DB.prepare(`UPDATE states SET state = ?, rev = rev + 1, tok = ?, updated = ? WHERE id = ? AND rev = ?${cond ? ' AND ' + cond.sql : ''}`)
        .bind(out.json, tok, now, id, row.rev, ...(cond ? cond.binds : [])),
      ...(inbox.length ? [env.DB.prepare(`DELETE FROM inbox WHERE id IN (${inbox.map((x) => Number(x.id)).join(',')}) AND ${G}`)] : []),
      // Профиль для топа пишем, только если в нём что-то поменялось (клики и ставки его не меняют)
      env.DB.prepare(`UPDATE users SET rank = ?1, inv_value = ?2, best_price = ?3, best_item = ?4, knives = ?5, opened = ?6, showcase = ?7, nick = ?8, look = ?9 WHERE id = ?10 AND ${G}
        AND (rank IS NOT ?1 OR inv_value IS NOT ?2 OR best_price IS NOT ?3 OR best_item IS NOT ?4 OR knives IS NOT ?5 OR opened IS NOT ?6 OR showcase IS NOT ?7 OR nick IS NOT ?8 OR look IS NOT ?9)`)
        .bind(p.rank | 0, p.invValue, p.bestPrice, p.best ? JSON.stringify(p.best) : null, p.knives | 0, p.opened | 0, JSON.stringify(p.showcase),
          p.nick || '', JSON.stringify(p.look || {}), id),
      ...(out.econ.length ? [econStmt(env, out.econ, G)] : []),
      ...extra,
    ];
    const res = await env.DB.batch(stmts);
    if (res[0].meta.changes) {
      if (out.error) throw out.error;
      return { ...out, rev: row.rev + 1 };
    }
    // Не сохранилось: либо кто-то успел раньше (пробуем заново), либо не выполнилось условие
    if (cond) {
      const r2 = await env.DB.prepare('SELECT rev FROM states WHERE id = ?').bind(id).first();
      if (r2.rev === row.rev) throw new HttpError(409, opts.condMsg || 'Не получилось, попробуй ещё раз');
    }
  }
  throw new HttpError(409, 'Слишком много одновременных действий, попробуй ещё раз');
}

const reply = (req, out, extra = {}) => json(req, {
  result: out.result, events: out.events, notices: out.notices, rev: out.rev,
  ...(out.changed ? { state: publicState(out.state) } : {}), ...extra,
});

// Действия, которые клиент может вызвать (всё остальное — только чтение, его клиент считает сам)
const ACTS = new Set([
  'openCase', 'toggleFavCase', 'saveBattleSet', 'deleteBattleSet', 'sell', 'toggleFav', 'toggleLock', 'equip', 'unequip', 'claimCollection',
  'buyListing', 'listItem', 'cancelLot', 'placeOrder', 'cancelOrder', 'processMarket',
  'signTradeup', 'upgrade', 'applySticker', 'attachCharm', 'detachCharm', 'scrapeSticker', 'craftStickers', 'setNameTag', 'removeNameTag',
  'playCoinflip', 'playRoulette', 'playScratch', 'playPlinko', 'minesStart', 'minesOpen', 'minesCashout', 'towerStart', 'towerPick', 'towerCashout',
  'buyClicker', 'claimAuto', 'crashStart', 'crashPoll', 'crashCashout',
  'claimHourly', 'claimDaily', 'clickBatch', 'setSetting',
  'claimDailyTask', 'claimDailyBonus', 'swapDailyTask', 'claimWeekTask', 'claimWeekBonus', 'spinWheel', 'revealWeekly', 'pickWeekly', 'claimSeasonLevel', 'redeemPromo',
  'buyCosmo', 'equipCosmo', 'setNick', 'setAchShow', 'claimGoal', 'prestige', 'hideGuide', 'claimNews',
]);

// ---------- батлы ----------

const parseBattle = (r) => r && ({
  id: r.id, creator: r.creator, cases: JSON.parse(r.cases), size: r.size, mode: r.mode, cost: r.cost,
  players: JSON.parse(r.players), status: r.status, created: r.created, startAt: r.start_at, result: r.result ? JSON.parse(r.result) : null, rematch: r.rematch || null,
  invite: r.invite || null, inviteName: r.invite_name || '',
});

const getBattle = async (env, id) => parseBattle(await env.DB.prepare(`SELECT b.*, (SELECT COALESCE(NULLIF(nick, ''), name) FROM users WHERE id = b.invite) AS invite_name FROM battles b WHERE b.id = ?`).bind(id).first());

// Почта: одна вставка на несколько получателей. rows = [[user_id, kind, payload, avail_at]]
function inboxInsert(env, rows, where) {
  const now = Date.now();
  const values = rows.map(() => '(?, ?, ?, ?, ?)').join(', ');
  return env.DB.prepare(`INSERT INTO inbox (user_id, kind, payload, avail_at, created) SELECT * FROM (VALUES ${values}) WHERE ${where}`)
    .bind(...rows.flatMap(([u, k, p, at]) => [u, k, JSON.stringify(p), at, now]));
}

// Для заставки VS: { <id>: { rank, item: самый дорогой нож (нет — самый дорогой скин), w: побед над этим соперником } }
async function introOf(env, rows, players) {
  const out = {};
  for (const r of rows) {
    const top = JSON.parse(r.showcase || '[]').filter((x) => getItem(x.id));
    const it = top.find((x) => getItem(x.id).k === 1) || top[0];
    out[r.id] = { rank: r.rank, item: it ? { id: it.id, fl: it.fl, st: it.st, pat: it.pat } : null };
  }
  if (players.length === 2 && rows.length === 2) { // счёт встреч — только 1 на 1 между живыми
    const has = players.map((p) => `%"id":${Number(p.id)},%`);
    const { results } = await env.DB.prepare(`SELECT json_extract(players, '$[' || json_extract(result, '$.winner') || '].id') AS w, COUNT(*) AS n FROM battles
      WHERE status = 'done' AND size = 2 AND players LIKE ?1 AND players LIKE ?2 GROUP BY w`).bind(...has).all();
    for (const p of players) out[p.id].w = results.find((x) => x.w === p.id)?.n || 0;
  }
  return out;
}

// Новый список игроков: если комната заполнилась — разыгрываем
async function fill(env, b, players) {
  if (players.length < b.size) return { players, status: 'open', startAt: null, result: null };
  const now = Date.now();
  const result = rollBattle({ ...b, players }, marketAt(now));
  const ids = players.filter((p) => !p.bot).map((p) => Number(p.id));
  const { results } = await env.DB.prepare(`SELECT id, elo, rank, showcase FROM users WHERE id IN (${ids.join(',')})`).all();
  const elo = new Map(results.map((x) => [x.id, x.elo]));
  result.elo = eloDeltas(players.map((p) => ({ ...p, elo: elo.get(p.id) })), result.winner);
  result.intro = await introOf(env, results, players);
  return { players, status: 'done', startAt: now + BATTLE.startDelayMs, result };
}

// Что записать, когда комната заполнилась: итоги каждому живому игроку (к концу анимации) и победу в топ.
// Условие — start_at именно нашего розыгрыша: если комнату успел изменить кто-то другой, ничего не запишется.
function battleDoneStmts(env, b, f) {
  if (f.status !== 'done') return [];
  const guard = `(SELECT start_at FROM battles WHERE id = '${b.id}' AND status = 'done') = ${Number(f.startAt)}`;
  const { rounds, winner, pot } = f.result;
  const end = f.startAt + b.cases.length * BATTLE.roundMs;
  const all = rounds.flat().map((d) => d.inst);
  const humans = f.players.map((p, i) => ({ p, i })).filter(({ p }) => !p.bot);
  const out = [];
  if (humans.length) {
    out.push(inboxInsert(env, humans.map(({ p, i }) => [p.id, 'battle', {
      id: b.id, cases: b.cases.length, cost: b.cost, mine: rounds.map((r) => r[i].inst), won: i === winner, items: i === winner ? all : [], pot,
    }, end]), guard));
  }
  const w = f.players[winner];
  for (const [id, d] of Object.entries(f.result.elo || {})) out.push(env.DB.prepare(`UPDATE users SET elo = MAX(${ELO.min}, elo + ?), elo_games = elo_games + 1 WHERE id = ? AND ${guard}`).bind(d, Number(id)));
  if (!w.bot) out.push(env.DB.prepare(`UPDATE users SET battles_won = battles_won + 1 WHERE id = ? AND ${guard}`).bind(w.id));
  return out;
}

const refundRows = (players, cost, why) => players.filter((p) => !p.bot).map((p) => [p.id, 'refund', { money: cost, why, spent: true }, 0]);

// Закрыть комнату (отмена создателем или истёк срок) и вернуть деньги всем, кто в ней
async function closeBattle(env, b, why) {
  const rows = refundRows(b.players, b.cost, why);
  const stmts = [env.DB.prepare(`UPDATE battles SET status = 'closed' WHERE id = ? AND status = 'open'`).bind(b.id)];
  if (rows.length) stmts.push(inboxInsert(env, rows, 'changes() = 1'));
  await env.DB.batch(stmts);
}

async function expireBattles(env) {
  const { results } = await env.DB.prepare(`SELECT * FROM battles WHERE status = 'open' AND created < CASE WHEN invite IS NULL THEN ?1 ELSE ?2 END LIMIT 20`).bind(Date.now() - BATTLE.expireMs, Date.now() - BATTLE.inviteExpireMs).all();
  for (const r of results) await closeBattle(env, parseBattle(r), r.invite ? 'Друг не ответил на вызов' : 'Батл не состоялся');
}

const me = (u) => ({ id: u.id, name: u.name, photo: u.photo, bot: false, look: u.look });

const insertBattle = (env, id, u, s, G, invite = null) => env.DB.prepare(`INSERT INTO battles (id, creator, cases, size, mode, cost, players, status, created, invite) SELECT ?, ?, ?, ?, ?, ?, ?, 'open', ?, ? WHERE ${G}`)
  .bind(id, u.id, JSON.stringify(s.cases), s.size, s.mode, s.cost, JSON.stringify([me(u)]), Date.now(), invite);

// Личный вызов: письмо в игре (почта) и, если игрока сейчас нет, сообщение от бота с кнопкой сразу в комнату
const challengeMail = (env, to, p, G) => inboxInsert(env, [[to, 'challenge', p, 0]], G);
// ---------- обмен ----------

const parseTrade = (r) => r && ({
  id: r.id, from: { id: r.from_id, name: r.from_name }, to: { id: r.to_id, name: r.to_name },
  give: JSON.parse(r.give), want: JSON.parse(r.want), status: r.status, created: r.created, updated: r.updated,
});

async function expireTrades(env, userId) {
  const { results } = await env.DB.prepare(`SELECT * FROM trades WHERE status = 'open' AND created < ? AND (from_id = ?2 OR to_id = ?2) LIMIT 20`)
    .bind(Date.now() - TRADE.expireMs, userId).all();
  for (const r of results) await cancelTrade(env, parseTrade(r), 'expired');
}

async function cancelTrade(env, t, status) {
  await env.DB.batch([
    env.DB.prepare(`UPDATE trades SET status = ?, updated = ? WHERE id = ? AND status = 'open'`).bind(status, Date.now(), t.id),
    inboxInsert(env, [[t.from.id, 'trade', { trade: t.id, with: t.to.name, items: t.give.items, money: t.give.money, back: true }, 0]], 'changes() = 1'),
  ]);
}

// Чужой инвентарь (для обмена): только предметы без замка, дорогие сверху
async function inventoryOf(env, id) {
  const row = await env.DB.prepare('SELECT state FROM states WHERE id = ?').bind(id).first();
  if (!row) return [];
  return exclusive(() => {
    useState(migrate(JSON.parse(row.state)));
    return A.tradable().map((x) => ({ x, p: A.priceOf(x) })).sort((a, b) => b.p - a.p).slice(0, 300).map(({ x, p }) => {
      const { fav, lock, b, ...inst } = x;
      return { ...inst, price: p };
    });
  });
}

const money2 = (x) => Math.round(Math.max(0, Math.min(TRADE.maxMoney, Number(x) || 0)) * 100) / 100;
const uidList = (x) => (Array.isArray(x) ? x.slice(0, TRADE.maxItems).map(String) : []);

async function userRow(env, id) {
  const r = await env.DB.prepare('SELECT u.id, u.name, u.nick, u.look, (SELECT 1 FROM states s WHERE s.id = u.id) AS has FROM users u WHERE u.id = ?').bind(Number(id)).first();
  if (!r) throw new HttpError(404, 'Игрок не найден');
  return pub(r);
}

// ---------- друзья ----------

// Строка (a, b) — «a добавил b». Есть обе строки — друзья, одна — заявка.
const relOf = (mine, theirs) => (mine ? (theirs ? 'friend' : 'out') : theirs ? 'in' : '');
async function relation(env, me, id) {
  if (me === id) return 'me';
  const r = await env.DB.prepare('SELECT EXISTS(SELECT 1 FROM friends WHERE a = ?1 AND b = ?2) AS m, EXISTS(SELECT 1 FROM friends WHERE a = ?2 AND b = ?1) AS t').bind(me, id).first();
  return relOf(r.m, r.t);
}
const FRIEND_IDS = 'SELECT f.b FROM friends f JOIN friends g ON g.a = f.b AND g.b = f.a WHERE f.a = ?1';
const seenOf = (updated) => ({ seen: updated, online: Date.now() - updated < FRIENDS.onlineMs });

// ---------- сообщения от бота ----------

// Написать игроку о другом игроке (server/bot.js → notify). Ответ не ждёт отправки: она идёт после него
const ping = (ctx, env, to, kind, ref, msg) => ctx.waitUntil(notify(env, to, kind, ref, msg));

// Предметы и деньги строками для сообщения, не больше четырёх
const lootLines = (items, money) => {
  const l = items.slice(0, 4).map((x) => `🔹 ${h(itemName(x))}`);
  if (items.length > 4) l.push(`и ещё ${items.length - 4}`);
  if (money) l.push(`💵 $${money.toFixed(2)}`);
  return l;
};

const noteMsg = (n) => ({
  pic: n.kind === 'gift' ? 'gift' : '', button: n.kind === 'gift' ? '🎁 Смотреть подарок' : undefined,
  text: `${n.icon} <b>${h(n.title)}</b>${n.sub ? `\n\n${h(n.sub)}` : ''}${n.comment ? `\n\n<blockquote>💬 ${h(n.comment)}</blockquote>` : ''}`,
});

// Кому уходит рассылка
const GROUPS = {
  all: '1',
  new: 'created > ?1 - 604800000',
  sleep: 'updated < ?1 - 604800000',
  top: 'id IN (SELECT id FROM users ORDER BY inv_value DESC LIMIT 10)',
  online: 'updated > ?1 - 300000',
  nobot: 'bot < 0 AND ?1 > 0',
};
const BULK = 5; // раздача: игроков за один запрос (у каждого читаем и пишем всё состояние, это дорого)
const USER_SORT = { seen: 'u.updated', bal: 'balance', inv: 'u.inv_value', opened: 'u.opened', new: 'u.created' };

// ---------- выдача из админки, журнал и отмена ----------

// Действия над состоянием игрока. Каждое кладёт в q.back обратное действие (или null, если отменять нечего): его хранит журнал
const adminFns = (q) => ({
  money: () => { const r = A.adminMoney(q.amount); q.back = r.delta ? { act: 'money', amount: -r.delta } : null; return r; },
  grant: () => { q.back = A.adminGrant(String(q.kind), String(q.id), true) ? { act: 'revoke', kind: q.kind, id: q.id } : null; return true; },
  revoke: () => { q.back = A.adminGrant(String(q.kind), String(q.id), false) ? { act: 'grant', kind: q.kind, id: q.id } : null; return true; },
  tag: () => { const was = A.adminTag(q.text, q.color, { reserved: true }); q.back = was ? { act: 'tag', ...was } : { act: 'untag', text: q.text }; return true; },
  untag: () => { const was = A.adminTag(q.text, '', { remove: true }); q.back = was && { act: 'tag', ...was }; return true; },
  nick: () => { const was = getState().cosmo.nick; q.back = { act: 'nick', nick: was }; return A.adminNick(String(q.nick ?? '')); },
  item: () => { const r = A.adminItem(q.item); q.inst = r.inst; q.back = { act: 'take', uid: r.inst.uid }; return r; },
  take: () => { q.inst = A.adminTake(String(q.uid)); q.back = { act: 'put', inst: q.inst }; return true; },
  case: () => { const r = A.adminCase(String(q.case), q.n); q.caseName = r.name; q.back = { act: 'uncase', case: q.case, n: r.n }; return r; },
});
const undoFns = (q) => ({ ...adminFns(q), put: () => A.adminPut(q.inst), uncase: () => A.adminCase(String(q.case), q.n, true) });

const logStmt = (env, x, G = '1') => env.DB.prepare(`INSERT INTO adminlog (nid, t, user_id, icon, title, comment, quiet, back, batch) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9 WHERE ${G}`)
  .bind(x.nid || uid(), Date.now(), x.user, x.icon, x.title, x.comment || '', x.quiet ? 1 : 0, x.back ? JSON.stringify(x.back) : '', x.batch || '');
const firstLine = (t) => { const l = t.split('\n')[0].trim(); return l.length > 80 ? l.slice(0, 79) + '…' : l; };

// Выдать (или забрать) одному игроку: состояние, карточка в почту и запись в журнал — одной транзакцией. Сообщение бота — отдельно, sendNote
// nid — метка выдачи: по ней работает отмена, а повтор той же раздачи (batch) не выдаёт второй раз
async function giveTo(env, id, b, { comment, quiet, batch = '' }) {
  const q = { ...b }, fns = adminFns(q);
  if (!Object.hasOwn(fns, q.act)) throw new HttpError(400, 'Нет такого действия');
  const nid = batch ? `${batch}-${id}` : uid();
  let note;
  const out = await withState(env, id, fns[q.act], {
    skipInbox: true, tag: 'admin',
    ...(batch ? { cond: { sql: 'NOT EXISTS (SELECT 1 FROM adminlog WHERE nid = ?)', binds: [nid] }, condMsg: 'Уже выдано' } : {}),
    extra: (G) => {
      note = { ...adminNote(q), ...(comment ? { comment } : {}), nid }; // после действия: название скина известно только тогда
      return [logStmt(env, { nid, user: id, icon: note.icon, title: note.title, comment, quiet, back: q.back, batch }, G), ...(quiet ? [] : [inboxInsert(env, [[id, 'admin', note, 0]], G)])];
    },
  });
  return { result: out.result, nid, note: quiet ? null : note, can: !!q.back };
}

// Сообщение бота о выдаче; его номер запоминаем в журнале, чтобы отмена могла его убрать. → дошло ли (null — выдали молча)
async function sendNote(env, id, { note, nid }) {
  if (!note) return null;
  const mid = await botSend(env, id, noteMsg(note));
  if (Number(mid) > 1) await env.DB.prepare('UPDATE adminlog SET mid = ? WHERE nid = ?').bind(Number(mid), nid).run();
  return !!mid;
}

// Отменить запись журнала: обратное действие, убрать непрочитанную карточку и сообщение бота
async function undoRow(env, row) {
  if (!row) throw new HttpError(404, 'Такой выдачи нет в журнале');
  if (row.undone) throw new HttpError(409, 'Уже отменено');
  if (!row.back) throw new HttpError(400, 'Это отменить нельзя');
  const q = JSON.parse(row.back);
  await withState(env, row.user_id, undoFns(q)[q.act], {
    skipInbox: true, tag: 'admin',
    cond: { sql: '(SELECT undone FROM adminlog WHERE nid = ?) = 0', binds: [row.nid] }, condMsg: 'Уже отменено',
    extra: (G) => [
      env.DB.prepare(`DELETE FROM inbox WHERE user_id = ? AND kind = 'admin' AND json_extract(payload, '$.nid') = ? AND ${G}`).bind(row.user_id, row.nid),
      env.DB.prepare(`UPDATE adminlog SET undone = ? WHERE nid = ? AND ${G}`).bind(Date.now(), row.nid),
    ],
  });
  if (row.mid) await botDelete(env, row.user_id, row.mid);
}

const BATCH = 18; // игроков за один запрос: у Cloudflare ограничено число обращений наружу

// Сумма слива по видам: сохранённое в состоянии + мини-игры за всё время
function lossOf(lost, games) {
  const { since = 0, ...by } = lost || {};
  if (games) by.game = Math.round((games.wagered - games.won) * 100) / 100;
  return { since, by, total: Math.round(Object.values(by).reduce((a, x) => a + x, 0) * 100) / 100 };
}

// ---------- маршруты ----------

async function handle(req, env, ctx) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const m = req.method;

  if (path === '' || path === '/api/health') return json(req, { ok: true, configured: !!env.BOT_TOKEN });

  const u = await auth(req, env);
  await loadLive(env);

  if (path === '/api/me' && m === 'GET') return json(req, { id: u.id, name: u.name, startParam: u.startParam, owner: u.owner });

  // --- состояние ---

  if (path === '/api/state' && m === 'GET') {
    const has = await env.DB.prepare('SELECT rev FROM states WHERE id = ?').bind(u.id).first();
    if (!has) return json(req, { state: null, owner: u.owner, live });
    const known = Number(url.searchParams.get('rev'));
    // Клиент спрашивает каждые 15 секунд. Ничего не изменилось и почты нет — отвечаем сразу, не разбирая сохранение
    if (known === has.rev && !u.owner) {
      const mail = await env.DB.prepare('SELECT 1 FROM inbox WHERE user_id = ? AND avail_at <= ? LIMIT 1').bind(u.id, Date.now()).first();
      if (!mail) return json(req, { owner: u.owner, rev: known, live });
    }
    const out = await withState(env, u.id, null);
    return json(req, { owner: u.owner, bot: u.bot, live, goal: await loadGoal(env), limited: await loadLimited(env), rev: out.rev, notices: out.notices, events: out.events, ...(out.changed || known !== out.rev ? { state: publicState(out.state) } : {}) });
  }

  // Первый вход онлайн: заводим новое сохранение. С телефона берём только настройки: баланс и предметы оттуда
  // принимать нельзя, их легко подделать (старые игроки уже перенесены, 21.12.2026).
  if (path === '/api/state/import' && m === 'POST') {
    const b = await body(req);
    const s = fresh();
    Object.assign(s.settings, cleanSettings(b.settings || b.state?.settings));
    await env.DB.prepare(`INSERT INTO states (id, state, rev, tok, updated) VALUES (?, ?, 1, '', ?) ON CONFLICT(id) DO NOTHING`).bind(u.id, JSON.stringify(s), Date.now()).run();
    const out = await withState(env, u.id, null);
    return json(req, { bot: u.bot, rev: out.rev, live, goal: await loadGoal(env), limited: await loadLimited(env), notices: out.notices, state: publicState(out.state) });
  }

  // Может ли бот писать игроку. Telegram спрашиваем, только пока ответа «да» нет; дальше помним его в users.bot,
  // пока какое-нибудь сообщение не дойдёт (server/bot.js → failed). Есть доступ — бонус один раз
  if (path === '/api/bot/check' && m === 'POST') {
    let bot = u.bot;
    if (bot !== 1) {
      bot = await botCheck(env, u.id);
      if (bot && bot !== u.bot) await env.DB.prepare('UPDATE users SET bot = ? WHERE id = ?').bind(bot, u.id).run();
    }
    if (bot !== 1) return json(req, { bot, result: 0 });
    return reply(req, await withState(env, u.id, A.claimAccess, { tag: 'claimAccess' }), { bot });
  }

  if (path === '/api/act' && m === 'POST') {
    const b = await body(req);
    const fn = String(b.fn);
    if (!ACTS.has(fn)) throw new HttpError(400, 'Нет такого действия');
    const args = Array.isArray(b.args) ? b.args.slice(0, 5) : [];
    // Лимитка одна на всех: место в партии занимаем в той же транзакции, что и открытие
    const lim = fn === 'openCase' && args[0] === 'x-limited' ? { key: limitKey(), n: 0, perDay: 0 } : null;
    if (lim) {
      const { left, perDay } = await loadLimited(env);
      lim.perDay = perDay;
      lim.n = Math.max(1, Math.min(5, args[1] | 0));
      if (left < lim.n) throw new HttpError(409, left ? `Осталось только ${left}` : 'Лимитка на сегодня закончилась');
    }
    if (fn === 'claimGoal') await loadGoal(env);
    const out = await withState(env, u.id, () => A[fn](...args), {
      tag: fn,
      ...(lim ? {
        cond: { sql: 'COALESCE((SELECT CAST(value AS INTEGER) FROM settings WHERE key = ?), 0) + ? <= ?', binds: [lim.key, lim.n, lim.perDay] },
        condMsg: 'Не успел: лимитку уже разобрали',
      } : {}),
      // Редкие дропы — в общую ленту (от «Засекреченного», без наклеек)
      extra: (G, o) => {
        if (fn !== 'openCase' || !o.result?.drops) return [];
        const rare = o.result.drops.filter(({ inst }) => { const it = getItem(inst.id); return it && it.r >= 2 && it.k < 3; });
        const take = [countStmt(env, goalKey(), o.result.drops.length, G), ...(lim ? [countStmt(env, lim.key, lim.n, G)] : [])];
        if (!rare.length) return take;
        const now = Date.now();
        return [
          ...take,
          env.DB.prepare(`INSERT INTO drops (user_id, name, item, price, case_id, t) SELECT * FROM (VALUES ${rare.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}) WHERE ${G}`)
            .bind(...rare.flatMap(({ inst, price }) => [u.id, u.name, JSON.stringify(inst), price, String(o.result.caseId).slice(0, 64), now])),
          // Старые дропы чистим изредка: сама проверка читает 500 строк
          ...(Math.random() < 0.05 ? [env.DB.prepare('DELETE FROM drops WHERE id <= (SELECT id FROM drops ORDER BY id DESC LIMIT 1 OFFSET 500)')] : []),
        ];
      },
    });
    if (fn === 'openCase') shared = null; // счётчики изменились — следующий опрос прочитает свежие
    return reply(req, out, lim ? { limited: await loadLimited(env) } : {});
  }

  // --- топ и игроки ---

  if (path === '/api/top' && m === 'GET') {
    const col = { inv: 'inv_value', best: 'best_price', knives: 'knives', battles: 'battles_won', elo: 'elo' }[url.searchParams.get('by')] || 'inv_value';
    const fr = url.searchParams.get('friends') === '1'; // только я и мои друзья, без ботов
    if (fr) { // друзей показываем всех, даже с нулём: кто всё продал или ещё не играл, просто стоит ниже
      const { results } = await env.DB.prepare(`SELECT id, name, nick, look, photo, rank, inv_value, best_price, best_item, knives, battles_won, CASE WHEN elo_games > 0 THEN elo ELSE 0 END AS elo FROM users
        WHERE banned = 0 AND (id = ?1 OR id IN (${FRIEND_IDS})) ORDER BY ${col} DESC, name LIMIT ${FRIENDS.max + 1}`).bind(u.id).all();
      const rows = results.map(pub).map((r) => ({ ...r, best_item: r.best_item ? JSON.parse(r.best_item) : null })).sort((a, b) => b[col] - a[col]);
      const mine = rows.find((r) => r.id === u.id);
      return json(req, { rows, me: mine ? { v: mine[col], place: rows.filter((r) => r[col] > mine[col]).length + 1 } : null });
    }
    const { results } = await env.DB.prepare(`SELECT id, name, nick, look, photo, rank, inv_value, best_price, best_item, knives, battles_won, elo FROM users
      WHERE ${col === 'elo' ? 'elo_games' : col} > 0 ORDER BY ${col} DESC LIMIT ?1`).bind(LEADERBOARD.size).all();
    const mine = await env.DB.prepare(`SELECT ${col === 'elo' ? 'CASE WHEN elo_games > 0 THEN elo ELSE 0 END' : col} AS v, (SELECT COUNT(*) FROM users WHERE ${col === 'elo' ? 'elo_games > 0 AND ' : ''}${col} > (SELECT ${col} FROM users WHERE id = ?1)) + 1 AS place FROM users WHERE id = ?1`).bind(u.id).first();
    // Боты стоят в топе вместе с игроками (core/bots.js)
    const bots = botProfiles().filter((b) => b[col] > 0);
    if (mine) mine.place += bots.filter((b) => b[col] > mine.v).length;
    const rows = results.map(pub).map((r) => ({ ...r, best_item: r.best_item ? JSON.parse(r.best_item) : null }))
      .concat(bots.map(({ showcase, opened, username, ...b }) => b))
      .sort((a, b) => b[col] - a[col]).slice(0, LEADERBOARD.size);
    return json(req, { rows, me: mine });
  }

  // Кто сколько внёс в общую цель недели. Список один на всех, держим в памяти полминуты
  if (path === '/api/goal' && m === 'GET') {
    const week = weekKey();
    if (goalList?.week !== week || Date.now() - goalList.at > 30000) {
      const { results } = await env.DB.prepare(`SELECT u.id, u.name, u.nick, u.look, u.photo, json_extract(s.state, '$.goal.n') AS n FROM states s JOIN users u ON u.id = s.id
        WHERE u.banned = 0 AND json_extract(s.state, '$.goal.week') = ?1 AND n > 0 ORDER BY n DESC LIMIT ?2`).bind(week, GOAL.who).all();
      goalList = { week, at: Date.now(), rows: results.map(pub) };
    }
    return json(req, { rows: goalList.rows });
  }

  if (path === '/api/users' && m === 'GET') {
    const q = String(url.searchParams.get('q') || '').replace(/^@/, '').trim().slice(0, 32);
    if (q.length < 2) return json(req, { rows: [] });
    const like = q.replace(/[%_\\]/g, (c) => '\\' + c);
    const { results } = await env.DB.prepare(`SELECT id, name, nick, look, username, photo, rank FROM users
      WHERE id != ?1 AND banned = 0 AND (username LIKE ?2 ESCAPE '\\' OR name LIKE ?3 ESCAPE '\\' OR nick LIKE ?3 ESCAPE '\\') ORDER BY updated DESC LIMIT 20`).bind(u.id, like + '%', '%' + like + '%').all();
    return json(req, { rows: results.map(pub) });
  }

  const um = path.match(/^\/api\/user\/(-?\d+)(\/inv)?$/);
  if (um && m === 'GET' && isBotId(um[1])) {
    const b = botById(um[1]);
    if (!b) throw new HttpError(404, 'Игрок не найден');
    return json(req, um[2] ? { items: [] } : { ...b, bot: true, rel: '' });
  }
  if (um && m === 'GET') {
    if (um[2]) return json(req, { items: await inventoryOf(env, Number(um[1])) });
    const r = await env.DB.prepare('SELECT id, name, nick, look, username, photo, rank, inv_value, best_price, best_item, knives, opened, showcase, battles_won, elo, elo_games, created, updated, (SELECT state FROM states s WHERE s.id = users.id) AS state FROM users WHERE id = ?')
      .bind(Number(um[1])).first();
    if (!r) throw new HttpError(404, 'Игрок не найден');
    const { updated, state, ...p } = pub(r), rel = await relation(env, u.id, r.id);
    // Когда заходил, видят только друзья
    return json(req, { ...p, best_item: r.best_item ? JSON.parse(r.best_item) : null, showcase: JSON.parse(r.showcase), loadout: state ? loadoutOf(JSON.parse(state)) : null, rel, ...(rel === 'friend' ? seenOf(updated) : {}) });
  }

  if (path === '/api/friends' && m === 'GET') {
    const { results } = await env.DB.prepare(`SELECT u.id, u.name, u.nick, u.look, u.photo, u.rank, u.inv_value, u.updated,
      EXISTS(SELECT 1 FROM friends WHERE a = ?1 AND b = u.id) AS m, EXISTS(SELECT 1 FROM friends WHERE a = u.id AND b = ?1) AS t FROM users u
      WHERE u.banned = 0 AND u.id IN (SELECT b FROM friends WHERE a = ?1 UNION SELECT a FROM friends WHERE b = ?1) ORDER BY u.updated DESC LIMIT 300`).bind(u.id).all();
    const out = { friends: [], incoming: [], outgoing: [] };
    for (const { m: mine, t, updated, ...r } of results) {
      const rel = relOf(mine, t);
      if (rel === 'friend') out.friends.push({ ...pub(r), ...seenOf(updated) });
      else out[rel === 'in' ? 'incoming' : 'outgoing'].push(pub(r));
    }
    return json(req, out);
  }

  const fm = path.match(/^\/api\/friends\/(\d+)$/);
  if (fm && m === 'POST') {
    const id = Number(fm[1]), { act } = await body(req);
    if (id === u.id) throw new HttpError(400, 'Это ты сам');
    if (act === 'add') {
      if (!(await env.DB.prepare('SELECT 1 FROM users WHERE id = ? AND banned = 0').bind(id).first())) throw new HttpError(404, 'Игрок не найден');
      const res = await env.DB.prepare(`INSERT INTO friends (a, b, created) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM friends WHERE a = ?1) < ${FRIENDS.max} ON CONFLICT(a, b) DO NOTHING`).bind(u.id, id, Date.now()).run();
      const rel = await relation(env, u.id, id);
      if (!res.meta.changes && rel !== 'out' && rel !== 'friend') throw new HttpError(409, `Не больше ${FRIENDS.max} друзей`);
      // Новая заявка или ответ на неё
      if (res.meta.changes && rel === 'out') ping(ctx, env, id, 'friend', u.id, MSG.friend(u.name));
      if (res.meta.changes && rel === 'friend') ping(ctx, env, id, 'accept', u.id, MSG.accept(u.name, u.id));
      return json(req, { rel });
    }
    if (act === 'remove') { // убрать из друзей, отменить или отклонить заявку
      await env.DB.prepare('DELETE FROM friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').bind(u.id, id).run();
      return json(req, { rel: '' });
    }
    throw new HttpError(400, 'Нет такого действия');
  }

  // Фоновый опрос: всё одним запросом. Обычно это два чтения базы и ни одной записи.
  // /api/feed — то же без состояния, для тех, у кого ещё открыта старая версия игры
  if ((path === '/api/poll' || path === '/api/feed') && m === 'GET') {
    const all = path === '/api/feed', now = Date.now();
    const [x, sh] = await Promise.all([
      env.DB.prepare(`SELECT (SELECT rev FROM states WHERE id = ?1) AS rev, EXISTS(SELECT 1 FROM inbox WHERE user_id = ?1 AND avail_at <= ?2) AS mail,
        (SELECT COUNT(*) FROM friends f JOIN users x ON x.id = f.a AND x.banned = 0 WHERE f.b = ?1 AND NOT EXISTS (SELECT 1 FROM friends g WHERE g.a = ?1 AND g.b = f.a)) AS freq`).bind(u.id, now).first(),
      loadShared(env),
    ]);
    const { rows, on, goal, limited } = sh;
    const out = { live, goal, limited, online: on + botsOnline(), freq: x.freq, owner: u.owner, ...(all || rows[0]?.id !== Number(url.searchParams.get('drop')) ? { rows } : {}) };
    const known = Number(url.searchParams.get('rev'));
    if (all || x.rev === null || (known === x.rev && !x.mail)) return json(req, out);
    const st = await withState(env, u.id, null);
    return json(req, { ...out, rev: st.rev, notices: st.notices, events: st.events, ...(st.changed || known !== st.rev ? { state: publicState(st.state) } : {}) });
  }

  // --- батлы ---

  if (path === '/api/battles' && m === 'GET') {
    await expireBattles(env);
    const { results } = await env.DB.prepare(`SELECT * FROM battles WHERE (status = 'open' OR (status = 'done' AND start_at > ?1)) AND (invite IS NULL OR creator = ?3 OR invite = ?3)
      ORDER BY (status = 'open' AND invite IS ?3) DESC, created DESC LIMIT ?2`).bind(Date.now() - 10 * 60 * 1000, BATTLE.listSize, u.id).all();
    return json(req, { rows: results.map(parseBattle) });
  }
  // Мои сыгранные батлы (итог показываем только после конца анимации)
  if (path === '/api/battles/history' && m === 'GET') {
    const now = Date.now();
    const { results } = await env.DB.prepare(`SELECT * FROM battles WHERE status = 'done' AND EXISTS (SELECT 1 FROM json_each(battles.players) p WHERE json_extract(p.value, '$.id') = ?1)
      ORDER BY created DESC LIMIT ?2`).bind(u.id, BATTLE.historySize).all();
    const rows = results.map(parseBattle).filter((b) => b.startAt + b.cases.length * BATTLE.roundMs <= now).map((b) => {
      const { totals, winner, pot, elo } = b.result;
      return { id: b.id, cases: b.cases, mode: b.mode, cost: b.cost, players: b.players, startAt: b.startAt, totals, winner, pot, elo: elo?.[u.id] ?? null };
    });
    return json(req, { rows });
  }
  if (path === '/api/battles/rating' && m === 'GET') {
    return json(req, await env.DB.prepare(`SELECT elo, elo_games AS games, battles_won AS won FROM users WHERE id = ?`).bind(u.id).first());
  }
  const lm = path.match(/^\/api\/battles\/([\w-]+)\/(live|emote|rematch)$/);
  if (lm) {
    const row = await env.DB.prepare(`SELECT id, players, status, start_at, cases, emotes, rematch FROM battles WHERE id = ?`).bind(lm[1]).first();
    if (!row) throw new HttpError(404, 'Батл не найден');
    const players = JSON.parse(row.players), emotes = JSON.parse(row.emotes || '[]'), now = Date.now();
    const end = (row.start_at || now) + JSON.parse(row.cases).length * BATTLE.roundMs;
    const inRoom = players.some((p) => p.id === u.id);
    if (lm[2] === 'live' && m === 'GET') {
      const after = Number(url.searchParams.get('after')) || 0;
      return json(req, { emotes: emotes.filter((x) => x.t > after), rematch: row.rematch || null, t: now });
    }
    if (m !== 'POST') throw new HttpError(405, 'Метод не поддерживается');
    if (!inRoom) throw new HttpError(403, 'Только для участников батла');
    if (lm[2] === 'emote') {
      const { e } = await body(req);
      if (!BATTLE.emotes.includes(e)) throw new HttpError(400, 'Нет такой эмоции');
      if (row.status === 'closed' || now > end + BATTLE.chatMs) throw new HttpError(409, 'Батл уже закончился');
      const mine = emotes.filter((x) => x.u === u.id).at(-1);
      if (mine && now - mine.t < BATTLE.emoteGapMs) throw new HttpError(429, 'Не так быстро');
      const one = { u: u.id, e, t: now };
      // Дописываем на стороне базы: два игрока могут нажать одновременно. Храним последние 40
      await env.DB.prepare(`UPDATE battles SET emotes = json_insert(CASE WHEN json_array_length(emotes) >= 40 THEN json_remove(emotes, '$[0]') ELSE emotes END, '$[#]', json(?)) WHERE id = ?`)
        .bind(JSON.stringify(one), row.id).run();
      return json(req, one);
    }
    // Реванш: первый нажавший открывает комнату с теми же кейсами, остальные попадают в неё же
    if (row.status !== 'done' || now < end) throw new HttpError(409, 'Батл ещё не закончился');
    if (now > end + BATTLE.rematchMs) throw new HttpError(409, 'Поздно для реванша, создай новый батл');
    const existing = async () => {
      const x = await env.DB.prepare('SELECT n.* FROM battles b JOIN battles n ON n.id = b.rematch WHERE b.id = ?').bind(row.id).first();
      return x && x.status !== 'closed' ? parseBattle(x) : null;
    };
    const ready = await existing();
    if (ready) return json(req, { battle: ready, created: false });
    const old = await getBattle(env, row.id);
    let setup;
    try { setup = battleSetup(old, marketAt(now)); } catch (e) { throw new HttpError(400, e.message); }
    const id = uid().slice(-10);
    let out;
    try {
      out = await withState(env, u.id, () => A.payBattle(setup.cost), {
        tag: 'battle',
        cond: { sql: '(SELECT rematch FROM battles WHERE id = ?) IS ?', binds: [row.id, row.rematch] },
        condMsg: 'Соперник успел раньше',
        extra: (G) => [insertBattle(env, id, u, setup, G, old.invite ? old.players.find((p) => p.id !== u.id && !p.bot)?.id ?? null : null), env.DB.prepare(`UPDATE battles SET rematch = ? WHERE id = ? AND ${G}`).bind(id, row.id)],
      });
    } catch (e) {
      const other = e.status === 409 && await existing();
      if (other) return json(req, { battle: other, created: false });
      throw e;
    }
    return reply(req, out, { battle: await getBattle(env, id), created: true });
  }
  if (path === '/api/battles' && m === 'POST') {
    const b = await body(req);
    let setup;
    try { setup = battleSetup({ cases: b.cases, size: Number(b.size), mode: String(b.mode) }, marketAt(Date.now())); } catch (e) { throw new HttpError(400, e.message); }
    const id = uid().slice(-10);
    const to = b.invite ? Number(b.invite) : null; // личный вызов другу: только 1 на 1, посторонний не войдёт
    if (to) {
      if ((await relation(env, u.id, to)) !== 'friend') throw new HttpError(403, 'Вызвать можно только друга');
      if (setup.size !== 2) throw new HttpError(400, 'Вызов бывает только 1 на 1');
      const x = await env.DB.prepare(`SELECT COUNT(*) AS n, SUM(invite = ?2) AS same FROM battles WHERE creator = ?1 AND status = 'open' AND invite IS NOT NULL AND created > ?3`).bind(u.id, to, Date.now() - BATTLE.inviteExpireMs).first();
      if (x.same) throw new HttpError(409, 'Ты уже вызвал этого друга, дождись ответа или отмени вызов');
      if (x.n >= BATTLE.inviteMax) throw new HttpError(409, `Не больше ${BATTLE.inviteMax} вызовов сразу`);
    }
    const out = await withState(env, u.id, () => A.payBattle(setup.cost), {
      tag: 'battle',
      extra: (G) => [insertBattle(env, id, u, setup, G, to), ...(to ? [challengeMail(env, to, { battle: id, from: u.name, cost: setup.cost, cases: setup.cases.length, until: Date.now() + BATTLE.inviteExpireMs }, G)] : [])],
    });
    if (to) ping(ctx, env, to, 'battle', u.id, MSG.battle(u.name, setup.cost, Math.round(BATTLE.inviteExpireMs / 3600000), id));
    return reply(req, out, { battle: await getBattle(env, id) });
  }
  const bm = path.match(/^\/api\/battles\/([\w-]+)(?:\/(join|bots|leave|call))?$/);
  if (bm) {
    let b = await getBattle(env, bm[1]);
    if (!b) throw new HttpError(404, 'Батл не найден');
    if (b.status === 'open' && Date.now() > battleExpiresAt(b)) {
      await closeBattle(env, b, 'Батл не состоялся');
      b = await getBattle(env, b.id);
    }
    const act = bm[2];
    if (!act && m === 'GET') return json(req, b);
    if (m !== 'POST') throw new HttpError(405, 'Метод не поддерживается');
    if (b.status !== 'open') throw new HttpError(409, 'Батл уже начался или закрыт');
    const inRoom = b.players.some((p) => p.id === u.id);
    const oldPlayers = JSON.stringify(b.players);
    const save = (f, guard = '1') => env.DB.prepare(`UPDATE battles SET players = ?, status = ?, start_at = ?, result = ? WHERE id = ? AND players = ? AND status = 'open' AND ${guard}`)
      .bind(JSON.stringify(f.players), f.status, f.startAt, f.result && JSON.stringify(f.result), b.id, oldPlayers);

    if (act === 'call') { // позвать друга в обычную комнату; место за ним не держим
      const to = Number((await body(req)).to);
      if (!inRoom || b.invite) throw new HttpError(403, 'Звать можно только в свою открытую комнату');
      if (b.players.some((p) => p.id === to)) throw new HttpError(409, 'Он уже в комнате');
      if ((await relation(env, u.id, to)) !== 'friend') throw new HttpError(403, 'Позвать можно только друга');
      const now = Date.now();
      const r = await env.DB.prepare(`INSERT INTO pings (user_id, kind, ref, t) VALUES (?1, 'call', ?2, ?3) ON CONFLICT(user_id, kind, ref) DO UPDATE SET t = ?3 WHERE t <= ?3 - ?4`).bind(to, b.id, now, BATTLE.callGapMs).run();
      if (!r.meta.changes) throw new HttpError(409, 'Его уже позвали, подожди пару минут');
      await inboxInsert(env, [[to, 'challenge', { battle: b.id, from: u.name, open: true, size: b.size, cost: b.cost, cases: b.cases.length, until: battleExpiresAt(b) }, 0]], '1').run();
      ping(ctx, env, to, 'battle', u.id, MSG.call(u.name, b.cost, b.size, b.id));
      return json(req, { ok: true });
    }
    if (act === 'join') {
      if (inRoom) return json(req, { battle: b });
      if (b.invite && b.invite !== u.id) throw new HttpError(403, 'Это личный вызов, войти может только приглашённый');
      const f = await fill(env, b, [...b.players, me(u)]);
      const out = await withState(env, u.id, () => A.payBattle(b.cost), {
        tag: 'battle',
        cond: { sql: `(SELECT players FROM battles WHERE id = ? AND status = 'open') = ?`, binds: [b.id, oldPlayers] },
        condMsg: 'Комната уже изменилась, попробуй ещё раз',
        extra: (G) => [save(f, G), ...battleDoneStmts(env, b, f), ...(b.invite ? [challengeMail(env, b.creator, { battle: b.id, from: u.name, accepted: true, until: Date.now() + BATTLE.expireMs }, G)] : [])],
      });
      // Батл сыгран, а кто-то из ждавших уже вышел из игры
      if (f.status === 'done') for (const p of b.players) if (!p.bot) ping(ctx, env, p.id, 'result', b.id, b.invite ? MSG.battleYes(u.name, b.id) : MSG.result(b.cost, f.players.length, b.id));
      return reply(req, out, { battle: await getBattle(env, b.id) });
    }
    if (act === 'bots') {
      if (b.creator !== u.id) throw new HttpError(403, 'Ботов добавляет создатель комнаты');
      const taken = new Set(b.players.map((p) => p.name));
      const free = BATTLE.bots.filter((n) => !taken.has(n));
      const bots = Array.from({ length: b.size - b.players.length }, (_, i) => ({ id: -(i + 1), name: free[i] || `bot_${i + 1}`, photo: '', bot: true }));
      const f = await fill(env, b, [...b.players, ...bots]);
      const res = await env.DB.batch([save(f), ...battleDoneStmts(env, b, f)]);
      if (!res[0].meta.changes) throw new HttpError(409, 'Комната уже изменилась, попробуй ещё раз');
      return json(req, { battle: await getBattle(env, b.id) });
    }
    if (act === 'leave') {
      if (!inRoom && b.invite === u.id) { // отказ от вызова: деньги возвращаются создателю
        await closeBattle(env, b, `${u.name} отказался от батла`);
        return json(req, { battle: await getBattle(env, b.id) });
      }
      if (!inRoom) return json(req, { battle: b });
      if (b.creator === u.id) await closeBattle(env, b, 'Батл отменён');
      else {
        const res = await env.DB.batch([
          save({ players: b.players.filter((p) => p.id !== u.id), status: 'open', startAt: null, result: null }),
          inboxInsert(env, refundRows([me(u)], b.cost, 'Ты вышел из батла'), 'changes() = 1'),
        ]);
        if (!res[0].meta.changes) throw new HttpError(409, 'Комната уже изменилась, попробуй ещё раз');
      }
      // Сразу забираем возврат
      const out = await withState(env, u.id, null);
      return reply(req, out, { battle: await getBattle(env, b.id) });
    }
  }

  // --- подарки ---

  if (path === '/api/gift' && m === 'POST') {
    const b = await body(req);
    const to = await userRow(env, b.to);
    if (to.id === u.id) throw new HttpError(400, 'Себе дарить нельзя');
    const out = await withState(env, u.id, () => A.takeItems(uidList(b.uids), money2(b.money)), {
      tag: 'gift',
      extra: (G, o) => [inboxInsert(env, [[to.id, 'gift', { from: { id: u.id, name: u.name }, items: o.result.items, money: o.result.money }, 0]], G)],
    });
    ping(ctx, env, to.id, 'gift', u.id, MSG.gift(u.name, lootLines(out.result.items, out.result.money)));
    return reply(req, { ...out, result: { to: to.name, count: out.result.items.length, money: out.result.money } });
  }

  // --- промокоды ---

  if (path === '/api/promo' && m === 'POST') {
    const b = await body(req);
    const code = A.promoCode(b.code);
    if (!code) throw new HttpError(400, 'Введи промокод');
    const h = await A.promoHash(code);
    const p = await env.DB.prepare('SELECT * FROM promos WHERE hash = ?').bind(h).first();
    if (!p) return reply(req, await withState(env, u.id, () => A.redeemPromo(code), { tag: 'promo' }));
    if (p.until && Date.now() > p.until) throw new HttpError(409, 'Промокод истёк');
    if (p.max_uses && p.uses >= p.max_uses) throw new HttpError(409, 'Промокод уже закончился');
    const out = await withState(env, u.id, () => A.grantPromo(h, p.money, p.gift ? JSON.parse(p.gift) : null), {
      tag: 'promo',
      cond: { sql: '(SELECT max_uses = 0 OR uses < max_uses FROM promos WHERE hash = ?) = 1', binds: [h] },
      condMsg: 'Промокод уже закончился',
      extra: (G) => [env.DB.prepare(`UPDATE promos SET uses = uses + 1 WHERE hash = ? AND ${G}`).bind(h)],
    });
    return reply(req, out);
  }

  if (path.startsWith('/api/promos')) {
    if (!u.owner) throw new HttpError(403, 'Только для владельца игры');
    if (path === '/api/promos' && m === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM promos ORDER BY created DESC LIMIT 100').all();
      return json(req, { rows: results });
    }
    if (path === '/api/promos' && m === 'POST') {
      const b = await body(req);
      const code = A.promoCode(b.code);
      if (!/^[A-ZА-ЯЁ0-9_-]{3,24}$/.test(code)) throw new HttpError(400, 'Код: 3–24 символа, буквы, цифры, _ и -');
      // Награда — деньги или подарок: скин либо открытия кейса
      let gift = null;
      if (b.gift) { try { gift = A.checkGift(b.gift); } catch (e) { throw new HttpError(400, e.message); } }
      const money = gift ? 0 : money2(b.money);
      if (!gift && !(money >= 0.01 && money <= 1000)) throw new HttpError(400, 'Сумма от $0.01 до $1000');
      const days = Math.max(0, Math.min(365, Math.floor(+b.days || 0)));
      const uses = Math.max(0, Math.min(100000, Math.floor(+b.uses || 0)));
      const h = await A.promoHash(code);
      const r = await env.DB.prepare('INSERT INTO promos (hash, code, money, until, max_uses, uses, created, gift) VALUES (?, ?, ?, ?, ?, 0, ?, ?) ON CONFLICT(hash) DO NOTHING')
        .bind(h, code, money, days ? Date.now() + days * 86400000 : 0, uses, Date.now(), gift ? JSON.stringify(gift) : '').run();
      if (!r.meta.changes) throw new HttpError(409, 'Такой промокод уже есть');
      return json(req, { ok: true });
    }
    const dm = path.match(/^\/api\/promos\/([0-9a-f]{64})$/);
    if (dm && m === 'DELETE') {
      await env.DB.prepare('DELETE FROM promos WHERE hash = ?').bind(dm[1]).run();
      return json(req, { ok: true });
    }
  }

  // --- админка владельца ---

  if (path.startsWith('/api/admin/')) {
    if (!u.owner) throw new HttpError(403, 'Только для владельца игры');
    if (path === '/api/admin/stats' && m === 'GET') {
      const now = Date.now();
      const r = await env.DB.prepare(`SELECT COUNT(*) AS users, SUM(updated > ?1) AS day, SUM(updated > ?2) AS week, SUM(updated > ?3) AS online,
        SUM(opened) AS opened, SUM(inv_value) AS inv, SUM(banned) AS banned, SUM(bot < 0) AS nobot FROM users`).bind(now - 86400000, now - 7 * 86400000, now - 5 * 60000).first();
      const b = await env.DB.prepare(`SELECT SUM(json_extract(state, '$.balance')) AS balance FROM states`).first();
      const t = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM battles WHERE created > ?1) AS battles, (SELECT COUNT(*) FROM trades WHERE created > ?1) AS trades`)
        .bind(now - 86400000).first();
      return json(req, { ...r, balance: b?.balance || 0, ...t, bots: botsOnline() });
    }
    if (path === '/api/admin/users' && m === 'GET') {
      const q = String(url.searchParams.get('q') || '').replace(/^@/, '').trim().slice(0, 32);
      const like = q.replace(/[%_\\]/g, (c) => '\\' + c);
      const where = !q ? '1' : /^\d+$/.test(q) ? 'id = ?1' : `(username LIKE ?1 ESCAPE '\\' OR name LIKE ?2 ESCAPE '\\' OR nick LIKE ?2 ESCAPE '\\')`;
      const binds = !q ? [] : /^\d+$/.test(q) ? [Number(q)] : [like + '%', '%' + like + '%'];
      // group — фильтр (как в рассылке), sort — порядок, page — по 30 игроков; у каждого баланс из состояния
      const g = url.searchParams.get('group'), cond = Object.hasOwn(GROUPS, g) ? GROUPS[g] : '1', by = url.searchParams.get('sort');
      const sort = Object.hasOwn(USER_SORT, by) ? USER_SORT[by] : USER_SORT.seen, page = Math.max(0, Math.floor(+url.searchParams.get('page') || 0));
      const pick = `SELECT id FROM users WHERE ?3 > 0 AND ${where} AND ${cond.replaceAll('?1', '?3')}`, args = [binds[0] ?? 0, binds[1] ?? 0, Date.now()];
      const { results } = await env.DB.prepare(`SELECT u.id, u.name, u.nick, u.look, u.username, u.photo, u.rank, u.inv_value, u.opened, u.banned, u.updated, json_extract(s.state, '$.balance') AS balance
        FROM users u LEFT JOIN states s ON s.id = u.id WHERE ?1 = ?1 AND ?2 = ?2 AND u.id IN (${pick}) ORDER BY ${sort} DESC, u.id LIMIT 30 OFFSET ${page * 30}`).bind(...args).all();
      const total = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE ?1 = ?1 AND ?2 = ?2 AND id IN (${pick})`).bind(...args).first()).n;
      return json(req, { total, rows: results.map((r) => ({ ...pub(r), tgName: r.name })) });
    }

    // Раздача: одно и то же группе (to: 'all') или выбранным (to: [id…]). Идёт порциями: клиент повторяет запрос с after = next.
    // batch — метка раздачи: если ответ потерялся, повтор той же порции никому не выдаст второй раз
    if (path === '/api/admin/give' && m === 'POST') {
      const b = await body(req), g = b.give || {};
      const ids = Array.isArray(b.to) ? b.to.map(Number).filter(Number.isSafeInteger).slice(0, 500) : null;
      const cond = ids ? 'id IN (SELECT value FROM json_each(?2))' : Object.hasOwn(GROUPS, b.to) ? `${GROUPS[b.to]} AND ?2 = ?2` : null;
      if (!cond) throw new HttpError(400, 'Нет такой группы');
      const where = `banned = 0 AND ?1 > 0 AND ${cond} AND id IN (SELECT id FROM states)`, args = [Number(b.at) || Date.now(), JSON.stringify(ids || [])];
      if (b.dry) return json(req, { n: (await env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE ${where}`).bind(...args).first()).n });
      if (!['money', 'item', 'case', 'grant', 'tag'].includes(g.act) || (g.act === 'money' && !(+g.amount > 0))) throw new HttpError(400, 'Так раздать нельзя');
      if (!/^[a-z0-9]{8,24}$/.test(b.batch || '')) throw new HttpError(400, 'Нет метки раздачи');
      const comment = String(b.comment || '').trim().slice(0, 300), quiet = !!b.quiet;
      const { results } = await env.DB.prepare(`SELECT id, name, nick FROM users WHERE ${where} AND id > ?3 ORDER BY id LIMIT ${BULK}`).bind(...args, Number(b.after) || 0).all();
      const done = [], fail = [];
      let again = 0;
      for (const r of results) {
        try { done.push([r.id, await giveTo(env, r.id, g, { comment, quiet, batch: b.batch })]); } catch (e) {
          if (e.message === 'Уже выдано') again++; else fail.push({ name: r.nick || r.name, error: e.message });
        }
      }
      const sent = await Promise.all(done.map(([id, x]) => sendNote(env, id, x).catch(() => false)));
      const bot = sent.filter(Boolean).length;
      if (!quiet && done.length) await pingStat(env, 'admin', bot, done.length - bot);
      return json(req, { next: results.length === BULK ? results.at(-1).id : null, n: done.length + again, bot, fail });
    }

    // Отменить всю раздачу, тоже порциями. Кто уже продал или открыл — попадает в fail
    if (path === '/api/admin/undo' && m === 'POST') {
      const b = await body(req);
      const { results } = await env.DB.prepare(`SELECT l.*, u.name, u.nick FROM adminlog l JOIN users u ON u.id = l.user_id WHERE l.batch = ?1 AND l.batch != '' AND l.undone = 0 AND l.nid > ?2 ORDER BY l.nid LIMIT ${BULK}`).bind(String(b.batch || ''), String(b.after || '')).all();
      const fail = [];
      let n = 0;
      for (const r of results) { try { await undoRow(env, r); n++; } catch (e) { fail.push({ name: r.nick || r.name, error: e.message }); } }
      return json(req, { next: results.length === BULK ? results.at(-1).nid : null, n, fail });
    }

    // Журнал: кому, что и когда. Раздача — одной строкой (n — скольким, un — у скольких отменено). ?user=<id> — только этот игрок
    if (path === '/api/admin/log' && m === 'GET') {
      const user = Number(url.searchParams.get('user')) || 0, before = Number(url.searchParams.get('before')) || Date.now() + 1e6;
      const { results } = await env.DB.prepare(`SELECT l.nid, l.batch, MAX(l.t) AS t, l.icon, l.title, l.comment, l.quiet, l.back != '' AS can, COUNT(*) AS n, SUM(l.undone > 0) AS un, l.user_id, u.name, u.nick, u.look, u.photo
        FROM adminlog l LEFT JOIN users u ON u.id = l.user_id WHERE ?1 = 0 OR l.user_id = ?1
        GROUP BY CASE WHEN l.batch != '' AND ?1 = 0 THEN l.batch ELSE l.nid END HAVING MAX(l.t) < ?2 ORDER BY t DESC LIMIT 31`).bind(user, before).all();
      return json(req, { more: results.length > 30, rows: results.slice(0, 30).map(({ name, nick, look, photo, user_id, ...r }) => ({ ...r, user: user_id ? pub({ id: user_id, name: name || '?', nick: nick || '', look: look || '{}', photo: photo || '' }) : null })) });
    }

    // Ивенты: список, запуск, остановка
    if (path === '/api/admin/live') {
      if (m === 'POST') {
        const b = await body(req);
        const now = (await loadLive(env, true)).boosts;
        if (b.act === 'stop') return json(req, await saveLive(env, now.filter((x) => x.id !== b.id)));
        const boost = makeBoost(b);
        // Второй такой же ивент заменяет первый
        return json(req, await saveLive(env, now.filter((x) => !(x.kind === boost.kind && x.case === boost.case)).concat(boost)));
      }
      return json(req, await loadLive(env, true));
    }

    // Рассылка: клиент зовёт по кругу с after, пока не придёт next = null. dry — только посчитать получателей
    // Лимитка дня: размер партии и сколько можно в одни руки. Действует сразу, и на сегодняшнюю партию тоже
    if (path === '/api/admin/limit' && m === 'POST') {
      const b = await body(req), perDay = Math.floor(+b.perDay), perHand = Math.floor(+b.perHand);
      if (!(perDay >= 1 && perDay <= 10000)) throw new HttpError(400, 'Партия: от 1 до 10000');
      if (!(perHand >= 1 && perHand <= perDay)) throw new HttpError(400, 'В одни руки: от 1 и не больше всей партии');
      await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('limitcfg', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1`).bind(JSON.stringify({ perDay, perHand })).run();
      shared = null;
      return json(req, { limited: await loadLimited(env) });
    }

    if (path === '/api/admin/broadcast' && m === 'POST') {
      const b = await body(req);
      const cond = Object.hasOwn(GROUPS, b.group) ? GROUPS[b.group] : null;
      if (!cond) throw new HttpError(400, 'Нет такой группы');
      const where = `banned = 0 AND ?1 > 0 AND ${cond}`;
      const at = Number(b.at) || Date.now(); // одно и то же время на всю рассылку, чтобы группа не поменялась по дороге
      if (b.dry) return json(req, { n: (await env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE ${where}`).bind(at).first()).n });
      const text = String(b.text || '').trim().slice(0, 1000);
      if (!text) throw new HttpError(400, 'Напиши текст сообщения');
      const { results } = await env.DB.prepare(`SELECT id FROM users WHERE ${where} AND id > ?2 ORDER BY id LIMIT ${BATCH}`).bind(at, Number(b.after) || 0).all();
      if (!results.length) return json(req, { next: null, n: 0, bot: 0 });
      const note = { icon: '📣', kind: 'news', title: '', text };
      if (!Number(b.after)) await logStmt(env, { user: 0, icon: '📣', title: `Рассылка: ${firstLine(text)}` }).run();
      await env.DB.prepare(`INSERT INTO inbox (user_id, kind, payload, avail_at, created) SELECT id, 'admin', ?1, 0, ?2 FROM users WHERE id IN (${results.map((r) => Number(r.id)).join(',')})`)
        .bind(JSON.stringify(note), Date.now()).run();
      const sent = await Promise.all(results.map((r) => botSend(env, r.id, { pic: 'news', text: ownerText(text) })));
      const ok = sent.filter(Boolean).length;
      await pingStat(env, 'news', ok, sent.length - ok);
      return json(req, { next: results.length === BATCH ? results.at(-1).id : null, n: results.length, bot: ok });
    }

    // Уведомления бота: сколько ушло и не дошло, сколько игроков их выключили
    if (path === '/api/admin/pings' && m === 'GET') {
      const from = dayKey(new Date(Date.now() - 6 * 86400000));
      const { results } = await env.DB.prepare(`SELECT key, SUM(CASE WHEN day = ?2 THEN n ELSE 0 END) AS today, SUM(n) AS n, SUM(minus) AS failed FROM econ WHERE kind = 'ping' AND day >= ?1 GROUP BY key ORDER BY n DESC`).bind(from, dayKey()).all();
      const off = await env.DB.prepare(`SELECT COUNT(*) AS total, SUM(json_extract(state, '$.settings.pings') = 0) AS pings, SUM(json_extract(state, '$.settings.tips') = 0) AS tips FROM states`).first();
      return json(req, { rows: results, off });
    }

    // Экономика за N дней: потоки денег и окупаемость кейсов
    if (path === '/api/admin/econ' && m === 'GET') {
      const days = Math.max(1, Math.min(30, Number(url.searchParams.get('days')) || 7));
      const from = dayKey(new Date(Date.now() - (days - 1) * 86400000));
      const { results: byDay } = await env.DB.prepare(`SELECT day, SUM(minus) AS minus, SUM(plus) AS plus FROM econ WHERE kind = 'flow' AND day >= ? GROUP BY day ORDER BY day`).bind(from).all();
      const { results: rows } = await env.DB.prepare(`SELECT kind, key, SUM(n) AS n, SUM(minus) AS minus, SUM(plus) AS plus FROM econ WHERE day >= ? GROUP BY kind, key`).bind(from).all();
      return json(req, { from, byDay, flows: rows.filter((r) => r.kind === 'flow'), cases: rows.filter((r) => r.kind === 'case') });
    }

    // Кто сколько слил (видит только владелец)
    if (path === '/api/admin/losers' && m === 'GET') {
      const { results } = await env.DB.prepare(`SELECT u.id, u.name, u.nick, u.look, u.photo, u.rank, json_extract(s.state, '$._lost') AS lost, json_extract(s.state, '$.stats.games') AS games
        FROM states s JOIN users u ON u.id = s.id ORDER BY u.updated DESC LIMIT 300`).all();
      const rows = results.map(({ lost, games, ...r }) => ({ ...pub(r), ...lossOf(lost && JSON.parse(lost), games && JSON.parse(games)) }));
      return json(req, { rows: rows.sort((a, b) => b.total - a.total).slice(0, 50) });
    }

    // Подробности игрока: инвентарь, последние дропы, обмены, слив
    const fm = path.match(/^\/api\/admin\/user\/(\d+)\/full$/);
    if (fm && m === 'GET') {
      const id = Number(fm[1]);
      const row = await env.DB.prepare('SELECT state FROM states WHERE id = ?').bind(id).first();
      if (!row) throw new HttpError(404, 'Сохранения ещё нет');
      const { results: trades } = await env.DB.prepare('SELECT * FROM trades WHERE from_id = ?1 OR to_id = ?1 ORDER BY created DESC LIMIT 30').bind(id).all();
      const s = await exclusive(() => {
        useState(migrate(JSON.parse(row.state)));
        const st = getState();
        const inv = st.inv.filter((x) => getItem(x.id)).map((x) => ({ ...x, price: A.priceOf(x) })).sort((a, b) => b.price - a.price);
        return { count: inv.length, inv: inv.slice(0, 300), history: st.history.filter((x) => getItem(x.id)), cases: st.cases, loss: lossOf(st._lost, st.stats.games) };
      });
      return json(req, { ...s, trades: trades.map(parseTrade) });
    }

    const am = path.match(/^\/api\/admin\/user\/(\d+)$/);
    if (am) {
      const id = Number(am[1]);
      const r = await env.DB.prepare('SELECT id, name, nick, look, username, photo, rank, inv_value, opened, knives, banned, bot, created, updated FROM users WHERE id = ?').bind(id).first();
      if (!r) throw new HttpError(404, 'Игрок не найден');
      const card = async () => {
        const st = await env.DB.prepare('SELECT state FROM states WHERE id = ?').bind(id).first();
        const s = st ? JSON.parse(st.state) : null;
        const fresh = await env.DB.prepare('SELECT nick, look, banned, bot FROM users WHERE id = ?').bind(id).first();
        return { ...pub({ ...r, ...fresh }), tgName: r.name, owner: isOwner(env, id), balance: s?.balance ?? null, cosmo: s?.cosmo || null };
      };
      if (m === 'GET') return json(req, await card());
      if (m !== 'POST') throw new HttpError(405, 'Метод не поддерживается');
      const b = await body(req);
      if (b.act === 'ban' || b.act === 'unban') {
        if (isOwner(env, id)) throw new HttpError(400, 'Себя забанить нельзя');
        await env.DB.batch([env.DB.prepare('UPDATE users SET banned = ? WHERE id = ?').bind(b.act === 'ban' ? 1 : 0, id),
          logStmt(env, { user: id, icon: '⛔', title: b.act === 'ban' ? 'Заблокирован' : 'Разблокирован', quiet: true })]);
        return json(req, { user: await card() });
      }
      const comment = String(b.comment || '').trim().slice(0, 300);
      // Просто написать игроку (без выдачи)
      if (b.act === 'msg') {
        const text = String(b.text || '').trim().slice(0, 1000);
        if (!text) throw new HttpError(400, 'Напиши текст сообщения');
        const note = { icon: '✉️', kind: 'msg', title: '', text };
        await env.DB.batch([inboxInsert(env, [[id, 'admin', note, 0]], '1'), logStmt(env, { user: id, icon: '✉️', title: `Письмо: ${firstLine(text)}` })]);
        const bot = !!(await botSend(env, id, { pic: 'mail', text: ownerText(text) }));
        await pingStat(env, 'admin', bot ? 1 : 0, bot ? 0 : 1);
        return json(req, { bot, user: await card() });
      }
      if (b.act === 'undo') {
        await undoRow(env, await env.DB.prepare('SELECT * FROM adminlog WHERE nid = ? AND user_id = ?').bind(String(b.nid || ''), id).first());
        return json(req, { user: await card() });
      }
      const g = await giveTo(env, id, b, { comment, quiet: !!b.quiet });
      const bot = await sendNote(env, id, g);
      if (bot !== null) await pingStat(env, 'admin', bot ? 1 : 0, bot ? 0 : 1);
      return json(req, { result: g.result, bot, undo: { nid: g.nid, can: g.can }, user: await card() });
    }
  }

  // --- обмен ---

  if (path === '/api/trades' && m === 'GET') {
    await expireTrades(env, u.id);
    const { results } = await env.DB.prepare(`SELECT * FROM trades WHERE (from_id = ?1 OR to_id = ?1) AND (status = 'open' OR updated > ?2) ORDER BY created DESC LIMIT 50`)
      .bind(u.id, Date.now() - 7 * 24 * 3600 * 1000).all();
    return json(req, { rows: results.map(parseTrade) });
  }
  if (path === '/api/trades' && m === 'POST') {
    const b = await body(req);
    const to = await userRow(env, b.to);
    if (to.id === u.id) throw new HttpError(400, 'С собой меняться нельзя');
    if (!to.has) throw new HttpError(409, 'Этот игрок ещё не заходил в игру после обновления');
    const open = await env.DB.prepare(`SELECT COUNT(*) AS n FROM trades WHERE from_id = ? AND status = 'open'`).bind(u.id).first();
    if (open.n >= TRADE.maxOpen) throw new HttpError(409, `Не больше ${TRADE.maxOpen} открытых предложений`);
    // Что хочу получить — проверяем по текущему инвентарю получателя (окончательно — при принятии)
    const theirs = new Map((await inventoryOf(env, to.id)).map((x) => [x.uid, x]));
    const wantUids = uidList(b.want?.uids);
    if (wantUids.some((x) => !theirs.has(x))) throw new HttpError(409, 'У игрока уже нет одного из предметов');
    const want = { uids: wantUids, items: wantUids.map((x) => { const { price, ...inst } = theirs.get(x); return inst; }), money: money2(b.want?.money) };
    const giveUids = uidList(b.give?.uids), giveMoney = money2(b.give?.money);
    if (!giveUids.length && !giveMoney) throw new HttpError(400, 'Выбери, что отдаёшь');
    if (!want.uids.length && !want.money) throw new HttpError(400, 'Выбери, что хочешь получить (или сделай подарок)');
    const id = uid().slice(-10);
    const out = await withState(env, u.id, () => A.takeItems(giveUids, giveMoney), {
      tag: 'trade',
      extra: (G, o) => {
        const now = Date.now();
        return [env.DB.prepare(`INSERT INTO trades (id, from_id, to_id, from_name, to_name, give, want, status, created, updated) SELECT ?, ?, ?, ?, ?, ?, ?, 'open', ?, ? WHERE ${G}`)
          .bind(id, u.id, to.id, u.name, to.name, JSON.stringify(o.result), JSON.stringify(want), now, now)];
      },
    });
    ping(ctx, env, to.id, 'trade', u.id, MSG.trade(u.name, lootLines(out.result.items, out.result.money), lootLines(want.items, want.money)));
    return reply(req, out, { trade: parseTrade(await env.DB.prepare('SELECT * FROM trades WHERE id = ?').bind(id).first()) });
  }
  const tm = path.match(/^\/api\/trades\/([\w-]+)\/(accept|cancel)$/);
  if (tm && m === 'POST') {
    const t = parseTrade(await env.DB.prepare('SELECT * FROM trades WHERE id = ?').bind(tm[1]).first());
    if (!t || (t.from.id !== u.id && t.to.id !== u.id)) throw new HttpError(404, 'Обмен не найден');
    if (t.status !== 'open') throw new HttpError(409, 'Обмен уже закрыт');
    if (tm[2] === 'cancel') {
      await cancelTrade(env, t, t.from.id === u.id ? 'cancelled' : 'declined');
      const out = await withState(env, u.id, null);
      return reply(req, out, { trade: parseTrade(await env.DB.prepare('SELECT * FROM trades WHERE id = ?').bind(t.id).first()) });
    }
    if (t.to.id !== u.id) throw new HttpError(403, 'Принять может только получатель');
    const out = await withState(env, u.id, () => {
      const got = A.takeItems(t.want.uids, t.want.money, { allowEmpty: true });
      A.receiveItems(t.give.items, t.give.money, { type: 'trade', id: t.id });
      return got;
    }, {
      cond: { sql: `(SELECT status FROM trades WHERE id = ?) = 'open'`, binds: [t.id] },
      condMsg: 'Обмен уже закрыт',
      extra: (G, o) => [
        env.DB.prepare(`UPDATE trades SET status = 'accepted', updated = ? WHERE id = ? AND status = 'open' AND ${G}`).bind(Date.now(), t.id),
        inboxInsert(env, [[t.from.id, 'trade', { trade: t.id, with: u.name, items: o.result.items, money: o.result.money }, 0]], G),
      ],
    });
    ping(ctx, env, t.from.id, 'tradeYes', t.id, MSG.tradeYes(u.name, lootLines(t.want.items, t.want.money)));
    return reply(req, { ...out, result: true }, { trade: parseTrade(await env.DB.prepare('SELECT * FROM trades WHERE id = ?').bind(t.id).first()) });
  }

  throw new HttpError(404, 'Нет такого адреса');
}

export default {
  // Напоминания по расписанию (кому — уже выбрал entry.js)
  async remind(env, due) {
    const { left, perDay } = await loadLimited(env);
    await sendReminders(env, due, { knife: limitedCase(dayKey()).n.replace(`${LIMITED.name}: `, ''), left, total: perDay });
  },
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    try {
      return await handle(req, env, ctx);
    } catch (e) {
      const status = e.status || (e instanceof Error && !(e instanceof TypeError) && !(e instanceof ReferenceError) && /[а-яё]/i.test(e.message) ? 400 : 500);
      if (status === 500) console.error(e);
      return json(req, { error: status === 500 ? 'Ошибка сервера' : e.message }, status);
    }
  },
};
