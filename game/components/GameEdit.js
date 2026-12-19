'use client';
// דף עריכה : תמונות, סרטונים, טקסטים, השובר, ההקלטה והרמז. נשמר בענן ומופיע מיד בטלוויזיה.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { DEFAULTS, MAX_STOPS, stopList, freeSquare, merge, loadGame, saveGame, uploadFile, roomOf, createGame, fresh, vary, stopsFromPhotos, placeStops } from '@/lib/data';
import { shrink, uploadPhotos } from '@/lib/media';
import Voucher from './Voucher';
import { rememberGame, forgetGame } from '@/lib/local';
import { sendToTv } from '@/lib/pair';

const move = (a, i, d) => { const b = [...a]; const [x] = b.splice(i, 1); b.splice(i + d, 0, x); return b; };

async function broadcast(channel, event, payload) {
  const chan = supabase.channel(channel, { config: { broadcast: { self: false } } });
  await new Promise((res) => { const t = setTimeout(res, 4000); chan.subscribe((s) => { if (s === 'SUBSCRIBED') { clearTimeout(t); res(); } }); });
  for (let i = 0; i < 3; i++) { chan.send({ type: 'broadcast', event, payload }); await new Promise((r) => setTimeout(r, 400)); }
  supabase.removeChannel(chan);
}

export default function GameEdit({ id: KID }) {
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState({});
  const [msg, setMsg] = useState('');
  const [dirty, setDirty] = useState(false);
  const [rec, setRec] = useState(null);
  const [again, setAgain] = useState(false);
  const C = useRef(null);
  C.current = c;

  useEffect(() => {
    loadGame(KID).then((d) => { rememberGame(KID, d.title || DEFAULTS.title); setC({ ...merge(d), secrets: d.secrets?.length ? d.secrets : DEFAULTS.secrets, prizes: d.prizes?.length ? d.prizes : DEFAULTS.prizes }); }).catch((e) => setMsg('שגיאה בטעינה: ' + e.message));
  }, []);

  const say = (m) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? '' : x)), 3500); };
  const save = async (next = C.current) => {
    try { await saveGame(KID, next); setDirty(false); rememberGame(KID, next.title || DEFAULTS.title); say('✓ נשמר'); broadcast('sg-game-' + roomOf(KID), 'content', {}); } catch (e) { say('לא נשמר: ' + e.message); }
  };
  const set = (path, value, autosave) => {
    const next = structuredClone(C.current);
    const keys = path.split('.');
    let o = next; keys.slice(0, -1).forEach((k) => { o = o[k]; });
    o[keys.at(-1)] = value;
    C.current = next; setC(next); setDirty(true);
    if (autosave) save(next);
  };
  const up = async (path, file, kind) => {
    if (!file) return;
    setBusy((b) => ({ ...b, [path]: 1 }));
    try {
      let url;
      if (kind === 'video' || (kind === 'media' && file.type.startsWith('video'))) {
        if (file.size > 50 * 1024 * 1024) throw new Error('הסרטון גדול מדי (מעל 50MB). שלח אותו לעצמך בוואטסאפ ושמור משם — זה מקטין אותו');
        const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
        url = await uploadFile(KID, file, ext, file.type || 'video/mp4');
        if (kind === 'media') { const base = path.replace(/\.media$/, ''); const next = structuredClone(C.current); const o = base.split('.').reduce((a, k) => a[k], next); o.video = url; o.photo = o.photo || ''; setC(next); await save(next); setBusy((b) => ({ ...b, [path]: 0 })); return; }
      } else {
        url = await uploadFile(KID, await shrink(file), 'jpg', 'image/jpeg');
        if (kind === 'media') { const base = path.replace(/\.media$/, ''); const next = structuredClone(C.current); const o = base.split('.').reduce((a, k) => a[k], next); o.photo = url; setC(next); await save(next); setBusy((b) => ({ ...b, [path]: 0 })); return; }
      }
      set(path, url, true);
    } catch (e) { say('ההעלאה נכשלה: ' + e.message); }
    setBusy((b) => ({ ...b, [path]: 0 }));
  };
  const audioUpload = async (blob, type, path = 'audio') => {
    setBusy((b) => ({ ...b, [path]: 1 }));
    try {
      const t = (type || 'audio/mp4').split(';')[0];
      const ext = t.includes('mpeg') ? 'mp3' : t.includes('ogg') || t.includes('opus') ? 'ogg' : t.includes('webm') ? 'webm' : t.includes('wav') ? 'wav' : 'm4a';
      const url = await uploadFile(KID, blob, ext, t === 'audio/x-m4a' || t === 'audio/m4a' ? 'audio/mp4' : t);
      set(path, url, true);
    } catch (e) { say('ההעלאה נכשלה: ' + e.message); }
    setBusy((b) => ({ ...b, [path]: 0 }));
  };
  const record = async (path = 'audio') => {
    if (rec) { rec.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream); const parts = [];
      mr.ondataavailable = (e) => parts.push(e.data);
      mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRec(null); audioUpload(new Blob(parts, { type: mr.mimeType }), mr.mimeType, path); };
      mr.start(); mr.path = path; setRec(mr);
    } catch { say('אין גישה למיקרופון'); }
  };
  const openTv = async () => {
    const code = prompt('הקוד שמופיע על הטלוויזיה (6 ספרות)');
    if (!code) return;
    if (dirty) await save();
    say('מחברים…');
    say(await sendToTv(code.replace(/[^0-9]/g, ''), KID) ? '📺 המשחק על הטלוויזיה' : 'הקוד לא נמצא. בדקו שהוא עדיין על המסך');
  };
  // הוספת כמה תמונות בבת אחת: כל אחת תחנה חדשה, והתחנות מתפזרות על הלוח
  const addPhotos = async (list) => {
    const files = [...(list || [])].slice(0, MAX_STOPS - C.current.stops.length);
    if (!files.length) { say(`אפשר עד ${MAX_STOPS} תחנות`); return; }
    setBusy((b) => ({ ...b, many: 1 }));
    const urls = await uploadPhotos(KID, files, uploadFile, (n, all) => setMsg(`מעלה ${n} מתוך ${all}…`));
    const cur = C.current, next = { ...cur, stops: placeStops([...cur.stops, ...stopsFromPhotos(urls, cur.stops)], Number(cur.giftSq)) };
    C.current = next; setC(next); await save(next);
    setBusy((b) => ({ ...b, many: 0 }));
    say(`נוספו ${urls.length} תחנות`);
  };
  const shake = () => { const next = vary(C.current); C.current = next; setC(next); save(next); say('🎲 גיוונו: כותרות, משבצות, כרטיסים ופרסים חדשים'); };
  const startOver = async (how) => {
    setAgain(false);
    if (how === 'new') { location.href = '/#newName'; return; }
    if (how === 'copy') {
      say('מעתיקים…');
      const t = (C.current.title || DEFAULTS.title) + ' (עותק)';
      try { const id = await createGame(t, { ...C.current, title: t }); rememberGame(id, t); location.href = '/e/' + id; } catch { say('לא הצלחנו להעתיק'); }
      return;
    }
    if (how === 'wipe' && confirm('למחוק את כל מה שיש במשחק הזה ולהתחיל אותו מאפס? (התמונות שהעלית יימחקו מהמשחק)')) {
      const next = merge(fresh(C.current.title)); C.current = next; setC(next); await save(next); say('המשחק התחיל מאפס');
    }
    if (how === 'delete' && confirm(`למחוק את "${C.current.title}" מהמשחקים שלך?`)) { forgetGame(KID); location.href = '/'; }
  };
  const reset = async () => { await broadcast('sg-game-' + roomOf(KID), 'reset', {}); say('🔄 המשחק התחיל מחדש'); };

  if (!c) return <div className="g-ed"><p>טוען…</p>{msg && <p>{msg}</p>}</div>;

  const squares = stopList(c), sqOf = (i) => squares.find((x) => x.i === i)?.sq;

  const Ph = (path, url, label = 'תמונה', accept = 'image/*', kind) => (
    <label className={'ph' + (busy[path] ? ' busy' : '')}>
      {url ? <img src={url} alt="" /> : <span>＋ {label}</span>}
      <input type="file" accept={accept} onChange={(e) => up(path, e.target.files?.[0], kind)} />
    </label>
  );

  return (
    <div className="g-ed">
      <a className="back" href="/">› המשחקים שלי</a>
      <h1>{c.title}</h1>
      <p className="hint">כל מה שתעלה כאן מופיע בטלוויזיה. תמונות וסרטונים נשמרים מיד, טקסטים — בלחיצה על "שמירה". מה שלא תמלא — יש לו ברירת מחדל יפה.</p>
      <div className="row2">
        <button className="btn primary" onClick={openTv}>📺 לפתוח בטלוויזיה</button>
        <a className="btn" href={'/tv?g=' + KID} target="_blank" rel="noreferrer">👀 תצוגה כאן</a>
        <button className="btn" onClick={reset}>🔄 לשחק מההתחלה</button>
      </div>

      <div className="quick">
        <label className={'btn pick' + (busy.many ? ' busy' : '')}>📷 להוסיף תמונות<input type="file" accept="image/*" multiple disabled={!!busy.many} onChange={(e) => addPhotos(e.target.files)} /></label>
        <button className="btn" onClick={shake}>🎲 לגוון</button>
        <button className="btn" onClick={() => setAgain(true)}>♻️ להתחיל מחדש</button>
      </div>
      <p className="hint">„לגוון” מחליף כותרות (רק אלה שלא כתבת בעצמך), משבצות, כרטיסים סודיים ופרסים. התמונות והטקסטים שלך נשארים.</p>
      {again && (
        <div className="again" role="dialog" aria-label="להתחיל מחדש">
          <b>מה לעשות?</b>
          <button className="btn block" onClick={() => startOver('new')}>לשמור את המשחק הזה, ולפתוח משחק חדש</button>
          <button className="btn block" onClick={() => startOver('copy')}>להעתיק את המשחק, ולערוך את העותק</button>
          <button className="btn block" onClick={() => startOver('wipe')}>לנקות את המשחק הזה ולהתחיל אותו מאפס</button>
          <button className="btn block" onClick={() => startOver('delete')}>למחוק את המשחק הזה</button>
          <button className="btn block" onClick={() => setAgain(false)}>ביטול</button>
        </div>
      )}

      <h2>שם המשחק</h2>
      <input value={c.title} maxLength={60} aria-label="שם המשחק" onChange={(e) => set('title', e.target.value)} />
      <input value={c.subtitle} maxLength={80} aria-label="שורה קטנה מתחת לשם" placeholder="שורה קטנה מתחת לשם" style={{ marginTop: 8 }} onChange={(e) => set('subtitle', e.target.value)} />

      <h2>1. השחקנים</h2>
      <p className="hint">הראשון מקבל שיחה נכנסת בטלפון, והשני הוא מי ש"מתקשר". התמונה שלו מופיעה בשיחה.</p>
      {[0, 1].map((p) => (
        <div key={p} className="item">
          {Ph(`photos.${p}`, c.photos[p], p ? 'מי שמזמין' : 'מי שמוזמן')}
          <div className="fields"><input value={c.names[p]} onChange={(e) => set(`names.${p}`, e.target.value)} /></div>
        </div>
      ))}

      <h3 style={{ margin: '18px 0 4px' }}>📞 ההזמנה למשחק</h3>
      <p className="hint">אחרי הסריקה הטלפון של {c.names[0]} מצלצל ({c.names[1]} מתקשר). כשעונים מופיעה ההזמנה, ואם הקלטת, גם שומעים אותך.</p>
      <textarea value={c.inviteText} style={{ minHeight: 60 }} onChange={(e) => set('inviteText', e.target.value)} />
      <div className="row2" style={{ marginTop: 8 }}>
        <button className={'btn' + (rec?.path === 'inviteAudio' ? ' rec' : '')} onClick={() => record('inviteAudio')} disabled={!!busy.inviteAudio || (rec && rec.path !== 'inviteAudio')}>{rec?.path === 'inviteAudio' ? '⏹ לעצור ולשמור' : '🎙️ להקליט הזמנה'}</button>
        <label className="btn" style={{ position: 'relative' }}>📎 קובץ<input type="file" accept="audio/*,.m4a,.mp3,.ogg,.opus,.wav" style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={(e) => e.target.files?.[0] && audioUpload(e.target.files[0], e.target.files[0].type || 'audio/mp4', 'inviteAudio')} /></label>
      </div>
      {busy.inviteAudio ? <p className="hint">מעלה…</p> : c.inviteAudio && <audio controls src={c.inviteAudio} />}

      <h2>2. התחנות ⭐ ({c.stops.length})</h2>
      <p className="hint">כשמישהו מגיע לכוכב, המשחק עוצר ומראה את הרגע על המסך הגדול. אפשר תמונה <b>או</b> סרטון קצר. אפשר להוסיף, למחוק, לשנות סדר ולבחור משבצת על הלוח.</p>
      {c.stops.map((it, i) => (
        <div key={i} className="item">
          <label className={'ph' + (busy[`stops.${i}.media`] ? ' busy' : '')}>
            {it.video ? <video src={it.video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : it.photo ? <img src={it.photo} alt="" /> : <span>＋ תמונה<br />או סרטון</span>}
            <input type="file" accept="image/*,video/*" onChange={(e) => up(`stops.${i}.media`, e.target.files?.[0], 'media')} />
          </label>
          <div className="fields">
            <input value={it.title} placeholder="כותרת קצרה" onChange={(e) => { set(`stops.${i}.title`, e.target.value); set(`stops.${i}.autoT`, false); }} />
            <textarea value={it.text} placeholder="שורה-שתיים (לא חובה)" style={{ minHeight: 56 }} onChange={(e) => set(`stops.${i}.text`, e.target.value)} />
            <div className="stopbar">
              <label>משבצת <input type="number" inputMode="numeric" min="2" max="99" value={it.sq ?? sqOf(i)} onChange={(e) => { set(`stops.${i}.sq`, e.target.value === '' ? '' : Number(e.target.value)); set(`stops.${i}.fixSq`, e.target.value !== ''); }} /></label>
              <button className="btn" disabled={!i} aria-label="למעלה" onClick={() => set('stops', move(c.stops, i, -1))}>↑</button>
              <button className="btn" disabled={i === c.stops.length - 1} aria-label="למטה" onClick={() => set('stops', move(c.stops, i, 1))}>↓</button>
              <button className="btn" onClick={() => { if (confirm(`למחוק את התחנה "${it.title || i + 1}"?`)) set('stops', c.stops.filter((_, j) => j !== i)); }}>מחיקה</button>
            </div>
            {it.sq !== undefined && it.sq !== '' && !freeSquare(Number(it.sq)) && <p className="hint">המשבצת הזו תפוסה (סולם, נחש או כרטיס). התחנה תהיה ב־{sqOf(i)}.</p>}
            {(it.video || it.photo) && <button className="btn" onClick={() => { const n = [...c.stops]; n[i] = { ...it, video: '', photo: '' }; set('stops', n, true); }}>להסיר את {it.video ? 'הסרטון' : 'התמונה'}</button>}
          </div>
        </div>
      ))}
      <button className="btn block" disabled={c.stops.length >= MAX_STOPS} onClick={() => set('stops', [...c.stops, { title: '', text: '', photo: '', video: '' }])}>＋ תחנה חדשה</button>

      <h2>3. פתק ההפתעה 💌</h2>
      <label className="sw"><input type="checkbox" checked={!!c.giftOn} onChange={(e) => set('giftOn', e.target.checked)} /> להציג פתק הפתעה באמצע המשחק</label>
      {c.giftOn && <>
      <p className="hint">{c.names[0]}: הפתק נפתח בטלפון, ואז מופיע גדול בטלוויזיה.</p>
      <Voucher g={c.gift} names={c.names} />
      <div className="item" style={{ marginTop: 10 }}>
        {Ph('gift.logo', c.gift.logo, 'לוגו')}
        <div className="fields">
          <input value={c.gift.salon} placeholder="ממי / איזה מקום" onChange={(e) => set('gift.salon', e.target.value)} />
          <input value={c.gift.title} placeholder="כותרת" onChange={(e) => set('gift.title', e.target.value)} />
          <input value={c.gift.service} placeholder="מה כולל" onChange={(e) => set('gift.service', e.target.value)} />
          <input value={c.gift.details} placeholder="פרטים (תאריך, שעה, טלפון)" onChange={(e) => set('gift.details', e.target.value)} />
          <input value={c.gift.valid} placeholder="בתוקף עד" onChange={(e) => set('gift.valid', e.target.value)} />
          <input value={c.gift.note} placeholder="משפט קטן" onChange={(e) => set('gift.note', e.target.value)} />
        </div>
      </div>
      </>}

      <h2>4. הסוף 🎁</h2>
      <p className="hint">בסוף יש עוד שיחה נכנסת. אחריה: המשפט הגדול, ההקלטה שלך, והרמז למתנה.</p>
      <label className="f">המשפט הגדול</label>
      <input value={c.finalTitle} onChange={(e) => set('finalTitle', e.target.value)} />
      <label className="f">כמה שורות מתחת (לא חובה)</label>
      <textarea value={c.finalText} onChange={(e) => set('finalText', e.target.value)} />
      <label className="f">ההקלטה שלך</label>
      <div className="row2">
        <button className={'btn' + (rec?.path === 'audio' ? ' rec' : '')} onClick={() => record('audio')} disabled={!!busy.audio || (rec && rec.path !== 'audio')}>{rec?.path === 'audio' ? '⏹ לעצור ולשמור' : '🎙️ להקליט עכשיו'}</button>
        <label className="btn" style={{ position: 'relative' }}>📎 לבחור קובץ<input type="file" accept="audio/*,.m4a,.mp3,.ogg,.opus,.wav" style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={(e) => e.target.files?.[0] && audioUpload(e.target.files[0], e.target.files[0].type || 'audio/mp4')} /></label>
      </div>
      {busy.audio ? <p className="hint">מעלה…</p> : c.audio && <audio controls src={c.audio} />}
      <label className="f">הרמז למתנה</label>
      <input value={c.hint} placeholder="למשל: לחפש בארון בכניסה, במדף העליון" onChange={(e) => set('hint', e.target.value)} />

      <h2>5. סרטון פתיחה (לא חובה) 🎬</h2>
      <p className="hint">לפני המשחק יש פתיחה מונפשת עם התמונות של התחנות. אפשר לשנות את המשפטים, או להעלות סרטון שיתנגן קודם.</p>
      <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>{c.intro.map((t, i) => <input key={i} value={t} aria-label={`משפט פתיחה ${i + 1}`} onChange={(e) => set(`intro.${i}`, e.target.value)} />)}</div>
      <div className="item">
        <label className={'ph' + (busy.introVideo ? ' busy' : '')}>
          {c.introVideo ? <video src={c.introVideo} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span>＋ סרטון</span>}
          <input type="file" accept="video/*" onChange={(e) => up('introVideo', e.target.files?.[0], 'video')} />
        </label>
        <div className="fields">{c.introVideo && <button className="btn" onClick={() => set('introVideo', '', true)}>להסיר</button>}</div>
      </div>

      <details style={{ marginTop: 24 }}>
        <summary style={{ fontWeight: 700, fontSize: 17 }}>6. כרטיסים סודיים ופרסים (כבר מוכנים, אפשר לשנות)</summary>
        <h2>כרטיסים סודיים 💌</h2>
        {c.secrets.map((s, i) => (
          <div key={i} className="item" style={{ gridTemplateColumns: '1fr' }}>
            <textarea value={s.text} style={{ minHeight: 60 }} onChange={(e) => set(`secrets.${i}.text`, e.target.value)} />
            <div className="row2">
              <select value={s.kind} onChange={(e) => set(`secrets.${i}.kind`, e.target.value)} style={{ flex: 2 }}>
                <option value="msg">רק הודעה</option><option value="fwd">הודעה + קדימה</option><option value="swap">החלפת מקומות</option>
              </select>
              {s.kind === 'fwd' && <input type="number" min="1" max="10" value={s.n || 2} style={{ flex: 1 }} onChange={(e) => set(`secrets.${i}.n`, Number(e.target.value))} />}
              <button className="btn" onClick={() => set('secrets', c.secrets.filter((_, j) => j !== i))}>🗑</button>
            </div>
          </div>
        ))}
        <button className="btn" onClick={() => set('secrets', [...c.secrets, { text: '', kind: 'msg', n: 0 }])}>＋ כרטיס</button>
        <h2>פרסים למנצח 🏆</h2>
        {c.prizes.map((p, i) => (
          <div key={i} className="row2" style={{ marginBottom: 8 }}>
            <input value={p} style={{ flex: 4 }} onChange={(e) => set(`prizes.${i}`, e.target.value)} />
            <button className="btn" onClick={() => set('prizes', c.prizes.filter((_, j) => j !== i))}>🗑</button>
          </div>
        ))}
        <button className="btn" onClick={() => set('prizes', [...c.prizes, ''])}>＋ פרס</button>
      </details>

      <div className="bar">
        <button className="btn primary" onClick={() => save()} disabled={!dirty}>{dirty ? '💾 שמירה' : '✓ שמור'}</button>
        {msg && <span style={{ alignSelf: 'center' }}>{msg}</span>}
      </div>
    </div>
  );
}
