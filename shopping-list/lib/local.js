import { saveItem, removeItem } from './account';
// דברים שנשמרים רק במכשיר: השם שלי והרשימות שפתחתי
function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function write(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
}

export const getMyName = () => read('sl_name', '');
export const setMyName = (n) => write('sl_name', n);

export const getMyLists = () => read('sl_lists', []);
export function rememberList(id, name) {
  const had = getMyLists().some((l) => l.id === id);
  const lists = getMyLists().filter((l) => l.id !== id);
  lists.unshift({ id, name, at: Date.now() });
  write('sl_lists', lists);
  if (!had) saveItem('shop', id, name);
}
// רשימות מהחשבון שעוד לא בטלפון — נכנסות בסוף
export function addLists(items) {
  const l = getMyLists();
  write('sl_lists', [...l, ...items.filter((x) => !l.some((y) => y.id === x.id)).map((x) => ({ id: x.id, name: x.name || 'רשימת קניות', at: 0 }))]);
}
// הורדה מהטלפון בלבד (יציאה מהחשבון). הרשימות נשארות בחשבון
export function dropLists(ids) {
  write('sl_lists', getMyLists().filter((l) => !ids.includes(l.id)));
  ids.forEach(clearCachedList);
}
export function forgetList(id) {
  removeItem('shop', id).catch(() => {});
  write('sl_lists', getMyLists().filter((l) => l.id !== id));
}

export const getPref = (k, d) => read('sl_pref_' + k, d);
export const setPref = (k, v) => write('sl_pref_' + k, v);

// הרשימה מהפעם הקודמת — מוצגת מיד בפתיחה, ומתעדכנת מהשרת ברקע
export const getCachedList = (id) => read('sl_cache_' + id, null);
export function setCachedList(id, v) {
  try { localStorage.setItem('sl_cache_' + id, JSON.stringify({ ...v, at: Date.now() })); } catch {}
}
export function clearCachedList(id) {
  try { localStorage.removeItem('sl_cache_' + id); } catch {}
}
