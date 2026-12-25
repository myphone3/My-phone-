'use client';
import { read, write } from './local';
// מצב המוזיקה המשותף: תור שירים / פלייליסט מיוטיוב, איפה מנגנים, עוצמה, ערבוב וחזרה
export const MOODS = [
  { label: '🍳 רגוע לבישול', q: 'מוזיקה רגועה לבישול' },
  { label: '🕯️ שירי שבת', q: 'שירי שבת' },
  { label: '🇮🇱 ישראלי שקט', q: 'שירים ישראליים שקטים' },
  { label: '🎷 ג׳אז', q: 'jazz cooking music' },
  { label: '🎻 חסידי', q: 'מוזיקה חסידית' },
  { label: '📻 של פעם', q: 'שירים ישראליים של פעם' },
  { label: '🎹 קלאסי', q: 'מוזיקה קלאסית רגועה' },
  { label: '🎉 שמח', q: 'שירים שמחים' },
  { label: '👶 לילדים', q: 'שירי ילדים' },
  { label: '🌙 לפני שינה', q: 'מוזיקה מרגיעה' },
];

export const trackOf = (m) => (m ? (m.listId ? { videoId: m.listVideo || null, title: m.listTitle || 'פלייליסט' } : m.queue?.[m.index || 0] || null) : null);
export const trackKey = (m) => (!m ? '' : m.listId ? `L${m.listId}:${m.rev || 0}` : `V${trackOf(m)?.videoId || ''}:${m.index || 0}:${m.rev || 0}`);

const base = (m, output) => ({ output: m?.output || output || 'tv', volume: m?.volume ?? 60, shuffle: !!m?.shuffle, repeat: m?.repeat || 'all', playing: true, rev: (m?.rev || 0) + 1 });

export function playNow(update, item, output) {
  update((s) => {
    const m = s.music;
    if (item.listId) return { music: { ...base(m, output), listId: item.listId, listVideo: item.videoId || null, listTitle: item.title || 'פלייליסט', queue: m?.queue || [], index: 0 } };
    const queue = [{ videoId: item.videoId, title: item.title || '', author: item.author || '', duration: item.duration || '' }];
    if (m && !m.listId && m.queue?.length) {
      const rest = m.queue.slice((m.index || 0) + 1).filter((t) => !t.auto && t.videoId !== item.videoId); // מה שנבחר אוטומטית שייך לשיר הקודם
      queue.push(...rest);
    }
    return { music: { ...base(m, output), listId: null, queue: queue.slice(0, 100), index: 0 } };
  });
}

export function addToQueue(update, item, output) {
  update((s) => {
    const m = s.music;
    const t = { videoId: item.videoId, title: item.title || '', author: item.author || '', duration: item.duration || '' };
    if (!m || m.listId) return { music: { ...base(m, output), listId: null, queue: [t], index: 0 } };
    return { music: { ...m, queue: [...(m.queue || []), t].slice(0, 100) } };
  });
}

export const setMusic = (update, patch) => update((s) => (s.music ? { music: { ...s.music, ...patch } } : {}));
export const jumpTo = (update, index) => update((s) => (s.music ? { music: { ...s.music, index, playing: true, rev: (s.music.rev || 0) + 1 } } : {}));
export const removeAt = (update, i) => update((s) => {
  const m = s.music;
  if (!m) return {};
  const queue = m.queue.filter((_, j) => j !== i);
  if (!queue.length) return { music: null };
  const idx = m.index || 0;
  const index = i < idx ? idx - 1 : Math.min(idx, queue.length - 1);
  return { music: { ...m, queue, index, rev: i === idx ? (m.rev || 0) + 1 : m.rev } };
});

// הבא / הקודם בתור (בפלייליסט של יוטיוב — הנגן עצמו מדלג)
export function nextIndex(m, dir = 1) {
  const n = m.queue?.length || 0;
  if (!n) return null;
  const i = m.index || 0;
  const j = i + dir;
  if (j >= n) return m.repeat === 'off' ? null : 0;
  if (j < 0) return n - 1;
  return j;
}

// פקודה לנגן — מגיעה גם למכשיר הזה וגם לשאר המכשירים (רק המכשיר שמנגן מבצע)
export function musicCmd(cast, cmd, arg) {
  cast.send('musicCmd', { cmd, arg });
  window.dispatchEvent(new CustomEvent('rc-music', { detail: { cmd, arg } }));
}

// ---- ממשיכים לבד, כמו ביוטיוב ----
// השירים הבאים מגיעים מהרדיו של יוטיוב סביב השיר האחרון, זמר אחר בכל פעם, בלי מה שהתנגן לאחרונה.
const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]|official|video|lyrics|קליפ|רשמי/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const artist = (t) => norm(String(t?.author || '').replace(/- topic|vevo|הערוץ|העמוד|ערוץ|הרשמי/gi, ''));
const seconds = (d) => String(d || '').split(':').reduce((a, x) => a * 60 + (+x || 0), 0);
const HEARD = 'rc_heard';
const heard = () => { const h = read(HEARD, []); return Array.isArray(h) ? h : []; };
export function markHeard(videoId) {
  if (videoId) write(HEARD, [videoId, ...heard().filter((x) => x !== videoId)].slice(0, 150));
}

const get = async (url) => { try { return (await (await fetch(url)).json()).results || []; } catch { return []; } };
const slim = (x) => ({ videoId: x.videoId, title: x.title || '', author: x.author || '', duration: x.duration || '', auto: true });

// זמר אחד לכל היותר פעם אחת בכל סיבוב, ולא הזמרים שהתנגנו עכשיו
export function pickTracks(results, { recent = [], queue = [], count = 8 } = {}) {
  const played = new Set(heard());
  const ids = new Set(queue.map((x) => x.videoId));
  const titles = new Set(queue.map((x) => norm(x.title)));
  const ok = results.filter((x) => x.videoId && !ids.has(x.videoId) && !titles.has(norm(x.title)) && (!x.duration || (seconds(x.duration) >= 60 && seconds(x.duration) <= 600)));
  // קרוב לסדר של יוטיוב, אבל לא אותו סדר בכל פעם
  const list = ok.map((x, i) => [i + Math.random() * 12 + (played.has(x.videoId) ? 1000 : 0), x]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  const used = new Set(recent.map(artist).filter(Boolean));
  const out = [];
  for (const x of list) {
    const a = artist(x);
    if (a && used.has(a)) continue;
    if (a) used.add(a);
    out.push(slim(x));
    if (out.length >= count) break;
  }
  return out;
}

const STYLES = ['שירים ישראליים חדשים', 'פופ ישראלי', 'רוק ישראלי', 'מזרחית שמחה', 'שירים ישראליים של פעם', 'להיטים לועזיים', 'latin pop songs', '80s hits songs', 'soul classics songs', 'indie pop songs', 'jazz vocal songs'];
const anyStyle = async () => (await get(`/api/yt-search?q=${encodeURIComponent(STYLES[Math.floor(Math.random() * STYLES.length)])}&kind=video`)).filter((x) => x.type === 'video');

export async function similarTracks(m, cur) {
  const queue = m.queue || [];
  const t = cur || trackOf(m);
  const recent = [t, ...queue.slice(-3)].filter(Boolean);
  const radio = t?.videoId ? await get(`/api/yt-next?v=${t.videoId}`) : [];
  let out = pickTracks(radio, { recent, queue });
  if (out.length < 3) out = [...out, ...pickTracks(await anyStyle(), { recent: [...recent, ...out], queue: [...queue, ...out], count: 5 })];
  return out;
}

// "הפתיעו אותי": מתחילים לנגן בלי לחפש — סגנון אקראי, או משהו ליד שיר ששמור
export async function surprise(update, saved, output) {
  const songs = (saved || []).filter((x) => x.videoId && !x.listId);
  let seed = songs.length && Math.random() < 0.4 ? songs[Math.floor(Math.random() * songs.length)] : null;
  let first = [];
  if (!seed) { first = pickTracks(await anyStyle(), { count: 1 }); seed = first[0]; }
  if (!seed) { const h = heard(); if (h.length) seed = { videoId: h[Math.floor(Math.random() * h.length)] }; } // החיפוש לא זמין
  if (!seed) return null;
  const queue = [...first, ...pickTracks(await get(`/api/yt-next?v=${seed.videoId}`), { recent: [seed], queue: first })];
  if (!queue.length) return null;
  markHeard(queue[0].videoId);
  update((s) => ({ music: { ...base(s.music, output), shuffle: false, listId: null, queue, index: 0 } }));
  return queue[0];
}
