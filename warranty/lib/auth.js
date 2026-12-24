'use client';
// כניסה עם Google. Google מחזיר לדף קטן באתר החנות (הכתובת שמאושרת ב-Supabase), והוא מעביר מיד לכאן.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { rpc } from './lock';
import { addVaultIfMissing, dropOthers, getVaults, markOwned } from './local';

const BRIDGE = 'https://my-phone-iota.vercel.app/kabalot-auth.html';

export function signInWithGoogle(next) {
  const path = next || location.pathname + location.search;
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${BRIDGE}?next=${encodeURIComponent(path)}&o=${location.hostname.split('.')[0]}`, queryParams: { prompt: 'select_account' } },
  });
}

// signOut מקומי: מתנתק רק בטלפון הזה (לא מנתק את החשבון בחנות או במכשירים אחרים)
export async function signOut() {
  await supabase.auth.signOut({ scope: 'local' });
  try { localStorage.removeItem('wr-auth'); } catch {}
  dropOthers(null);
}

// בלי אינטרנט אי אפשר לרענן את הכניסה, אבל מי שכבר נכנס בטלפון הזה נשאר בפנים
const stored = () => { try { return JSON.parse(localStorage.getItem('wr-auth') || 'null')?.user || null; } catch { return null; } };

// אחרי כניסה: הארכיונים שבטלפון (שעוד אין להם חשבון) נשמרים בחשבון, והארכיונים מהחשבון נכנסים לטלפון.
// ארכיון נעול בקוד שעוד לא נפתח כאן נשאר בטלפון, ונשמר בחשבון אחרי שמקלידים את הקוד.
export async function syncAccount(u) {
  dropOthers(u.id);
  let { data, error } = await supabase.rpc('wr_my_vaults');
  if (error) return null;
  let claimed = false;
  for (const v of getVaults()) {
    if (data.some((x) => x.id === v.id)) continue;
    const r = await rpc('wr_claim', v.id);
    if (r.data?.ok) claimed = true;
  }
  if (claimed) { const again = await supabase.rpc('wr_my_vaults'); if (!again.error) data = again.data; }
  markOwned(data.map((x) => x.id), u.id);
  data.forEach((x) => addVaultIfMissing(x.id, x.name));
  return data;
}

export function userName(u) {
  const m = u?.user_metadata || {};
  return m.full_name || m.name || (u?.email || '').split('@')[0] || '';
}

// המשתמש המחובר: undefined = עוד בודק, null = לא מחובר
export function useUser() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    if (!navigator.onLine) setUser(stored());
    const t = setTimeout(() => setUser((x) => (x === undefined ? stored() : x)), 3000);
    const same = (n) => setUser((x) => (x?.id === n?.id ? x ?? null : n)); // אותו משתמש — לא טוענים הכול מחדש
    supabase.auth.getSession().then(({ data }) => same(data.session?.user || stored())).catch(() => same(stored()));
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => { if (s || e === 'SIGNED_OUT') same(s?.user || null); });
    return () => { clearTimeout(t); sub.subscription.unsubscribe(); };
  }, []);
  return user;
}

export function GoogleButton({ onClick, label = 'כניסה עם Google', busy }) {
  return (
    <button className="btn block gbtn" onClick={onClick} disabled={busy}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"/></svg>
      {busy ? 'מעביר לגוגל…' : label}
    </button>
  );
}
