// משחק "סולמות וחבלים": הלוח, ברירות המחדל והציור.
import { supabase } from '@/lib/supabase';

export const N = 100;
// [מאיפה, לאן] — לפי הסדר של הסולמות/הנחשים בדף העריכה
export const LADDERS = [[4, 25], [13, 46], [33, 49], [42, 63], [62, 81], [74, 92]];
export const SNAKES = [[27, 5], [40, 3], [54, 31], [66, 45], [89, 53], [99, 41]];
export const SECRET_SQ = [8, 22, 37, 58, 71, 85];
export const DUEL_SQ = [18, 77];
export const COLORS = ['#ff4f7b', '#2f7df6'];

// תחנות: כשמישהו מגיע/עובר את המשבצת — המשחק עוצר לזיכרון (תמונה/סרטון). 'gift' = פתק הפתעה.
// כל תחנה יכולה לקבל משבצת משלה (stops[i].sq). בלי — לפי ברירת המחדל.
const STOP_SQ = [11, 24, 38, 52, 68, 83, 15, 30, 44, 60, 75, 91];
export const MAX_STOPS = STOP_SQ.length;
const BUSY = new Set([1, N, ...LADDERS.flat(), ...SNAKES.flat(), ...SECRET_SQ, ...DUEL_SQ]);
export const freeSquare = (sq) => Number.isInteger(sq) && sq > 1 && sq < N && !BUSY.has(sq);
export function stopList(c) {
  const used = new Set(), out = [];
  const take = (want) => {
    let sq = freeSquare(want) ? want : 12;
    for (let k = 0; k < N && (used.has(sq) || !freeSquare(sq)); k++) sq = sq >= N - 1 ? 2 : sq + 1;
    used.add(sq); return sq;
  };
  if (c.giftOn) out.push({ sq: take(Number(c.giftSq) || 47), gift: true });
  c.stops.forEach((s, i) => out.push({ sq: take(Number(s.sq) || STOP_SQ[i]), i }));
  return out.sort((x, y) => x.sq - y.sq);
}
export const stopKey = (s) => (s.gift ? 'gift' : 's' + s.i);

export const DEFAULTS = {
  title: 'סולמות וחבלים',
  subtitle: 'המשחק שלנו',
  names: ['שחקן 1', 'שחקן 2'],
  photos: ['', ''], // [מי שמוזמן, מי שמזמין] — לעיגול בשיחה הנכנסת
  introVideo: '',
  intro: ['סולמות וחבלים', 'פעם אחת נפגשנו…', 'ומאז', 'עברנו הרבה ביחד', 'בואו נשחק 🎲'],
  inviteText: 'יש לי משחק בשבילך.\nכדאי להסתכל על הטלוויזיה',
  inviteAudio: '',
  stops: [
    { title: 'איך הכול התחיל', text: '', photo: '', video: '' },
    { title: 'הטיול הראשון', text: '', photo: '', video: '' },
    { title: 'רגע שלא נשכח', text: '', photo: '', video: '' },
    { title: 'והיום', text: '', photo: '', video: '' },
  ],
  giftOn: true, giftSq: 47,
  gift: { salon: '', addr: '', logo: '', title: 'שובר מתנה', service: 'הפתעה', details: '', valid: '', note: 'באהבה', no: '' },
  secrets: [
    { text: 'מתקדמים 3 משבצות!', kind: 'fwd', n: 3 },
    { text: 'כרטיס תעלול: מחליפים מקומות עם השחקן השני!', kind: 'swap', n: 0 },
    { text: 'איזה כיף לשחק איתך.', kind: 'msg', n: 0 },
    { text: 'יום המזל שלך. 2 משבצות קדימה.', kind: 'fwd', n: 2 },
  ],
  prizes: ['ארוחה לבחירתך', 'שבוע בלי כלים', 'ערב סרט לבחירתך'],
  finalTitle: 'איזה משחק!',
  finalText: '',
  hint: '',
  audio: '',
};

const fill = (arr, def) => def.map((d, i) => arr?.[i] ?? d);
export function merge(c) {
  c = c || {};
  return {
    ...DEFAULTS, ...c,
    names: fill(c.names, DEFAULTS.names).map((n, i) => n || DEFAULTS.names[i]),
    photos: fill(c.photos, DEFAULTS.photos),
    intro: fill(c.intro, DEFAULTS.intro),
    stops: (Array.isArray(c.stops) ? c.stops : DEFAULTS.stops).slice(0, MAX_STOPS).map((s) => ({ title: '', text: '', photo: '', video: '', ...s })),
    gift: { ...DEFAULTS.gift, ...(c.gift || {}) },
    secrets: (c.secrets?.length ? c.secrets : DEFAULTS.secrets).filter((s) => s.text || s.kind !== 'msg'),
    prizes: (c.prizes?.length ? c.prizes : DEFAULTS.prizes).filter(Boolean),
  };
}

export async function createGame(title) {
  const { data, error } = await supabase.rpc('rc_create_kitchen', { p_name: title || 'סולמות וחבלים' });
  if (error) throw new Error(error.message);
  await saveGame(data, { title: title || DEFAULTS.title });
  return data;
}
export async function loadGame(kitchen) {
  const { data, error } = await supabase.rpc('rc_game_get', { p_kitchen: kitchen });
  if (error) throw new Error(error.message);
  return data || {};
}
export async function saveGame(kitchen, content) {
  const { error } = await supabase.rpc('sg_save', { p_kitchen: kitchen, p_content: content });
  if (error) throw new Error(error.message);
}
export async function uploadFile(kitchen, blob, ext, type) {
  const path = `${kitchen}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('rc-game').upload(path, blob, { contentType: type, upsert: false });
  if (error) throw new Error(error.message);
  return supabase.storage.from('rc-game').getPublicUrl(path).data.publicUrl;
}

export const roomOf = (kitchen) => String(kitchen || '').replace(/-/g, '').slice(0, 10);

// מיקום משבצת בלוח 1000×1000 (מתחילים למטה משמאל, נחש עולה)
export function xy(i) {
  const r = Math.floor((i - 1) / 10), k = (i - 1) % 10, c = r % 2 ? 9 - k : k;
  return [c * 100 + 50, (9 - r) * 100 + 50];
}

const PICS = [['#ffb199', '#ff0844'], ['#a1c4fd', '#c2e9fb'], ['#fbc2eb', '#a6c1ee'], ['#fdcbf1', '#e6dee9'], ['#f6d365', '#fda085'], ['#84fab0', '#8fd3f4']];
// תמונה מצוירת במקום תמונה שעוד לא הועלתה
export function placeholder(k = 0) {
  const [a, b] = PICS[k % PICS.length];
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="q${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100" height="100" fill="url(#q${k})"/><circle cx="74" cy="24" r="11" fill="#fff8"/><path d="M0 80q30-22 55-6t45-8v34H0z" fill="#0003"/><circle cx="40" cy="52" r="8" fill="#3a2a3a"/><circle cx="59" cy="50" r="8" fill="#3a2a3a"/><path d="M27 100q4-36 13-38h20q10 2 14 38z" fill="#3a2a3a"/></svg>`;
}

const SQ = ['#e63946', '#ffd23f', '#3aa34a', '#2f7df6', '#ffffff'];
export function boardSvg(stops = []) {
  let s = '';
  for (let i = 1; i <= N; i++) {
    const [x, y] = xy(i), r = Math.floor((i - 1) / 10), col = (i + r) % 5;
    s += `<rect x="${x - 50}" y="${y - 50}" width="100" height="100" fill="${SQ[col]}"/><text x="${x - 42}" y="${y - 26}" font-weight="800" font-size="24" fill="${col === 4 || col === 1 ? '#333' : '#fff'}" direction="ltr">${i}</text>`;
    if (SECRET_SQ.includes(i)) s += `<g transform="translate(${x - 20} ${y - 6})"><rect width="40" height="28" rx="3" fill="#fff" stroke="#c0392b" stroke-width="3"/><path d="M0 2l20 14 20-14" fill="none" stroke="#c0392b" stroke-width="3"/></g>`;
    const stp = stops.find((x) => x.sq === i);
    if (stp) s += stp.gift
      ? `<g transform="translate(${x - 22} ${y - 14})"><rect y="12" width="44" height="30" rx="3" fill="#e63946" stroke="#7a0f1a" stroke-width="3"/><rect x="18" y="12" width="8" height="30" fill="#ffd23f"/><rect x="-3" y="4" width="50" height="10" rx="2" fill="#c62f3b" stroke="#7a0f1a" stroke-width="3"/><path d="M22 4c-8-12-20-4-10 0M22 4c8-12 20-4 10 0" fill="none" stroke="#ffd23f" stroke-width="4"/></g>`
      : `<path transform="translate(${x - 20} ${y - 18})" d="M20 0l6 13 14 2-10 10 2 14-12-7-12 7 2-14L0 15l14-2z" fill="#ffd23f" stroke="#a07800" stroke-width="2.5"/>`;
    if (DUEL_SQ.includes(i)) s += `<path transform="translate(${x - 14} ${y - 18})" d="M17 0L0 24h11l-3 18 18-26H15z" fill="#111"/>`;
  }
  const [ex, ey] = xy(N);
  s += `<text x="${ex}" y="${ey + 24}" font-weight="900" font-size="26" text-anchor="middle" fill="#c0392b">סוף!</text>`;
  for (const [a, b] of LADDERS) {
    const [x1, y1] = xy(a), [x2, y2] = xy(b);
    const L = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / L * 20, ny = (x2 - x1) / L * 20;
    s += '<g stroke-linecap="round"><g stroke="#5a3410" stroke-width="16">';
    for (let t = 0.06; t < 0.97; t += 40 / L) s += `<line x1="${x1 + (x2 - x1) * t + nx}" y1="${y1 + (y2 - y1) * t + ny}" x2="${x1 + (x2 - x1) * t - nx}" y2="${y1 + (y2 - y1) * t - ny}" stroke-width="9"/>`;
    s += `<line x1="${x1 + nx}" y1="${y1 + ny}" x2="${x2 + nx}" y2="${y2 + ny}"/><line x1="${x1 - nx}" y1="${y1 - ny}" x2="${x2 - nx}" y2="${y2 - ny}"/></g><g stroke="#c98a45" stroke-width="9"><line x1="${x1 + nx}" y1="${y1 + ny}" x2="${x2 + nx}" y2="${y2 + ny}"/><line x1="${x1 - nx}" y1="${y1 - ny}" x2="${x2 - nx}" y2="${y2 - ny}"/></g></g>`;
  }
  const SC = [['#3aa34a', '#1f6b2a'], ['#7b3fa0', '#4a2063'], ['#e67e22', '#9c4f0d']];
  SNAKES.forEach(([a, b], si) => {
    const [x1, y1] = xy(a), [x2, y2] = xy(b);
    const L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L, amp = Math.min(55, L / 6);
    const p = [];
    for (let j = 0; j <= 60; j++) {
      const t = j / 60, w = Math.sin(t * Math.PI * 2.5) * amp * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.1));
      p.push(`${(x1 + (x2 - x1) * t - dy * w).toFixed(1)},${(y1 + (y2 - y1) * t + dx * w).toFixed(1)}`);
    }
    const [c1, c2] = SC[si % 3], pt = p.join(' ');
    s += `<polyline points="${pt}" fill="none" stroke="${c2}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${pt}" fill="none" stroke="${c1}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${pt}" fill="none" stroke="#ffe066" stroke-width="7" stroke-dasharray="6 16" stroke-linecap="round"/>`;
    const ang = Math.atan2(-dy, -dx) * 180 / Math.PI;
    s += `<g transform="translate(${x1} ${y1}) rotate(${ang})"><path d="M30 0l14-5M30 0l14 5" stroke="#e63946" stroke-width="3"/><ellipse rx="30" ry="22" fill="${c1}" stroke="${c2}" stroke-width="4"/><circle cx="10" cy="-9" r="7" fill="#fff"/><circle cx="10" cy="9" r="7" fill="#fff"/><circle cx="12" cy="-9" r="3.5" fill="#111"/><circle cx="12" cy="9" r="3.5" fill="#111"/></g>`;
  });
  return s;
}
