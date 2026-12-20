// Звуки игры: сэмплы из public/sounds (Kenney и SoundKit, CC0), раскладка по событиям — config.js → SOUND.
// Файлы грузятся один раз при первом действии игрока (браузеры не дают играть звук до клика).

import { haptic } from '../platform/telegram.js';
import { SOUND } from '../config.js';
import { getState } from '../state/store.js';

const BASE = `${import.meta.env.BASE_URL}sounds/`;
const FILES = [...new Set(Object.values(SOUND.events).flat(3).filter((x) => typeof x === 'string'))];

let ctx = null, master = null, loading = null, gesture = false;
const buffers = {};

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = SOUND.master;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function load() {
  if (loading) return loading;
  const a = ac();
  loading = Promise.all(FILES.map(async (f) => {
    try {
      const res = await fetch(`${BASE}${f}.mp3`);
      buffers[f] = await a.decodeAudioData(await res.arrayBuffer());
    } catch (e) {
      console.warn('Звук не загрузился:', f, e);
    }
  }));
  return loading;
}

const on = () => getState().settings.sound;

function play(layers, { rate = 1 } = {}) {
  if (!on() || !layers || !gesture) return; // до первого действия игрока браузер всё равно не даст играть
  const a = ac();
  load();
  for (const [file, vol = 1, delay = 0] of layers) {
    const buf = buffers[file];
    if (!buf) continue; // ещё грузится — пропускаем, ждать нельзя
    const src = a.createBufferSource(), g = a.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate;
    g.gain.value = vol;
    src.connect(g).connect(master);
    src.start(a.currentTime + delay / 1000);
  }
}

const E = SOUND.events;
let lastTick = 0;

export const sfx = {
  unlock() { gesture = true; if (on()) load(); },
  tick() {
    const now = performance.now();
    if (now - lastTick < SOUND.tickMinGapMs) return;
    lastTick = now;
    play(E.tick, { rate: 1 + (Math.random() * 2 - 1) * SOUND.tickRateJitter });
    haptic.tick();
  },
  open: () => { play(E.open); haptic.light(); },
  reveal: (r) => { play(E.reveal[r] || E.reveal[0]); if (r >= 4) haptic.success(); else if (r >= 2) haptic.heavy(); else haptic.light(); },
  gem: () => { play(E.gem); haptic.success(); },
  coin: (amount = 0) => { play(amount >= 50 ? E.coins : E.coin); haptic.light(); },
  coins: () => { play(E.coins); haptic.light(); },
  click: () => play(E.click, { rate: 0.95 + Math.random() * 0.1 }),
  toggle: () => play(E.toggle),
  error: () => { play(E.error); haptic.error(); },
  news: () => play(E.news),
};

// Первый клик/тап где угодно — разрешаем звук и начинаем загрузку
addEventListener('pointerdown', () => sfx.unlock(), { once: true });
addEventListener('keydown', () => sfx.unlock(), { once: true });
