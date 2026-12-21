// Батлы: N игроков открывают одни и те же кейсы, по раунду на кейс.
// classic — у кого сумма дропа больше, тот забирает всё; reverse — наоборот, забирает тот, у кого меньше.
// Крутится на сервере (server/worker.js), клиент только показывает анимацию. Чистые функции, без DOM.

import { BATTLE, ELO } from '../config.js';
import { getCase } from './catalog.js';
import { activeEvent, eventCase } from './events.js';
import { customCase } from './custom.js';
import { rollCase } from './drop.js';
import { itemPrice, openCost, round2 } from './pricing.js';
import { pick } from './rng.js';

export function battleCase(id, now = new Date()) {
  const c = getCase(id) || customCase(id);
  if (c) return c;
  const ec = eventCase(activeEvent(now));
  return ec && ec.id === id ? ec : null;
}

// Проверка параметров новой комнаты → { cases, size, mode, cost } или ошибка
export function battleSetup({ cases, size, mode }, market) {
  if (!Array.isArray(cases) || !cases.length || cases.length > BATTLE.maxRounds) throw new Error(`Нужно от 1 до ${BATTLE.maxRounds} кейсов`);
  if (!BATTLE.sizes.includes(size)) throw new Error('Неверное число игроков');
  if (!BATTLE.modes.includes(mode)) throw new Error('Неверный режим');
  const list = cases.map((id) => battleCase(String(id)));
  if (list.some((c) => !c)) throw new Error('Кейс не найден');
  const cost = round2(list.reduce((s, c) => s + openCost(c, market), 0));
  return { cases: list.map((c) => c.id), size, mode, cost };
}

// Разыграть батл: rounds[r][p] = { inst, price }, totals[p], winner (индекс игрока)
export function rollBattle(b, market) {
  const rounds = b.cases.map((id) => {
    const c = battleCase(id);
    return b.players.map(() => {
      const inst = rollCase(c);
      return { inst, price: itemPrice(inst, market) };
    });
  });
  const totals = b.players.map((_, p) => round2(rounds.reduce((s, r) => s + r[p].price, 0)));
  const best = b.mode === 'reverse' ? Math.min(...totals) : Math.max(...totals);
  const tied = totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
  const winner = tied.length > 1 ? pick(tied) : tied[0];
  const pot = round2(totals.reduce((s, t) => s + t, 0));
  return { rounds, totals, winner, pot };
}

// Когда незаполненная комната закроется
export const battleExpiresAt = (b) => b.created + (b.invite ? BATTLE.inviteExpireMs : BATTLE.expireMs);

// Сколько длится анимация батла после startAt
export const battleDuration = (b) => BATTLE.startDelayMs + b.cases.length * BATTLE.roundMs;

// Рейтинг: победитель играет «матч» с каждым живым соперником. players: [{ id, bot, elo }] → { id: изменение }
export function eloDeltas(players, winner) {
  const w = players[winner], out = {};
  const rivals = players.filter((p, i) => i !== winner && !p.bot);
  if (w.bot || !rivals.length) return out;
  out[w.id] = 0;
  for (const p of rivals) {
    const expected = 1 / (1 + Math.pow(10, ((p.elo ?? ELO.start) - (w.elo ?? ELO.start)) / 400));
    const d = Math.max(1, Math.round((ELO.k * (1 - expected)) / Math.sqrt(rivals.length)));
    out[p.id] = -d;
    out[w.id] += d;
  }
  return out;
}
export const leagueOf = (elo) => ELO.leagues.reduce((a, l) => (elo >= l.from ? l : a), ELO.leagues[0]);
