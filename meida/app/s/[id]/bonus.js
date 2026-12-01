'use client';
import { useEffect, useState } from 'react';
import { api, errText } from '@/lib/api';
import { timeAgo } from '@/lib/kb';

// לשונית בונוסים: מנהל רואה את הדוח של כל הצוות, עובד רואה רק את עצמו (השרת מחזיר לו רק את השורה שלו)
const BONUS_APP = 'https://newphone-bonus.vercel.app';
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const monthLabel = (k) => { const [y, m] = String(k).split('-'); return `${MONTHS[+m - 1] || ''} ${y}`; };
const ils = (n) => '₪' + Number(n || 0).toLocaleString('he-IL');
const num = (n) => Number(n || 0).toLocaleString('he-IL');
const norm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();
const when = (iso) => { try { const d = new Date(iso); return d.toLocaleDateString('he-IL') + ' · ' + d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

function Connect({ ctx, has }) {
  const [busy, setBusy] = useState(false);
  async function go(fresh) {
    if (fresh && !confirm('ליצור קישור חדש? הקישור הקודם יפסיק לעבוד, ויהיה צריך לחבר שוב את יומן הבונוסים.')) return;
    setBusy(true);
    try {
      const t = await api.bonusLink(ctx.shopId, fresh);
      location.href = `${BONUS_APP}/?meida=${encodeURIComponent(t)}`;
    } catch (e) { ctx.toast(errText(e)); setBusy(false); }
  }
  return (
    <div className="card pad" style={{ marginTop: 12 }}>
      <b>🔗 חיבור ליומן הבונוסים</b>
      <div className="muted small" style={{ marginTop: 4 }}>
        {has ? 'יומן הבונוסים כבר שולח לכאן. אפשר לחבר שוב (למשל מטלפון אחר של המנהל).'
          : 'לוחצים, נפתח יומן הבונוסים (מחוברים שם כמנהל הצוות), והחיבור נשמר. מאז היומן מעדכן כאן לבד, ובתחילת כל חודש מבקש להוסיף את הקופה ולאשר את החודש הקודם.'}
      </div>
      <div className="row wrap-row" style={{ marginTop: 10 }}>
        <button className="btn primary" disabled={busy} onClick={() => go(false)}>{busy ? 'פותח…' : has ? 'חיבור שוב' : 'חבר את יומן הבונוסים'}</button>
        {has && <button className="btn sm" disabled={busy} onClick={() => go(true)}>קישור חדש</button>}
      </div>
    </div>
  );
}

function Employees({ list, by, who, onLink }) {
  const [open, setOpen] = useState('');
  const sorted = [...list].sort((a, b) => (by === 'cnt' ? b.cnt - a.cnt || b.total - a.total : b.total - a.total));
  if (!sorted.length) return <div className="muted center" style={{ padding: 20 }}>אין עובדים בדוח הזה.</div>;
  return sorted.map((e, i) => {
    const key = (e.name || '') + i;
    return (
      <div className="card bn-emp" key={key}>
        <button className="bn-emp-h" onClick={() => setOpen(open === key ? '' : key)} aria-expanded={open === key}>
          <span className="avatar">{(e.name || '?').charAt(0)}</span>
          <span className="grow" style={{ minWidth: 0 }}>
            <b>{e.name || 'עובד'}</b>
            <div className="muted small">{num(e.cnt)} בונוסים{e.ultra ? ` · ${num(e.ultra)} אולטרה` : ''}</div>
            {who && (linked(who, e.name)
              ? <div className="muted small">👤 {linked(who, e.name).name || 'עובד'} רואה את זה</div>
              : <div className="small bn-nolink">🔗 לא מחובר לעובד באפליקציה · לחבר</div>)}
          </span>
          <span className="bn-sum">
            <b>{by === 'cnt' ? `${num(e.cnt)} יח׳` : ils(e.total)}</b>
            {e.paid ? <span className="bn-pill">💸 שולם</span> : e.approved ? <span className="bn-pill">✓ אושר</span> : e.cnt && e.approved === false ? <span className="bn-pill wait">לא אושר</span> : null}
          </span>
        </button>
        {open === key && (
          <div className="bn-det">
            {who && (
              <label className="bn-link">
                <span className="muted small">מי העובד באפליקציה?</span>
                <select value={linked(who, e.name)?.user_id || ''} onChange={(ev) => onLink(e.name, ev.target.value)}>
                  <option value="">— לא מחובר —</option>
                  {who.map((w) => <option key={w.user_id} value={w.user_id}>{w.name || 'עובד'}{w.bonus_name && norm(w.bonus_name) !== norm(e.name) ? ` (מחובר ל${w.bonus_name})` : ''}</option>)}
                </select>
              </label>
            )}
            {by === 'cnt' && <div className="bn-r"><b>סה״כ</b><span /><b>{ils(e.total)}</b></div>}
            {(e.cats || []).map((c) => <div className="bn-r" key={c.name}><span>{c.name}</span><span>{num(c.n)} יח׳</span><span>{ils(c.sum)}</span></div>)}
            {(e.types || []).length > 0 && <div className="muted small" style={{ marginTop: 4 }}>מה מכר</div>}
            {(e.types || []).map((t) => <div className="bn-r" key={t.cat + t.name}><span>{t.name} <span className="muted small">· {t.cat}</span></span><span>{num(t.n)} יח׳</span><span>{ils(t.sum)}</span></div>)}
          </div>
        )}
      </div>
    );
  });
}

const linked = (who, name) => who.find((w) => w.bonus_name && norm(w.bonus_name) === norm(name));

function Types({ list }) {
  if (!list.length) return <div className="muted center" style={{ padding: 20 }}>אין נתונים.</div>;
  const max = list[0].sum || 1;
  return (
    <div className="card pad" style={{ display: 'grid', gap: 10 }}>
      {list.map((t) => (
        <div key={t.cat + t.name}>
          <div className="bn-r"><span>{t.name} <span className="muted small">· {t.cat}</span></span><span>{num(t.n)} יח׳</span><b>{ils(t.sum)}</b></div>
          <div className="bn-bar"><i style={{ width: Math.max(3, Math.round(t.sum / max * 100)) + '%' }} /></div>
        </div>
      ))}
    </div>
  );
}

export default function BonusTab({ ctx }) {
  return ctx.isAdmin ? <TeamBonus ctx={ctx} /> : <MyBonus ctx={ctx} />;
}

// ===== מנהל: כל הצוות =====
function TeamBonus({ ctx }) {
  const [list, setList] = useState(null);
  const [who, setWho] = useState(null);
  const [err, setErr] = useState('');
  const [i, setI] = useState(0);
  const [by, setBy] = useState('emp');
  useEffect(() => {
    api.bonusList(ctx.shopId).then((l) => setList(l || [])).catch((e) => { setErr(errText(e)); setList([]); });
    api.bonusWho(ctx.shopId).then((w) => setWho(w || [])).catch(() => {});
  }, [ctx.shopId]);
  async function onLink(name, user) {
    try { setWho(await api.bonusAssign(ctx.shopId, name, user)); ctx.toast(user ? 'חובר ✓ — עכשיו הוא רואה את הבונוסים שלו' : 'נותק'); }
    catch (e) { ctx.toast(errText(e)); }
  }

  if (list === null) return <div className="muted center" style={{ padding: 30 }}>טוען…</div>;
  const r = list[i];
  const d = r?.data || {};
  const cats = d.cats || [];
  return (
    <>
      {err && <div className="err">{err}</div>}
      {!r ? (
        <div className="card pad center"><b>עוד לא הגיע דוח</b><div className="muted small" style={{ marginTop: 4 }}>אחרי החיבור, הדוח יופיע כאן בפעם הבאה שיומן הבונוסים ייפתח, ויתעדכן לבד.</div></div>
      ) : (
        <>
          <div className="card bn-mon">
            <button className="icon-btn" disabled={i >= list.length - 1} onClick={() => setI(i + 1)} aria-label="חודש קודם">›</button>
            <span className="center"><b>{monthLabel(r.month)}</b>{d.team && <div className="muted small">{d.team}</div>}</span>
            <button className="icon-btn" disabled={i === 0} onClick={() => setI(i - 1)} aria-label="חודש הבא">‹</button>
          </div>
          {d.status === 'live' ? (
            <div className="card bn-live"><span className="bn-dot" /><span className="grow"><b>מתעדכן אוטומטית</b><div className="muted small">עודכן {timeAgo(r.sent_at)} מיומן הבונוסים · עוד לא סופי{r.month < new Date().toISOString().slice(0, 7) ? ' · מחכה לאישור עם הקופה' : ''}</div></span></div>
          ) : (
            <div className="card bn-live final"><span className="bn-dot" /><span className="grow"><b>סופי ✓</b><div className="muted small">אושר {when(r.sent_at)}{r.sent_by ? ` ע״י ${r.sent_by}` : ''}{d.reg_cnt ? ` · כולל ${num(d.reg_cnt)} מכשירים מהקופה` : ''}</div></span></div>
          )}
          <div className="bn-kpis">
            <div className="card bn-kpi"><b>{ils(d.total)}</b><span className="muted small">סה״כ</span></div>
            <div className="card bn-kpi"><b>{num(d.cnt)}</b><span className="muted small">בונוסים</span></div>
            <div className="card bn-kpi"><b>{num(d.ultra)}</b><span className="muted small">אולטרה</span></div>
          </div>
          {cats.length > 0 && (
            <div className="card pad" style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
              {cats.map((c) => <div className="bn-r" key={c.name}><span>{c.name}</span><span>{num(c.n)} יח׳</span><b>{ils(c.sum)}</b></div>)}
            </div>
          )}
          <div className="seg">
            <button className={by === 'emp' ? 'on' : ''} onClick={() => setBy('emp')}>לפי עובד</button>
            <button className={by === 'cnt' ? 'on' : ''} onClick={() => setBy('cnt')}>לפי כמות</button>
            <button className={by === 'type' ? 'on' : ''} onClick={() => setBy('type')}>לפי סוג</button>
          </div>
          <div className="h2">{by === 'type' ? 'מה הכי נמכר' : by === 'cnt' ? 'לפי כמות בונוסים (לחיצה = פירוט)' : 'עובדים (לחיצה = פירוט)'}</div>
          {by !== 'type' && <div className="muted small" style={{ margin: '-4px 2px 8px' }}>כל עובד רואה בלשונית הזו רק את הבונוסים שלו.</div>}
          {by === 'type' ? <Types list={d.types || []} /> : <Employees list={d.members || []} by={by} who={who} onLink={onLink} />}
          <div className="muted small center" style={{ marginTop: 10 }}>{d.status === 'live' ? 'עדכון אחרון' : 'אושר'} {when(r.sent_at)}{r.sent_by ? ` · ${r.sent_by}` : ''} מיומן הבונוסים</div>
        </>
      )}
      <Connect ctx={ctx} has={list.length > 0} />
    </>
  );
}

// ===== עובד: רק אני =====
function MyBonus({ ctx }) {
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const [i, setI] = useState(0);
  useEffect(() => { api.bonusMine(ctx.shopId).then((x) => setR(x || { months: [] })).catch((e) => { setErr(errText(e)); setR({ months: [] }); }); }, [ctx.shopId]);
  if (r === null) return <div className="muted center" style={{ padding: 30 }}>טוען…</div>;
  const months = (r.months || []).filter((m) => m.me);
  if (!r.name || !months.length) return (
    <>
      {err && <div className="err">{err}</div>}
      <div className="card pad center" style={{ marginTop: 8 }}>
        <div style={{ fontSize: 34 }}>💰</div>
        <b>{r.name ? 'עוד אין לך בונוסים בדוח' : 'עוד לא מחובר לדוח הבונוסים'}</b>
        <div className="muted small" style={{ marginTop: 4 }}>{r.name ? 'כשתירשם מכירה ביומן הבונוסים, היא תופיע כאן.' : 'המנהל צריך לחבר אותך פעם אחת (בלשונית הבונוסים שלו). אחרי זה תראה כאן את הבונוסים שלך.'}</div>
      </div>
      <div className="card bn-lock">🔒 רק אתה והמנהל רואים את המספרים שלך.</div>
    </>
  );
  const m = months[Math.min(i, months.length - 1)];
  const e = m.me;
  const first = (ctx.myName || '').split(' ')[0];
  const pill = e.paid ? <span className="bn-pill">💸 שולם</span> : e.approved ? <span className="bn-pill">✓ אושר</span> : <span className="bn-pill wait">{m.status === 'live' ? 'מתעדכן' : 'עוד לא אושר'}</span>;
  return (
    <>
      {err && <div className="err">{err}</div>}
      <div className="card bn-mon">
        <button className="icon-btn" disabled={i >= months.length - 1} onClick={() => setI(i + 1)} aria-label="חודש קודם">›</button>
        <b>{monthLabel(m.month)}</b>
        <button className="icon-btn" disabled={i === 0} onClick={() => setI(i - 1)} aria-label="חודש הבא">‹</button>
      </div>
      <div className="card bn-me">
        <div className="muted small">{first ? `${first}, ` : ''}{i === 0 && m.month === new Date().toISOString().slice(0, 7) ? 'החודש צברת' : 'בחודש הזה צברת'}</div>
        <div className="bn-big">{ils(e.total)}</div>
        <div className="muted small">{num(e.cnt)} בונוסים{e.ultra ? ` · ${num(e.ultra)} אולטרה` : ''} · {pill}</div>
        {m.status === 'live' && <div className="muted small" style={{ marginTop: 4 }}>עודכן {timeAgo(m.sent_at)}</div>}
      </div>
      {((e.cats || []).length > 0 || (e.types || []).length > 0) && <div className="h2">פירוט</div>}
      {(e.cats || []).length > 0 && (
        <div className="card pad" style={{ display: 'grid', gap: 6, marginBottom: 8 }}>
          {e.cats.map((c) => <div className="bn-r" key={c.name}><span>{c.name}</span><span>{num(c.n)} יח׳</span><b>{ils(c.sum)}</b></div>)}
        </div>
      )}
      {(e.types || []).length > 0 && (
        <details className="card pad">
          <summary className="muted small">מה מכרתי ({e.types.length})</summary>
          <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
            {e.types.map((t) => <div className="bn-r" key={t.cat + t.name}><span>{t.name} <span className="muted small">· {t.cat}</span></span><span>{num(t.n)} יח׳</span><span>{ils(t.sum)}</span></div>)}
          </div>
        </details>
      )}
      {months.length > 1 && (
        <>
          <div className="h2">כל החודשים</div>
          <div className="card pad" style={{ display: 'grid', gap: 8 }}>
            {months.map((x, k) => (
              <button key={x.month} className={'bn-r bn-mrow' + (k === i ? ' on' : '')} onClick={() => { setI(k); window.scrollTo(0, 0); }}>
                <span>{monthLabel(x.month)}</span><span>{num(x.me.cnt)} יח׳</span><b>{ils(x.me.total)}{x.me.paid ? ' 💸' : x.me.approved ? ' ✓' : ''}</b>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="card bn-lock">🔒 רק אתה והמנהל רואים את המספרים שלך. בונוסים של עובדים אחרים לא מוצגים.</div>
    </>
  );
}
