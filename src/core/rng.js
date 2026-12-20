// Рандом. Для дропа — криптостойкий (нельзя предсказать), для цен — детерминированный по сиду,
// чтобы у всех игроков одна и та же базовая цена у одного скина.

export function rand() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}

export const randInt = (min, max) => min + Math.floor(rand() * (max - min + 1));
export const pick = (arr) => arr[Math.floor(rand() * arr.length)];

// FNV-1a: строка → 32-битное число
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Детерминированное число 0..1 по строке
export const hash01 = (s) => {
  let h = hashStr(s);
  h ^= h >>> 15; h = Math.imul(h, 2246822507);
  h ^= h >>> 13; h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

export function uid() {
  return Date.now().toString(36) + Math.floor(rand() * 1e9).toString(36);
}
