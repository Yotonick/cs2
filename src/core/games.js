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

// ---------- мины ----------

// Множитель, если открыто k безопасных клеток при m минах
export function minesMult(m, k) {
  const { cells, edge, maxMult } = GAMES.mines;
  let p = 1;
  for (let i = 0; i < k; i++) p *= (cells - m - i) / (cells - i);
  return k ? Math.min(maxMult, Math.floor(((1 - edge) / p) * 100) / 100) : 1;
}
// Мина ли в клетке, решается в момент открытия: шанс = мин / закрытых клеток. Это то же самое, что расставить мины заранее,
// зато подсмотреть расклад негде: его ещё нет
export const mineHit = (m, opened) => rand() < m / (GAMES.mines.cells - opened);
// Где лежали мины — для показа в конце. hit — клетка, на которой взорвались (или −1)
export function mineLayout(m, open, hit = -1) {
  const free = Array.from({ length: GAMES.mines.cells }, (_, i) => i).filter((i) => !open.includes(i) && i !== hit);
  const out = hit >= 0 ? [hit] : [];
  while (out.length < m) out.push(free.splice(Math.floor(rand() * free.length), 1)[0]);
  return out;
}

// ---------- башня ----------

export const towerLevel = (id) => GAMES.tower.levels.find((x) => x.id === id);
export const towerMult = (level, floor) => (floor ? Math.floor(((1 - GAMES.tower.edge) / Math.pow(1 - 1 / towerLevel(level).tiles, floor)) * 100) / 100 : 1);
// Шаг: → { ok, trap } — trap: плитка с ловушкой на этом этаже
export function towerStep(level, tile) {
  const n = towerLevel(level).tiles;
  if (rand() < 1 / n) return { ok: false, trap: tile };
  const other = Array.from({ length: n }, (_, i) => i).filter((i) => i !== tile);
  return { ok: true, trap: pick(other) };
}

// ---------- плинко ----------

export const plinkoLevel = (id) => GAMES.plinko.levels.find((x) => x.id === id);
export function plinkoTable(id) {
  const { rows } = GAMES.plinko, t = plinkoLevel(id).table;
  return Array.from({ length: rows + 1 }, (_, i) => t[Math.min(i, rows - i)]);
}
export function plinkoDrop(id) {
  const path = Array.from({ length: GAMES.plinko.rows }, () => (rand() < 0.5 ? 0 : 1));
  const slot = path.reduce((a, x) => a + x, 0);
  return { path, slot, mult: plinkoTable(id)[slot] };
}
