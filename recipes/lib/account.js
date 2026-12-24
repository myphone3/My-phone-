// חשבון אישי (Google). לקוח נפרד רק לחשבון — הנתונים של האפליקציה ממשיכים לעבוד בדיוק כמו קודם.
// הקובץ זהה בקניות, במתכונים, בקופה ובסולמות וחבלים.
import { createClient } from '@supabase/supabase-js';

let client;
export const auth = () => (client ||= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'acct-auth' },
}));

// Google מחזיר לדף קטן באתר החנות (הכתובת שמאושרת), והוא מעביר מיד לאפליקציה הנכונה.
// o = הכתובת שממנה נכנסו. לכל אפליקציה יש כמה כתובות, והאייקון במסך הבית שייך רק לאחת מהן:
// חזרה לכתובת אחרת נפתחת כאתר, והכניסה לא נשמרת באפליקציה.
const BRIDGE = 'https://my-phone-iota.vercel.app/meida-auth.html';
export function signIn(app, next = '/') {
  const direct = !/\.vercel\.app$/.test(location.hostname);
  const redirectTo = direct ? `${location.origin}/auth?next=${encodeURIComponent(next)}` : `${BRIDGE}?next=${encodeURIComponent(next)}&app=${app}&o=${location.hostname.split('.')[0]}`;
  return auth().auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } });
}
// בלי אינטרנט אי אפשר לרענן את הכניסה, אבל מי שכבר נכנס בטלפון הזה נשאר בפנים
const stored = () => { try { return JSON.parse(localStorage.getItem('acct-auth') || 'null')?.user || null; } catch { return null; } };
export const getUser = async () => {
  if (!navigator.onLine) return stored();
  try {
    const live = auth().auth.getSession().then(({ data }) => data.session?.user || stored());
    return await Promise.race([live, new Promise((r) => setTimeout(() => r(stored()), 3000))]);
  } catch { return stored(); }
};
export const signOut = () => auth().auth.signOut({ scope: 'local' });
export const userName = (u) => u?.user_metadata?.full_name || u?.user_metadata?.name || (u?.email || '').split('@')[0] || '';

const rpc = async (fn, args) => {
  const { data, error } = await auth().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
};
export const myItems = (app) => rpc('ua_list', { p_app: app });
export const addItem = (app, id, name) => rpc('ua_add', { p_app: app, p_id: id, p_name: name || '' });
export const removeItem = (app, id) => rpc('ua_remove', { p_app: app, p_id: id });

// של מי כל פריט שבטלפון: {מזהה: מזהה-משתמש}. נרשם רק אחרי שהשרת אישר שהפריט שמור בחשבון.
// לפי זה יודעים מה מותר להוריד מהטלפון (רק מה שכבר שמור), ומה לא לצרף לחשבון של מישהו אחר.
export const owners = () => { try { return JSON.parse(localStorage.getItem('acct-own') || '{}') || {}; } catch { return {}; } };
export const setOwner = (id, uid) => { try { localStorage.setItem('acct-own', JSON.stringify({ ...owners(), [id]: uid })); } catch {} };

export const disown = (ids) => { try { const o = owners(); ids.forEach((id) => delete o[id]); localStorage.setItem('acct-own', JSON.stringify(o)); } catch {} };

// שמירת מה שבטלפון בחשבון. מחזיר מה שלא נשמר (אין אינטרנט), כדי שלא נוריד אותו מהטלפון.
export async function attach(app, uid, items) {
  const own = owners(), left = [];
  for (const x of items) {
    if (own[x.id] === uid) continue;
    try { await addItem(app, x.id, x.name); setOwner(x.id, uid); }
    catch (e) { if (!/not-found/.test(e.message)) left.push(x); }
  }
  return left;
}

// קוראים לזה אחרי שנוצר משהו חדש בטלפון (רשימה, ספר, קופה) — והוא נשמר בחשבון
export const touchAccount = () => { try { window.dispatchEvent(new Event('acct-sync')); } catch {} };

// שמירת פריט אחד בחשבון
export const saveItem = async (app, id, name) => {
  try { const u = await getUser(); if (u) { await addItem(app, id, name); setOwner(id, u.id); } } catch {}
};

// יציאה: קודם מוודאים שהכול שמור בחשבון. אם לא הצלחנו לשמור — לא יוצאים ולא מורידים כלום.
export async function leave(app, items) {
  const u = await getUser();
  if (u && (await attach(app, u.id, items)).length) return false;
  await signOut();
  disown(items.map((x) => x.id));
  try { localStorage.removeItem('acct-auth'); } catch {}
  return true;
}
