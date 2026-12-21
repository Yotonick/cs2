// Мини-игры на виртуальную валюту. Чистые функции; исход определяется в момент ставки.

import { GAMES } from '../config.js';
import { pick, rand } from './rng.js';

// Краш: точка краша с комиссией edge. P(краш ≥ x) = (1 − edge) / x
export function crashPoint(u = rand()) {
  const { edge, maxMult } = GAMES.crash;
  const x = (1 - edge) / Math.max(1e-9, 1 - u);
  return Math.min(maxMult, Math.max(1, Math.floor(x * 100) / 100));
}

// Множитель через t мс после старта
export const crashMult = (ms) => Math.floor(Math.exp(GAMES.crash.growth * (ms / 1000)) * 100) / 100;

// Сколько мс нужно, чтобы дойти до множителя x
export const crashTimeFor = (x) => (Math.log(x) / GAMES.crash.growth) * 1000;

export function coinflip(side) {
  const result = rand() < 0.5 ? 'ct' : 't';
  return { result, win: result === side };
}

export function rouletteSpin() {
  const slots = GAMES.roulette.slots;
  const index = Math.floor(rand() * slots.length);
  return { index, color: slots[index] };
}

// Скретч-билет: → { mult, cells } — cells: 9 множителей; выигрышный лежит ровно трижды, остальные не чаще двух раз
export function scratchTicket() {
  const table = GAMES.scratch.table;
  let u = rand(), mult = 0;
  for (const [m, p] of table) { if (u < p) { mult = m; break; } u -= p; }
  const left = new Map(table.map(([m]) => [m, 2]));
  const cells = [];
  if (mult) { left.delete(mult); cells.push(mult, mult, mult); }
  while (cells.length < 9) {
    const m = pick([...left.keys()].filter((x) => left.get(x) > 0));
    left.set(m, left.get(m) - 1);
    cells.push(m);
  }
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  return { mult, cells };
}
