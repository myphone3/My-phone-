'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { listenForPair, newPairCode } from '@/lib/cast';
import { groups, scaleText, flatSteps, detectMinutes, fmtMinutes, fmtClock, ingredientsForStep } from '@/lib/recipe';
import { remaining, addTimer } from '@/lib/timers';
import { fitBoard } from '@/lib/fitBoard';
import { searchRecipes } from '@/lib/search';
import { emojiFor, metaLine } from '@/components/phone/ui';

export function useQr(text, size = 600) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!text) return;
    QRCode.toDataURL(text, { margin: 1, width: size, errorCorrectionLevel: 'M' }).then(setSrc).catch(() => {});
  }, [text, size]);
  return src;
}

export function Clock() {
  const [t, setT] = useState('');
  useEffect(() => {
    const f = () => setT(new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }));
    f();
    const iv = setInterval(f, 10000);
    return () => clearInterval(iv);
  }, []);
  return <span className="clock">{t}</span>;
}

// ---- חיבור ראשון: קוד + ברקוד ----
export function TvPair({ onKitchen }) {
  const [code, setCode] = useState('');
  useEffect(() => {
    let stop = () => {};
    const start = () => {
      stop();
      const c = newPairCode();
      setCode(c);
      stop = listenForPair(c, onKitchen);
    };
    start();
    const iv = setInterval(start, 10 * 60 * 1000);
    return () => { clearInterval(iv); stop(); };
  }, [onKitchen]);
  const qr = useQr(code && typeof location !== 'undefined' ? `${location.origin}/?pair=${code}` : '');
  return (
    <div className="tvs">
      <div className="tv-top"><span className="brand">🍳 מתכונים בגדול</span><span style={{ flex: 1 }} /><Clock /></div>
      <div className="tv-pair">
        <div>
          <h1>מחברים את הטלפון</h1>
          <p>כך המתכונים מהטלפון יופיעו כאן בגדול — בלי שיקוף מסך.</p>
          <ol className="tv-steps">
            <li>סרקו את הברקוד עם המצלמה של הטלפון</li>
            <li>או: באפליקציה בטלפון לחצו ״חיבור לטלוויזיה״ והקלידו את הקוד</li>
          </ol>
          <div className="tv-code">{code.slice(0, 3)} {code.slice(3)}</div>
          <p style={{ fontSize: '1rem' }}>מחברים פעם אחת בלבד. בפעם הבאה הטלוויזיה תתחבר לבד.</p>
        </div>
        <div className="tv-qr">{qr && <img src={qr} alt="ברקוד לחיבור" />}</div>
      </div>
    </div>
  );
}

// ---- מסך הבית ----
function RecipeCard({ r, cast, auto }) {
  return (
    <button className="tv-card" data-nav="" data-autofocus={auto ? '' : undefined}
      onClick={() => cast.update({ screen: 'recipe', recipeId: r.id, step: 0, servings: null, checked: {}, page: 0 })}>
      <div className="ph">{r.image_url ? <img src={r.image_url} alt="" loading="lazy" decoding="async" /> : <span>{emojiFor(r)}</span>}</div>
      <div className="t">{r.favorite ? '❤️ ' : ''}{r.title}</div>
      <div className="m">{metaLine(r) || r.category || ' '}</div>
    </button>
  );
}

// ---- חיפוש עם השלט: מקלדת על המסך, והתוצאות מתעדכנות בכל אות ----
const LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'.split('');
function TvSearch({ recipes, cast, q, setQ }) {
  const found = searchRecipes(recipes, q);
  const rail = useRef(null);
  useEffect(() => { if (rail.current) rail.current.scrollTop = 0; }, [q]);
  return (
    <div className="tv-search">
      <div className="keys">
        <div className="q">🔍 {q ? <b>{q}</b> : <span>שם מתכון או מצרך</span>}</div>
        <div className="kb">
          {LETTERS.map((c, i) => <button key={c} data-nav="" data-autofocus={i === 0 ? '' : undefined} onClick={() => setQ((q + c).slice(0, 30))}>{c}</button>)}
          <button data-nav="" className="w2" onClick={() => setQ(q.slice(0, -1))}>מחיקה</button>
          <button data-nav="" className="w3" onClick={() => setQ(q && !q.endsWith(' ') ? q + ' ' : q)}>רווח</button>
          <button data-nav="" className="w3" onClick={() => setQ('')}>ניקוי</button>
          <button data-nav="" className="w6" onClick={() => setQ(null)}>סגירת החיפוש</button>
        </div>
      </div>
      <div className="res">
        <div className="n">{!q.trim() ? 'כל המתכונים' : found.length === 1 ? 'נמצא מתכון אחד' : found.length ? `נמצאו ${found.length} מתכונים` : ''}</div>
        {!found.length && <p className="none">לא נמצא מתכון עם ״{q.trim()}״. אפשר לנסות מילה קצרה יותר.</p>}
        <div className="tv-rail" ref={rail}>{found.map((r) => <RecipeCard key={r.id} r={r} cast={cast} />)}</div>
      </div>
    </div>
  );
}

export function TvHome({ data, cast, search, setSearch }) {
  const recipes = [...(data?.recipes || [])].sort((a, b) => (b.favorite - a.favorite) || String(b.last_cooked_at || b.created_at).localeCompare(String(a.last_cooked_at || a.created_at)));
  const h = new Date().getHours();
  const hello = h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב';
  const phoneLink = typeof location !== 'undefined' && data?.kitchen ? `${location.origin}/?k=${data.kitchen.id}` : '';
  const qr = useQr(phoneLink, 300);
  const phones = cast.peers.filter((p) => p.role === 'phone').length;
  const today = ((data?.kitchen?.plan || {})[todayKey()] || []).map((id) => recipes.find((r) => r.id === id)).filter(Boolean);
  if (search !== null) return <TvSearch recipes={recipes} cast={cast} q={search} setQ={setSearch} />;
  return (
    <div className="tv-home" style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
        <div style={{ flex: 1 }}>
          <h1>{hello}! מה מבשלים היום?</h1>
          <p className="sub">{phones ? 'בחרו מתכון בטלפון — הוא ייפתח כאן מיד. אפשר גם לבחור עם השלט.' : 'בחרו מתכון עם השלט, או פתחו את האפליקציה בטלפון.'}</p>
        </div>
        {recipes.length > 0 && <button className="tv-btn" data-nav="" style={{ flex: 'none' }} onClick={() => setSearch('')}>🔍 חיפוש</button>}
        {!phones && qr && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', background: 'var(--card)', borderRadius: '1.2rem', padding: '.4rem 1rem .4rem .5rem' }}>
            <img src={qr} alt="" style={{ width: '5.4rem', background: '#fff', borderRadius: '.6rem', padding: '.3rem' }} />
            <span style={{ fontSize: '1rem', color: 'var(--muted)', maxWidth: '11rem' }}>סרקו כדי לפתוח את המתכונים בטלפון</span>
          </div>
        )}
      </div>
      {today.length > 0 && (
        <div className="tv-today">
          <span className="lbl">📅 בתפריט היום</span>
          {today.map((r, i) => (
            <button key={r.id} data-nav="" data-autofocus={i === 0 ? '' : undefined} className="tv-today-item" onClick={() => cast.update({ screen: 'recipe', recipeId: r.id, step: 0, servings: null, checked: {}, page: 0 })}>
              {r.image_url ? <img src={r.image_url} alt="" loading="lazy" decoding="async" /> : <span>{emojiFor(r)}</span>}<b>{r.title}</b>
            </button>
          ))}
        </div>
      )}
      {!recipes.length && <p className="sub" style={{ fontSize: '1.6rem', marginTop: '4rem', textAlign: 'center' }}>📖 עוד אין מתכונים. הוסיפו מתכון מהטלפון — מ-PDF, מתמונה או מצילום.</p>}
      <div className="tv-rail">
        {recipes.map((r, i) => <RecipeCard key={r.id} r={r} cast={cast} auto={i === 0 && !today.length} />)}
      </div>
    </div>
  );
}

function useFactor(recipe, state) {
  const base = Number(recipe.servings) || null;
  const servings = state.servings ?? base;
  return { base, servings, factor: base && servings ? servings / base : 1 };
}

// The buttons under the photo must always be on screen. Some TVs have a short screen
// (or an older browser) — if the last button is cut off, drop the description, then
// shorten the title, then hide the photo, until everything fits.
function useFitButtons(key) {
  const ref = useRef(null);
  useEffect(() => {
    const side = ref.current;
    if (!side) return;
    const fit = () => {
      side.classList.remove('fit1', 'fit2', 'fit3');
      const box = side.getBoundingClientRect();
      const limit = Math.min(box.bottom, window.innerHeight) + 1;
      const out = () => { const b = side.querySelector('.tv-btns'); return b && b.getBoundingClientRect().bottom > limit; };
      for (let i = 1; i <= 3 && out(); i++) side.classList.add('fit' + i);
    };
    fit();
    const t = setTimeout(fit, 400); // after fonts and the photo load
    window.addEventListener('resize', fit);
    return () => { clearTimeout(t); window.removeEventListener('resize', fit); };
  }, [key]);
  return ref;
}

// ---- המתכון המלא ----
export function TvRecipe({ recipe, cast }) {
  const s = cast.state;
  const { servings, factor } = useFactor(recipe, s);
  const ing = groups(recipe.ingredients);
  const steps = groups(recipe.steps);
  const checked = s.checked || {};
  const sideRef = useFitButtons(recipe.id);
  let n = 0;
  return (
    <div className="tv-recipe">
      <div className="side" ref={sideRef}>
        <div className="img">{recipe.image_url ? <img src={recipe.image_url} alt="" /> : emojiFor(recipe)}</div>
        <h1>{recipe.title}</h1>
        {recipe.description && <div className="desc">{recipe.description}</div>}
        <div className="tv-pills">
          {recipe.prep_minutes ? <span className="tv-pill">🔪 {fmtMinutes(recipe.prep_minutes)}</span> : null}
          {recipe.cook_minutes ? <span className="tv-pill">🔥 {fmtMinutes(recipe.cook_minutes)}</span> : null}
          {servings ? <span className="tv-pill">🍽️ {servings} מנות</span> : null}
        </div>
        <div className="tv-btns">
          <button className="tv-btn primary" data-nav="" data-autofocus="" onClick={() => cast.update({ screen: 'cook' })}>👩‍🍳 מתחילים לבשל</button>
          <button className="tv-btn" data-nav="" onClick={() => cast.update({ screen: 'board' })}>📋 הכל על המסך</button>
          <button className="tv-btn" data-nav="" onClick={() => cast.update({ screen: 'ingredients' })}>🧺 מצרכים</button>
          {recipe.source_images?.length > 0 && <button className="tv-btn" data-nav="" onClick={() => cast.update({ screen: 'original', page: 0 })}>📄 המקור</button>}
          <button className="tv-btn home" data-nav="" onClick={() => cast.update({ screen: 'home', recipeId: null })}>🏠</button>
        </div>
      </div>
      <div className="tv-cols">
        <div className="tv-panel">
          <h2>🧺 מצרכים {factor !== 1 && <small style={{ color: 'var(--accent)', fontSize: '1rem' }}>· ל-{servings} מנות</small>}</h2>
          <div className="scroll" data-nav="" data-scroll="">
            {ing.map((g, gi) => (
              <div key={gi}>
                {g.title && <div className="tv-gt">{g.title}</div>}
                {g.items.map((item, i) => {
                  const key = `${gi}-${i}`;
                  return <div key={key} className={'tv-ing' + (checked[key] ? ' done' : '')}><span className="ck">{checked[key] ? '✓' : ''}</span><span>{scaleText(item, factor)}</span></div>;
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="tv-panel">
          <h2>📝 אופן ההכנה</h2>
          <div className="scroll" data-nav="" data-scroll="">
            {steps.map((g, gi) => (
              <div key={gi} className="tv-sec">
                {g.title && <div className="tv-gt">{g.title}</div>}
                {g.items.map((t, i) => { const idx = n++; return <div key={i} className="st"><b>{idx + 1}</b><span>{t}</span></div>; })}
              </div>
            ))}
            {(recipe.tips || []).length > 0 && (
              <div className="tv-sec"><div className="tv-gt">💡 טיפים</div>{recipe.tips.map((t, i) => <div key={i} className="st"><b>•</b><span>{t}</span></div>)}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- שלב אחרי שלב ----
// השלב הנוכחי בגדול, מעליו "שלב X מתוך Y" ושורת עיגולים לכל השלבים, בצד רשימת כל השלבים,
// ולמטה כפתורים אמיתיים — "השלב הבא" מסומן מראש, כך ש-OK בשלט מעביר שלב.
export function TvCook({ recipe, cast }) {
  const s = cast.state;
  const all = flatSteps(recipe);
  const step = Math.min(s.step || 0, Math.max(0, all.length - 1));
  const cur = all[step];
  const last = step === all.length - 1;
  const minutes = cur ? detectMinutes(cur.text) : null;
  const { factor } = useFactor(recipe, s);
  const used = cur ? ingredientsForStep(recipe, cur.text) : [];
  const len = cur?.text.length || 0;
  const list = useRef();
  const nextBtn = useRef();
  const txt = useRef();

  // הטקסט של השלב תמיד נכנס כולו: מקטינים את הגופן עד שאין גלישה
  useEffect(() => {
    const box = txt.current, p = box?.firstChild;
    if (!p) return;
    const fit = () => {
      p.style.fontSize = '';
      let fs = parseFloat(getComputedStyle(p).fontSize);
      for (let i = 0; i < 30 && p.scrollHeight > box.clientHeight && fs > 14; i++) { fs *= 0.94; p.style.fontSize = fs + 'px'; }
    };
    fit();
    const t = setTimeout(fit, 400);
    window.addEventListener('resize', fit);
    return () => { clearTimeout(t); window.removeEventListener('resize', fit); };
  }, [step, recipe.id]);
  const small = all.length > 12;

  useEffect(() => {
    const center = (smooth) => {
      const el = list.current?.querySelector('.cur');
      if (el && list.current) list.current.scrollTo({ top: Math.max(0, el.offsetTop - list.current.clientHeight / 3), behavior: smooth ? 'smooth' : 'auto' });
    };
    center(true);
    const onResize = () => center(false);
    window.addEventListener('resize', onResize);
    // אם הכפתור שהיה מסומן נעלם (למשל טיימר בשלב בלי זמן) — חוזרים ל"הבא"
    const a = document.activeElement;
    if (!a || a === document.body || !a.isConnected) nextBtn.current?.focus({ preventScroll: true });
    return () => window.removeEventListener('resize', onResize);
  }, [step]);

  if (!cur) return <div className="tv-main"><h1>אין שלבים במתכון</h1></div>;
  const go = (v) => cast.update({ step: Math.max(0, Math.min(all.length - 1, v)) });
  let lastSec = null;
  return (
    <div className="tv-cook">
      <div className="ch">
        <div className="no"><b>{step + 1}</b><span>מתוך {all.length}</span></div>
        <div className="meta">
          <span className="rt">{recipe.title}</span>
          {cur.section && <span className="sec">{cur.section}</span>}
        </div>
        <div className={'track' + (small ? ' sm' : '')}>
          {all.map((_, i) => (
            <span key={i} className="tk">
              {i > 0 && <i className={'ln' + (i <= step ? ' past' : '')} />}
              <span className={'d' + (i < step ? ' past' : i === step ? ' cur' : '')}>{small && i !== step ? '' : i < step ? '✓' : i + 1}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="cm">
        <div className="now">
          <div className="txt" ref={txt}><p key={step} className={len > 240 ? 'xlong' : len > 140 ? 'long' : ''}>{cur.text}</p></div>
          {used.length > 0 && (
            <div className="uses"><span className="l">בשלב הזה:</span>{used.map((u) => <span key={u.key} className="c">{scaleText(u.item, factor)}</span>)}</div>
          )}
        </div>
        <div className="all">
          <h2>כל השלבים</h2>
          <ol ref={list}>
            {all.map((x, i) => {
              const head = x.section && x.section !== lastSec ? x.section : null;
              lastSec = x.section;
              return [
                head && <li key={'h' + i} className="sh">{head}</li>,
                <li key={i} className={i < step ? 'past' : i === step ? 'cur' : i === step + 1 ? 'nx' : ''}>
                  <span className="n">{i < step ? '✓' : i + 1}</span>
                  <span className="t">{x.text}{i === step + 1 && <em> · הבא</em>}</span>
                </li>,
              ];
            })}
          </ol>
        </div>
      </div>
      <div className="cb">
        <button className={'tv-btn' + (step === 0 ? ' off' : '')} data-nav="" onClick={() => go(step - 1)}>▶ הקודם</button>
        {minutes && <button className="tv-btn timer" data-nav="" onClick={() => { addTimer(cast.update, `שלב ${step + 1}: ${cur.text.slice(0, 40)}`, minutes); }}>⏱️ טיימר {fmtMinutes(minutes)}</button>}
        <button className="tv-btn" data-nav="" onClick={() => cast.update({ screen: 'ingredients' })}>🧺 כל המצרכים</button>
        <button ref={nextBtn} className={'tv-btn next' + (last ? ' done' : '')} data-nav="" data-autofocus=""
          onClick={() => (last ? cast.update({ screen: 'recipe' }) : go(step + 1))}>
          {last ? '🎉 סיימנו — בתיאבון!' : 'השלב הבא ◀'} <kbd>OK</kbd>
        </button>
      </div>
    </div>
  );
}

export function TvOriginal({ recipe, cast }) {
  const imgs = recipe.source_images || [];
  const page = Math.min(cast.state.page || 0, Math.max(0, imgs.length - 1));
  if (!imgs.length) return null;
  return (
    <div className="tv-original">
      <img src={imgs[page]} alt="" />
      {imgs.length > 1 && <div className="pg">עמוד {page + 1} מתוך {imgs.length}</div>}
    </div>
  );
}

export function TvTimers({ timers, now }) {
  const list = (timers || []).filter((t) => !(t.endsAt && remaining(t, now) <= 0));
  if (!list.length) return null;
  return (
    <div className="tv-timers">
      {list.map((t) => (
        <div key={t.id} className={'tv-timer' + (t.endsAt ? '' : ' paused')}>
          <span style={{ fontSize: '1.4rem' }}>{t.endsAt ? '⏱️' : '⏸️'}</span>
          <span className="tt">{fmtClock(remaining(t, now))}</span>
          <span className="lb">{t.label}</span>
        </div>
      ))}
    </div>
  );
}

// ---- מצרכים בגדול (להכנת הכל מראש) ----
export function TvIngredients({ recipe, cast }) {
  const s = cast.state;
  const { servings, factor } = useFactor(recipe, s);
  const ing = groups(recipe.ingredients);
  const checked = s.checked || {};
  const total = ing.reduce((a, g) => a + g.items.length, 0);
  const done = Object.values(checked).filter(Boolean).length;
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div className="where" style={{ display: 'flex', alignItems: 'center', gap: '1rem', fontSize: '1.3rem', marginBottom: '1rem' }}>
        <b style={{ fontSize: '2rem' }}>🧺 {recipe.title}</b>
        {servings ? <span className="tv-pill">{servings} מנות{factor !== 1 ? ' (מחושב)' : ''}</span> : null}
        <span style={{ marginInlineStart: 'auto', color: 'var(--muted)' }}>{done} מתוך {total} מוכנים</span>
      </div>
      <div className="tv-ing-cols">
        {ing.map((g, gi) => (
          <div key={gi} className="tv-ing-group">
            {g.title && <div className="tv-gt" style={{ fontSize: '1.3rem' }}>{g.title}</div>}
            {g.items.map((item, i) => {
              const key = `${gi}-${i}`;
              return (
                <button key={key} data-nav="" data-autofocus={gi === 0 && i === 0 ? '' : undefined} className={'tv-ing big' + (checked[key] ? ' done' : '')}
                  onClick={() => cast.update((st) => ({ checked: { ...(st.checked || {}), [key]: !(st.checked || {})[key] } }))}>
                  <span className="ck">{checked[key] ? '✓' : ''}</span><span>{scaleText(item, factor)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="tv-hint"><span><kbd>OK</kbd> סימון</span><span><kbd>חזור</kbd> למתכון</span></div>
    </div>
  );
}

// ---- תשובת השף על המסך ----
export function TvChef({ chef, onClose }) {
  useEffect(() => { const t = setTimeout(onClose, 45000); return () => clearTimeout(t); }, [chef, onClose]);
  return (
    <div className="tv-chef">
      <div className="q">👩‍🍳 {chef.q}</div>
      <div className="a">{chef.a}</div>
      <small>חזור / OK לסגירה</small>
    </div>
  );
}

// ---- שומר מסך: תמונות המתכונים ושעון ----
export function TvIdle({ data }) {
  const pics = (data?.recipes || []).filter((r) => r.image_url);
  const [i, setI] = useState(0);
  useEffect(() => { const iv = setInterval(() => setI((x) => x + 1), 9000); return () => clearInterval(iv); }, []);
  const r = pics.length ? pics[i % pics.length] : null;
  const [t, setT] = useState('');
  useEffect(() => { const f = () => setT(new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })); f(); const iv = setInterval(f, 10000); return () => clearInterval(iv); }, []);
  const d = new Date().toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="tv-idle">
      {r && <img key={r.id} src={r.image_url} alt="" />}
      <div className="shade" />
      <div className="txt">
        <div className="clock-big">{t}</div>
        <div className="date">{d}</div>
        {r && <div className="rt">{r.title}</div>}
        <div className="hint">לחצו על כפתור כלשהו בשלט</div>
      </div>
    </div>
  );
}

export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---- כל המתכון על מסך אחד: בלי תזוזה ובלי גלילה, הגופן מתכווץ עד שהכל נכנס ----
export function TvBoard({ recipe, cast }) {
  const s = cast.state;
  const { servings, factor } = useFactor(recipe, s);
  const ing = groups(recipe.ingredients);
  const steps = groups(recipe.steps);
  const checked = s.checked || {};
  const cur = s.boardHL ? (s.step ?? -1) : -1;
  const box = useRef(null);
  useEffect(() => {
    const run = () => fitBoard(box.current);
    run();
    const t = setTimeout(run, 400); // אחרי טעינת גופנים
    window.addEventListener('resize', run);
    return () => { clearTimeout(t); window.removeEventListener('resize', run); };
  }, [recipe.id, factor, JSON.stringify(checked).length, !!s.music, (recipe.tips || []).length]); // eslint-disable-line react-hooks/exhaustive-deps
  let n = 0;
  return (
    <div className="tv-board" ref={box} style={{ '--fs': 1 }}>
      <div className="bh">
        <h1>{recipe.title}</h1>
        <div className="bm">
          {servings ? <span>🍽️ {servings} מנות</span> : null}
          {recipe.prep_minutes ? <span>🔪 {fmtMinutes(recipe.prep_minutes)}</span> : null}
          {recipe.cook_minutes ? <span>🔥 {fmtMinutes(recipe.cook_minutes)}</span> : null}
        </div>
      </div>
      <div className="bb">
        <div className="bi" data-fit="">
          <div className="bt">🧺 מצרכים</div>
          {ing.map((g, gi) => (
            <div key={gi} className="bg">
              {g.title && <div className="bgt">{g.title}</div>}
              {g.items.map((item, i) => {
                const key = `${gi}-${i}`;
                return <div key={key} className={'bit' + (checked[key] ? ' done' : '')}><span className="ck">{checked[key] ? '✓' : ''}</span><span>{scaleText(item, factor)}</span></div>;
              })}
            </div>
          ))}
        </div>
        <div className="bs" data-fit="">
          <div className="bt">📝 אופן ההכנה</div>
          {steps.map((g, gi) => (
            <div key={gi} className="bsec">
              {g.title && <div className="bgt">{g.title}</div>}
              {g.items.map((t, i) => {
                const idx = n++;
                return (
                  <div key={i} className={'bst' + (idx === cur ? ' cur' : '')}>
                    <b>{idx + 1}</b><span>{t}</span>
                  </div>
                );
              })}
            </div>
          ))}
          {(recipe.tips || []).filter(Boolean).length > 0 && (
            <div className="bsec">
              <div className="bgt">💡 טיפים</div>
              {recipe.tips.filter(Boolean).map((t, i) => <div key={i} className="bst btip"><b>•</b><span>{t}</span></div>)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- כמה מתכונים במקביל: עמודה לכל מתכון ----
export function TvMulti({ data, cast, now }) {
  const m = cast.state.multi;
  const list = (m?.ids || []).map((id) => data?.recipes?.find((r) => r.id === id)).filter(Boolean);
  if (!list.length) return <p style={{ fontSize: '1.6rem', color: 'var(--muted)' }}>אין מתכונים בבישול המשותף</p>;
  return (
    <div className="tv-multi" style={{ gridTemplateColumns: `repeat(${list.length}, 1fr)` }}>
      {list.map((r) => {
        const steps = flatSteps(r);
        const i = Math.min(m.steps?.[r.id] || 0, Math.max(0, steps.length - 1));
        const cur = steps[i], next = steps[i + 1];
        const len = cur?.text.length || 0;
        const timers = (cast.state.timers || []).filter((t) => t.label?.startsWith(r.title.slice(0, 18)));
        return (
          <div key={r.id} className={'tv-mcol' + (m.focus === r.id ? ' focus' : '')}>
            <div className="mh">
              {r.image_url ? <img src={r.image_url} alt="" loading="lazy" decoding="async" /> : <span>{emojiFor(r)}</span>}
              <b>{r.title}</b>
            </div>
            <div className="prog">{steps.map((_, k) => <i key={k} className={k < i ? 'past' : k === i ? 'cur' : ''} />)}</div>
            <div className="ms">שלב {i + 1} מתוך {steps.length}{cur?.section ? ` · ${cur.section}` : ''}</div>
            <p className={len > 160 ? 'long' : ''}>{cur?.text}</p>
            {timers.map((t) => <div key={t.id} className="mt">⏱️ {fmtClock(remaining(t, now))}</div>)}
            {next ? <div className="mn">הבא: {next.text}</div> : <div className="mn" style={{ color: 'var(--herb)' }}>🎉 שלב אחרון</div>}
          </div>
        );
      })}
    </div>
  );
}
