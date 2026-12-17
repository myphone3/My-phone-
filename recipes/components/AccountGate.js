'use client';
// שער כניסה: משתמש חדש נכנס עם Google ורואה רק את הדברים שלו.
// טלפון שכבר עובד עם האפליקציה לא ננעל: הוא ממשיך כרגיל ומקבל הצעה לשמור הכול בחשבון.
import { useCallback, useEffect, useRef, useState } from 'react';
import { signIn, signOut, getUser, userName, myItems, addItem, auth } from '@/lib/account';

const S = {
  page: { minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', boxSizing: 'border-box' },
  g: { width: '100%', height: 54, borderRadius: 14, border: '1px solid #c9ccd1', background: '#fff', color: '#1f1f1f', fontWeight: 700, fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, cursor: 'pointer', fontFamily: 'inherit' },
  bar: { position: 'fixed', insetInline: 10, bottom: 'calc(84px + env(safe-area-inset-bottom))', zIndex: 60, maxWidth: 560, margin: 'auto', background: '#1f2430', color: '#fff', borderRadius: 14, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, boxShadow: '0 8px 24px #0005' },
  b: { minHeight: 44, padding: '0 12px', borderRadius: 10, border: 0, background: '#fff', color: '#1f2430', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15 },
};

export function GoogleButton({ app, next, label = 'כניסה עם Google' }) {
  const [busy, setBusy] = useState(false);
  return (
    <button style={S.g} disabled={busy} onClick={async () => { setBusy(true); const { error } = await signIn(app, next || (location.pathname + location.search)).catch((e) => ({ error: e })); if (error) setBusy(false); }}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"/></svg>
      {busy ? 'מעביר לגוגל…' : label}
    </button>
  );
}

// getLocal() → [{id, name}] שבטלפון · addLocal(items) מוסיף לטלפון מה שבחשבון ועוד לא כאן
export default function AccountGate({ app, title, text, icon, getLocal, addLocal, bypass, children }) {
  const [state, setState] = useState('wait'); // wait | login | in | guest
  const [hide, setHide] = useState(true);
  const fn = useRef({}); fn.current = { getLocal, addLocal };

  const sync = useCallback(async () => {
    const u = await getUser();
    if (!u) return null;
    const remote = (await myItems(app)) || [];
    const local = fn.current.getLocal();
    for (const x of local) { const r = remote.find((y) => y.id === x.id); if (!r || (x.name && r.name !== x.name)) await addItem(app, x.id, x.name).catch(() => {}); }
    const missing = remote.filter((r) => !local.some((x) => x.id === r.id));
    if (missing.length) fn.current.addLocal(missing);
    return u;
  }, [app]);

  useEffect(() => {
    let on = true;
    (async () => {
      const hasLocal = fn.current.getLocal().length > 0;
      const u = await getUser().catch(() => null);
      if (!on) return;
      if (!u) {
        setState(bypass?.() || hasLocal ? 'guest' : 'login');
        try { setHide(!hasLocal || Date.now() - Number(localStorage.getItem('acct-later') || 0) < 7 * 864e5); } catch {}
        return;
      }
      if (hasLocal) { setState('in'); sync().catch(() => {}); return; }
      try { await sync(); } catch {}
      if (on) setState('in');
    })();
    const again = () => sync().catch(() => {});
    window.addEventListener('acct-sync', again);
    return () => { on = false; window.removeEventListener('acct-sync', again); };
  }, [sync]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state === 'wait') return null;
  if (state === 'login') return (
    <div style={S.page}><div style={{ width: '100%', maxWidth: 360 }}>
      <img src={icon} alt="" width="96" height="96" style={{ borderRadius: 24, display: 'block', margin: '0 auto 18px' }} />
      <h1 style={{ margin: '0 0 8px', fontSize: 28, lineHeight: 1.15 }}>{title}</h1>
      <p style={{ margin: '0 0 22px', fontSize: 16, lineHeight: 1.5, opacity: .8 }}>{text}</p>
      <GoogleButton app={app} />
    </div></div>
  );
  return (
    <>
      {children}
      {state === 'guest' && !hide && (
        <div style={S.bar}>
          <span style={{ flex: 1 }}>לשמור הכול בחשבון שלך?</span>
          <button style={S.b} onClick={() => signIn(app, location.pathname + location.search)}>כניסה עם Google</button>
          <button style={{ ...S.b, background: 'none', color: '#fff' }} aria-label="אחר כך" onClick={() => { setHide(true); try { localStorage.setItem('acct-later', String(Date.now())); } catch {} }}>✕</button>
        </div>
      )}
    </>
  );
}

// שורת חשבון למסך ההגדרות
export function AccountRow({ app, onOut }) {
  const [u, setU] = useState(undefined);
  useEffect(() => { getUser().then(setU).catch(() => setU(null)); }, []);
  if (u === undefined) return null;
  if (!u) return <div style={{ margin: '12px 0' }}><GoogleButton app={app} label="לשמור הכול בחשבון Google" /></div>;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '12px 0', padding: 12, borderRadius: 14, border: '1px solid #8884' }}>
      <div style={{ flex: 1, minWidth: 0 }}><b>{userName(u)}</b><div dir="ltr" style={{ fontSize: 13, opacity: .7, textAlign: 'right', overflowWrap: 'anywhere' }}>{u.email}</div></div>
      <button style={{ ...S.b, border: '1px solid #8886' }} onClick={async () => {
        if (!confirm('לצאת מהחשבון בטלפון הזה? שום דבר לא נמחק, וכניסה מחדש מחזירה הכול.')) return;
        try { window.dispatchEvent(new Event('acct-sync')); await new Promise((r) => setTimeout(r, 900)); } catch {}
        await signOut(); onOut?.(); location.href = '/';
      }}>יציאה</button>
    </div>
  );
}

// לכאן חוזרים אחרי Google (app/auth/page.js)
export function AuthReturn() {
  const [err, setErr] = useState('');
  useEffect(() => {
    const n = new URLSearchParams(location.search).get('next') || '/';
    const next = /^\/(?!\/)/.test(n) ? n : '/';
    const bad = new URLSearchParams(location.hash.slice(1)).get('error_description');
    if (bad) { setErr('הכניסה לא הושלמה'); return; }
    let done = false;
    const go = () => { if (!done) { done = true; location.replace(next); } };
    auth().auth.getSession().then(({ data }) => { if (data.session) go(); });
    const { data: sub } = auth().auth.onAuthStateChange((_e, s) => { if (s) go(); });
    const t = setTimeout(() => { if (!done) setErr('הכניסה לא הושלמה'); }, 10000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);
  return <div style={S.page}>{err ? <div><p>{err}</p><a href="/">חזרה</a></div> : <p>מתחבר…</p>}</div>;
}
