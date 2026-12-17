'use client';
// המשחקים שלי: כל משתמש רואה רק את שלו, ויוצר כמה שרוצה.
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AccountGate, { AccountRow } from '@/components/AccountGate';
import { getGames, addGames, rememberGame, forgetGame, write } from '@/lib/local';
import { createGame } from '@/lib/data';
import { sendToTv } from '@/lib/pair';

const TV_UA = /SmartTV|SMART-TV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|AFT[A-Z]|GoogleTV|Android TV|AndroidTV|VIDAA|; TV[;)]/i;

export default function Page() {
  const [ok, setOk] = useState(false);
  useEffect(() => { if (TV_UA.test(navigator.userAgent)) location.replace('/tv'); else setOk(true); }, []);
  if (!ok) return null;
  return (
    <AccountGate app="game" title="סולמות וחבלים" icon="/icon-512.png" getLocal={getGames} addLocal={addGames}
      text="משחק לוח על הטלוויזיה, עם התמונות והזיכרונות שלכם. נכנסים עם Google ויוצרים משחק משלכם. רק אתם רואים אותו.">
      <Home />
    </AccountGate>
  );
}

function Home() {
  const router = useRouter();
  const [games, setGames] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState('');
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
    try { const t = name.trim() || 'סולמות וחבלים'; const id = await createGame(t); rememberGame(id, t); router.push('/e/' + id); }
    catch { say('לא הצלחנו ליצור. בדקו את החיבור לאינטרנט'); setBusy(false); }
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
          <button className="btn" style={{ flex: 'none' }} aria-label={`הסרת ${g.name}`} onClick={() => { if (confirm(`להסיר את "${g.name}" מהרשימה שלך?`)) { forgetGame(g.id); load(); } }}>✕</button>
        </div></div>
      ))}
      <form onSubmit={create}>
        <input id="newName" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={games.length ? 'שם למשחק נוסף' : 'איך לקרוא למשחק?'} aria-label="שם המשחק" />
        <button className="btn primary" disabled={busy} style={{ whiteSpace: 'nowrap' }}>{busy ? 'יוצר…' : 'משחק חדש'}</button>
      </form>
      <AccountRow app="game" onOut={() => write('sg_games', [])} />
      {msg && <div className="toast" role="status">{msg}</div>}
    </main>
  );
}
