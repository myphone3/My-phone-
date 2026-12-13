'use client';
// 👁️ צפייה ב-PDF ובתמונות שמצורפים לפריט — נפתח על כל המסך, בלי להוריד למכשיר.
// הגדלה/הקטנה: צביטה בשתי אצבעות, הקשה כפולה, או כפתורי + / −.
// pdf.js נטען מ-jsdelivr רק כשפותחים PDF (גם באנדרואיד, שלא מציג PDF בתוך iframe).
import { useEffect, useRef, useState } from 'react';

const CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/';
let libPromise = null;
function loadPdfJs() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (!libPromise) {
    libPromise = import(/* webpackIgnore: true */ CDN + 'legacy/build/pdf.min.mjs').then((l) => {
      l.GlobalWorkerOptions.workerSrc = CDN + 'legacy/build/pdf.worker.min.mjs';
      return l;
    });
    libPromise.catch(() => { libPromise = null; });
  }
  return libPromise;
}

const docCache = new Map(); // url → Promise<pdf>
function getDoc(url) {
  if (!docCache.has(url)) {
    const p = loadPdfJs().then((lib) => lib.getDocument({ url, cMapUrl: CDN + 'cmaps/', cMapPacked: true, standardFontDataUrl: CDN + 'standard_fonts/' }).promise);
    p.catch(() => docCache.delete(url));
    docCache.set(url, p);
  }
  return docCache.get(url);
}

export const isPdf = (x) => x?.kind === 'file' && (/pdf/i.test(x.mime || '') || /\.pdf(\?|$)/i.test(x.url || ''));
export const isImage = (x) => x?.kind === 'file' && /^image\//i.test(x.mime || '');

const MIN = 1, MAX = 4;
const clamp = (z) => Math.min(MAX, Math.max(MIN, z));

export function DocViewer({ x, onClose }) {
  const scroller = useRef(null);
  const pagesEl = useRef(null);
  const zoomRef = useRef(1);
  const [zoom, setZoomState] = useState(1);
  const [state, setState] = useState('loading'); // loading | ok | error
  const [pages, setPages] = useState(0);
  const pdf = isPdf(x);

  // שינוי הגדלה סביב נקודה (cx, cy במסך) — הנקודה נשארת מתחת לאצבעות
  function applyZoom(z, cx, cy) {
    const sc = scroller.current, el = pagesEl.current;
    if (!sc || !el) return;
    z = clamp(z);
    const old = zoomRef.current;
    const r = sc.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top;
    const ax = (sc.scrollLeft + px) / old, ay = (sc.scrollTop + py) / old;
    zoomRef.current = z;
    el.style.width = z * 100 + '%';
    sc.scrollLeft = ax * z - px;
    sc.scrollTop = ay * z - py;
  }
  const commit = () => setZoomState(zoomRef.current);
  const step = (d) => { applyZoom(zoomRef.current + d); commit(); };

  // טעינת הקובץ וציור העמודים
  useEffect(() => {
    if (!pdf) { setState('ok'); return; }
    let dead = false;
    const el = pagesEl.current;
    (async () => {
      try {
        const doc = await getDoc(x.url);
        if (dead) return;
        setPages(doc.numPages);
        el.innerHTML = '';
        const w = Math.max(320, scroller.current.clientWidth);
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const sharp = doc.numPages > 12 ? 1.25 : 2; // מסמך ארוך — פחות זיכרון
        for (let n = 1; n <= doc.numPages; n++) {
          if (dead) return;
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const scale = Math.min((w * dpr * sharp) / base.width, 2600 / base.width);
          const vp = page.getViewport({ scale });
          const c = document.createElement('canvas');
          c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
          c.dir = 'ltr'; // טקסט ב-canvas יורש כיוון — RTL משבש את העברית שבתוך ה-PDF
          c.setAttribute('aria-label', `עמוד ${n}`);
          el.appendChild(c);
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          if (n === 1 && !dead) setState('ok');
        }
      } catch (e) {
        if (!dead) setState('error');
      }
    })();
    return () => { dead = true; };
  }, [x.url, pdf]);

  // צביטה, הקשה כפולה, Ctrl+גלגלת, Escape
  useEffect(() => {
    const sc = scroller.current;
    let pinch = null, lastTap = 0;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
    const onStart = (e) => {
      if (e.touches.length === 2) { pinch = { d: dist(e.touches), z: zoomRef.current }; e.preventDefault(); return; }
      if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 300) {
          const t = e.touches[0];
          applyZoom(zoomRef.current > 1.2 ? 1 : 2.5, t.clientX, t.clientY); commit();
          e.preventDefault(); lastTap = 0;
        } else lastTap = now;
      }
    };
    const onMove = (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [cx, cy] = mid(e.touches);
      applyZoom(pinch.z * (dist(e.touches) / pinch.d), cx, cy);
    };
    const onEnd = (e) => { if (pinch && e.touches.length < 2) { pinch = null; commit(); } };
    const onWheel = (e) => { if (!e.ctrlKey) return; e.preventDefault(); applyZoom(zoomRef.current * (e.deltaY < 0 ? 1.1 : 0.9), e.clientX, e.clientY); commit(); };
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    sc.addEventListener('touchstart', onStart, { passive: false });
    sc.addEventListener('touchmove', onMove, { passive: false });
    sc.addEventListener('touchend', onEnd);
    sc.addEventListener('touchcancel', onEnd);
    sc.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      sc.removeEventListener('touchstart', onStart);
      sc.removeEventListener('touchmove', onMove);
      sc.removeEventListener('touchend', onEnd);
      sc.removeEventListener('touchcancel', onEnd);
      sc.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="doc-full" role="dialog" aria-label={x.name || 'קובץ'}>
      <div className="doc-bar">
        <button type="button" className="btn sm" onClick={onClose}>→ סגירה</button>
        <b className="grow">{x.name || 'קובץ'}{pages > 1 ? <span className="muted small"> · {pages} עמודים</span> : null}</b>
        <button type="button" className="btn sm" aria-label="הקטנה" disabled={zoom <= MIN} onClick={() => step(-0.5)}>−</button>
        <button type="button" className="btn sm zoom-pct" onClick={() => { applyZoom(1); commit(); }}>{Math.round(zoom * 100)}%</button>
        <button type="button" className="btn sm" aria-label="הגדלה" disabled={zoom >= MAX} onClick={() => step(0.5)}>+</button>
      </div>
      <div ref={scroller} className="doc-scroll" dir="ltr">
        {state === 'loading' && <div className="doc-msg"><span className="spin sm" /> פותח את הקובץ…</div>}
        {state === 'error' && <div className="doc-msg">לא הצלחתי להציג את הקובץ — אפשר להוריד אותו בכפתור ״הורדה״.</div>}
        <div ref={pagesEl} className="doc-pages">
          {!pdf && <img src={x.url} alt={x.name || ''} onError={() => setState('error')} />}
        </div>
      </div>
    </div>
  );
}
