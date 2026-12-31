'use client';
import Pic from '@/components/Pic';
import DrawPic from '@/components/DrawPic';
import { useMemo, useState, useEffect, useRef } from 'react';
import { queryWords, score, imeiInfo, norm, copyText, untilLabel, today, ils, stockSt, noteKind, NOTE_ST, askKind, fmtWhen } from '@/lib/kb';

// שאלות לצוות: מה שנטען עכשיו + ההיסטוריה המלאה (נשמרת בטלפון אחרי שפותחים "לפי חברה / דגם")
function asksPool(ctx) {
  let old = [];
  try { old = JSON.parse(localStorage.getItem('kb_asks_all_' + ctx.shopId) || '[]'); } catch {}
  const m = new Map(old.map((a) => [a.id, a]));
  for (const a of ctx.asks) m.set(a.id, a);
  return [...m.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}
import ItemRow from '@/components/ItemRow';
import CoLogo from '@/components/CoLogo';
import { api } from '@/lib/api';
import { itemsInCat } from './cat';
import { searchDevices } from './devices';
import { BookOpen, StickyNote, MessagesSquare, Package, Wrench, ShoppingBasket, Coins, Truck } from 'lucide-react';

const stockAt = (place) => (ctx) => ctx.openStock(place);
// ריבועי המסך הראשי (חוץ מ"מידע" שתופס שורה שלמה)
const TILES = [
  ['notes', StickyNote, 'amber', 'פתקים פתוחים', (ctx) => ctx.setTab('notes')],
  ['asks', MessagesSquare, 'blue', 'שאלה לצוות', (ctx) => ctx.setTab('asks')],
  ['shop', Package, 'teal', 'מלאי חנות', stockAt('shop')],
  ['lab', Wrench, 'slate', 'מלאי מעבדה', stockAt('lab')],
  ['supplies', ShoppingBasket, 'rose', 'מצרכים לחנות', (ctx) => ctx.setTab('supplies')],
  ['bonus', Coins, 'green', 'בונוסים', (ctx) => ctx.setTab('bonus')],
  ['couriers', Truck, 'violet', 'שליחים', (ctx) => ctx.setTab('couriers')],
];
function tileBadge(ctx, k) {
  if (k === 'notes') return ctx.notesOpen.length;
  if (k === 'asks') return ctx.asksWaiting.length;
  if (k === 'shop' || k === 'lab') return ctx.stockOpen.filter((x) => (x.place === 'lab' ? 'lab' : 'shop') === k).length;
  if (k === 'supplies') return (ctx.supplies || []).filter((x) => x.status !== 'ok').length;
  return 0;
}

// מה מחכה בריבוע — מילה ליד המספר
const WORDS = { notes: ['פתוח', 'פתוחים'], asks: ['מחכה לתשובה', 'מחכות לתשובה'], shop: ['חסר', 'חסרים'], lab: ['חסר', 'חסרים'], supplies: ['לקנות', 'לקנות'] };
const countWord = (k, n) => (WORDS[k] || ['', ''])[n === 1 ? 0 : 1];

// הודעה דחופה שעוד לא אישרתי — פס אדום עד שלוחצים "ראיתי"
export function UrgentBanner({ ctx }) {
  const p = ctx.urgentWaiting[0];
  const [busy, setBusy] = useState(false);
  if (!p) return null;
  async function ack() {
    setBusy(true);
    try {
      await api.markSeen(ctx.shopId, 'post', [p.id]);
      await ctx.refresh();
      ctx.notify({ ack: p.id });
      ctx.toast(`אישרת ✓ ${p.author_name} יודע שראית`);
    } catch { ctx.toast('אין חיבור — נסה שוב'); }
    setBusy(false);
  }
  return (
    <div className="urgent">
      <span className="e">🚨</span>
      <div className="grow" onClick={() => ctx.open({ t: 'board' })}>
        <b>דחוף מ{p.author_name}{ctx.urgentWaiting.length > 1 ? ` (+${ctx.urgentWaiting.length - 1})` : ''}</b>
        <div className="s">{p.title || p.body}</div>
      </div>
      <button className="btn" disabled={busy} onClick={ack}>✓ ראיתי</button>
    </div>
  );
}

function DealsStrip({ ctx }) {
  const list = ctx.deals.filter((d) => !d.deleted_at && (!d.until || d.until >= today())).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const [i, setI] = useState(0);
  const ref = useRef(null);
  if (!list.length) return null;
  const onScroll = (e) => { const el = e.currentTarget; setI(Math.round(Math.abs(el.scrollLeft) / (el.clientWidth + 8))); };
  return (
    <>
      <div className="deals" ref={ref} onScroll={onScroll}>
        {list.map((d, n) => (
          <div key={d.id} className="deal">
            <span className="e">⭐</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="lbl">מבצע{list.length > 1 ? ` ${n + 1} מתוך ${list.length}` : ''} · {untilLabel(d.until)}</div>
              <b>{d.title}</b>
              {d.details && <div className="s">{d.details}</div>}
              <div className="by">עודכן ע״י {d.by_name}</div>
            </div>
            <button className="ed" onClick={() => ctx.open({ t: 'deals' })}>עריכה</button>
          </div>
        ))}
      </div>
      {list.length > 1 ? <div className="dots">{list.map((d, n) => <span key={d.id} className={n === i ? 'on' : ''} />)}</div> : <div style={{ height: 10 }} />}
    </>
  );
}

export default function HomeView({ ctx }) {
  const { items, index } = ctx;
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(40);
  const missed = useRef(new Set());
  const inputRef = useRef(null);
  useEffect(() => setLimit(40), [q]);
  const qq = q.trim();
  const imei = imeiInfo(qq);
  const words = queryWords(qq);

  const res = useMemo(() => {
    if (!qq) return null;
    const w = norm(qq);
    const digits = qq.replace(/\D/g, '');
    const numQ = digits;
    const info = [];
    for (const it of items) {
      const s = score(index.get(it.id), words, numQ);
      if (s) info.push([s + (it.pinned ? 0.5 : 0), it]);
    }
    info.sort((a, b) => b[0] - a[0] || new Date(b[1].updated_at) - new Date(a[1].updated_at));
    const products = ctx.products.filter((p) => (digits.length >= 6 && p.barcode && p.barcode.includes(digits)) || (w.length >= 2 && norm(p.name).includes(w))).slice(0, 8);
    return {
      info: info.map((x) => x[1]),
      products,
      cats: ctx.categories.filter((c) => norm(c.name).includes(w)),
      cos: ctx.companies.filter((c) => norm(c.name).includes(w)),
      stock: ctx.stock.filter((x) => x.status !== 'arrived' && norm(x.name).includes(w)).slice(0, 6),
      notes: ctx.notesOpen.filter((x) => norm(`${x.title} ${x.body || ''} ${x.customer} ${x.phone}`).includes(w)).slice(0, 6),
      devs: searchDevices(ctx, w),
      asks: w.length >= 2 ? asksPool(ctx).filter((a) => !a.deleted_at && norm(`${a.product} ${a.note} ${(a.answers || []).map((x) => x.note).join(' ')}`).includes(w)).slice(0, 6) : [],
    };
  }, [qq, items, index, ctx.products, ctx.categories, ctx.companies, ctx.stock, ctx.notesOpen, ctx.devs, ctx.asks]); // eslint-disable-line
  const none = res && !res.devs.length && !res.info.length && !res.products.length && !res.cats.length && !res.cos.length && !res.stock.length && !res.notes.length && !res.asks.length && !imei;

  // חיפוש שלא מצא כלום — נרשם ל"חיפושים שלא נמצאו" (אחרי שהפסיקו להקליד)
  useEffect(() => {
    if (qq.length < 3 || !none) return;
    const t = setTimeout(() => { if (!missed.current.has(qq)) { missed.current.add(qq); api.miss(ctx.shopId, qq).catch(() => {}); } }, 2500);
    return () => clearTimeout(t);
  }, [qq, none]); // eslint-disable-line

  const coName = (id) => ctx.tagsById[id]?.name;
  const catCount = (c) => itemsInCat(ctx, c).length;

  return (
    <>
      <div className="search">
        <span>🔎</span>
        <input ref={inputRef} className="input" type="search" enterKeyHint="search" placeholder="חיפוש או סריקת ברקוד…" value={q} onChange={(e) => setQ(e.target.value)} />
        {q ? <button onClick={() => { setQ(''); inputRef.current?.focus(); }} aria-label="נקה">✕</button>
          : <button className="scan-btn" onClick={() => ctx.open({ t: 'barcode', onPick: (n) => setQ(n) })} aria-label="סריקת ברקוד">📷</button>}
      </div>

      {!res ? (
        <>
          <UrgentBanner ctx={ctx} />
          <div style={{ height: 10 }} />
          <DealsStrip ctx={ctx} />
          <div className="tiles">
            <button className="tile main wide" onClick={() => ctx.open({ t: 'info' })}><span className="e"><BookOpen size={30} /></span><b>מידע</b></button>
            {TILES.map(([k, I, tone, label, go]) => (
              <button key={k} className={'tile plain' + (tileBadge(ctx, k) > 0 ? ' has' : '')} onClick={() => go(ctx)}>
                <span className="e"><I size={34} strokeWidth={1.7} /></span><b>{label}</b>
                {tileBadge(ctx, k) > 0 && <span className="cnt"><b>{tileBadge(ctx, k)}</b> {countWord(k, tileBadge(ctx, k))}</span>}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div style={{ marginTop: 8 }}>
          {imei && (
            <div className={'notice ' + (imei.ok ? 'ok-box' : 'bad-box')}>
              <div className="row">
                <div className="grow">
                  {imei.fixed ? <>14 ספרות — ה-IMEI המלא (עם ספרת ביקורת):</> : imei.ok ? '✓ IMEI תקין' : '✗ IMEI לא תקין (ספרת הביקורת לא מתאימה)'}
                  <div className="mono" style={{ fontSize: 19, marginTop: 2 }}>{imei.imei}</div>
                </div>
                <button className="btn sm" onClick={() => copyText(imei.imei).then(() => ctx.toast('הועתק'))}>העתק</button>
              </div>
              <div className="row wrap-row" style={{ marginTop: 8 }}>
                <a className="btn sm" href={'https://www.imei.info/?imei=' + imei.imei} target="_blank" rel="noreferrer">בדיקת דגם ↗</a>
                <button className="btn sm" onClick={() => ctx.open({ t: 'edit', draft: { type: 'imei', fields: { imei: imei.imei } } })}>➕ שמירה במאגר</button>
              </div>
            </div>
          )}
          {res.devs.length > 0 && <>
            <div className="h2">🔑 מקשים והוראות</div>
            <div className="list">{res.devs.map((d) => (
              <button key={d.list + d.id} className="card dv-row" onClick={() => ctx.open({ t: 'dev', list: d.list, id: d.id })}>
                {d.pic ? <img className="dv-pic" src={d.pic} alt="" /> : <span className="dv-pic none">{d.list === 'keys' ? '📱' : '🎵'}</span>}
                <span className="grow" style={{ minWidth: 0 }}><b>{d.name}</b><div className="muted small dv-note">{d.list === 'keys' ? (d.info?.note || 'מקש לגירסה') : [d.info?.body && '📝 הוראות', d.info?.video && '🎬 סרטון'].filter(Boolean).join(' · ') || 'גרסאות סמוויקס · עוד אין הוראות'}</div></span>
                {d.list === 'keys' && <span className={'dv-key' + (d.info?.key ? ' has' : '')}>{d.info?.key || '+ מקש'}</span>}
              </button>
            ))}</div>
          </>}
          {res.products.length > 0 && <>
            <div className="h2">🏷️ מוצרים</div>
            <div className="list">{res.products.map((p) => {
              const s = ctx.stock.find((x) => x.status !== 'arrived' && norm(x.name) === norm(p.name));
              return (
                <div key={p.id} className="card srow">
                  <div className="top2"><span className="e">🏷️</span>
                    <div className="grow"><b>{p.name}</b><div className="muted small">{[coName(p.company_id), p.barcode].filter(Boolean).join(' · ')}</div></div>
                    {p.price !== null && p.price !== undefined && <b className="price">{ils(p.price)}</b>}
                  </div>
                  <div className="row wrap-row">
                    {s ? <span className={'pill ' + stockSt(s.status, ctx.shop).cls}>{stockSt(s.status, ctx.shop).label}</span> : null}
                    <span className="grow" />
                    <button className="btn sm" onClick={() => ctx.open({ t: 'report', name: p.name, company_id: p.company_id })}>📦 דיווח חסר</button>
                    <button className="btn sm" onClick={() => ctx.open({ t: 'settings', view: 'products', edit: p })}>✏️</button>
                  </div>
                </div>
              );
            })}</div>
          </>}
          {res.cats.length > 0 && <><div className="h2">קטגוריות</div><div className="cats">{res.cats.map((c) => (
            <button key={c.id} className="cat" onClick={() => ctx.open({ t: 'cat', id: c.id })}><span className="e">{c.emoji || '🗂️'}</span><span className="g"><b>{c.name}</b><span className="n">{catCount(c) === 1 ? 'פריט אחד' : catCount(c) + ' פריטים'}</span></span></button>
          ))}</div></>}
          {res.cos.length > 0 && <><div className="h2">חברות</div><div className="cos">{res.cos.map((c) => (
            <button key={c.id} className="co" onClick={() => ctx.open({ t: 'co', id: c.id })}><CoLogo co={c} /><b>{c.name}</b></button>
          ))}</div></>}
          {res.info.length > 0 && <><div className="h2">📝 מידע ({res.info.length})</div>{res.info.slice(0, limit).map((it) => <ItemRow key={it.id} it={it} ctx={ctx} words={words} />)}</>}
          {res.info.length > limit && <button className="btn block" onClick={() => setLimit((l) => l + 100)}>עוד {res.info.length - limit}…</button>}
          {res.notes.length > 0 && <><div className="h2">📌 פתוחים</div><div className="list">{res.notes.map((x) => (
            <button key={x.id} className="card it" onClick={() => ctx.setTab('notes')}><div className="ic">{noteKind(x.kind).e}</div><div className="grow"><div className="t">{x.title}</div><div className="s">{x.author_name}</div></div><span className={'pill ' + NOTE_ST[x.status].cls}>{NOTE_ST[x.status].label}</span></button>
          ))}</div></>}
          {res.asks.length > 0 && <><div className="h2">💬 שאלו על זה</div><div className="list">{res.asks.map((a) => {
            const ans = a.answers || [];
            const p = ans.find((x) => x.price !== null && x.price !== undefined);
            return (
              <button key={a.id} className="card it" onClick={() => ctx.setTab('asks')}><div className="ic">{askKind(a.kind).e}</div>
                <div className="grow"><div className="t">{a.product || askKind(a.kind).label}</div><div className="s">{a.asked_by_name} · {fmtWhen(a.created_at)}{ans.length ? ' · ענה/תה: ' + ans[0].by_name + (ans[0].note ? ' — ' + ans[0].note : '') : ''}</div></div>
                {p ? <b className="price">{ils(p.price)}</b> : <span className={'pill ' + (ans.length ? 'p-in' : 'p-low')}>{ans.length ? 'נענה' : 'מחכה'}</span>}
              </button>
            );
          })}</div></>}
          {res.stock.length > 0 && <><div className="h2">📦 מלאי</div><div className="list">{res.stock.map((x) => (
            <button key={x.id} className="card it" onClick={() => ctx.openStock(x.place)}><div className="ic draw"><Pic src={x.photo} alt={<DrawPic name={x.name} part={x.part} />} /></div><div className="grow"><div className="t">{x.name}</div><div className="s">{coName(x.company_id)}</div></div><span className={'pill ' + stockSt(x.status, ctx.shop).cls}>{stockSt(x.status, ctx.shop).label}</span></button>
          ))}</div></>}
          {none && (
            <div className="empty">
              <div className="e">🤷</div>
              <div>לא נמצא "{qq}"</div>
              <div className="muted small">החיפוש נרשם, כדי שיוסיפו את המידע</div>
              <div className="row wrap-row" style={{ justifyContent: 'center', marginTop: 14 }}>
                <button className="btn primary" onClick={() => ctx.open({ t: 'ask-new', kind: 'general', text: qq })}>💬 לשאול את הצוות</button>
                <button className="btn" onClick={() => ctx.open({ t: 'edit', draft: { title: qq } })}>➕ להוסיף כמידע</button>
                <button className="btn" onClick={() => ctx.open({ t: 'report', name: qq })}>📦 לדווח שחסר</button>
                {/^\d{8,14}$/.test(qq) && <button className="btn" onClick={() => ctx.open({ t: 'settings', view: 'products', edit: { barcode: qq } })}>🏷️ מוצר חדש עם הברקוד</button>}
                <button className="btn soft" onClick={() => ctx.open({ t: 'ask', q: qq })}>✨ לשאול את המאגר</button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
