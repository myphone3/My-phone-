// צלילים קטנים למשחק, בלי קבצים (Web Audio)
let ctx = null;
const ac = () => {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch {}
  return ctx;
};

function tone(freq, at, dur, type = 'sine', vol = 0.18) {
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime + at);
  g.gain.linearRampToValueAtTime(vol, c.currentTime + at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + dur);
  o.connect(g); g.connect(c.destination);
  o.start(c.currentTime + at); o.stop(c.currentTime + at + dur + 0.05);
}

// צלצול טלפון בסגנון מרימבה, חוזר עד שעוצרים
let ringT = null;
export function ringStart() {
  ringStop();
  const once = () => {
    [[659, 0], [988, 0.14], [880, 0.28], [988, 0.42], [659, 0.7], [988, 0.84], [880, 0.98], [988, 1.12]].forEach(([f, t]) => tone(f, t, 0.35, 'triangle', 0.22));
  };
  once();
  ringT = setInterval(once, 2600);
}
export function ringStop() { clearInterval(ringT); ringT = null; }

export const step = () => tone(880, 0, 0.08, 'square', 0.05);
export const dice = () => { for (let i = 0; i < 6; i++) tone(200 + Math.random() * 300, i * 0.07, 0.05, 'square', 0.06); };
export const up = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3, 'triangle'));
export const down = () => [784, 659, 523, 392].forEach((f, i) => tone(f, i * 0.16, 0.35, 'sawtooth', 0.07));
export const card = () => [880, 1175].forEach((f, i) => tone(f, i * 0.1, 0.25, 'sine'));
export const win = () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.15, 0.4, 'triangle', 0.2));
