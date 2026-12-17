// דברים שנשמרים רק במכשיר
import { saveItem, removeItem } from './account';
export function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
export function write(key, v) {
  try { if (v === null || v === undefined) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch {}
}
export const getGames = () => read('sg_games', []);
export const addGames = (l) => { const g = getGames(); write('sg_games', [...g, ...l.filter((x) => !g.some((y) => y.id === x.id)).map((x) => ({ id: x.id, name: x.name || 'סולמות וחבלים' }))]); };
export function rememberGame(id, name) {
  const g = getGames(), i = g.findIndex((x) => x.id === id);
  if (i >= 0 && g[i].name === name) return;
  if (i >= 0) g[i].name = name; else g.unshift({ id, name });
  write('sg_games', g); saveItem('game', id, name);
}
export const dropGames = (ids) => write('sg_games', getGames().filter((x) => !ids.includes(x.id))); // מהטלפון בלבד
export function forgetGame(id) { write('sg_games', getGames().filter((x) => x.id !== id)); removeItem('game', id).catch(() => {}); }
