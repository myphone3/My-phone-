'use client';
// המשחקים שלי: כל משתמש רואה רק את שלו, ויוצר כמה שרוצה.
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GameGate, GameAccount } from '@/components/Gate';
import { getGames, rememberGame, forgetGame } from '@/lib/local';
import { createGame, fresh, loadGame, saveGame, uploadFile } from '@/lib/data';
import { uploadPhotos } from '@/lib/media';
import { sendToTv } from '@/lib/pair';

const TV_UA = /SmartTV|SMART-TV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|AFT[A-Z]|GoogleTV|Android TV|AndroidTV|VIDAA|; TV[;)]/i;

export default function Page() {
  const [ok, setOk] = useState(false);
  useEffect(() => { if (TV_UA.test(navigator.userAgent)) location.replace('/tv'); else setOk(true); }, []);
  if (!ok) return null;
  return (
    <GameGate><Home /></GameGate>
  );
}

function Home() {
  const router = useRouter();
  const [games, setGames] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState('');
  const [files, setFiles] = useState([]);
  const load = useCallback(() => setGames(getGames()), []);
  useEffect(() => {
    load();
    const c = new URLSearchParams(location.search).get('tv');
    if (/^\d{6}$/.test(c || '')) { setCode(c); history.replaceState(null, '', '/'); }
  }, [load]);
  const say = (m) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? '' : x)), 4000); };
  async function create(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const t = name.trim() || 'סולמות וחבלים';
      const id = await createGame(t);
      rememberGame(id, t);
      if (files.length) {
        // כל תמונה הופכת לתחנה על הלוח, עם כותרת ומשבצת משלה
        const urls = await uploadPhotos(id, files, uploadFile, (n, all) => setMsg(`מעלה תמונות ${n} מתוך ${all}…`));
        await saveGame(id, fresh(t, urls));
      }
      router.push('/e/' + id);
    } catch { say('לא הצלחנו ליצור. בדקו את החיבור לאינטרנט'); setBusy(false); }
  }
  async function copy(g) {
    say('מעתיקים…');
    try {
      const d = await loadGame(g.id), t = (d.title || g.name) + ' (עותק)';
      const id = await createGame(t, { ...d, title: t });
      rememberGame(id, t); load(); say('נוצר עותק. אפשר לערוך אותו בלי לשנות את המקורי');
    } catch { say('לא הצלחנו להעתיק. בדקו את החיבור לאינטרנט'); }
  }
  async function tv(id) {
    const c = code || (prompt('פותחים בטלוויזיה את סולמות וחבלים, ומקלידים את המספר שעל המסך') || '').replace(/\D/g, '');
    if (!c) return;
    say('מחברים…');
    const done = await sendToTv(c, id);
    setCode('');
    say(done ? 'המשחק על הטלוויזיה' : 'הקוד לא נמצא. בדקו שהוא עדיין על המסך');
  }
  return (
    <main className="home">
      <header><img src="/icon-512.png" alt="" /><h1>סולמות וחבלים</h1><p>{code ? 'איזה משחק לפתוח בטלוויזיה?' : 'המשחקים שלי'}</p></header>
      {games.map((g) => (
        <div key={g.id} className="g"><b>{g.name}</b><div>
          <button className="btn primary" onClick={() => tv(g.id)}>לפתוח בטלוויזיה</button>
          <a className="btn" href={'/e/' + g.id}>עריכה</a>
          <button className="btn" onClick={() => copy(g)}>העתקה</button>
          <button className="btn" style={{ flex: 'none' }} aria-label={`הסרת ${g.name}`} onClick={() => { if (confirm(`למחוק את "${g.name}" מהמשחקים שלך?`)) { forgetGame(g.id); load(); } }}>✕</button>
        </div></div>
      ))}
      <form onSubmit={create} className="new">
        <b>משחק חדש</b>
        <input id="newName" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={games.length ? 'שם למשחק נוסף' : 'איך לקרוא למשחק?'} aria-label="שם המשחק" />
        <label className="btn block pick">
          {files.length ? `📷 נבחרו ${files.length} תמונות (לשנות)` : '📷 לבחור תמונות (כמה שרוצים)'}
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files || [])])} />
        </label>
        <p className="hint">כל תמונה הופכת לתחנה על הלוח. הכותרות, המשבצות, הכרטיסים והפרסים נבחרים לבד, ואפשר לשנות הכול אחר כך.</p>
        <button className="btn primary block" disabled={busy}>{busy ? 'יוצר…' : 'יצירת המשחק'}</button>
      </form>
      <GameAccount />
      {msg && <div className="toast" role="status">{msg}</div>}
    </main>
  );
}
