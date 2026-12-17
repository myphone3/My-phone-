// חשבון אישי (Google). לקוח נפרד רק לחשבון — הנתונים של האפליקציה ממשיכים לעבוד בדיוק כמו קודם.
// הקובץ זהה בקניות, במתכונים, בקופה ובסולמות וחבלים.
import { createClient } from '@supabase/supabase-js';

let client;
export const auth = () => (client ||= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'acct-auth' },
}));

// Google מחזיר לדף קטן באתר החנות (הכתובת שמאושרת), והוא מעביר מיד לאפליקציה הנכונה
const BRIDGE = 'https://my-phone-iota.vercel.app/meida-auth.html';
export function signIn(app, next = '/') {
  const direct = !/\.vercel\.app$/.test(location.hostname);
  const redirectTo = direct ? `${location.origin}/auth?next=${encodeURIComponent(next)}` : `${BRIDGE}?next=${encodeURIComponent(next)}&app=${app}`;
  return auth().auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } });
}
export const getUser = async () => (await auth().auth.getSession()).data.session?.user || null;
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

// קוראים לזה אחרי שנוצר משהו חדש בטלפון (רשימה, ספר, קופה) — והוא נשמר בחשבון
export const touchAccount = () => { try { window.dispatchEvent(new Event('acct-sync')); } catch {} };

// שמירת פריט אחד בחשבון, אם מחוברים (עובד גם ממסכים שאין בהם שער כניסה, למשל רשימה שנפתחה מקישור)
export const saveItem = async (app, id, name) => { try { if (await getUser()) await addItem(app, id, name); } catch {} };
