'use client';
// שער כניסה: בלי חשבון Google לא נכנסים. מה שהיה בטלפון לפני הכניסה לא נמחק — הוא מצטרף לחשבון.
import { useCallback, useEffect, useRef, useState } from 'react';
import { signIn, getUser, userName, myItems, attach, owners, disown, leave, auth } from '@/lib/account';

const S = {
  page: { minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', boxSizing: 'border-box' },
  g: { width: '100%', height: 54, borderRadius: 14, border: '1px solid #c9ccd1', background: '#fff', color: '#1f1f1f', fontWeight: 700, fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, cursor: 'pointer', fontFamily: 'inherit' },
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

// getLocal() → [{id, name}] שבטלפון · addLocal(items) מוסיף לטלפון מה שבחשבון · dropLocal(ids) מוריד מהטלפון בלבד
// single: באפליקציה פתוח דבר אחד בכל פעם (ספר מתכונים, קופה) · pick(id) עובר אליו
export default function AccountGate({ app, title, text, icon, getLocal, addLocal, dropLocal, single, pick, children }) {
  const [state, setState] = useState('wait'); // wait | login | net | in
  const [saved, setSaved] = useState(false);
  const fn = useRef({}); fn.current = { getLocal, addLocal, dropLocal, pick };

  const open = useCallback(async () => {
    const u = await getUser();
    if (!u) { setSaved(fn.current.getLocal().length > 0); setState('login'); return; }
    // מה ששמור בחשבון של מישהו אחר שהיה בטלפון הזה: יורד מהטלפון, ונשאר אצלו בחשבון
    const own = owners();
    const others = fn.current.getLocal().filter((x) => own[x.id] && own[x.id] !== u.id).map((x) => x.id);
    if (others.length) { fn.current.dropLocal(others); disown(others); }
    const local = fn.current.getLocal();
    const fresh = local.some((x) => !own[x.id]);
    if (local.length && !fresh) setState('in'); // הכול כבר בחשבון: פותחים מיד, ומתעדכנים ברקע
    let remote = null;
    const work = (async () => { await attach(app, u.id, local); remote = (await myItems(app)) || []; })().catch(() => {});
    await (local.length ? Promise.race([work, new Promise((r) => setTimeout(r, 6000))]) : work);
    if (remote) {
      // טלפון עם ספר ריק שנכנס לחשבון שיש בו כבר ספר מלא — פותחים את המלא
      const best = remote[0], mine = single && fresh && remote.find((r) => r.id === local[0].id);
      if (mine && !mine.n && best.n > 0) fn.current.pick(best.id);
      const now = fn.current.getLocal(), missing = remote.filter((r) => !now.some((x) => x.id === r.id));
      if (missing.length) fn.current.addLocal(missing);
    }
    setState(remote || local.length ? 'in' : 'net');
  }, [app, single]);

  useEffect(() => {
    open();
    const again = () => getUser().then((u) => u && attach(app, u.id, fn.current.getLocal())).catch(() => {});
    window.addEventListener('acct-sync', again);
    return () => window.removeEventListener('acct-sync', again);
  }, [open, app]);

  if (state === 'in') return children;
  if (state === 'wait') return <div style={S.page} role="status"><p style={{ opacity: .6 }}>רגע…</p></div>;
  return (
    <div style={S.page}><div style={{ width: '100%', maxWidth: 360 }}>
      <img src={icon} alt="" width="96" height="96" style={{ borderRadius: 24, display: 'block', margin: '0 auto 18px' }} />
      <h1 style={{ margin: '0 0 8px', fontSize: 28, lineHeight: 1.15 }}>{title}</h1>
      {state === 'net' ? <>
        <p style={{ margin: '0 0 22px', fontSize: 16, lineHeight: 1.5 }}>אין חיבור לאינטרנט. הכול שמור בחשבון שלך.</p>
        <button style={S.g} onClick={() => { setState('wait'); open(); }}>לנסות שוב</button>
      </> : <>
        <p style={{ margin: '0 0 22px', fontSize: 16, lineHeight: 1.5 }}>{saved ? 'מה שיש בטלפון הזה שמור. נכנסים עם Google, והכול מצטרף לחשבון שלך.' : text}</p>
        <GoogleButton app={app} />
      </>}
    </div></div>
  );
}

// שורת חשבון למסך ההגדרות. current+pick: מעבר בין כמה ספרים/קופות שבאותו חשבון
export function AccountRow({ app, getLocal, dropLocal, current, pick, noun }) {
  const [u, setU] = useState(null);
  const [all, setAll] = useState([]);
  useEffect(() => { getUser().then(setU); if (pick) myItems(app).then((l) => setAll(l || [])).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!u) return null;
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '12px 0', padding: 12, borderRadius: 14, border: '1px solid #8884' }}>
        <div style={{ flex: 1, minWidth: 0 }}><b>{userName(u)}</b><div dir="ltr" style={{ fontSize: 13, opacity: .7, textAlign: 'right', overflowWrap: 'anywhere' }}>{u.email}</div></div>
        <button style={{ ...S.b, border: '1px solid #8886' }} onClick={async () => {
          if (!confirm('לצאת מהחשבון בטלפון הזה? שום דבר לא נמחק, וכניסה מחדש מחזירה הכול.')) return;
          const items = getLocal();
          if (!(await leave(app, items).catch(() => false))) { alert('אין חיבור, ולא הכול נשמר בחשבון. נסו שוב כשיש אינטרנט.'); return; }
          dropLocal(items.map((x) => x.id)); location.href = '/';
        }}>יציאה</button>
      </div>
      {pick && all.length > 1 && all.map((x) => (
        <button key={x.id} disabled={x.id === current} style={{ ...S.b, width: '100%', border: '1px solid #8886', margin: '0 0 8px', textAlign: 'right', opacity: x.id === current ? .6 : 1 }}
          onClick={() => { pick(x.id); location.href = '/'; }}>{x.name || noun} · {x.n}{x.id === current ? ' · פתוח עכשיו' : ''}</button>
      ))}
    </>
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
