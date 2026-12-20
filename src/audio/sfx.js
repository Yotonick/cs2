// Звуки, синтезированные через WebAudio (без файлов). Позже можно заменить на сэмплы в public/sounds.

import { getState } from '../state/store.js';

let ctx = null;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const on = () => getState().settings.sound;

function tone(freq, dur, { type = 'sine', vol = 0.15, at = 0, slide = 0 } = {}) {
  const a = ac();
  const t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let lastTick = 0;
export const sfx = {
  unlock() { if (on()) ac(); },
  tick() {
    if (!on()) return;
    const now = performance.now();
    if (now - lastTick < 28) return; // на быстрой ленте не превращаем в треск
    lastTick = now;
    tone(1800, 0.025, { type: 'square', vol: 0.05 });
  },
  open() {
    if (!on()) return;
    tone(220, 0.25, { type: 'sawtooth', vol: 0.06, slide: 500 });
  },
  reveal(r) {
    if (!on()) return;
    const chords = [[392, 494], [440, 554, 659], [523, 659, 784], [587, 740, 880, 1175], [523, 659, 784, 1047, 1319]];
    chords[r].forEach((f, i) => tone(f, 0.5 + r * 0.15, { type: 'triangle', vol: 0.09, at: i * 0.06 }));
  },
  coin() {
    if (!on()) return;
    tone(1320, 0.08, { type: 'square', vol: 0.05 });
    tone(1760, 0.12, { type: 'square', vol: 0.05, at: 0.07 });
  },
  click() {
    if (!on()) return;
    tone(900 + Math.random() * 300, 0.04, { type: 'triangle', vol: 0.05 });
  },
  error() {
    if (!on()) return;
    tone(160, 0.2, { type: 'square', vol: 0.06 });
  },
};
