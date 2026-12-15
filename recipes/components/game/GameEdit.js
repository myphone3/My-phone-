'use client';
// דף עריכה (רק לדניאל): תמונות, טקסטים, הקלטה ורמז. נשמר בענן ומופיע מיד בטלוויזיה.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { getKitchenId } from '@/lib/local';
import { DEFAULTS, merge, loadGame, saveGame, uploadFile, roomOf } from '@/lib/game/data';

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

export default function GameEdit() {
  const [kid, setKid] = useState(undefined);
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState({});
  const [msg, setMsg] = useState('');
  const [dirty, setDirty] = useState(false);
  const [rec, setRec] = useState(null);
  const C = useRef(null);
  C.current = c;

  useEffect(() => {
    const id = getKitchenId();
    setKid(id);
    if (id) loadGame(id).then((d) => setC({ ...merge(d), secrets: d.secrets?.length ? d.secrets : DEFAULTS.secrets, prizes: d.prizes?.length ? d.prizes : DEFAULTS.prizes })).catch((e) => setMsg('שגיאה בטעינה: ' + e.message));
  }, []);

  const say = (m) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? '' : x)), 3500); };
  const save = async (next = C.current) => {
    try { await saveGame(kid, next); setDirty(false); say('✓ נשמר'); } catch (e) { say('לא נשמר: ' + e.message); }
  };
  // set('ladders.2.title', 'x')
  const set = (path, value, autosave) => {
    const next = structuredClone(C.current);
    const keys = path.split('.');
    let o = next; keys.slice(0, -1).forEach((k) => { o = o[k]; });
    o[keys.at(-1)] = value;
    setC(next); setDirty(true);
    if (autosave) save(next);
  };
  const photo = async (path, file) => {
    if (!file) return;
    setBusy((b) => ({ ...b, [path]: 1 }));
    try { const blob = await shrink(file); const url = await uploadFile(kid, blob, 'jpg', 'image/jpeg'); set(path, url, true); }
    catch (e) { say('ההעלאה נכשלה: ' + e.message); }
    setBusy((b) => ({ ...b, [path]: 0 }));
  };
  const audioUpload = async (blob, type) => {
    setBusy((b) => ({ ...b, audio: 1 }));
    try {
      const t = (type || 'audio/mp4').split(';')[0];
      const ext = t.includes('mpeg') ? 'mp3' : t.includes('ogg') || t.includes('opus') ? 'ogg' : t.includes('webm') ? 'webm' : t.includes('wav') ? 'wav' : 'm4a';
      const url = await uploadFile(kid, blob, ext, t === 'audio/x-m4a' || t === 'audio/m4a' ? 'audio/mp4' : t);
      set('audio', url, true);
    } catch (e) { say('ההעלאה נכשלה: ' + e.message); }
    setBusy((b) => ({ ...b, audio: 0 }));
  };
  const record = async () => {
    if (rec) { rec.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream); const parts = [];
      mr.ondataavailable = (e) => parts.push(e.data);
      mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRec(null); audioUpload(new Blob(parts, { type: mr.mimeType }), mr.mimeType); };
      mr.start(); setRec(mr);
    } catch { say('אין גישה למיקרופון'); }
  };
  const broadcast = async (channel, event, payload) => {
    const chan = supabase.channel(channel, { config: { broadcast: { self: false } } });
    await new Promise((res) => { const t = setTimeout(res, 4000); chan.subscribe((s) => { if (s === 'SUBSCRIBED') { clearTimeout(t); res(); } }); });
    for (let i = 0; i < 3; i++) { chan.send({ type: 'broadcast', event, payload }); await new Promise((r) => setTimeout(r, 500)); }
    supabase.removeChannel(chan);
  };
  const openTv = async () => { await save(); await broadcast('rc-k-' + kid, 'notice', { go: 'game' }); say('📺 נשלח לטלוויזיה'); };
  const reset = async () => { await broadcast('rc-game-' + roomOf(kid), 'reset', {}); say('🔄 המשחק התחיל מחדש'); };

  if (kid === undefined) return null;
  if (!kid) return <div className="g-ed"><h1>🎲 המשחק</h1><p>צריך לפתוח את הדף הזה בטלפון שבו מותקנת אפליקציית המתכונים (המחוברת לטלוויזיה).</p></div>;
  if (!c) return <div className="g-ed"><p>טוען…</p>{msg && <p>{msg}</p>}</div>;

  const Ph = ({ path, url, label = 'תמונה' }) => (
    <label className={'ph' + (busy[path] ? ' busy' : '')}>
      {url ? <img src={url} alt="" /> : <span>＋ {label}</span>}
      <input type="file" accept="image/*" onChange={(e) => photo(path, e.target.files?.[0])} />
    </label>
  );
  const Moments = ({ k, title, hint }) => (
    <>
      <h2>{title}</h2><p className="hint">{hint}</p>
      {c[k].map((it, i) => (
        <div key={i} className="item">
          <Ph path={`${k}.${i}.photo`} url={it.photo} />
          <div className="fields">
            <input value={it.title} placeholder="כותרת קצרה" onChange={(e) => set(`${k}.${i}.title`, e.target.value)} />
            <input value={it.text} placeholder="שורה אחת (לא חובה)" onChange={(e) => set(`${k}.${i}.text`, e.target.value)} />
          </div>
        </div>
      ))}
    </>
  );

  return (
    <div className="g-ed">
      <h1>🎲 סולמות וחבלים · עריכה</h1>
      <p className="hint">כל מה שתעלה כאן מופיע בטלוויזיה. תמונות נשמרות מיד, טקסטים — בלחיצה על "שמירה". בלי תמונה מופיע ציור במקומה.</p>
      <div className="row2">
        <button className="btn primary" onClick={openTv}>📺 לפתוח בטלוויזיה</button>
        <a className="btn" href={`/game?k=${kid}`} target="_blank" rel="noreferrer">👀 תצוגה כאן</a>
        <button className="btn" onClick={reset}>🔄 משחק חדש</button>
      </div>

      <h2>1. השמות והתמונות לשיחה</h2>
      <p className="hint">בהתחלה מופיעה שיחה נכנסת ממנה (17.12.2023), ובסוף שיחה ממך.</p>
      {[0, 1].map((p) => (
        <div key={p} className="item">
          <Ph path={`photos.${p}`} url={c.photos[p]} label={p ? 'תמונה שלך' : 'תמונה שלה'} />
          <div className="fields"><input value={c.names[p]} onChange={(e) => set(`names.${p}`, e.target.value)} /></div>
        </div>
      ))}

      <h2>2. פולארואידים ליד הלוח</h2>
      <p className="hint">6 תמונות יפות שלכם, ריבועיות זה הכי טוב.</p>
      <div className="grid6">{c.polaroids.map((u, i) => <Ph key={i} path={`polaroids.${i}`} url={u} />)}</div>

      {Moments({ k: 'ladders', title: '3. סולמות — רגעים יפים 🪜', hint: 'מהראשון (משבצת 4) עד האחרון (74). כדאי לפי הסדר של הזמן.' })}
      {Moments({ k: 'snakes', title: '4. נחשים — פדיחות מצחיקות 🐍', hint: 'רגעים מצחיקים שמחזירים אחורה. בלי תמונה — יופיע ציור.' })}

      <h2>5. כרטיסים סודיים 💌</h2>
      <p className="hint">מופיעים רק בטלפון של מי שנחת על המעטפה. אפשר גם כרטיס שמקדם או מחליף מקומות.</p>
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

      <h2>6. פרסים למנצח 🏆</h2>
      {c.prizes.map((p, i) => (
        <div key={i} className="row2" style={{ marginBottom: 8 }}>
          <input value={p} style={{ flex: 4 }} onChange={(e) => set(`prizes.${i}`, e.target.value)} />
          <button className="btn" onClick={() => set('prizes', c.prizes.filter((_, j) => j !== i))}>🗑</button>
        </div>
      ))}
      <button className="btn" onClick={() => set('prizes', [...c.prizes, ''])}>＋ פרס</button>

      <h2>7. הסוף 🎁</h2>
      <p className="hint">אחרי שאודיה עונה לשיחה ממך: המשפט הגדול, ההקלטה שלך מתנגנת, ובסוף מופיע הרמז למתנה.</p>
      <label className="f">המשפט הגדול</label>
      <input value={c.finalTitle} onChange={(e) => set('finalTitle', e.target.value)} />
      <label className="f">כמה שורות מתחת (לא חובה)</label>
      <textarea value={c.finalText} onChange={(e) => set('finalText', e.target.value)} />
      <label className="f">ההקלטה שלך</label>
      <div className="row2">
        <button className={'btn' + (rec ? ' rec' : '')} onClick={record} disabled={busy.audio}>{rec ? '⏹ לעצור ולשמור' : '🎙️ להקליט עכשיו'}</button>
        <label className="btn" style={{ position: 'relative' }}>📎 לבחור קובץ<input type="file" accept="audio/*,.m4a,.mp3,.ogg,.opus,.wav" style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={(e) => e.target.files?.[0] && audioUpload(e.target.files[0], e.target.files[0].type || 'audio/mp4')} /></label>
      </div>
      {busy.audio ? <p className="hint">מעלה…</p> : c.audio && <audio controls src={c.audio} />}
      <label className="f">הרמז למתנה</label>
      <input value={c.hint} placeholder="למשל: תסתכלי בארון בכניסה, במדף העליון" onChange={(e) => set('hint', e.target.value)} />

      <div className="bar">
        <button className="btn primary" onClick={() => save()} disabled={!dirty}>{dirty ? '💾 שמירה' : '✓ שמור'}</button>
        {msg && <span style={{ alignSelf: 'center' }}>{msg}</span>}
      </div>
    </div>
  );
}
