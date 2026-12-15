'use client';
// מסכי טלפון בסגנון אייפון: שיחה נכנסת, ובשיחה (עם שעון רץ)
import { useEffect, useState } from 'react';
import { placeholder } from '@/lib/game/data';

const PH = 'M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 013 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z';
const Phone = ({ down }) => <svg viewBox="0 0 24 24" fill="#fff" style={down ? { transform: 'rotate(135deg)' } : null}><path d={PH} /></svg>;
const I = {
  alarm: <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="13" r="7" /><path d="M12 9v4l2.5 2M4 5l3-2M20 5l-3-2" /></svg>,
  msg: <svg viewBox="0 0 24 24" fill="#fff"><path d="M12 3C6.5 3 2 6.6 2 11c0 2.4 1.3 4.6 3.4 6L4.5 21l4.2-2.3c1 .3 2.1.4 3.3.4 5.5 0 10-3.6 10-8s-4.5-8-10-8z" /></svg>,
  mute: <svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a3 3 0 00-3 3v6a3 3 0 006 0V5a3 3 0 00-3-3zM5 11a7 7 0 0014 0h-2a5 5 0 01-10 0zm6 8h2v3h-2z" /></svg>,
  keys: <svg viewBox="0 0 24 24" fill="#fff">{[5, 12, 19].flatMap((x) => [5, 12, 19].map((y) => <circle key={x + '-' + y} cx={x} cy={y} r="2.2" />))}</svg>,
  spk: <svg viewBox="0 0 24 24" fill="#fff"><path d="M4 9h4l5-4v14l-5-4H4zM16 8a5 5 0 010 8M18.5 5.5a8.5 8.5 0 010 13" stroke="#fff" strokeWidth="1.8" fill="none" /><path d="M4 9h4l5-4v14l-5-4H4z" /></svg>,
  add: <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>,
  ft: <svg viewBox="0 0 24 24" fill="#fff"><rect x="2" y="6" width="14" height="12" rx="3" /><path d="M17 10l5-3v10l-5-3z" /></svg>,
  ppl: <svg viewBox="0 0 24 24" fill="#fff"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" /></svg>,
};

export function Pic({ src, k = 0, alt = '' }) {
  if (src) return <img src={src} alt={alt} />;
  return <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: placeholder(k) }} />;
}

// שיחה נכנסת. onAccept — רק בטלפון שעונה.
export default function Call({ name, photo, onAccept, phone, label = 'נייד' }) {
  return (
    <div className={'g-call' + (phone ? ' ph' : '')}>
      {photo && <div className="bg"><img src={photo} alt="" /></div>}
      <div className="ava"><Pic src={photo} k={4} /></div>
      <div className="nm">{name}</div>
      <div className="sub">{label}</div>
      <div className="sp" />
      <div className="opt" dir="ltr">
        <div className="o"><span className="oi">{I.alarm}</span>תזכורת</div>
        <div className="o"><span className="oi">{I.msg}</span>הודעה</div>
      </div>
      <div className="btns" dir="ltr">
        <div className="g-cb"><span className="c dec"><Phone down /></span>דחייה</div>
        <div className="g-cb">
          {onAccept ? <button className="c acc" onClick={onAccept} aria-label="קבלה"><Phone /></button> : <span className="c acc"><Phone /></span>}
          קבלה
        </div>
      </div>
    </div>
  );
}

// בשיחה: שעון רץ, כפתורי השיחה, ובמקום אנשי קשר — ההזמנה
export function InCall({ name, photo, since, children, phone, status }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const iv = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(iv); }, []);
  const s = Math.max(0, Math.floor((now - (since || now)) / 1000));
  const tm = status || `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return (
    <div className={'g-call incall' + (phone ? ' ph' : '')}>
      {photo && <div className="bg"><img src={photo} alt="" /></div>}
      <div className="nm" style={{ marginTop: phone ? 10 : '2vh' }}>{name}</div>
      <div className="sub" dir="ltr">{tm}</div>
      <div className="inv">{children}</div>
      <div className="grid" dir="ltr">
        {[['mute', 'השתק'], ['keys', 'מקלדת'], ['spk', 'רמקול'], ['add', 'הוספה'], ['ft', 'FaceTime'], ['ppl', 'אנשי קשר']].map(([k, t]) => (
          <div key={k} className="gb"><span className="c">{I[k]}</span>{t}</div>
        ))}
      </div>
      <div className="g-cb"><span className="c dec"><Phone down /></span></div>
    </div>
  );
}
