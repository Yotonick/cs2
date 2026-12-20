// Сервер игры: Cloudflare Worker «cs2-sim» + база D1 (binding DB). Секрет BOT_TOKEN — токен бота @cs2casesimbot,
// нужен только чтобы проверять подпись Telegram initData (заголовок Authorization: tma <initData>).
// Баланс и инвентарь пока у игрока (облако Telegram); сервер ведёт профили, лидерборды, ленту и батлы.
// Сборка: npm run server:build → server/dist/worker.js. Выкатка описана в docs/SERVER.md.

import { BATTLE, LEADERBOARD } from '../src/config.js';
import { getItem } from '../src/core/catalog.js';
import { battleSetup, rollBattle } from '../src/core/battle.js';
import { marketAt } from '../src/core/market.js';
import { uid } from '../src/core/rng.js';
import { checkInitData } from './auth.js';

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
  await env.DB.prepare(`INSERT INTO users (id, name, username, photo, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
    ON CONFLICT(id) DO UPDATE SET name = ?2, username = ?3, photo = ?4`).bind(u.id, u.name, u.username, u.photo, now).run();
  return u;
}

async function body(req) {
  try { return await req.json(); } catch { throw new HttpError(400, 'Неверный запрос'); }
}

const num = (x, max = 1e9) => Math.max(0, Math.min(max, Number(x) || 0));

// Экземпляр предмета от клиента: только известные поля и существующий скин
function cleanInst(x) {
  if (!x || typeof x !== 'object' || !getItem(String(x.id))) return null;
  const o = { id: String(x.id), fl: Number(x.fl), pat: Number(x.pat) | 0, st: !!x.st };
  if (!(o.fl >= -1 && o.fl <= 1)) o.fl = -1;
  if (typeof x.name === 'string' && x.name) o.name = x.name.slice(0, 20);
  if (Array.isArray(x.stickers)) o.stickers = x.stickers.slice(0, 5).filter((s) => getItem(String(s?.id))).map((s) => ({ id: String(s.id), slot: s.slot | 0 }));
  return o;
}

// ---------- батлы ----------

const parseBattle = (r) => r && ({
  id: r.id, creator: r.creator, cases: JSON.parse(r.cases), size: r.size, mode: r.mode, cost: r.cost,
  players: JSON.parse(r.players), status: r.status, created: r.created, startAt: r.start_at, result: r.result ? JSON.parse(r.result) : null,
});

async function getBattle(env, id) {
  return parseBattle(await env.DB.prepare('SELECT * FROM battles WHERE id = ?').bind(id).first());
}

// Записать новый список игроков, только если его никто не поменял за это время (оптимистичная блокировка)
async function savePlayers(env, b, players) {
  const full = players.length >= b.size;
  let status = 'open', startAt = null, result = null;
  if (full) {
    const now = Date.now();
    result = rollBattle({ ...b, players }, marketAt(now));
    status = 'done';
    startAt = now + BATTLE.startDelayMs;
  }
  const r = await env.DB.prepare(`UPDATE battles SET players = ?1, status = ?2, start_at = ?3, result = ?4
    WHERE id = ?5 AND players = ?6 AND status = 'open'`)
    .bind(JSON.stringify(players), status, startAt, result && JSON.stringify(result), b.id, JSON.stringify(b.players)).run();
  if (!r.meta.changes) throw new HttpError(409, 'Комната уже изменилась, попробуй ещё раз');
  if (full) {
    const w = players[result.winner];
    if (!w.bot) await env.DB.prepare('UPDATE users SET battles_won = battles_won + 1 WHERE id = ?').bind(w.id).run();
  }
  return getBattle(env, b.id);
}

const me = (u) => ({ id: u.id, name: u.name, photo: u.photo, bot: false });

// ---------- маршруты ----------

async function handle(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const m = req.method;

  if (path === '' || path === '/api/health') return json(req, { ok: true, configured: !!env.BOT_TOKEN });

  const u = await auth(req, env);

  if (path === '/api/me' && m === 'GET') return json(req, { id: u.id, name: u.name, startParam: u.startParam });

  // Профиль: клиент присылает публичную статистику (она у него, в облаке Telegram)
  if (path === '/api/profile' && m === 'POST') {
    const b = await body(req);
    const best = cleanInst(b.best);
    const showcase = (Array.isArray(b.showcase) ? b.showcase : []).slice(0, 5).map(cleanInst).filter(Boolean);
    await env.DB.prepare(`UPDATE users SET rank = ?1, inv_value = ?2, best_price = ?3, best_item = ?4, knives = ?5, opened = ?6, showcase = ?7, updated = ?8 WHERE id = ?9`)
      .bind(num(b.rank, 100) | 0, num(b.invValue), best ? num(b.bestPrice) : 0, best ? JSON.stringify(best) : null, num(b.knives) | 0, num(b.opened) | 0,
        JSON.stringify(showcase), Date.now(), u.id).run();
    return json(req, { ok: true });
  }

  if (path === '/api/top' && m === 'GET') {
    const col = { inv: 'inv_value', best: 'best_price', knives: 'knives', battles: 'battles_won' }[url.searchParams.get('by')] || 'inv_value';
    const { results } = await env.DB.prepare(`SELECT id, name, photo, rank, inv_value, best_price, best_item, knives, battles_won FROM users
      WHERE ${col} > 0 ORDER BY ${col} DESC LIMIT ?`).bind(LEADERBOARD.size).all();
    const mine = await env.DB.prepare(`SELECT ${col} AS v, (SELECT COUNT(*) FROM users WHERE ${col} > (SELECT ${col} FROM users WHERE id = ?1)) + 1 AS place FROM users WHERE id = ?1`).bind(u.id).first();
    return json(req, { rows: results.map((r) => ({ ...r, best_item: r.best_item ? JSON.parse(r.best_item) : null })), me: mine });
  }

  if (path.startsWith('/api/user/') && m === 'GET') {
    const r = await env.DB.prepare('SELECT id, name, photo, rank, inv_value, best_price, best_item, knives, opened, showcase, battles_won FROM users WHERE id = ?')
      .bind(Number(path.split('/').pop())).first();
    if (!r) throw new HttpError(404, 'Игрок не найден');
    return json(req, { ...r, best_item: r.best_item ? JSON.parse(r.best_item) : null, showcase: JSON.parse(r.showcase) });
  }

  // Живая лента: настоящие дропы игроков (от «Запрещённого» и выше)
  if (path === '/api/drop' && m === 'POST') {
    const b = await body(req);
    const inst = cleanInst(b.inst);
    if (!inst || getItem(inst.id).r < 2) return json(req, { ok: false });
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO drops (user_id, name, item, price, case_id, t) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(u.id, u.name, JSON.stringify(inst), num(b.price), String(b.caseId || '').slice(0, 64), now),
      env.DB.prepare('DELETE FROM drops WHERE id <= (SELECT id FROM drops ORDER BY id DESC LIMIT 1 OFFSET 500)'),
    ]);
    return json(req, { ok: true });
  }
  if (path === '/api/feed' && m === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, user_id, name, item, price, case_id, t FROM drops ORDER BY id DESC LIMIT ?').bind(LEADERBOARD.feedSize).all();
    return json(req, { rows: results.map((r) => ({ ...r, item: JSON.parse(r.item) })) });
  }

  // Батлы
  if (path === '/api/battles' && m === 'GET') {
    const since = Date.now() - BATTLE.expireMs;
    const { results } = await env.DB.prepare(`SELECT * FROM battles WHERE (status = 'open' AND created > ?1) OR (status = 'done' AND start_at > ?2)
      ORDER BY created DESC LIMIT ?3`).bind(since, Date.now() - 10 * 60 * 1000, BATTLE.listSize).all();
    return json(req, { rows: results.map(parseBattle) });
  }
  if (path === '/api/battles' && m === 'POST') {
    const b = await body(req);
    const setup = battleSetup({ cases: b.cases, size: Number(b.size), mode: String(b.mode) }, marketAt(Date.now()));
    const id = uid().slice(0, 10);
    await env.DB.prepare(`INSERT INTO battles (id, creator, cases, size, mode, cost, players, status, created) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`)
      .bind(id, u.id, JSON.stringify(setup.cases), setup.size, setup.mode, setup.cost, JSON.stringify([me(u)]), Date.now()).run();
    return json(req, await getBattle(env, id));
  }
  const bm = path.match(/^\/api\/battles\/([\w-]+)(?:\/(join|bots|leave))?$/);
  if (bm) {
    const b = await getBattle(env, bm[1]);
    if (!b) throw new HttpError(404, 'Батл не найден');
    const act = bm[2];
    if (!act && m === 'GET') return json(req, b);
    if (m !== 'POST') throw new HttpError(405, 'Метод не поддерживается');
    if (b.status !== 'open') throw new HttpError(409, 'Батл уже начался или закрыт');
    if (Date.now() - b.created > BATTLE.expireMs) throw new HttpError(409, 'Комната устарела');
    const inRoom = b.players.some((p) => p.id === u.id);
    if (act === 'join') {
      if (inRoom) return json(req, b);
      return json(req, await savePlayers(env, b, [...b.players, me(u)]));
    }
    if (act === 'bots') {
      if (b.creator !== u.id) throw new HttpError(403, 'Ботов добавляет создатель комнаты');
      const taken = new Set(b.players.map((p) => p.name));
      const free = BATTLE.bots.filter((n) => !taken.has(n));
      const bots = Array.from({ length: b.size - b.players.length }, (_, i) => ({ id: -(i + 1), name: free[i] || `bot_${i + 1}`, photo: '', bot: true }));
      return json(req, await savePlayers(env, b, [...b.players, ...bots]));
    }
    if (act === 'leave') {
      if (!inRoom) return json(req, b);
      if (b.creator === u.id) {
        await env.DB.prepare(`UPDATE battles SET status = 'closed' WHERE id = ? AND status = 'open'`).bind(b.id).run();
        return json(req, await getBattle(env, b.id));
      }
      return json(req, await savePlayers(env, b, b.players.filter((p) => p.id !== u.id)));
    }
  }

  throw new HttpError(404, 'Нет такого адреса');
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    try {
      return await handle(req, env);
    } catch (e) {
      const status = e.status || (e instanceof Error && /^(Нужно|Неверн|Кейс)/.test(e.message) ? 400 : 500);
      if (status === 500) console.error(e);
      return json(req, { error: status === 500 ? 'Ошибка сервера' : e.message }, status);
    }
  },
};

