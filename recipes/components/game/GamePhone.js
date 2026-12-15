'use client';
// הטלפון כשלט: מנערים כדי להטיל, כרטיסים סודיים, דו-קרב ופרסים.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { COLORS } from '@/lib/game/data';
import Call, { InCall } from './Call';
import { unlockRing, ring } from '@/lib/game/ringtone';
import Voucher from './Voucher';

export default function GamePhone() {
  const [room, setRoom] = useState('');
  const [w, setW] = useState(0);
  const [st, setSt] = useState(null);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(false);
  const [gen, setGen] = useState(0);
  const [tick, setTick] = useState(0);
  const callAt = useRef(0), inv = useRef(null), ch = useRef(null), S = useRef(null), duelT0 = useRef({ id: 0, t: 0 }), lastShake = useRef(0), stopped = useRef({});

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    setRoom((p.get('r') || '').replace(/[^0-9a-z]/gi, ''));
    setW(p.get('w') === '1' ? 1 : 0);
    document.documentElement.style.background = '#1c1c1e';
  }, []);

  const send = (a, extra = {}) => ch.current?.send({ type: 'broadcast', event: 'act', payload: { a, w, ...extra } });

  useEffect(() => {
    if (!room || !ready) return;
    const chan = supabase.channel('rc-game-' + room, { config: { broadcast: { self: false }, presence: { key: 'p' + w } } });
    ch.current = chan;
    chan.on('broadcast', { event: 'state' }, ({ payload }) => {
      const prev = S.current;
      S.current = payload; setSt(payload);
      if (payload.phase === 'duel' && payload.duel && duelT0.current.id !== payload.duel.id) duelT0.current = { id: payload.duel.id, t: performance.now() };
      const buzz = (payload.phase === 'roll' && payload.turn === w && prev?.phase !== 'roll') || (payload.phase === 'secret' && payload.card?.for === w && prev?.phase !== 'secret') || (payload.phase === 'duel' && prev?.phase !== 'duel');
      if (buzz) try { navigator.vibrate?.(120); } catch {}
    });
    chan.subscribe((s) => {
      setOnline(s === 'SUBSCRIBED');
      if (s === 'SUBSCRIBED') { chan.track({ w }); chan.send({ type: 'broadcast', event: 'hello', payload: {} }); }
    });
    let hiddenAt = 0;
    const wake = () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > 10000) { supabase.realtime.disconnect(); setGen((g) => g + 1); }
      else chan.send({ type: 'broadcast', event: 'hello', payload: {} });
      hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', wake);
    return () => { document.removeEventListener('visibilitychange', wake); supabase.removeChannel(chan); ch.current = null; };
  }, [room, w, ready, gen]); // eslint-disable-line react-hooks/exhaustive-deps

  // ניעור = הטלה
  useEffect(() => {
    if (!ready) return;
    let last = null;
    const onMotion = (e) => {
      const a = e.accelerationIncludingGravity; if (!a) return;
      const cur = [a.x || 0, a.y || 0, a.z || 0];
      if (last) {
        const d = Math.abs(cur[0] - last[0]) + Math.abs(cur[1] - last[1]) + Math.abs(cur[2] - last[2]);
        const s = S.current;
        if (d > 28 && s?.phase === 'roll' && s.turn === w && Date.now() - lastShake.current > 2000) { lastShake.current = Date.now(); try { navigator.vibrate?.(60); } catch {} send('roll'); }
      }
      last = cur;
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [ready, w]); // eslint-disable-line react-hooks/exhaustive-deps

  // שעון הדו-קרב
  useEffect(() => {
    if (st?.phase !== 'duel') return;
    let raf; const loop = () => { setTick(performance.now()); raf = requestAnimationFrame(loop); }; loop();
    return () => cancelAnimationFrame(raf);
  }, [st?.phase]);

  // הטלפון של אודיה מצלצל בשיחות
  const ph0 = st?.phase;
  useEffect(() => {
    if (!ready) return;
    ring(w === 0 && (ph0 === 'call' || ph0 === 'ending'));
    if (ph0 === 'invite' && !callAt.current) callAt.current = Date.now();
    if (ph0 !== 'invite') callAt.current = 0;
  }, [ph0, ready, w]);
  useEffect(() => () => ring(false), []);
  const join = async () => {
    unlockRing();
    try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch {}
    setReady(true);
  };

  if (!room) return <div className="g-ph"><div className="mid"><p>צריך לסרוק את הקוד שעל הטלוויזיה</p></div></div>;
  const names = st?.names || ['אודיה ❤️', 'דניאל'];
  const me = names[w], col = COLORS[w];

  if (!ready) return (
    <div className="g-ph"><div className="mid">
      <div style={{ fontSize: 64 }}>🎲</div>
      <h2 style={{ margin: 0, fontSize: 28 }}>סולמות וחבלים</h2>
      <p className="note">נכנסים למשחק בתור <b style={{ color: col }}>{w ? 'דניאל' : 'אודיה ❤️'}</b></p>
      <button className="g-btn" style={{ background: col }} onClick={join}>יאללה, נכנסים</button>
      <p className="note" style={{ fontSize: 13 }}>אם הטלפון שואל על "תנועה" — לאשר, כדי שאפשר יהיה לנער ולהטיל</p>
    </div></div>
  );

  const ph = st?.phase;
  const answer = (a) => {
    ring(false);
    if (a === 'answer' && st.inviteAudio) { try { inv.current = new Audio(st.inviteAudio); inv.current.play().catch(() => {}); } catch {} }
    send(a);
  };
  if ((ph === 'call' || ph === 'ending') && w === 0) return <div className="g-ph call"><Call phone name={names[1]} photo={st.photos?.[1]} onAccept={() => answer(ph === 'call' ? 'answer' : 'final')} /></div>;
  if (ph === 'call' && w === 1) return <div className="g-ph call"><InCall phone name={names[0]} photo={st.photos?.[0]} status="מחייג…"><p style={{ opacity: .8 }}>מחכים שהיא תענה 🤫</p></InCall></div>;
  if (ph === 'invite') return (
    <div className="g-ph call"><InCall phone name={w ? names[0] : names[1]} photo={st.photos?.[w ? 0 : 1]} since={callAt.current || Date.now()}>
      <div className="g-invite" style={{ whiteSpace: 'pre-line' }}><b>הוזמנת למשחק! 🎲</b>{st.inviteText}</div>
      <button className="g-btn" style={{ background: '#34c759' }} onClick={() => { inv.current?.pause(); send('start'); }}>יאללה, משחקים!</button>
    </InCall></div>
  );
  let m;
  if (!st || !online) m = <p className="note">מתחברים לטלוויזיה…</p>;
  else if (ph === 'lobby') m = w === 0 ? <><div style={{ fontSize: 56 }}>🎁</div><p style={{ fontSize: 20 }}>משהו מחכה לך…</p><p className="note">תשאירי את הטלפון פתוח ולידך</p></> : <><div style={{ fontSize: 48 }}>✓</div><p>מחובר! כשאודיה תסרוק — הטלפון שלה יצלצל</p></>;
  else if (ph === 'roll' && st.turn === w) m = <>
    <button className="g-btn roll" style={{ background: col }} onClick={() => send('roll')}>
      <svg viewBox="0 0 30 30"><rect width="30" height="30" rx="6" fill="#fff" /><circle cx="8" cy="8" r="2.7" fill="#111" /><circle cx="15" cy="15" r="2.7" fill="#111" /><circle cx="22" cy="22" r="2.7" fill="#111" /></svg>
      מנערים להטלה!
    </button>
    <p className="note">אפשר גם ללחוץ</p>
  </>;
  else if (ph === 'secret' && st.card?.for === w) m = <>
    <div className="g-letter"><small>💌 כרטיס סודי · רק את/ה רואה את זה</small>{st.card.text}</div>
    <button className="g-btn" style={{ background: col }} onClick={() => send('secretok')}>{st.card.kind === 'fwd' ? `מתקדמים ${st.card.n}!` : st.card.kind === 'swap' ? 'להחליף מקומות!' : 'סגירה ❤️'}</button>
  </>;
  else if (ph === 'duel' && st.duel) {
    const done = st.duel.stop[w] != null || stopped.current[st.duel.id];
    const v = (tick - duelT0.current.t) / 1000;
    m = !done ? <>
      <h2 style={{ margin: 0 }}>⚡ דו-קרב!</h2>
      <div className="g-timer">{Math.max(0, v).toFixed(2)}</div>
      <p className="note">עוצרים בדיוק על 3.00</p>
      <button className="g-btn" style={{ background: col, minHeight: 90, fontSize: 28 }} onClick={() => { const t = (performance.now() - duelT0.current.t) / 1000; stopped.current[st.duel.id] = t; send('stop', { t }); setTick(performance.now()); }}>עצור!</button>
    </> : <><div className="g-timer">{(st.duel.stop[w] ?? stopped.current[st.duel.id]).toFixed(2)}</div><p className="note">מחכים לשני…</p></>;
  }
  else if (ph === 'final') m = <>
    {st.winner === w ? <>
      <b style={{ fontSize: 28 }}>ניצחת! 🏆</b><p className="note">בחר/י פרס:</p>
      <div className="g-prizes">{(st.prizes || []).map((t, i) => <button key={i} className={st.prize === i ? 'sel' : ''} onClick={() => send('prize', { i })}>{t}</button>)}</div>
    </> : <p style={{ fontSize: 20 }}>מסתכלים על הטלוויזיה ❤️</p>}
    <button className="g-btn gh" style={{ marginTop: 20 }} onClick={() => send('again')}>לשחק שוב</button>
  </>;
  else if (ph === 'intro') m = <><p style={{ fontSize: 20 }}>📺 תסתכלו על הטלוויזיה…</p>{w === 1 && <button className="g-btn gh" onClick={() => send('skip')}>דלג על הפתיחה</button>}</>;
  else if (ph === 'stop' && st.stop?.gift) m = w === 0
    ? (!st.giftOpen
      ? <><div className="g-env" style={{ fontSize: 120 }}>💌</div><h2 style={{ margin: 0 }}>פתק הפתעה בשבילך!</h2><button className="g-btn" style={{ background: col, minHeight: 64 }} onClick={() => send('giftopen')}>לפתוח את הפתק ❤️</button></>
      : <><Voucher g={st.gift || {}} names={names} /><p className="note">אפשר לצלם מסך ולשמור 📸</p><button className="g-btn" style={{ background: col }} onClick={() => send('cont')}>תודה! ממשיכים ▶</button></>)
    : (!st.giftOpen ? <p className="note" style={{ fontSize: 18 }}>💌 {names[0]} פותחת פתק הפתעה…</p> : <button className="g-btn" style={{ background: col }} onClick={() => send('cont')}>ממשיכים ▶</button>);
  else if (ph === 'stop') m = <><p style={{ fontSize: 20 }}>⭐ תחנה בדרך — תסתכלו על הטלוויזיה</p><button className="g-btn" style={{ background: col }} onClick={() => send('cont')}>ממשיכים לשחק ▶</button></>;
  else if (ph === 'roll') m = <p className="note" style={{ fontSize: 18 }}>התור של {names[st.turn]}</p>;
  else m = <p className="note" style={{ fontSize: 18 }}>מסתכלים על הטלוויזיה 👀</p>;

  return (
    <div className="g-ph">
      <div className="who">הטלפון של <b style={{ color: col }}>{me}</b> · משבצת {st?.pos?.[w] ?? 1}</div>
      <div className="mid">{m}</div>
    </div>
  );
}
