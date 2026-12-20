// Мини-игры на виртуальную валюту. Чистые функции; исход определяется в момент ставки.

import { GAMES } from '../config.js';
import { rand } from './rng.js';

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
