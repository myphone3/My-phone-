'use client';
// דף עריכה (רק לדניאל): תמונות, סרטונים, טקסטים, השובר, ההקלטה והרמז. נשמר בענן ומופיע מיד בטלוויזיה.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { DEFAULTS, GAME_ID, merge, loadGame, saveGame, uploadFile, roomOf } from '@/lib/game/data';
import Voucher from './Voucher';

const KID = GAME_ID;

async function shrink(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}

async function broadcast(channel, event, payload) {
  const chan = supabase.channel(channel, { config: { broadcast: { self: false } } });
  await new Promise((res) => { const t = setTimeout(res, 4000); chan.subscribe((s) => { if (s === 'SUBSCRIBED') { clearTimeout(t); res(); } }); });
  for (let i = 0; i < 3; i++) { chan.send({ type: 'broadcast', event, payload }); await new Promise((r) => setTimeout(r, 400)); }
  supabase.removeChannel(chan);
}

export default function GameEdit() {
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState({});
  const [msg, setMsg] = useState('');
  const [dirty, setDirty] = useState(false);
  const [rec, setRec] = useState(null);
  const C = useRef(null);
  C.current = c;

  useEffect(() => {
    loadGame(KID).then((d) => setC({ ...merge(d), secrets: d.secrets?.length ? d.secrets : DEFAULTS.secrets, prizes: d.prizes?.length ? d.prizes : DEFAULTS.prizes })).catch((e) => setMsg('שגיאה בטעינה: ' + e.message));
  }, []);

  const say = (m) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? '' : x)), 3500); };
  const save = async (next = C.current) => {
    try { await saveGame(KID, next); setDirty(false); say('✓ נשמר'); broadcast('rc-game-' + roomOf(KID), 'content', {}); } catch (e) { say('לא נשמר: ' + e.message); }
  };
  const set = (path, value, autosave) => {
    const next = structuredClone(C.current);
    const keys = path.split('.');
    let o = next; keys.slice(0, -1).forEach((k) => { o = o[k]; });
    o[keys.at(-1)] = value;
    setC(next); setDirty(true);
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
  const openTv = async () => { if (dirty) await save(); await broadcast('rc-game-open', 'go', {}); say('📺 נשלח לטלוויזיה'); };
  const reset = async () => { await broadcast('rc-game-' + roomOf(KID), 'reset', {}); say('🔄 המשחק התחיל מחדש'); };

  if (!c) return <div className="g-ed"><p>טוען…</p>{msg && <p>{msg}</p>}</div>;

  const Ph = (path, url, label = 'תמונה', accept = 'image/*', kind) => (
    <label className={'ph' + (busy[path] ? ' busy' : '')}>
      {url ? <img src={url} alt="" /> : <span>＋ {label}</span>}
      <input type="file" accept={accept} onChange={(e) => up(path, e.target.files?.[0], kind)} />
    </label>
  );

  return (
    <div className="g-ed">
      <h1>🎲 סולמות וחבלים · עריכה</h1>
      <p className="hint">כל מה שתעלה כאן מופיע בטלוויזיה. תמונות וסרטונים נשמרים מיד, טקסטים — בלחיצה על "שמירה". מה שלא תמלא — יש לו ברירת מחדל יפה.</p>
      <div className="row2">
        <button className="btn primary" onClick={openTv}>📺 לפתוח בטלוויזיה</button>
        <a className="btn" href="/game" target="_blank" rel="noreferrer">👀 תצוגה כאן</a>
        <button className="btn" onClick={reset}>🔄 משחק חדש</button>
      </div>

      <h2>1. שמות ותמונות לשיחה הנכנסת</h2>
      <p className="hint">התמונה שלך מופיעה בשיחות שמצלצלות לה (בהתחלה ובסוף).</p>
      {[0, 1].map((p) => (
        <div key={p} className="item">
          {Ph(`photos.${p}`, c.photos[p], p ? 'תמונה שלך' : 'תמונה שלה')}
          <div className="fields"><input value={c.names[p]} onChange={(e) => set(`names.${p}`, e.target.value)} /></div>
        </div>
      ))}

      <h3 style={{ margin: '18px 0 4px' }}>📞 ההזמנה למשחק</h3>
      <p className="hint">כשאודיה סורקת את הקוד — הטלפון שלה מצלצל ("{c.names[1]}" מתקשר). כשהיא עונה מופיע מסך "בשיחה" עם ההזמנה, ואם הקלטת — היא שומעת אותך.</p>
      <textarea value={c.inviteText} style={{ minHeight: 60 }} onChange={(e) => set('inviteText', e.target.value)} />
      <div className="row2" style={{ marginTop: 8 }}>
        <button className={'btn' + (rec?.path === 'inviteAudio' ? ' rec' : '')} onClick={() => record('inviteAudio')} disabled={!!busy.inviteAudio || (rec && rec.path !== 'inviteAudio')}>{rec?.path === 'inviteAudio' ? '⏹ לעצור ולשמור' : '🎙️ להקליט הזמנה'}</button>
        <label className="btn" style={{ position: 'relative' }}>📎 קובץ<input type="file" accept="audio/*,.m4a,.mp3,.ogg,.opus,.wav" style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={(e) => e.target.files?.[0] && audioUpload(e.target.files[0], e.target.files[0].type || 'audio/mp4', 'inviteAudio')} /></label>
      </div>
      {busy.inviteAudio ? <p className="hint">מעלה…</p> : c.inviteAudio && <audio controls src={c.inviteAudio} />}

      <h2>2. 6 תחנות בדרך ⭐</h2>
      <p className="hint">כשמישהו מגיע לכוכב, המשחק עוצר ומראה את הרגע על המסך הגדול. אפשר תמונה <b>או</b> סרטון קצר (עד דקה, הכי טוב מוואטסאפ). לפי סדר הזמן.</p>
      {c.stops.map((it, i) => (
        <div key={i} className="item">
          <label className={'ph' + (busy[`stops.${i}.media`] ? ' busy' : '')}>
            {it.video ? <video src={it.video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : it.photo ? <img src={it.photo} alt="" /> : <span>＋ תמונה<br />או סרטון</span>}
            <input type="file" accept="image/*,video/*" onChange={(e) => up(`stops.${i}.media`, e.target.files?.[0], 'media')} />
          </label>
          <div className="fields">
            <input value={it.title} placeholder="כותרת קצרה" onChange={(e) => set(`stops.${i}.title`, e.target.value)} />
            <textarea value={it.text} placeholder="שורה-שתיים (לא חובה)" style={{ minHeight: 56 }} onChange={(e) => set(`stops.${i}.text`, e.target.value)} />
            {it.video && <button className="btn" onClick={() => set(`stops.${i}.video`, '', true)}>להסיר את הסרטון</button>}
          </div>
        </div>
      ))}

      <h2>3. פתק ההפתעה — השובר 💌</h2>
      <p className="hint">מופיע באמצע המשחק (משבצת 47, המתנה האדומה). אודיה פותחת אותו בטלפון ואז הוא מופיע גדול בטלוויזיה.</p>
      <Voucher g={c.gift} names={c.names} />
      <div className="item" style={{ marginTop: 10 }}>
        {Ph('gift.logo', c.gift.logo, 'לוגו')}
        <div className="fields">
          <input value={c.gift.salon} placeholder="שם המספרה" onChange={(e) => set('gift.salon', e.target.value)} />
          <input value={c.gift.title} placeholder="כותרת" onChange={(e) => set('gift.title', e.target.value)} />
          <input value={c.gift.service} placeholder="מה כולל" onChange={(e) => set('gift.service', e.target.value)} />
          <input value={c.gift.details} placeholder="פרטים (תאריך, שעה, טלפון)" onChange={(e) => set('gift.details', e.target.value)} />
          <input value={c.gift.valid} placeholder="בתוקף עד" onChange={(e) => set('gift.valid', e.target.value)} />
          <input value={c.gift.note} placeholder="משפט קטן" onChange={(e) => set('gift.note', e.target.value)} />
        </div>
      </div>

      <h2>4. הסוף 🎁</h2>
      <p className="hint">אחרי שאודיה עונה לשיחה ממך: המשפט הגדול, ההקלטה שלך מתנגנת, ובסוף מופיע הרמז למתנה.</p>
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
      <input value={c.hint} placeholder="למשל: תסתכלי בארון בכניסה, במדף העליון" onChange={(e) => set('hint', e.target.value)} />

      <h2>5. סרטון פתיחה (לא חובה) 🎬</h2>
      <p className="hint">אחרי שאתה עונה לשיחה יש פתיחה מונפשת עם התמונות של התחנות. אם תעלה כאן סרטון — הוא יתנגן קודם.</p>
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
