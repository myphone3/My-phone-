'use client';
// מסך הטלוויזיה של המשחק. הטלוויזיה מחזיקה את מצב המשחק ושולחת אותו לטלפונים.
import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from '@/lib/supabase';
import { getKitchenId, setKitchenId, read, write } from '@/lib/local';
import { useKeepAwake } from '@/lib/awake';
import { N, LADDERS, SNAKES, SECRET_SQ, DUEL_SQ, COLORS, merge, loadGame, roomOf, xy, boardSvg } from '@/lib/game/data';
import * as sfx from '@/lib/game/sfx';
import Call, { Pic } from './Call';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const START = { phase: 'lobby', turn: 0, pos: [1, 1], card: null, duel: null, winner: null, prize: -1, cards: 0 };
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const rnd = () => 1 + Math.floor(Math.random() * 6);

function Die({ v }) {
  return (
    <svg viewBox="0 0 30 30"><rect width="30" height="30" rx="6" fill="#fff" />
      {PIPS[v].map((i) => <circle key={i} cx={7 + (i % 3) * 8} cy={7 + Math.floor(i / 3) * 8} r="2.7" fill="#111" />)}
    </svg>
  );
}

export default function GameTv() {
  const [kid, setKid] = useState(null);
  const [c, setC] = useState(() => merge());
  const [st, setSt] = useState(START);
  const [joined, setJoined] = useState([false, false]);
  const [ov, setOv] = useState(null);
  const [die, setDie] = useState(1);
  const [rolling, setRolling] = useState(false);
  const [slide, setSlide] = useState(-1);
  const [status, setStatus] = useState('');
  const [qr, setQr] = useState(['', '']);
  const [hint, setHint] = useState(false);
  const S = useRef(START), C = useRef(c), ch = useRef(null), busy = useRef(false), audio = useRef(null), act = useRef(() => {});
  C.current = c;
  useKeepAwake(true);
  const board = useMemo(() => boardSvg(), []);
  const name = (p) => C.current.names[p];

  // מטבח (כמו בטלוויזיה של המתכונים), תוכן ומצב שמור
  useEffect(() => {
    document.documentElement.classList.add('tv');
    const k = new URLSearchParams(location.search).get('k');
    if (k && /^[0-9a-f-]{36}$/i.test(k)) setKitchenId(k);
    const id = getKitchenId();
    setKid(id);
    window.__tvBack = () => { location.href = '/tv'; return true; };
    if (!id) return;
    const cached = read('rc_game_c_' + id, null);
    if (cached) setC(merge(cached));
    loadGame(id).then((d) => { setC(merge(d)); write('rc_game_c_' + id, d); }).catch(() => {});
    let saved = read('rc_game_s_' + id, null);
    if (saved) {
      if (['moving', 'duel', 'secret', 'intro'].includes(saved.phase)) saved = { ...saved, phase: 'roll', card: null, duel: null };
      if (saved.phase === 'won') saved = { ...saved, phase: 'ending' };
      S.current = { ...START, ...saved };
      setSt(S.current);
    }
    const base = location.origin + '/game/p?r=' + roomOf(id) + '&w=';
    Promise.all([0, 1].map((w) => QRCode.toDataURL(base + w, { margin: 1, width: 420 }))).then(setQr).catch(() => {});
  }, []);

  const send = () => ch.current?.send({ type: 'broadcast', event: 'state', payload: { ...S.current, names: C.current.names, prizes: C.current.prizes, photos: C.current.photos } });
  const commit = (patch, quiet) => {
    S.current = { ...S.current, ...patch };
    setSt(S.current);
    if (kid) write('rc_game_s_' + kid, S.current);
    if (!quiet) send();
  };

  // ערוץ חי עם הטלפונים
  useEffect(() => {
    if (!kid) return;
    const room = roomOf(kid);
    const chan = supabase.channel('rc-game-' + room, { config: { broadcast: { self: false }, presence: { key: 'tv' } } });
    ch.current = chan;
    chan.on('broadcast', { event: 'act' }, ({ payload }) => act.current(payload || {}));
    chan.on('broadcast', { event: 'hello' }, () => send());
    chan.on('broadcast', { event: 'reset' }, () => act.current({ a: 'reset' }));
    chan.on('presence', { event: 'sync' }, () => {
      const ps = chan.presenceState();
      const j = [!!ps.p0?.length, !!ps.p1?.length];
      setJoined(j);
      if (j[0] && j[1] && S.current.phase === 'lobby') setTimeout(() => S.current.phase === 'lobby' && commit({ phase: 'call' }), 1200);
    });
    chan.subscribe((s) => { if (s === 'SUBSCRIBED') { chan.track({ role: 'tv' }); send(); } });
    const iv = setInterval(send, 4000);
    return () => { clearInterval(iv); supabase.removeChannel(chan); ch.current = null; };
  }, [kid]); // eslint-disable-line react-hooks/exhaustive-deps

  // צלצול בזמן שיחה נכנסת
  useEffect(() => {
    if (st.phase === 'call' || st.phase === 'ending') sfx.ringStart(); else sfx.ringStop();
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
    setSlide(p);
    const pos = [...S.current.pos]; pos[p] = to;
    commit({ pos });
    await wait(1150);
    setSlide(-1);
  }
  function next() {
    const t = 1 - S.current.turn;
    commit({ phase: 'roll', turn: t, card: null, duel: null });
    setStatus(`התור של ${name(t)}`);
  }
  async function end(p) {
    sfx.win();
    commit({ phase: 'won', winner: p });
    setStatus(`${name(p)} הגיע/ה ל-100!`);
    setOv({ kind: 'text', title: `🏆 ${name(p)} ניצח/ה!`, text: 'רגע… יש שיחה נכנסת' });
    await wait(4000);
    setOv(null);
    commit({ phase: 'ending' });
  }
  async function land(p) {
    const i = S.current.pos[p];
    if (i >= N) return end(p);
    const li = LADDERS.findIndex(([a]) => a === i), si = SNAKES.findIndex(([a]) => a === i);
    if (li >= 0 || si >= 0) {
      const up = li >= 0, k = up ? li : si, to = up ? LADDERS[k][1] : SNAKES[k][1];
      const item = up ? C.current.ladders[k] : C.current.snakes[k];
      up ? sfx.up() : sfx.down();
      setOv({ kind: 'memo', up, item, k, to });
      await wait(item.text ? 6500 : 4500);
      setOv(null);
      await slideTo(p, to);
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
    if (a === 'answer' && s.phase === 'call' && w === 1) {
      commit({ phase: 'intro', pos: [1, 1], turn: 0, winner: null, prize: -1 });
      setOv({ kind: 'text', title: '17.12.2023', text: 'הכול התחיל בשיחת טלפון אחת.\n3 שנים אחר כך — מי מגיע ראשון ל-100?' });
      await wait(4500);
      setOv(null);
      commit({ phase: 'roll', turn: 0 });
      setStatus(`התור של ${name(0)}`);
    }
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
        setSlide(0);
        commit({ pos: [s.pos[1], s.pos[0]] });
        setStatus('החלפתם מקומות!');
        await wait(1200); setSlide(-1);
        return next();
      }
      if (card.kind === 'fwd' && card.n) { await move(w, Math.min(N, s.pos[w] + Number(card.n))); return land(w); }
      next();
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
        if (S.current.pos[win] >= N) return end(win);
        next();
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
        await wait(1500);
        au.play().catch(() => setTimeout(() => setHint(true), 6000));
      } else setTimeout(() => setHint(true), 7000);
    }
    if (a === 'prize' && (s.phase === 'final' || s.phase === 'ending') && w === s.winner) commit({ prize: Number(i) });
    if (a === 'again' && s.phase === 'final') { audio.current?.pause(); setHint(false); commit({ ...START, phase: 'call' }); setStatus(''); }
  };

  if (!kid) return <div className="g-tv" style={{ display: 'grid', placeItems: 'center', gridTemplateColumns: '1fr' }}><p style={{ fontSize: '4vh' }}>קודם מחברים את הטלוויזיה לאפליקציית המתכונים</p></div>;

  const tok = (p) => {
    const [x, y] = xy(st.pos[p]);
    return (
      <g key={p} className={'g-tok' + (slide === p || slide === 0 && st.phase === 'moving' ? ' slide' : '')} style={{ transform: `translate(${x + (p ? 18 : -18)}px, ${y + 12}px)` }}>
        <ellipse cx="0" cy="22" rx="20" ry="7" fill="#0005" /><circle r="22" fill={COLORS[p]} stroke="#fff" strokeWidth="5" />
      </g>
    );
  };
  const playing = !['lobby', 'call'].includes(st.phase);
  const winnerName = st.winner != null ? c.names[st.winner] : '';

  let layer = null;
  if (ov?.kind === 'text') layer = <div className="g-ov"><div><h2>{ov.title}</h2><p style={{ whiteSpace: 'pre-line' }}>{ov.text}</p></div></div>;
  else if (ov?.kind === 'memo') layer = (
    <div className="g-ov"><div className="g-memo">
      <div className="g-pol"><div className="im"><Pic src={ov.item.photo} k={ov.k} /></div><div className="cap">{ov.item.title}</div></div>
      <div>
        <h2>{ov.up ? '🪜 ' : '🐍 '}{ov.item.title}</h2>
        {ov.item.text && <p style={{ marginBottom: '3vh', whiteSpace: 'pre-line' }}>{ov.item.text}</p>}
        <p style={{ fontWeight: 700 }}>{ov.up ? `עולים בסולם למשבצת ${ov.to}!` : `אופס… הנחש מחזיר למשבצת ${ov.to}`}</p>
      </div>
    </div></div>
  );
  else if (st.phase === 'lobby') layer = (
    <div className="g-ov"><div>
      <h2>סולמות וחבלים · 3 שנים שלנו</h2>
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
  else if (st.phase === 'call') layer = <div className="g-ov"><Call name={c.names[0]} date="17 בדצמבר 2023" photo={c.photos[0]} /></div>;
  else if (st.phase === 'ending') layer = <div className="g-ov"><Call name={c.names[1]} date="17 בדצמבר 2026" photo={c.photos[1]} /></div>;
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
        <div className="g-side"><div className="g-pols">{c.polaroids.map((src, i) => <div key={i} className="g-pol"><div className="im"><Pic src={src} k={i} /></div></div>)}</div></div>
        <div className="g-board">
          <svg viewBox="0 0 1000 1000"><g dangerouslySetInnerHTML={{ __html: board }} />{tok(0)}{tok(1)}</svg>
        </div>
        <div className="g-side">
          <div className="g-title">סולמות וחבלים<small>17.12.2023 – 17.12.2026</small></div>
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
            <div><i style={{ background: '#a0662b' }} />סולם = רגע יפה שלנו, עולים למעלה</div>
            <div><i style={{ background: '#3aa34a' }} />נחש = פדיחה מצחיקה, יורדים למטה</div>
            <div><i style={{ background: '#fff' }} />מעטפה = כרטיס סודי בטלפון</div>
            <div><i style={{ background: '#111' }} />ברק = דו-קרב</div>
            <div><i style={{ background: '#ffd23f' }} />מי שמגיע ראשון ל-100 מנצח</div>
          </div>
        </div>
      </div>
      {layer}
    </>
  );
}
