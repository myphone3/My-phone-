'use client';
// הטלוויזיה: בלי משחק — קוד לחיבור. עם משחק — הלוח. "חזור" בשלט מחזיר למסך הקוד.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import GameTv from '@/components/GameTv';
import { read, write } from '@/lib/local';
import { listen, newCode } from '@/lib/pair';

const ok = (x) => /^[0-9a-f-]{36}$/i.test(x || '');

export default function Page() {
  const [id, setId] = useState(undefined);
  const [code, setCode] = useState('');
  const [qr, setQr] = useState('');
  useEffect(() => {
    const g = new URLSearchParams(location.search).get('g');
    if (ok(g)) { setId(g); return; } // תצוגה מהטלפון, לא נשמר בטלוויזיה
    const s = read('sg_tv', null);
    setId(ok(s) ? s : null);
  }, []);
  useEffect(() => {
    if (id !== null) return;
    window.__tvBack = () => false;
    let stop = () => {};
    const start = () => { stop(); const c = newCode(); setCode(c); QRCode.toDataURL(`${location.origin}/?tv=${c}`, { margin: 0, width: 480 }).then(setQr).catch(() => {}); stop = listen(c, (x) => { write('sg_tv', x); setId(x); }); };
    start();
    const iv = setInterval(start, 10 * 60 * 1000);
    return () => { clearInterval(iv); stop(); };
  }, [id]);
  if (id === undefined) return null;
  if (id) return <GameTv key={id} kid={id} onExit={() => { write('sg_tv', null); if (location.search) location.replace('/tv'); else setId(null); }} />;
  return (
    <div className="pair">
      <div>
        <img className="logo" src="/icon-512.png" alt="" />
        <h1>סולמות וחבלים</h1>
        <p>סורקים את הקוד בטלפון ובוחרים משחק.<br />או: באפליקציה, "לפתוח בטלוויזיה", והמספר הזה:</p>
        <div className="code">{code.slice(0, 3)} {code.slice(3)}</div>
      </div>
      <div className="qr">{qr && <img src={qr} alt="קוד לסריקה" />}</div>
    </div>
  );
}
