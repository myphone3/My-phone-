'use client';
// שליחים: שם, טלפון, תיאור — חיוג / וואטסאפ בלחיצה, וסידור לפי הסדר שבוחרים
import { useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import { api, errText } from '@/lib/api';
import { telHref, waHref, copyText } from '@/lib/kb';
import { Truck } from 'lucide-react';

export default function CouriersTab({ ctx }) {
  const list = ctx.couriers;
  const [sorting, setSorting] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { ctx.loadCouriers(); }, []); // eslint-disable-line
  if (!list) return <div className="empty"><div className="spin" style={{ margin: 'auto' }} /></div>;

  async function move(i, d) {
    const j = i + d;
    if (busy || j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    ctx.setCouriers(n);
    setBusy(true);
    try { await api.sortCouriers(ctx.shopId, n.map((x) => x.id)); } catch (e) { ctx.toast(errText(e)); ctx.loadCouriers(); }
    setBusy(false);
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 2 }}>
        <div className="muted grow">השליחים שעובדים עם החנות</div>
        {list.length > 1 && <button className="btn sm" onClick={() => setSorting((s) => !s)}>{sorting ? '✓ סיום' : '↕ סידור'}</button>}
      </div>
      {!list.length && <div className="empty"><div className="e"><Truck size={40} /></div>עוד אין שליחים — הוסיפו את הראשון</div>}
      <div className="cr-list">
        {list.map((x, i) => (
          <div key={x.id} className="cr card">
            <div className="row">
              <div className="cr-av"><Truck size={24} /></div>
              <div className="grow" style={{ minWidth: 0 }}>
                <b className="cr-nm">{x.name}</b>
                {x.phone && <div className="cr-tel mono">{x.phone}</div>}
              </div>
              {sorting ? (
                <div className="cr-arr">
                  <button className="btn sm" disabled={i === 0 || busy} onClick={() => move(i, -1)} aria-label="למעלה">▲</button>
                  <button className="btn sm" disabled={i === list.length - 1 || busy} onClick={() => move(i, 1)} aria-label="למטה">▼</button>
                </div>
              ) : <button className="btn sm" onClick={() => ctx.open({ t: 'courier-edit', id: x.id })} aria-label="עריכה">✏️</button>}
            </div>
            {x.descr && <div className="cr-ds">{x.descr}</div>}
            {!sorting && x.phone && (
              <div className="cr-acts">
                <a className="btn" href={telHref(x.phone)}>📞 חיוג</a>
                <a className="btn cr-wa" href={waHref('', x.phone)} target="_blank" rel="noreferrer">💬 וואטסאפ</a>
                <button className="btn" onClick={() => copyText(x.phone).then(() => ctx.toast('המספר הועתק'))} aria-label="העתקת המספר">⧉</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {!sorting && <button className="sup-row add" onClick={() => ctx.open({ t: 'courier-edit' })}>➕ שליח חדש</button>}
    </>
  );
}

// הוספה / עריכה: שם, טלפון, תיאור
export function CourierEdit({ ctx, id }) {
  const x = id ? (ctx.couriers || []).find((y) => y.id === id) : null;
  const [name, setName] = useState(x?.name || '');
  const [phone, setPhone] = useState(x?.phone || '');
  const [descr, setDescr] = useState(x?.descr || '');
  const [busy, setBusy] = useState(false);
  async function save() {
    const nm = name.trim();
    if (!nm) { ctx.toast('צריך שם לשליח'); return; }
    setBusy(true);
    try {
      const r = await api.saveCourier(ctx.shopId, { ...(x ? { id: x.id } : {}), name: nm, phone: phone.trim(), descr: descr.trim() });
      ctx.applyCourier(r);
      ctx.toast(x ? '✓ נשמר' : `✓ ${nm} נוסף`);
      ctx.close();
    } catch (e) { ctx.toast(errText(e)); setBusy(false); }
  }
  async function del() {
    if (!confirm(`למחוק את "${x.name}"?`)) return;
    try { await api.deleteCourier(ctx.shopId, x.id); ctx.removeCourier(x.id); ctx.close(); } catch (e) { ctx.toast(errText(e)); }
  }
  return (
    <Sheet onClose={ctx.close}>
      <div className="sheet-head"><h2>{x ? '✏️ עריכת שליח' : '➕ שליח חדש'}</h2><button className="icon-btn" onClick={ctx.close} aria-label="סגירה">✕</button></div>
      <label className="cr-lbl" htmlFor="cr-name">שם</label>
      <input id="cr-name" className="input" placeholder="למשל: שליח צפון" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus={!x} />
      <label className="cr-lbl" htmlFor="cr-phone">טלפון</label>
      <input id="cr-phone" className="input" type="tel" inputMode="tel" dir="ltr" style={{ textAlign: 'right' }} placeholder="050-000-0000" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} />
      <label className="cr-lbl" htmlFor="cr-descr">תיאור</label>
      <textarea id="cr-descr" className="input" rows={4} style={{ height: 'auto', padding: '10px 14px' }} placeholder="אזורים, ימים, שעות, מחיר…" value={descr} onChange={(e) => setDescr(e.target.value)} maxLength={1000} />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary big grow" disabled={busy} onClick={save}>{busy ? 'שומר…' : 'שמירה'}</button>
        {x && <button className="btn big" onClick={del} aria-label="מחיקה">🗑️</button>}
      </div>
    </Sheet>
  );
}
