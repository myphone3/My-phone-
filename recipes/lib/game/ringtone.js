// צלצול טלפון (מרימבה מקורית) כקובץ WAV שנוצר בדפדפן — מתנגן גם כשהטלפון במצב שקט באייפון
let url = null;
export function ringtoneUrl() {
  if (url) return url;
  const sr = 22050, len = Math.floor(sr * 2.8), data = new Float32Array(len);
  const notes = [[1046.5, 0], [784, 0.14], [1318.5, 0.28], [784, 0.42], [1046.5, 0.56], [784, 0.7], [1318.5, 0.84], [1568, 0.98]];
  for (const [f, at] of notes) {
    const s0 = Math.floor(at * sr);
    for (let i = 0; i < sr * 0.6 && s0 + i < len; i++) {
      const t = i / sr, env = Math.exp(-t * 9) * Math.min(1, t * 400);
      data[s0 + i] += env * (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 4 * t) * Math.exp(-t * 20)) * 0.42;
    }
  }
  const buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 32767, true);
  url = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  return url;
}

let el = null;
const audioEl = () => {
  if (!el) { el = new Audio(ringtoneUrl()); el.loop = true; el.preload = 'auto'; }
  return el;
};
// נקרא מתוך לחיצה — "פותח" את הצליל לאייפון כדי שאחר כך יוכל לצלצל לבד
export function unlockRing() {
  const a = audioEl();
  a.muted = true;
  a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; });
}
let vib = null;
export function ring(on) {
  const a = audioEl();
  if (on) {
    a.currentTime = 0; a.muted = false; a.play().catch(() => {});
    clearInterval(vib);
    const buzz = () => { try { navigator.vibrate?.([800, 400, 800]); } catch {} };
    buzz(); vib = setInterval(buzz, 2800);
  } else {
    a.pause(); clearInterval(vib); vib = null;
    try { navigator.vibrate?.(0); } catch {}
  }
}
