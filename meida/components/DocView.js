'use client';
// 👁️ צפייה במקום ב-PDF ובתמונות שמצורפים לפריט — בלי להוריד.
// pdf.js נטען מ-jsdelivr רק כשיש PDF בפריט (גם באנדרואיד, שלא מציג PDF בתוך iframe).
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

// עמודי ה-PDF כתמונות (canvas), אחד מתחת לשני
function PdfPages({ url, zoom = 1, onPages }) {
  const box = useRef(null);
  const [state, setState] = useState('loading'); // loading | ok | error

  useEffect(() => {
    let dead = false;
    const el = box.current;
    if (!el) return;
    setState('loading');
    (async () => {
      try {
        const pdf = await getDoc(url);
        if (dead) return;
        onPages?.(pdf.numPages);
        el.innerHTML = '';
        const w = Math.max(280, el.clientWidth);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        for (let n = 1; n <= pdf.numPages; n++) {
          if (dead) return;
          const page = await pdf.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const scale = Math.min((w * zoom * dpr) / base.width, 4000 / base.width);
          const vp = page.getViewport({ scale });
          const c = document.createElement('canvas');
          c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
          c.style.width = (w * zoom) + 'px';
          c.setAttribute('aria-label', `עמוד ${n}`);
          c.dir = 'ltr'; // ציור טקסט ב-canvas יורש כיוון — RTL משבש את העברית שבתוך ה-PDF
          el.appendChild(c);
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          if (n === 1 && !dead) setState('ok');
        }
        if (!dead) setState('ok');
      } catch (e) {
        if (!dead) setState('error');
      }
    })();
    return () => { dead = true; };
  }, [url, zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {state === 'loading' && <div className="doc-msg"><span className="spin sm" /> טוען את הקובץ…</div>}
      {state === 'error' && <div className="doc-msg">לא הצלחתי להציג את הקובץ כאן — אפשר להוריד אותו בכפתור למטה.</div>}
      <div ref={box} dir="ltr" className={'doc-pages' + (zoom > 1 ? ' zoomed' : '')} />
    </>
  );
}

export function DocView({ x }) {
  const [full, setFull] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pages, setPages] = useState(0);
  const pdf = isPdf(x);

  useEffect(() => {
    if (!full) return;
    const onKey = (e) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  const body = (z) => pdf
    ? <PdfPages url={x.url} zoom={z} onPages={setPages} />
    : <div className={'doc-pages' + (z > 1 ? ' zoomed' : '')}><img src={x.url} alt={x.name || ''} style={{ width: z * 100 + '%' }} /></div>;

  return (
    <>
      <div className="doc-view">{body(1)}</div>
      <div className="row" style={{ marginTop: 6 }}>
        <button type="button" className="btn soft sm grow" onClick={() => { setZoom(1); setFull(true); }}>⛶ מסך מלא{pages > 1 ? ` · ${pages} עמודים` : ''}</button>
      </div>
      {full && (
        <div className="doc-full" role="dialog" aria-label={x.name || 'קובץ'}>
          <div className="doc-bar">
            <button type="button" className="btn sm" onClick={() => setFull(false)}>→ חזרה</button>
            <b className="grow">{x.name || 'קובץ'}</b>
            <button type="button" className="btn sm" aria-label="הקטנה" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>−</button>
            <button type="button" className="btn sm" aria-label="הגדלה" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))}>+</button>
          </div>
          <div className="doc-view grow">{body(zoom)}</div>
        </div>
      )}
    </>
  );
}
