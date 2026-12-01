'use client';
// 📝 מידע: רשימה אחת של הכול (מידע + מקש לגרסה + סמוויקס), הוספה למעלה, סינון לפי קטגוריה / חברה
import { useEffect, useMemo, useState } from 'react';
import Page from '@/components/Page';
import Sheet from '@/components/Sheet';
import ItemRow from '@/components/ItemRow';
import CoLogo from '@/components/CoLogo';
import { norm, queryWords, score, coOf } from '@/lib/kb';
import { catIcon } from '@/lib/catIcon';
import { Plus, Search, X, LayoutGrid, Building2, ChevronDown, KeyRound, Music, List, Check } from 'lucide-react';
import { itemsInCat } from './cat';
import { devicesOf } from './devices';
import { companyTerms } from './finder';

const VIRTUAL = { keys: ['מקש לגרסה', KeyRound, 'green'], samvix: ['סמוויקס', Music, 'violet'] };
const hasInfo = (d) => !!(d.info?.key || d.info?.body || d.info?.video || d.info?.note);

function DevRow({ d, ctx }) {
  const [bad, setBad] = useState(false);
  const keys = d.list === 'keys';
  const sub = keys ? [d.brand, d.info?.note].filter(Boolean).join(' · ') : [d.info?.body && 'הוראות', d.info?.video && 'סרטון'].filter(Boolean).join(' + ') || 'עוד אין הוראות';
  return (
    <button className="card it dv-it" onClick={() => ctx.open({ t: 'dev', list: d.list, id: d.id })}>
      <div className={'ic tone-' + (keys ? 'green' : 'violet')}>{d.pic && !bad ? <img src={d.pic} alt="" loading="lazy" onError={() => setBad(true)} /> : keys ? <KeyRound size={20} /> : <Music size={20} />}</div>
      <div className="grow">
        <div className="t">{d.name}</div>
        <div className="s">{keys ? 'מקש לגרסה' : 'סמוויקס'}{sub ? ' · ' + sub : ''}</div>
      </div>
      {keys && <span className={'dv-key' + (d.info?.key ? ' has' : '')}>{d.info?.key || '+ מקש'}</span>}
    </button>
  );
}

function Pick({ title, onClose, children }) {
  return <Sheet onClose={onClose}><div className="sheet-head"><h2>{title}</h2></div><div className="pick">{children}</div></Sheet>;
}

export default function InfoPage({ ctx }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [co, setCo] = useState('');
  const [picker, setPicker] = useState('');
  const [limit, setLimit] = useState(60);
  useEffect(() => { ctx.loadDevs(); }, []); // eslint-disable-line
  useEffect(() => setLimit(60), [q, cat, co]);

  const keysAll = useMemo(() => devicesOf(ctx, 'keys'), [ctx.devs, ctx.sitePhones]); // eslint-disable-line
  const svAll = useMemo(() => devicesOf(ctx, 'samvix'), [ctx.devs]); // eslint-disable-line
  const catTag = cat && !VIRTUAL[cat] ? ctx.tagsById[cat] : null;
  const company = co ? ctx.tagsById[co] : null;

  const { items, devs } = useMemo(() => {
    const words = queryWords(q);
    const digits = q.replace(/\D/g, '');
    const nq = norm(q.trim());
    const terms = company ? companyTerms(company.name) : [];
    const coHit = (t) => terms.some((w) => norm(t).includes(w));
    let items = [];
    if (!VIRTUAL[cat]) {
      items = catTag ? itemsInCat(ctx, catTag) : ctx.items;
      if (company) items = items.filter((it) => coOf(it, ctx.tagsById)?.id === co || coHit(ctx.index.get(it.id)?.text || ''));
      if (words.length) {
        items = items.map((it) => [score(ctx.index.get(it.id), words, digits), it]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
      } else items = [...items].sort((a, b) => (b.pinned - a.pinned) || new Date(b.updated_at) - new Date(a.updated_at));
    }
    let devs = [];
    if (!catTag) {
      devs = cat === 'keys' ? keysAll : cat === 'samvix' ? svAll : [...keysAll, ...svAll];
      if (!cat && !nq && !company) devs = devs.filter(hasInfo);
      if (company) devs = devs.filter((d) => coHit(`${d.name} ${d.brand || ''}`));
      if (nq) devs = devs.filter((d) => norm(`${d.name} ${d.brand || ''} ${d.info?.key || ''} ${d.info?.note || ''}`).includes(nq));
      devs = [...devs].sort((a, b) => hasInfo(b) - hasInfo(a));
    }
    return { items, devs };
  }, [q, cat, co, ctx.items, ctx.index, ctx.tagsById, keysAll, svAll]); // eslint-disable-line

  const words = queryWords(q);
  const total = items.length + devs.length;
  const shownItems = items.slice(0, limit);
  const shownDevs = devs.slice(0, Math.max(0, limit - shownItems.length));
  const catLabel = cat ? (VIRTUAL[cat]?.[0] || catTag?.name || 'קטגוריה') : 'קטגוריה';

  function add() {
    if (VIRTUAL[cat]) return ctx.open({ t: 'dev-add', list: cat, kind: cat === 'keys' ? 'kosher' : 'player' });
    ctx.open({ t: 'edit', draft: { tag_ids: [catTag?.id, company?.id].filter(Boolean) } });
  }
  const pickCat = (v) => { setCat(v); setPicker(''); };
  const pickCo = (v) => { setCo(v); setPicker(''); };
  const Opt = ({ on, onClick, icon, tone, label, n }) => (
    <button className={'opt' + (on ? ' on' : '')} onClick={onClick}>
      <span className={'oi tone-' + (tone || 'slate')}>{icon}</span><span className="grow">{label}</span>
      {n !== undefined && <span className="n">{n}</span>}{on && <Check size={18} />}
    </button>
  );

  return (
    <Page onBack={ctx.close} title="מידע">
      <button className="btn primary block add-info" onClick={add}><Plus size={20} />{VIRTUAL[cat] ? 'מכשיר שלא ברשימה' : 'הוספת מידע'}</button>
      <div className="search" style={{ marginTop: 10 }}>
        <span className="si"><Search size={19} /></span>
        <input className="input" type="search" enterKeyHint="search" placeholder="חיפוש במידע…" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button onClick={() => setQ('')} aria-label="נקה"><X size={18} /></button>}
      </div>
      <div className="filt">
        <button className={'fbtn' + (cat ? ' on' : '')} onClick={() => setPicker('cat')}><LayoutGrid size={17} /><span>{catLabel}</span>{cat ? <X size={16} onClick={(e) => { e.stopPropagation(); setCat(''); }} /> : <ChevronDown size={16} />}</button>
        <button className={'fbtn' + (co ? ' on' : '')} onClick={() => setPicker('co')}><Building2 size={17} /><span>{company?.name || 'חברה'}</span>{co ? <X size={16} onClick={(e) => { e.stopPropagation(); setCo(''); }} /> : <ChevronDown size={16} />}</button>
      </div>
      <div className="cnt">{cat || co || q ? 'נמצאו' : 'הכול'} · {total.toLocaleString('he-IL')}</div>

      {shownItems.map((it) => <ItemRow key={it.id} it={it} ctx={ctx} words={words} />)}
      {shownDevs.length > 0 && !cat && <div className="h2">מקש לגרסה וסמוויקס</div>}
      {shownDevs.length > 0 && <div className="list">{shownDevs.map((d) => <DevRow key={d.list + d.id} d={d} ctx={ctx} />)}</div>}
      {total > limit && <button className="btn block" style={{ marginTop: 10 }} onClick={() => setLimit((l) => l + 200)}>עוד {total - limit}…</button>}
      {!total && <div className="empty">{q ? `לא נמצא "${q}"` : 'אין כאן מידע עדיין'}</div>}

      {picker === 'cat' && (
        <Pick title="בחירת קטגוריה" onClose={() => setPicker('')}>
          <Opt on={!cat} onClick={() => pickCat('')} icon={<List size={19} />} tone="teal" label="הכול" />
          {Object.entries(VIRTUAL).map(([k, [label, I, tone]]) => (
            <Opt key={k} on={cat === k} onClick={() => pickCat(k)} icon={<I size={19} />} tone={tone} label={label} n={(k === 'keys' ? keysAll : svAll).length} />
          ))}
          {ctx.categories.map((c) => {
            const [I, tone] = catIcon(c.name);
            return <Opt key={c.id} on={cat === c.id} onClick={() => pickCat(c.id)} icon={<I size={19} />} tone={tone} label={c.name} n={itemsInCat(ctx, c).length} />;
          })}
        </Pick>
      )}
      {picker === 'co' && (
        <Pick title="בחירת חברה" onClose={() => setPicker('')}>
          <Opt on={!co} onClick={() => pickCo('')} icon={<List size={19} />} tone="teal" label="כל החברות" />
          {ctx.companies.map((c) => (
            <button key={c.id} className={'opt' + (co === c.id ? ' on' : '')} onClick={() => pickCo(c.id)}>
              <CoLogo co={c} size={32} /><span className="grow">{c.name}</span>{co === c.id && <Check size={18} />}
            </button>
          ))}
        </Pick>
      )}
    </Page>
  );
}
