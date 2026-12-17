'use client';
// מסך הטלוויזיה של המשחק. הטלוויזיה מחזיקה את מצב המשחק ושולחת אותו לטלפונים.
import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from '@/lib/supabase';
import { read, write } from '@/lib/local';
import { useKeepAwake } from '@/lib/awake';
import { N, LADDERS, SNAKES, SECRET_SQ, DUEL_SQ, stopList, stopKey, COLORS, merge, loadGame, roomOf, xy, boardSvg } from '@/lib/data';
import * as sfx from '@/lib/sfx';
import Call, { Pic, InCall } from './Call';
import Voucher from './Voucher';
import Intro from './Intro';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const START = { phase: 'lobby', turn: 0, pos: [1, 1], card: null, duel: null, winner: null, prize: -1, cards: 0, seen: [], stop: null, giftOpen: false, endFor: null };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const rnd = () => 1 + Math.floor(Math.random() * 6);

function Die({ v }) {
  return (
    <svg viewBox="0 0 30 30"><rect width="30" height="30" rx="6" fill="#fff" />
      {PIPS[v].map((i) => <circle key={i} cx={7 + (i % 3) * 8} cy={7 + Math.floor(i / 3) * 8} r="2.7" fill="#111" />)}
    </svg>
  );
}

// kid = המשחק שמוצג. onExit = יציאה לבחירת משחק אחר
export default function GameTv({ kid: KID, onExit }) {
  const CK = 'sg_c_' + KID, SK = 'sg_s_' + KID;
  const [c, setC] = useState(() => merge());
  const [st, setSt] = useState(START);
  const [joined, setJoined] = useState([false, false]);
  const [ov, setOv] = useState(null);
  const [die, setDie] = useState(1);
  const [rolling, setRolling] = useState(false);
  const [slide, setSlide] = useState(false);
  const [status, setStatus] = useState('');
  const [qr, setQr] = useState(['', '']);
  const [hint, setHint] = useState(false);
  const S = useRef(START), C = useRef(c), ch = useRef(null), busy = useRef(false), audio = useRef(null), act = useRef(() => {});
  C.current = c;
  useKeepAwake(true);
  const stops = useMemo(() => stopList(c), [c]);
  const stopsRef = useRef(stops); stopsRef.current = stops;
  const board = useMemo(() => boardSvg(stops), [stops]);
  const name = (p) => C.current.names[p];

  useEffect(() => {
    document.documentElement.classList.add('tv');
    window.__tvBack = () => { onExit(); return true; };
    const key = (e) => { if (e.key === 'Escape' || e.key === 'GoBack') onExit(); };
    window.addEventListener('keydown', key);
    const cached = read(CK, null);
    if (cached) setC(merge(cached));
    const refresh = () => loadGame(KID).then((d) => { setC(merge(d)); write(CK, d); }).catch(() => {});
    refresh();
    let saved = read(SK, null);
    if (saved) {
      if (['moving', 'duel', 'secret', 'intro'].includes(saved.phase)) saved = { ...saved, phase: 'roll', card: null, duel: null };
      if (saved.phase === 'won') saved = { ...saved, phase: 'ending' };
      S.current = { ...START, ...saved };
      setSt(S.current);
    }
    const base = location.origin + '/p?r=' + roomOf(KID) + '&w=';
    Promise.all([0, 1].map((w) => QRCode.toDataURL(base + w, { margin: 1, width: 420 }))).then(setQr).catch(() => {});
    return () => window.removeEventListener('keydown', key);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const send = () => ch.current?.send({ type: 'broadcast', event: 'state', payload: { ...S.current, title: C.current.title, names: C.current.names, prizes: C.current.prizes, photos: C.current.photos, gift: C.current.gift, inviteText: C.current.inviteText, inviteAudio: C.current.inviteAudio } });
  const commit = (patch, quiet) => {
    S.current = { ...S.current, ...patch };
    setSt(S.current);
    write(SK, S.current);
    if (!quiet) send();
  };

  // ערוץ חי עם הטלפונים
  useEffect(() => {
    const chan = supabase.channel('sg-game-' + roomOf(KID), { config: { broadcast: { self: false }, presence: { key: 'tv' } } });
    ch.current = chan;
    chan.on('broadcast', { event: 'act' }, ({ payload }) => act.current(payload || {}));
    chan.on('broadcast', { event: 'hello' }, () => send());
    chan.on('broadcast', { event: 'reset' }, () => act.current({ a: 'reset' }));
    chan.on('broadcast', { event: 'content' }, () => loadGame(KID).then((d) => { setC(merge(d)); write(CK, d); }).catch(() => {}));
    chan.on('presence', { event: 'sync' }, () => {
      const ps = chan.presenceState();
      const j = [!!ps.p0?.length, !!ps.p1?.length];
      setJoined(j);
      if (j[0] && j[1] && S.current.phase === 'lobby') setTimeout(() => S.current.phase === 'lobby' && commit({ phase: 'call' }), 1200);
    });
    chan.subscribe((s) => { if (s === 'SUBSCRIBED') { chan.track({ role: 'tv' }); send(); } });
    const iv = setInterval(send, 4000);
    return () => { clearInterval(iv); supabase.removeChannel(chan); ch.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    sfx.ringStop(); // הצלצול עכשיו בטלפון של המוזמן
    return () => sfx.ringStop();
  }, [st.phase]);

  async function move(p, to) {
    while (S.current.pos[p] !== to) {
      const pos = [...S.current.pos];
      pos[p] += to > pos[p] ? 1 : -1;
      commit({ pos }, true);
      sfx.step();
      await wait(230);
    }
    send();
  }
  async function slideTo(p, to) {
    setSlide(true);
    const pos = [...S.current.pos]; pos[p] = to;
    commit({ pos });
    await wait(1150);
    setSlide(false);
  }
  // התחנה הבאה שעוד לא הוצגה ושמישהו כבר הגיע אליה
  const pending = (all) => {
    const far = Math.max(...S.current.pos);
    return stopsRef.current.find((s) => !S.current.seen.includes(stopKey(s)) && (all || s.sq <= far));
  };
  function showStop(s) {
    sfx.card();
    commit({ phase: 'stop', stop: { key: stopKey(s), gift: !!s.gift, i: s.i ?? null }, seen: [...S.current.seen, stopKey(s)], giftOpen: false });
    setStatus(s.gift ? '💌 פתק הפתעה!' : '⭐ תחנה בדרך');
  }
  function turnOver() {
    const t = 1 - S.current.turn;
    commit({ phase: 'roll', turn: t, card: null, duel: null, stop: null });
    setStatus(`התור של ${name(t)}`);
  }
  function next() {
    const s = pending();
    if (s) return showStop(s);
    turnOver();
  }
  async function end(p) {
    sfx.win();
    commit({ phase: 'won', winner: p, endFor: null, stop: null });
    setStatus(`${name(p)} הגיע/ה ל-100!`);
    setOv({ kind: 'text', title: `🏆 ${name(p)} ניצח/ה!`, text: 'רגע… יש שיחה נכנסת' });
    await wait(4000);
    setOv(null);
    commit({ phase: 'ending' });
  }
  async function land(p) {
    const i = S.current.pos[p];
    if (i >= N) {
      const s = pending(true);
      if (s) { commit({ endFor: p }); return showStop(s); }
      return end(p);
    }
    const li = LADDERS.findIndex(([a]) => a === i), si = SNAKES.findIndex(([a]) => a === i);
    if (li >= 0 || si >= 0) {
      const up = li >= 0, to = up ? LADDERS[li][1] : SNAKES[si][1];
      up ? sfx.up() : sfx.down();
      setStatus(up ? `🪜 סולם! ${name(p)} עולה ל-${to}` : `🐍 אוי, נחש! ${name(p)} יורד/ת ל-${to}`);
      await wait(700);
      await slideTo(p, to);
      await wait(500);
      return next();
    }
    if (SECRET_SQ.includes(i)) {
      const list = C.current.secrets, idx = S.current.cards % list.length;
      sfx.card();
      commit({ phase: 'secret', card: { ...list[idx], for: p }, cards: S.current.cards + 1 });
      setStatus(`💌 כרטיס סודי נשלח לטלפון של ${name(p)}…`);
      return;
    }
    if (DUEL_SQ.includes(i)) {
      commit({ phase: 'duel', duel: { id: Date.now(), stop: [null, null] } });
      setStatus('⚡ דו-קרב!');
      return;
    }
    next();
  }

  act.current = async ({ a, w, t, i }) => {
    const s = S.current;
    if (a === 'reset') { audio.current?.pause(); setOv(null); setHint(false); busy.current = false; commit({ ...START, phase: joined[0] && joined[1] ? 'call' : 'lobby' }); setStatus(''); return; }
    if (a === 'answer' && s.phase === 'call' && w === 0) commit({ ...START, phase: 'invite' });
    if (a === 'start' && s.phase === 'invite') commit({ phase: 'intro' });
    if (a === 'skip' && s.phase === 'intro') introDone();
    if (a === 'roll' && s.phase === 'roll' && w === s.turn && !busy.current) {
      busy.current = true;
      commit({ phase: 'moving' });
      setRolling(true);
      for (let j = 0; j < 9; j++) { setDie(rnd()); if (j % 3 === 0) sfx.dice(); await wait(90); }
      setRolling(false);
      const v = rnd();
      setDie(v);
      setStatus(`${name(w)} הטיל/ה ${v}`);
      await wait(600);
      const to = s.pos[w] + v;
      if (to > N) { setStatus(`${name(w)} צריך/ה בדיוק ${N - s.pos[w]} כדי לסיים`); await wait(1500); next(); }
      else { await move(w, to); await land(w); }
      busy.current = false;
    }
    if (a === 'secretok' && s.phase === 'secret' && w === s.turn) {
      const card = s.card;
      commit({ phase: 'moving', card: null });
      if (card.kind === 'swap') {
        setSlide(true);
        commit({ pos: [s.pos[1], s.pos[0]] });
        setStatus('החלפתם מקומות!');
        await wait(1200); setSlide(false);
        return next();
      }
      if (card.kind === 'fwd' && card.n) { await move(w, Math.min(N, s.pos[w] + Number(card.n))); return land(w); }
      next();
    }
    if (a === 'giftopen' && s.phase === 'stop' && s.stop?.gift && w === 0) { sfx.up(); commit({ giftOpen: true }); }
    if (a === 'cont' && s.phase === 'stop' && (!s.stop?.gift || s.giftOpen)) {
      if (s.endFor != null) { const nx = pending(true); return nx ? showStop(nx) : end(s.endFor); }
      turnOver();
    }
    if (a === 'stop' && s.phase === 'duel' && s.duel && s.duel.stop[w] == null) {
      const stop = [...s.duel.stop]; stop[w] = Number(t) || 0;
      commit({ duel: { ...s.duel, stop } });
      if (stop[0] != null && stop[1] != null) {
        commit({ phase: 'moving' });
        const d = stop.map((v) => Math.abs(v - 3)), win = d[0] <= d[1] ? 0 : 1;
        sfx.up();
        setOv({ kind: 'text', title: `⚡ ${name(win)} ניצח/ה בדו-קרב!`, text: `${name(0)}: ${stop[0].toFixed(2)}   ·   ${name(1)}: ${stop[1].toFixed(2)}\nהמטרה הייתה 3.00 — מתקדמים 5 משבצות` });
        await wait(4000);
        setOv(null);
        await move(win, Math.min(N, S.current.pos[win] + 5));
        return land(win);
      }
    }
    if (a === 'final' && s.phase === 'ending' && w === 0) {
      commit({ phase: 'final' });
      setHint(false);
      const url = C.current.audio;
      if (url) {
        const au = new Audio(url);
        audio.current = au;
        au.onended = () => setHint(true);
        au.onerror = () => setTimeout(() => setHint(true), 6000);
        await wait(2000);
        au.play().catch(() => setTimeout(() => setHint(true), 6000));
      } else setTimeout(() => setHint(true), 7000);
    }
    if (a === 'prize' && (s.phase === 'final' || s.phase === 'ending') && w === s.winner) commit({ prize: Number(i) });
    if (a === 'again' && s.phase === 'final') { audio.current?.pause(); setHint(false); commit({ ...START, phase: 'call' }); setStatus(''); }
  };
  function introDone() {
    if (S.current.phase !== 'intro') return;
    commit({ phase: 'roll', turn: 0 });
    setStatus(`התור של ${name(0)}`);
  }

  const tok = (p) => {
    const [x, y] = xy(st.pos[p]);
    return (
      <g key={p} className={'g-tok' + (slide ? ' slide' : '')} style={{ transform: `translate(${x + (p ? 18 : -18)}px, ${y + 12}px)` }}>
        <ellipse cx="0" cy="22" rx="20" ry="7" fill="#0005" /><circle r="22" fill={COLORS[p]} stroke="#fff" strokeWidth="5" />
      </g>
    );
  };
  const playing = !['lobby', 'call'].includes(st.phase);
  const winnerName = st.winner != null ? c.names[st.winner] : '';
  const pols = c.stops.map((s) => s.photo).concat(c.photos).filter(Boolean).slice(0, 6);
  while (pols.length < 6) pols.push('');

  let layer = null;
  if (ov?.kind === 'text') layer = <div className="g-ov"><div><h2>{ov.title}</h2><p style={{ whiteSpace: 'pre-line' }}>{ov.text}</p></div></div>;
  else if (st.phase === 'intro') layer = <Intro c={c} onDone={introDone} />;
  else if (st.phase === 'stop' && st.stop?.gift) layer = (
    <div className="g-ov"><div>
      {!st.giftOpen ? <>
        <div className="g-env">💌</div>
        <h2>פתק הפתעה ל{c.names[0]}!</h2>
        <p>הפתק מחכה בטלפון שלך…</p>
      </> : <>
        <Voucher g={c.gift} names={c.names} big />
        <p className="go" style={{ marginTop: '4vh', fontSize: '2.4vh', opacity: .7 }}>▶ ממשיכים מהטלפון</p>
      </>}
    </div></div>
  );
  else if (st.phase === 'stop' && st.stop) {
    const it = c.stops[st.stop.i] || {};
    layer = (
      <div className="g-ov"><div className="g-stop">
        <div className={'media' + (it.video ? ' vid' : '')}><div className="im">
          {it.video ? <video src={it.video} autoPlay playsInline controls={false} /> : <Pic src={it.photo} k={st.stop.i} />}
        </div></div>
        <div>
          <div className="num">⭐ תחנה {stops.filter((x) => !x.gift).findIndex((x) => x.i === st.stop.i) + 1} מתוך {c.stops.length}</div>
          <h2>{it.title}</h2>
          {it.text && <p style={{ whiteSpace: 'pre-line' }}>{it.text}</p>}
          <div className="go">▶ ממשיכים מהטלפון</div>
        </div>
      </div></div>
    );
  }
  else if (st.phase === 'lobby') layer = (
    <div className="g-ov"><div>
      <h2>{c.title}</h2>
      <p>כל אחד סורק את הקוד שלו עם המצלמה של הטלפון</p>
      <div className="g-lobby">
        {[0, 1].map((p) => (
          <div key={p} className={'g-qr' + (joined[p] ? ' ok' : '')}>
            {qr[p] && <img src={qr[p]} alt="" />}
            <b>{c.names[p]}</b>
            <div className="st">{joined[p] ? 'מחובר/ת ✓' : 'ממתין…'}</div>
          </div>
        ))}
      </div>
    </div></div>
  );
  else if (st.phase === 'call') layer = <div className="g-ov"><div><Call name={c.names[1]} photo={c.photos[1]} /></div></div>;
  else if (st.phase === 'invite') layer = <div className="g-ov"><InCall name={c.names[1]} photo={c.photos[1]} since={Date.now()} status="בשיחה"><div className="g-invite" style={{ fontSize: '2.4vh' }}><b style={{ fontSize: '3.4vh' }}>הוזמנת למשחק! 🎲</b>{c.inviteText}</div></InCall></div>;
  else if (st.phase === 'ending') layer = <div className="g-ov"><div><Call name={c.names[1]} photo={c.photos[1]} /></div></div>;
  else if (st.phase === 'final') layer = (
    <div className="g-ov g-final"><div style={{ maxWidth: '80vw' }}>
      {c.photos[1] && <img className="av" src={c.photos[1]} alt="" />}
      <h2>{c.finalTitle}</h2>
      {c.finalText && <p style={{ whiteSpace: 'pre-line', fontSize: '3.6vh' }}>{c.finalText}</p>}
      {!hint && c.audio && <p style={{ marginTop: '3vh' }}>🎙️ …</p>}
      {hint && c.hint && <div className="g-hint">🎁 {c.hint}</div>}
      <p style={{ marginTop: '4vh', fontSize: '2.4vh' }}>{st.prize >= 0 ? `🏆 ${winnerName} בחר/ה בפרס: ${c.prizes[st.prize]}` : `🏆 ${winnerName} — לבחור פרס בטלפון`}</p>
    </div></div>
  );
  else if (st.phase === 'duel') layer = <div className="g-ov"><div><h2 style={{ fontSize: '12vh', color: '#ffd23f' }}>⚡ דו-קרב!</h2><p>שניכם: עצרו את השעון בטלפון בדיוק על 3.00<br />הכי קרוב מתקדם 5 משבצות</p>
    <p style={{ marginTop: '3vh' }}>{[0, 1].map((p) => `${c.names[p]}: ${st.duel?.stop[p] != null ? 'עצר/ה ✓' : '…'}`).join('   ·   ')}</p></div></div>;

  return (
    <>
      <div className="g-tv">
        <div className="g-side"><div className="g-pols">{pols.map((src, i) => <div key={i} className="g-pol"><div className="im"><Pic src={src} k={i} /></div></div>)}</div></div>
        <div className="g-board">
          <svg viewBox="0 0 1000 1000"><g dangerouslySetInnerHTML={{ __html: board }} />{tok(0)}{tok(1)}</svg>
        </div>
        <div className="g-side">
          <div className="g-title">{c.title}<small>{c.subtitle}</small></div>
          {[0, 1].map((p) => (
            <div key={p} className={'g-pl' + (playing && st.turn === p ? ' on' : '')}>
              <span><i className="g-dot" style={{ background: COLORS[p] }} />{c.names[p]}{!joined[p] && <small style={{ opacity: .7 }}> (לא מחובר/ת)</small>}</span><b>{st.pos[p]}</b>
            </div>
          ))}
          <div className={'g-die' + (rolling ? ' roll' : '')}><Die v={die} /></div>
          <div className="g-status">{status}</div>
          {playing && !(joined[0] && joined[1]) && (
            <div style={{ display: 'flex', gap: '2vh', justifyContent: 'center' }}>
              {[0, 1].map((p) => !joined[p] && qr[p] && <div key={p} style={{ textAlign: 'center', fontSize: '1.8vh' }}><img src={qr[p]} alt="" style={{ width: '14vh', borderRadius: '1vh' }} /><div>{c.names[p]}</div></div>)}
            </div>
          )}
          <div className="g-rules">
            <div><i style={{ background: '#a0662b' }} />סולם = עולים למעלה · נחש = יורדים</div>
            <div><i style={{ background: '#ffd23f' }} />כוכב = תחנה עם זיכרון</div>
            {c.giftOn && <div><i style={{ background: '#e63946' }} />מתנה = פתק הפתעה</div>}
            <div><i style={{ background: '#fff' }} />מעטפה = כרטיס סודי בטלפון</div>
            <div><i style={{ background: '#111' }} />ברק = דו-קרב</div>
            <div><i style={{ background: '#3aa34a' }} />מי שמגיע ראשון ל-100 מנצח</div>
          </div>
        </div>
      </div>
      {layer}
    </>
  );
}
