'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Sheet from '@/components/Sheet';
import CoLogo from '@/components/CoLogo';
import Pic from '@/components/Pic';
import DrawPic from '@/components/DrawPic';
import { SeenLine } from '@/components/Seen';
import { api, errText } from '@/lib/api';
import { STOCK_ST, LAB_PARTS, labPart, labDevice, stockSt, norm, timeAgo, waHref } from '@/lib/kb';
import { useSite, searchSite, siteCompany } from '@/lib/site';

const OPEN = ['out', 'low'];
const placeOf = (x) => (x.place === 'lab' ? 'lab' : 'shop');
const qtyTxt = (x) => (x.qty ? ` — כמות: ${x.qty}` : '');
const PLACE_KEY = 'kb-stock-place';
export const FOCUS_KEY = 'kb-stock-focus';
const dayMs = 86400000;
// חלקים שהעובדים כתבו בעצמם ("אחר") מופיעים אחרי הקבועים
const partPos = (k) => { const i = LAB_PARTS.findIndex((p) => p.k === k); return i < 0 ? 99 : i; };
const freeParts = (stock) => [...new Set(stock.filter((x) => placeOf(x) === 'lab' && x.part && partPos(x.part) === 99).map((x) => x.part))];

// כמות — לא חובה. לוחצים "הוספת כמות" ומופיע + / −
function QtyPicker({ qty, setQty }) {
  if (!qty) return <button className="btn dashed" onClick={() => setQty(1)}>➕ הוספת כמות</button>;
  return (
    <div className="stepper">
      <button className="btn" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="פחות">−</button>
      <b>{qty}</b>
      <button className="btn" onClick={() => setQty(Math.min(999, qty + 1))} aria-label="יותר">+</button>
      <button className="btn sm" style={{ marginInlineStart: 6 }} onClick={() => setQty(null)}>בלי כמות</button>
    </div>
  );
}

// מוצרים מהאתר שמתאימים למה שהוקלד. רק קוראים מהאתר, לא משנים בו כלום
function SiteResults({ items, onPick }) {
  if (!items.length) return null;
  return (
    <div className="site-res">
      <div className="muted small">מהאתר: לחיצה ממלאת שם, חברה ותמונה</div>
      <div className="sl-list">
        {items.map((p) => (
          <button key={p.id} type="button" className="site-r" onClick={() => onPick(p)}>
            <span className="site-ph"><Pic src={p.img} alt={<DrawPic name={p.name} />} /></span>
            <span className="grow"><b>{p.name}</b>{p.brand && <small>{p.brand}</small>}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// חברה מהאתר שעוד לא קיימת באפליקציה — נוצרת עם הלוגו שלה
async function makeCompany(ctx, fresh) {
  const t = await api.saveTag(ctx.shopId, { kind: 'company', name: fresh.name, logo_url: fresh.logo });
  ctx.applyTags([t]);
  return t.id;
}

// מוצר שכבר רשום בלי תמונה: בוחרים אותו מהאתר והפרטים מתמלאים
export function StockSite({ ctx, id }) {
  const x = ctx.stock.find((y) => y.id === id);
  const site = useSite();
  const [q, setQ] = useState(x?.name || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const items = useMemo(() => searchSite(site, q, 12), [site, q]);
  if (!x) return null;
  async function pick(p) {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const c = siteCompany(ctx.companies, p, site);
      const co = c?.id || (c?.fresh ? await makeCompany(ctx, c.fresh) : '');
      const r = await api.saveStock(ctx.shopId, { id: x.id, status: x.status, name: p.name, photo: p.img, ...(co ? { company_id: co } : {}) });
      ctx.apply('stock', r); ctx.toast('הפרטים הושלמו ✓'); ctx.close();
    } catch (e) { setErr(errText(e)); setBusy(false); }
  }
  return (
    <Sheet onClose={() => !busy && ctx.close()}>
      <div className="sheet-head"><h2>🌐 השלמה מהאתר</h2><button className="icon-btn" onClick={ctx.close} aria-label="סגירה">✕</button></div>
      <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש באתר…" />
      {err && <div className="err">{err}</div>}
      {busy ? <div className="empty">שומר…</div> : <SiteResults items={items} onPick={pick} />}
      {!busy && !items.length && <div className="empty">{site.length ? 'לא נמצא באתר. נסו מילה אחרת, למשל רק את הדגם' : 'טוען את המוצרים מהאתר…'}</div>}
    </Sheet>
  );
}

const orderedWord = (shop) => { const l = stockSt('ordered', shop).label; return l === 'הוזמן' ? 'הזמנתי' : l; };

// רשימה צמודה: שורה דקה לכל מוצר, כפתור מהיר בצד, לחיצה פותחת את כל הפרטים
export default function StockTab({ ctx }) {
  const [f, setF] = useState('open');
  const place = ctx.stockPlace === 'lab' ? 'lab' : 'shop';
  const [part, setPart] = useState('');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState('');
  const lab = place === 'lab';
  const mine = useMemo(() => ctx.stock.filter((x) => placeOf(x) === place), [ctx.stock, place]);
  const inF = (x) => (f === 'open' ? OPEN.includes(x.status) : f === 'ordered' ? x.status === 'ordered' : x.status === 'arrived');
  const w = norm(q);
  const list = useMemo(() => mine.filter((x) => inF(x) && (!lab || !part || labPart(x.part).k === part) && (!w || norm(x.name + ' ' + (x.device || '')).includes(w)))
    .sort((a, b) => OPEN.indexOf(a.status) - OPEN.indexOf(b.status) || new Date(b.updated_at) - new Date(a.updated_at)), [mine, f, part, w]); // eslint-disable-line
  // קבוצות: בחנות לפי חברה, במעבדה לפי סוג חלק
  const groups = useMemo(() => {
    const g = new Map();
    for (const x of list) {
      const k = lab ? labPart(x.part).k : (x.company_id && ctx.tagsById[x.company_id] ? x.company_id : '');
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(x);
    }
    const keys = [...g.keys()];
    if (lab) keys.sort((a, b) => partPos(a) - partPos(b) || a.localeCompare(b, 'he'));
    else keys.sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || g.get(b).length - g.get(a).length);
    return keys.map((k) => [k, g.get(k)]);
  }, [list, lab, ctx.tagsById]);
  const cnt = (s) => mine.filter((x) => (s === 'open' ? OPEN.includes(x.status) : x.status === s)).length;
  useEffect(() => { ctx.markSeen('stock', ctx.stock.filter((x) => x.status !== 'arrived'), 'created_by'); }, [ctx.stock.length]); // eslint-disable-line
  // מעבר בין מלאי חנות למלאי מעבדה מנקה את הסינון (חוץ מכניסה מהתראה)
  const keepRef = useRef(false);
  const placeRef = useRef(place); placeRef.current = place;
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) { firstRef.current = false; return; }
    if (keepRef.current) { keepRef.current = false; return; }
    setOpenId(''); setPart(''); setQ('');
  }, [place]);
  // נפתח מהתראה: עוברים לפריט, פותחים ומדגישים אותו
  const [hl, setHl] = useState('');
  const stockRef = useRef(ctx.stock); stockRef.current = ctx.stock;
  useEffect(() => {
    const go = () => {
      let id = ''; try { id = sessionStorage.getItem(FOCUS_KEY) || ''; } catch {}
      const x = id && stockRef.current.find((y) => y.id === id);
      if (!x) return;
      try { sessionStorage.removeItem(FOCUS_KEY); } catch {}
      if (placeOf(x) !== placeRef.current) { keepRef.current = true; ctx.setStockPlace(placeOf(x)); }
      setPart(''); setQ('');
      setF(OPEN.includes(x.status) ? 'open' : x.status === 'ordered' ? 'ordered' : 'arrived');
      setHl(id); setOpenId(id);
      setTimeout(() => document.getElementById('st-' + id)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
      setTimeout(() => setHl(''), 4000);
    };
    go();
    window.addEventListener(FOCUS_KEY, go);
    return () => window.removeEventListener(FOCUS_KEY, go);
  }, []); // eslint-disable-line

  async function set(x, status) {
    try { const r = await api.saveStock(ctx.shopId, { id: x.id, status }); ctx.apply('stock', r); ctx.toast(status === 'arrived' ? 'סומן שהגיע ✓' : status === 'ordered' ? 'סומן שהוזמן' : 'חזר לחסר'); }
    catch (e) { ctx.toast(errText(e)); }
  }
  async function del(x) {
    if (!confirm(`למחוק את "${x.name}" מהרשימה?`)) return;
    try { await api.deleteStock(ctx.shopId, x.id); ctx.apply('stock', { ...x, deleted_at: new Date().toISOString() }); setOpenId(''); } catch (e) { ctx.toast(errText(e)); }
  }
  const quick = (x) => {
    const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
    if (OPEN.includes(x.status)) return <button className="sl-qa ord" onClick={stop(() => set(x, 'ordered'))}>{orderedWord(ctx.shop)}</button>;
    if (x.status === 'ordered') return <button className="sl-qa arr" onClick={stop(() => ctx.open({ t: 'arrive', id: x.id }))}>✓ {stockSt('arrived', ctx.shop).label}</button>;
    return <button className="sl-qa back" onClick={stop(() => set(x, 'out'))}>↩ חסר</button>;
  };
  const groupHead = (k, n) => {
    if (lab) { const p = labPart(k); return <>{p.e} {p.many} · {n}</>; }
    const co = ctx.tagsById[k];
    return co ? <><CoLogo co={co} size={16} /> {co.name} · {n}</> : <>בלי חברה · {n}</>;
  };
  return (
    <>
      <div className="sl-bar">
        <button className="sl-ib" onClick={() => ctx.open({ t: 'month' })}>📊 חודשי</button>
        <button className="sl-ib" onClick={() => ctx.open({ t: 'supplier', place })}>📤 לספק</button>
        <span className="grow" />
        <button className="sl-ib add" onClick={() => ctx.open({ t: 'report', place })}>➕ {lab ? 'חסר למעבדה' : 'דיווח חוסר'}</button>
      </div>
      <input className="input sl-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 חיפוש מוצר…" />
      <div className="sl-seg">
        <button className={f === 'open' ? 'on' : ''} onClick={() => setF('open')}>חסר ({cnt('open')})</button>
        <button className={f === 'ordered' ? 'on' : ''} onClick={() => setF('ordered')}>{stockSt('ordered', ctx.shop).label} ({cnt('ordered')})</button>
        <button className={f === 'arrived' ? 'on' : ''} onClick={() => setF('arrived')}>{stockSt('arrived', ctx.shop).label} ({cnt('arrived')})</button>
      </div>
      {lab && (
        <div className="chips" style={{ paddingBottom: 0 }}>
          <button className={'chip' + (!part ? ' on' : '')} onClick={() => setPart('')}>הכל</button>
          {[...LAB_PARTS, ...freeParts(mine).map(labPart)].map((p) => { const n = mine.filter((x) => labPart(x.part).k === p.k && inF(x)).length; if (!n && part !== p.k) return null; return <button key={p.k} className={'chip' + (part === p.k ? ' on' : '')} onClick={() => setPart(part === p.k ? '' : p.k)}>{p.e} {p.many}{n > 0 && <span className="n"> {n}</span>}</button>; })}
        </div>
      )}
      {!list.length && <div className="empty"><div className="e">✅</div>{q ? 'לא נמצא' : f === 'open' ? 'שום דבר לא חסר' : 'אין כאן כלום'}</div>}
      {groups.map(([k, items]) => (
        <div key={k || 'none'}>
          <div className="sl-grp">{groupHead(k, items.length)}</div>
          <div className="sl-list">
            {items.map((x) => {
              const st = stockSt(x.status, ctx.shop);
              const co = ctx.tagsById[x.company_id];
              const isOpen = openId === x.id;
              return (
                <div key={x.id} id={'st-' + x.id} className={'sl-it' + (isOpen ? ' open' : '') + (hl === x.id ? ' hl' : '')}>
                  <div className="sl-r" onClick={() => setOpenId(isOpen ? '' : x.id)}>
                    <span className={'sl-dot ' + st.cls} />
                    <span className="sl-ic"><Pic src={x.photo} alt={<DrawPic name={x.name} part={x.part} />} /></span>
                    {lab ? <span className="sl-nm two"><b>{labDevice(x) || x.name}</b>{labDevice(x) && <small>{labPart(x.part).label}</small>}</span> : <span className="sl-nm">{x.name}</span>}
                    {x.qty ? <span className="sl-q">{x.qty}</span> : null}
                    {quick(x)}
                  </div>
                  {isOpen && (
                    <div className="sl-det">
                      {x.photo ? <a href={x.photo} target="_blank" rel="noreferrer"><Pic className="sl-ph" src={x.photo} alt={<span className="sl-ph draw"><DrawPic name={x.name} part={x.part} /></span>} /></a> : <div className="sl-ph draw"><DrawPic name={x.name} part={x.part} /></div>}
                      <div className="sl-kv">
                        <span>מצב</span><b><span className={'pill ' + st.cls}>{st.e} {st.label}</span></b>
                        {co && <><span>חברה</span><b>{co.name}</b></>}
                        {lab && labDevice(x) && <><span>מכשיר</span><b>{labDevice(x)}</b></>}
                        {lab && <><span>מוצר</span><b>{labPart(x.part).e} {labPart(x.part).label}</b></>}
                        {x.qty ? <><span>כמות</span><b>{x.qty} יח׳</b></> : null}
                        <span>דיווח</span><b>{x.created_by_name}, {timeAgo(x.created_at)}</b>
                        {x.note && <><span>הערה</span><b>{x.note}</b></>}
                        {x.status_by_name && x.status_by_name !== x.created_by_name && <><span>{st.label}</span><b>{x.status_by_name}</b></>}
                        {x.status === 'arrived' && x.supplier && <><span>הגיע מ</span><b>{x.supplier}</b></>}
                      </div>
                      <SeenLine ctx={ctx} refType="stock" row={x} authorId={x.created_by} title={x.name} />
                      {x.status !== 'arrived' ? (
                        <div className="row wrap-row" style={{ gap: 6, marginTop: 8 }}>
                          {x.status !== 'ordered' && <button className="btn sm blue" onClick={() => set(x, 'ordered')}>🔵 {orderedWord(ctx.shop)}</button>}
                          <button className="btn sm ok" onClick={() => ctx.open({ t: 'arrive', id: x.id })}>✓ {stockSt('arrived', ctx.shop).label} למלאי</button>
                          {x.status === 'ordered' && <button className="btn sm" onClick={() => set(x, 'out')}>↩ שוב חסר</button>}
                          {!lab && !x.photo && <button className="btn sm" onClick={() => ctx.open({ t: 'stocksite', id: x.id })}>🌐 השלמה מהאתר</button>}
                          <button className="btn sm" onClick={() => ctx.open({ t: 'stockedit', id: x.id })}>✏️ עריכה</button>
                          {(x.created_by === ctx.me || ctx.isAdmin) && <button className="btn sm" onClick={() => del(x)}>🗑️ מחיקה</button>}
                        </div>
                      ) : (
                        <div className="row wrap-row" style={{ gap: 6, marginTop: 8 }}>
                          <button className="btn sm" onClick={() => set(x, 'out')}>↩ שוב חסר</button>
                          <button className="btn sm" onClick={() => ctx.open({ t: 'arrive', id: x.id, already: true })}>🚚 ספק</button>
                          {!lab && !x.photo && <button className="btn sm" onClick={() => ctx.open({ t: 'stocksite', id: x.id })}>🌐 השלמה מהאתר</button>}
                          <button className="btn sm" onClick={() => ctx.open({ t: 'stockedit', id: x.id })}>✏️ עריכה</button>
                          {(x.created_by === ctx.me || ctx.isAdmin) && <button className="btn sm" onClick={() => del(x)}>🗑️ מחיקה</button>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

// דיווח: איזה מוצר + מה המצב + חברה. כל העובדים מקבלים התראה.
// בלי place קבוע (קיצור מהבית וכו׳) — בורר מעבדה / חנות בראש החלון.
export function StockReport(props) {
  const fixed = props.place === 'lab' || props.place === 'shop';
  const product = !!(props.name || props.companyId || props.fromNote);
  const [place, setPlace0] = useState(fixed ? props.place : 'shop');
  useEffect(() => {
    if (fixed || product) return;
    try { const v = localStorage.getItem(PLACE_KEY); if (v === 'shop' || v === 'lab') setPlace0(v); } catch {}
  }, []); // eslint-disable-line
  const setPlace = (v) => { setPlace0(v); try { localStorage.setItem(PLACE_KEY, v); } catch {} };
  const where = fixed ? null : (
    <div className="where">
      {[['lab', '🔧 מעבדה'], ['shop', '🏪 חנות']].map(([k, t]) => (
        <button key={k} className={(place === k ? 'on ' : '') + k} onClick={() => setPlace(k)}>{t}</button>
      ))}
    </div>
  );
  const again = product ? null : <AgainChips ctx={props.ctx} place={place} />;
  return place === 'lab' ? <LabReport ctx={props.ctx} where={where} again={again} /> : <ShopReport {...props} where={where} again={again} />;
}

// "היה חסר לאחרונה": מה שהגיע ב-30 הימים האחרונים ולא חסר עכשיו — לחיצה אחת מחזירה לרשימה
function AgainChips({ ctx, place }) {
  const [busy, setBusy] = useState('');
  const list = useMemo(() => {
    const open = new Set(ctx.stock.filter((x) => placeOf(x) === place && x.status !== 'arrived' && !x.deleted_at).map((x) => norm(x.name)));
    const seen = new Set(); const out = [];
    for (const x of [...ctx.stock].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))) {
      const k = norm(x.name);
      if (placeOf(x) !== place || x.status !== 'arrived' || x.deleted_at || open.has(k) || seen.has(k)) continue;
      seen.add(k); out.push(x);
      if (out.length >= 6) break;
    }
    return out;
  }, [ctx.stock, place]);
  if (!list.length) return null;
  async function again(x) {
    if (busy) return;
    setBusy(x.id);
    try {
      const r = await api.saveStock(ctx.shopId, { name: x.name, place: placeOf(x), part: x.part, device: x.device || '', company_id: x.company_id || '', photo: x.photo || '', status: 'out' });
      ctx.apply('stock', r);
      ctx.notify({ stock: r.id });
      ctx.toast(`✓ ${x.name} — חזר לחסר`);
      ctx.close();
    } catch (e) { ctx.toast(errText(e)); setBusy(''); }
  }
  return (
    <div className="again-box">
      <b>↩ היה חסר לאחרונה</b>
      <div className="small">לחיצה אחת — וזה חוזר לרשימת החוסרים</div>
      <div className="chips wrapped" style={{ paddingTop: 4 }}>
        {list.map((x) => <button key={x.id} className="chip again" disabled={!!busy} onClick={() => again(x)}>{placeOf(x) === 'lab' ? labPart(x.part).e : '📦'} {busy === x.id ? 'שולח…' : x.name}</button>)}
      </div>
    </div>
  );
}

// "הגיע" — עם ספק (לא חובה). הספקים נשמרים לבד.
let suppliersCache = null;
export function ArriveSheet({ ctx, id, already }) {
  const x = ctx.stock.find((y) => y.id === id);
  const [list, setList] = useState(suppliersCache || []);
  const [pick, setPick] = useState(x?.supplier || '');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.stockSuppliers(ctx.shopId).then((l) => { suppliersCache = l || []; setList(suppliersCache); }).catch(() => {});
  }, []); // eslint-disable-line
  if (!x) return null;
  const all = [...new Set([...list, ...(pick ? [pick] : [])])];
  async function save(supplier) {
    setBusy(true);
    try {
      const r = await api.saveStock(ctx.shopId, { id: x.id, status: 'arrived', supplier: supplier.trim() });
      ctx.apply('stock', r);
      if (supplier.trim() && !list.includes(supplier.trim())) suppliersCache = [supplier.trim(), ...list];
      ctx.toast(supplier.trim() ? `סומן שהגיע מ${supplier.trim()} ✓` : 'סומן שהגיע ✓');
      ctx.close();
    } catch (e) { ctx.toast(errText(e)); setBusy(false); }
  }
  return (
    <Sheet onClose={() => !busy && ctx.close()}>
      <div className="sheet-head"><h2>✓ {already ? 'סומן שהגיע' : 'הגיע'}: {x.name}</h2><button className="icon-btn" onClick={ctx.close} aria-label="סגירה">✕</button></div>
      <label className="lbl">מאיזה ספק הגיע? (לא חובה)</label>
      <div className="chips wrapped" style={{ paddingTop: 0 }}>
        {all.map((n) => <button key={n} className={'chip big' + (pick === n ? ' on' : '')} onClick={() => setPick(pick === n ? '' : n)}>{n}</button>)}
        {!adding && <button className="chip big add" onClick={() => setAdding(true)}>+ ספק חדש</button>}
      </div>
      {adding && <input className="input" style={{ marginTop: 8 }} autoFocus value={pick} onChange={(e) => setPick(e.target.value)} placeholder="שם הספק" maxLength={80} />}
      <div className="muted small" style={{ marginTop: 8 }}>הספקים נשמרים לבד — בפעם הבאה הם כבר מופיעים כאן.</div>
      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <button className="btn primary big" style={{ flex: 2 }} disabled={busy} onClick={() => save(pick)}>{busy ? 'שומר…' : 'שמירה'}</button>
        <button className="btn big" style={{ flex: 1 }} disabled={busy} onClick={() => (already && !x.supplier ? ctx.close() : save(''))}>בלי ספק</button>
      </div>
    </Sheet>
  );
}

// סיכום חודשי: כמה חסר, מה הכי הרבה, ולפי ספק — כמה הגיע ותוך כמה ימים
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
export function MonthSheet({ ctx }) {
  const [off, setOff] = useState(0);
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() + off, 1);
  const to = new Date(now.getFullYear(), now.getMonth() + off + 1, 1);
  const req = useRef(0);
  useEffect(() => {
    const n = ++req.current; setRows(null); setErr('');
    api.stockRange(ctx.shopId, from.toISOString(), to.toISOString())
      .then((r) => { if (n === req.current) setRows(r || []); })
      .catch((e) => { if (n === req.current) setErr(errText(e)); });
  }, [off]); // eslint-disable-line
  const s = useMemo(() => {
    if (!rows) return null;
    const inM = (d) => d && new Date(d) >= from && new Date(d) < to;
    const rep = rows.filter((x) => inM(x.created_at));
    const top = {};
    for (const x of rep) { const k = placeOf(x) + '|' + norm(x.name); (top[k] ||= { x, n: 0 }).n++; }
    const tops = Object.values(top).sort((a, b) => b.n - a.n).slice(0, 6);
    const sup = {};
    for (const x of rows.filter((y) => y.status === 'arrived' && inM(y.arrived_at))) {
      const k = x.supplier || '';
      const g = (sup[k] ||= { name: k, n: 0, days: 0, dn: 0 });
      g.n++;
      const d = (new Date(x.arrived_at) - new Date(x.created_at)) / dayMs;
      if (d >= 0) { g.days += d; g.dn++; }
    }
    const sups = Object.values(sup).sort((a, b) => (a.name ? 0 : 1) - (b.name ? 0 : 1) || b.n - a.n);
    return {
      total: rep.length, lab: rep.filter((x) => placeOf(x) === 'lab').length, shop: rep.filter((x) => placeOf(x) === 'shop').length,
      tops, max: tops[0]?.n || 1, sups, waiting: rep.filter((x) => x.status !== 'arrived').length,
    };
  }, [rows]); // eslint-disable-line
  const avg = (g) => { if (!g.dn) return ''; const d = Math.round(g.days / g.dn); return d < 1 ? ' · באותו יום' : d === 1 ? ' · ממוצע יום' : ` · ממוצע ${d} ימים`; };
  return (
    <Sheet onClose={ctx.close}>
      <div className="sheet-head">
        <button className="icon-btn" onClick={() => setOff(off - 1)} aria-label="חודש קודם">›</button>
        <h2 className="center">📊 {MONTHS[from.getMonth()]} {from.getFullYear()}</h2>
        <button className="icon-btn" disabled={off >= 0} onClick={() => setOff(off + 1)} aria-label="חודש הבא">‹</button>
        <button className="icon-btn" onClick={ctx.close} aria-label="סגירה">✕</button>
      </div>
      {err && <div className="err">{err}</div>}
      {!s && !err && <div className="empty">טוען…</div>}
      {s && (
        <>
          <div className="m-stats">
            <div className="card"><b>{s.total}</b><span>דיווחי חוסר</span></div>
            <div className="card lab"><b>{s.lab}</b><span>🔧 מעבדה</span></div>
            <div className="card shop"><b>{s.shop}</b><span>🏪 חנות</span></div>
          </div>
          {!s.total && !s.sups.length && <div className="empty"><div className="e">📭</div>לא היו דיווחים בחודש הזה</div>}
          {s.tops.length > 0 && (
            <div className="card pad" style={{ marginTop: 10 }}>
              <div className="m-h">הכי הרבה חסר</div>
              {s.tops.map(({ x, n }) => (
                <div key={x.id} className="m-row">
                  <span className="m-name">{placeOf(x) === 'lab' ? labPart(x.part).e : '📦'} {x.name}</span>
                  <div className="grow"><div className="m-bar" style={{ width: Math.round((n / s.max) * 100) + '%' }} /></div>
                  <b className="m-n">{n}</b>
                </div>
              ))}
              {s.tops[0].n > 1 && <div className="muted small" style={{ marginTop: 10 }}>💡 מה שחוזר הרבה — כדאי להחזיק במלאי מראש</div>}
            </div>
          )}
          {s.sups.length > 0 && (
            <div className="card pad" style={{ marginTop: 10 }}>
              <div className="m-h">מה הגיע — לפי ספק</div>
              {s.sups.map((g) => (
                <div key={g.name || '-'} className="m-row"><b className="grow">{g.name || 'בלי ספק'}</b><span className="muted">{g.n} הגיעו{avg(g)}</span></div>
              ))}
            </div>
          )}
          {s.waiting > 0 && <div className="card pad row" style={{ marginTop: 10 }}><span className="grow">⏳ דווחו החודש ועדיין לא הגיעו</span><b style={{ color: 'var(--amber)' }}>{s.waiting}</b></div>}
        </>
      )}
    </Sheet>
  );
}

// מעבדה: שורה למכשיר ושורה למוצר. אפשר לבחור כמה מוצרים יחד — כל אחד נכנס כשורה משלו.
// "אחר" פותח שורה לכתוב איזה חלק. החלק נשמר ומופיע כאן בפעם הבאה.
function PartPicker({ ctx, sel, toggle, other, setOther, otherTxt, setOtherTxt }) {
  const free = useMemo(() => freeParts(ctx.stock).slice(0, 12), [ctx.stock]);
  return (
    <>
      <div className="choices">
        {LAB_PARTS.filter((p) => p.k !== 'part').map((p) => <button key={p.k} type="button" className={'choice' + (sel.includes(p.k) ? ' on' : '')} aria-pressed={sel.includes(p.k)} onClick={() => toggle(p.k)}>{p.e} {p.label}</button>)}
        {free.map((k) => <button key={k} type="button" className={'choice' + (sel.includes(k) ? ' on' : '')} aria-pressed={sel.includes(k)} onClick={() => toggle(k)}>⚙️ {k}</button>)}
        <button type="button" className={'choice' + (other ? ' on' : '')} aria-pressed={other} onClick={() => setOther(!other)}>✏️ אחר</button>
      </div>
      {other && <input className="input" style={{ marginTop: 8 }} autoFocus maxLength={40} value={otherTxt} onChange={(e) => setOtherTxt(e.target.value)} placeholder="איזה חלק? למשל: רטט, אנטנה, דבק" />}
    </>
  );
}
const BRANDS = ['סמסונג', 'אייפון', 'שיאומי', 'נוקיה', 'מוטורולה', 'אופו', 'גוגל'];
const labName = (part, device) => [labPart(part).label, device].filter(Boolean).join(' ');

function LabReport({ ctx, where, again }) {
  const [sel, setSel] = useState([]);
  const [other, setOther] = useState(false);
  const [otherTxt, setOtherTxt] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const device = [brand, model].map((x) => x.trim()).filter(Boolean).join(' ');
  const [qty, setQty] = useState(null);
  const [status, setStatus] = useState('out');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // דגמים שכבר דווחו במעבדה — להשלמה מהירה
  const pool = useMemo(() => [...new Set(ctx.stock.filter((x) => placeOf(x) === 'lab').map(labDevice).filter(Boolean))], [ctx.stock]);
  const w = norm(model);
  const sugg = w ? pool.filter((n) => norm(n).includes(w) && norm(n) !== norm(device)).slice(0, 6) : [];
  // יצרנים: הקבועים + מה שכבר נרשם (המילה הראשונה של המכשיר)
  const brands = useMemo(() => [...new Set([...BRANDS, ...pool.map((n) => n.split(' ')[0]).filter((b) => b.length > 1 && !/\d/.test(b))])].slice(0, 14), [pool]);
  const pickSugg = (n) => { const b = brands.find((x) => n.startsWith(x + ' ')); setBrand(b || ''); setModel(b ? n.slice(b.length + 1) : n); };
  const toggle = (k) => setSel((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  async function send() {
    const d = device.trim(), o = otherTxt.trim();
    if (other && !o) { setErr('איזה חלק חסר? כתבו ליד "אחר"'); return; }
    const parts = [...sel, ...(other ? [o] : [])];
    if (!parts.length) { setErr('בחרו איזה מוצר חסר'); return; }
    if (!d && parts.some((k) => k !== 'tool' && partPos(k) !== 99)) { setErr('לאיזה מכשיר? בחרו יצרן וכתבו דגם'); return; }
    setBusy(true); setErr('');
    try {
      for (const part of parts) {
        const r = await api.saveStock(ctx.shopId, { name: labName(part, d), place: 'lab', part, device: d, qty: qty || null, status, note: note.trim() });
        ctx.apply('stock', r);
        ctx.notify({ stock: r.id });
        setSel((l) => l.filter((x) => x !== part)); if (part === o) { setOther(false); setOtherTxt(''); }
      }
      ctx.toast(parts.length > 1 ? `דווחו ${parts.length} מוצרים ✓` : 'דווח ✓ כולם קיבלו התראה');
      ctx.close();
    } catch (e) { setErr(errText(e)); setBusy(false); }
  }
  return (
    <Sheet onClose={() => !busy && ctx.close()}>
      <div className="sheet-head"><h2>🔧 חסר למעבדה</h2><button className="icon-btn" onClick={ctx.close} aria-label="סגירה">✕</button></div>
      {where}
      {again}
      <label className="lbl">1. איזה מכשיר (יצרן)</label>
      <div className="choices">
        {brands.map((b) => <button key={b} type="button" className={'choice' + (brand === b ? ' on' : '')} aria-pressed={brand === b} onClick={() => setBrand(brand === b ? '' : b)}>{b}</button>)}
      </div>
      <input className="input" style={{ marginTop: 8 }} value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={40} placeholder="או כותבים יצרן אחר" />
      <label className="lbl">2. איזה דגם</label>
      <input className="input" value={model} onChange={(e) => setModel(e.target.value)} maxLength={80} placeholder="למשל: A14 / 11 Pro / 105 / Qin 1" />
      {sugg.length > 0 && <div className="chips wrapped">{sugg.map((n) => <button key={n} className="chip" onClick={() => pickSugg(n)}>{n}</button>)}</div>}
      {device && <div className="muted small" style={{ marginTop: 6 }}>יירשם: <b>{device}</b></div>}
      <label className="lbl">3. איזה חלק חסר (אפשר כמה)</label>
      <PartPicker {...{ ctx, sel, toggle, other, setOther, otherTxt, setOtherTxt }} />
      <label className="lbl">כמות (לא חובה)</label>
      <QtyPicker qty={qty} setQty={setQty} />
      <label className="lbl">מה המצב?</label>
      <div className="choices">
        {STOCK_ST.filter((s) => s.k !== 'arrived').map((s0) => { const s = stockSt(s0.k, ctx.shop); return <button key={s.k} className={'choice' + (status === s.k ? ' on' : '')} onClick={() => setStatus(s.k)}>{s.e} {s.label}</button>; })}
      </div>
      <label className="lbl">הערה (לא חובה)</label>
      <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="למשל: עם מסגרת, צבע שחור" />
      {err && <div className="err">{err}</div>}
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy} onClick={send}>{busy ? 'שולח…' : 'הוספה לחוסרים'}</button>
      <div className="muted small center" style={{ marginTop: 6 }}>כל העובדים מקבלים התראה</div>
    </Sheet>
  );
}

// עריכת שורה קיימת: במעבדה מכשיר + מוצר, בחנות שם המוצר. בלי התראה לעובדים.
export function StockEdit({ ctx, id }) {
  const x = ctx.stock.find((y) => y.id === id);
  const lab = x?.place === 'lab';
  const [device, setDevice] = useState(x ? labDevice(x) : '');
  const [name, setName] = useState(x?.name || '');
  const [sel, setSel] = useState(x && lab && x.part !== 'part' ? [labPart(x.part).k] : []);
  const [other, setOther] = useState(x?.part === 'part');
  const [otherTxt, setOtherTxt] = useState(x?.part === 'part' ? x.name : '');
  const [qty, setQty] = useState(x?.qty || null);
  const [note, setNote] = useState(x?.note || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!x) return null;
  async function save() {
    const d = device.trim();
    const part = other ? otherTxt.trim() : sel[0];
    if (lab && !part) { setErr('איזה מוצר?'); return; }
    if (!lab && !name.trim()) { setErr('איזה מוצר?'); return; }
    setBusy(true); setErr('');
    try {
      const r = await api.saveStock(ctx.shopId, { id: x.id, status: x.status, place: x.place, qty: qty || null, note: note.trim(), ...(lab ? { part, device: d, name: labName(part, d) } : { name: name.trim() }) });
      ctx.apply('stock', r); ctx.toast('נשמר ✓'); ctx.close();
    } catch (e) { setErr(errText(e)); setBusy(false); }
  }
  return (
    <Sheet onClose={() => !busy && ctx.close()}>
      <div className="sheet-head"><h2>✏️ עריכה</h2><button className="icon-btn" onClick={ctx.close} aria-label="סגירה">✕</button></div>
      {lab ? (
        <>
          <label className="lbl">מכשיר</label>
          <input className="input" value={device} maxLength={120} onChange={(e) => setDevice(e.target.value)} placeholder="למשל: Galaxy A14" />
          <label className="lbl">מוצר</label>
          <PartPicker ctx={ctx} sel={other ? [] : sel} toggle={(k) => { setSel([k]); setOther(false); }} other={other} setOther={setOther} otherTxt={otherTxt} setOtherTxt={setOtherTxt} />
        </>
      ) : (
        <>
          <label className="lbl">מוצר</label>
          <input className="input" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
        </>
      )}
      <label className="lbl">כמות (לא חובה)</label>
      <QtyPicker qty={qty} setQty={setQty} />
      <label className="lbl">הערה (לא חובה)</label>
      <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <div className="err">{err}</div>}
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy} onClick={save}>{busy ? 'שומר…' : 'שמירה'}</button>
    </Sheet>
  );
}

function ShopReport({ ctx, name: name0 = '', companyId, fromNote, where, again }) {
  const [name, setName] = useState(name0);
  const [qty, setQty] = useState(null);
  const [status, setStatus] = useState('out');
  const [co, setCo] = useState(companyId || '');
  const [note, setNote] = useState('');
  const site = useSite();
  const [picked, setPicked] = useState(null);
  const [fresh, setFresh] = useState(null);
  const found = useMemo(() => (picked ? [] : searchSite(site, name)), [site, name, picked]);
  const pickSite = (p) => {
    const c = siteCompany(ctx.companies, p, site);
    setPicked(p); setName(p.name); setErr('');
    setFresh(c?.fresh || null);
    if (c) setCo(c.id || '');
  };
  const unpick = () => { setPicked(null); setFresh(null); setCo(companyId || ''); setName(''); };
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pool = useMemo(() => [...new Set([...ctx.products.map((p) => p.name), ...ctx.stock.filter((x) => placeOf(x) === 'shop').map((x) => x.name)])], [ctx.products, ctx.stock]);
  const w = norm(name);
  const sugg = (w ? pool.filter((n) => norm(n).includes(w) && norm(n) !== w) : pool).slice(0, 6);
  const pick = (n) => {
    setName(n);
    const p = ctx.products.find((x) => x.name === n);
    if (p?.company_id && !co) setCo(p.company_id);
  };
  async function send() {
    if (!name.trim()) { setErr('איזה מוצר חסר?'); return; }
    setBusy(true); setErr('');
    try {
      let coId = co;
      if (!coId && fresh) { coId = await makeCompany(ctx, fresh); setCo(coId); setFresh(null); }
      const r = await api.saveStock(ctx.shopId, { name: name.trim(), status, company_id: coId, photo: picked?.img || '', qty: qty || null, note: note.trim() });
      ctx.apply('stock', r);
      ctx.notify({ stock: r.id });
      if (fromNote) { try { ctx.apply('notes', await api.noteSet(ctx.shopId, fromNote, 'done')); } catch {} }
      ctx.toast('דווח ✓ כולם קיבלו התראה');
      ctx.close();
    } catch (e) { setErr(errText(e)); setBusy(false); }
  }
  return (
    <Sheet onClose={() => !busy && ctx.close()}>
      <div className="sheet-head"><h2>📦 חסר במלאי</h2><button className="icon-btn" onClick={ctx.close} aria-label="סגירה">✕</button></div>
      {where}
      {again}
      <label className="lbl">1 · איזה מוצר?</label>
      {picked ? (
        <div className="site-sel">
          <span className="site-ph"><Pic src={picked.img} alt={<DrawPic name={picked.name} />} /></span>
          <b className="grow">{name}</b>
          <button className="btn sm" onClick={unpick}>החלפה</button>
        </div>
      ) : (
        <>
          <div className="row">
            <input className="input grow" value={name} onChange={(e) => setName(e.target.value)} placeholder="למשל: מטען 25W" autoFocus={!name0} />
            <button className="btn" onClick={() => ctx.open({ t: 'barcode', onPick: (code) => { const p = ctx.products.find((x) => x.barcode === code); if (p) pick(p.name); else setName(code); } })} aria-label="סריקה">📷</button>
          </div>
          <SiteResults items={found} onPick={pickSite} />
          {sugg.length > 0 && !found.length && <div className="chips wrapped">{sugg.map((n) => <button key={n} className="chip" onClick={() => pick(n)}>{n}</button>)}</div>}
        </>
      )}
      <label className="lbl">2 · מה המצב?</label>
      <div className="choices">
        {STOCK_ST.filter((s) => s.k !== 'arrived').map((s0) => { const s = stockSt(s0.k, ctx.shop); return <button key={s.k} className={'choice' + (status === s.k ? ' on' : '')} onClick={() => setStatus(s.k)}>{s.e} {s.label}</button>; })}
      </div>
      <label className="lbl">חברה (לא חובה)</label>
      <div className="chips wrapped" style={{ paddingTop: 0 }}>
        {fresh && <button className={'chip' + (!co ? ' on' : '')} onClick={() => (co ? setCo('') : setFresh(null))}>{fresh.name} (מהאתר)</button>}
        {ctx.companies.map((c) => <button key={c.id} className={'chip' + (co === c.id ? ' on' : '')} onClick={() => setCo(co === c.id ? '' : c.id)}><CoLogo co={c} size={20} /> {c.name}</button>)}
        <button className="chip add" onClick={() => ctx.open({ t: 'settings', view: 'company' })}>+ חברה חדשה</button>
      </div>
      <label className="lbl">כמות (לא חובה)</label>
      <QtyPicker qty={qty} setQty={setQty} />
      <label className="lbl">הערה (לא חובה)</label>
      <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="למשל: נשארו 2" />
      {err && <div className="err">{err}</div>}
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy} onClick={send}>{busy ? 'שולח…' : 'שליחה'}</button>
      <div className="muted small center" style={{ marginTop: 6 }}>כל העובדים מקבלים התראה</div>
    </Sheet>
  );
}

// רשימת חוסרים לספק: לפי חברה, הודעה מוכנה לוואטסאפ
export function Supplier({ ctx, place = 'shop' }) {
  const lab = place === 'lab';
  const open = ctx.stock.filter((x) => placeOf(x) === place && OPEN.includes(x.status));
  const groups = {};
  if (lab) { for (const x of [...open].sort((a, b) => partPos(labPart(a.part).k) - partPos(labPart(b.part).k))) (groups[labPart(x.part).k] ||= []).push(x); }
  else for (const x of open) (groups[x.company_id || ''] ||= []).push(x);
  const keys = lab ? Object.keys(groups) : Object.keys(groups).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1));
  const all = keys.flatMap((k) => groups[k]);
  // רק הרשימה עצמה — בלי שלום ותודה (את השאר בעל החנות כותב בעצמו)
  const text = (list) => list.map((x) => `• ${x.name}${qtyTxt(x)}${x.note ? ` (${x.note})` : ''}`).join('\n');
  async function ordered(list) {
    try { const r = await api.stockStatus(ctx.shopId, list.map((x) => x.id), 'ordered'); ctx.apply('stock', r); ctx.toast('סומן כהוזמן ✓'); }
    catch (e) { ctx.toast(errText(e)); }
  }
  return (
    <Sheet onClose={ctx.close}>
      <div className="sheet-head"><h2>📤 {lab ? 'חלקים למעבדה — לספק' : 'רשימת חוסרים לספק'}</h2><button className="icon-btn" onClick={ctx.close} aria-label="סגירה">✕</button></div>
      <div className="muted small">{lab ? 'כל מה שחסר למעבדה בהודעה אחת. שולחים לספק החלקים בלחיצה.' : 'כל מה שחסר, מחולק לפי חברה. שולחים לספק בלחיצה.'}</div>
      {!keys.length && <div className="empty"><div className="e">✅</div>אין חוסרים</div>}
      {lab && all.length > 0 && (
        <div className="card pad" style={{ marginTop: 10 }}>
          <div className="row"><span>🔧</span><b className="grow">הכל למעבדה</b><span className="muted">{all.length}</span></div>
          <div className="preview-msg" style={{ marginTop: 8 }}>{text(all)}</div>
          <div className="row wrap-row" style={{ marginTop: 8 }}>
            <a className="btn sm primary" href={waHref(text(all))} target="_blank" rel="noreferrer">💬 שליחה בוואטסאפ</a>
            <button className="btn sm" onClick={() => ordered(all)}>🔵 סמן הכל כהוזמן</button>
          </div>
        </div>
      )}
      {!lab && keys.map((k) => {
        const co = ctx.tagsById[k];
        const list = groups[k];
        return (
          <div key={k || 'none'} className="card pad" style={{ marginTop: 10 }}>
            <div className="row">{co ? <CoLogo co={co} size={28} /> : <span>📦</span>}<b className="grow">{co ? co.name : 'בלי חברה'}</b><span className="muted">{list.length}</span></div>
            <div className="preview-msg" style={{ marginTop: 8 }}>{text(list)}</div>
            <div className="row wrap-row" style={{ marginTop: 8 }}>
              <a className="btn sm primary" href={waHref(text(list))} target="_blank" rel="noreferrer">💬 שליחה בוואטסאפ</a>
              <button className="btn sm" onClick={() => ordered(list)}>🔵 סמן הכל כהוזמן</button>
            </div>
          </div>
        );
      })}
    </Sheet>
  );
}
