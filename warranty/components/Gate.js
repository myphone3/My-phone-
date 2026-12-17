'use client';
import { useEffect, useState } from 'react';
import { useUser, signInWithGoogle, syncAccount, GoogleButton } from '@/lib/auth';
import { getVaults } from '@/lib/local';

// שער כניסה: בלי חשבון Google לא נכנסים. הקבלות שהיו בטלפון לפני הכניסה לא נמחקות — הן מצטרפות לחשבון.
export default function Gate({ children }) {
  const user = useUser();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user) return;
    let on = true;
    Promise.race([syncAccount(user).catch(() => null), new Promise((r) => setTimeout(r, 6000))]).then(() => { if (on) setReady(true); });
    return () => { on = false; };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (user === null) return (
    <div className="lock">
      <img src="/icon-192.png?v=2" alt="" width="84" height="84" style={{ borderRadius: 22 }} />
      <h1 className="title" style={{ fontSize: 26, margin: '14px 0 6px' }}>קבלות ואחריות</h1>
      <div className="muted" style={{ maxWidth: 320, marginBottom: 20 }}>
        {getVaults().length ? 'הקבלות שלך שמורות. נכנסים עם Google, והן מצטרפות לחשבון שלך.' : 'נכנסים עם חשבון Google. הקבלות נשמרות בחשבון, ומחכות לך בכל טלפון.'}
      </div>
      <div style={{ width: '100%', maxWidth: 320 }}><GoogleButton onClick={() => { setBusy(true); signInWithGoogle().catch(() => setBusy(false)); }} busy={busy} /></div>
    </div>
  );
  if (!user || !ready) return <div className="reading" style={{ paddingTop: 120 }}><div className="spin" /></div>;
  return children;
}
