// מוצרים מאתר החנות (קריאה בלבד): רשימה שמורה בטלפון, חיפוש, והתאמת החברה לחברות שבאפליקציה
import { useEffect, useState } from 'react';
import { norm } from './kb';
import { ALIAS } from './tags';

const KEY = 'kb_site_products';
const HOUR = 3600000;
let mem = null; // { at, list }
let busy = null;

function load() {
  busy ||= fetch('/api/site').then((r) => (r.ok ? r.json() : null)).then((l) => {
    if (Array.isArray(l) && l.length) { mem = { at: Date.now(), list: l }; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} }
  }).catch(() => {}).finally(() => { busy = null; });
  return busy;
}

export function useSite() {
  const [list, setList] = useState(() => mem?.list || []);
  useEffect(() => {
    let on = true;
    if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {} }
    if (mem?.list) setList(mem.list);
    if (!mem || Date.now() - mem.at > HOUR) load().then(() => { if (on && mem?.list) setList(mem.list); });
    return () => { on = false; };
  }, []);
  return list;
}

// מילים שונות לאותו דבר (אחרי norm)
const SAME = [['מגנ', 'כיסוי', 'נרתיק', 'קייס'], ['פלאפונ', 'טלפונ', 'מכשיר', 'נייד'], ['אוזניה', 'אוזניות'], ['שיאומי', 'xiaomi'], ['נוקיה', 'nokia'], ['סמסונג', 'samsung'],
  ['אייפונ', 'iphone'], ['קיוליקס', 'qlyx'], ['סמויקס', 'סמוויקס', 'samvix'], ['פיג', 'fig'], ['אסקולס', 'escolls'], ['קינ', 'qin'], ['פרו', 'pro']];
const forms = (w) => SAME.find((g) => g.includes(w)) || [w];
const textOf = (p) => ' ' + norm(`${p.name} ${p.brand}`).replace(/\+/g, ' + ') + ' ';

// מספר ("235") צריך להתאים במדויק, מילה מספיקה התחלה
function hit(text, w) {
  return forms(w).some((f) => (/^\d+$/.test(f) ? text.includes(` ${f} `) : text.includes(' ' + f) || (f.length > 2 && text.includes(f))));
}

export function searchSite(list, q, max = 6) {
  const words = norm(String(q || '').replace(/(\d)\s*[/*×X]\s*(\d)(?!\d)/g, '$1x$2')).split(' ').filter((w) => w && !/^[–—|+]+$/.test(w));
  if (!words.length || words.join('').length < 2) return [];
  // מילה אחת יכולה לא להתאים (צבע וכו׳), אבל דגם או מספר חייבים
  const miss = words.length >= 3 ? 1 : 0;
  const must = words.filter((w) => /\d/.test(w));
  return list.map((p) => {
    const t = textOf(p);
    const n = must.every((w) => hit(t, w)) ? words.filter((w) => hit(t, w)).length : 0;
    return { p, n, len: t.length };
  }).filter((x) => x.n && x.n >= words.length - miss)
    .sort((a, b) => b.n - a.n || b.p.dev - a.p.dev || a.len - b.len)
    .slice(0, max).map((x) => x.p);
}

// "נוקיה - NOKIA" → ["נוקיה","NOKIA"]
const parts = (brand) => String(brand || '').split(/\s*-\s+|\s+-\s*/).map((s) => s.trim()).filter(Boolean);
const EXTRA = { penson: 'פנסונ', bizport: 'ביזפורט' };
function findCo(companies, brand) {
  const ps = parts(brand).map(norm);
  const all = new Set(ps.flatMap((n) => [n, EXTRA[n], norm(ALIAS[n] || '')]).filter(Boolean));
  return companies.find((c) => all.has(norm(c.name)) || norm(c.name).split(' ').some((w) => w.length > 3 && all.has(w))) || null;
}

// החברה של מוצר: { id } קיימת, { fresh: {name, logo} } חדשה, או null.
// מוצר בלי מותג (כיסוי ל-Qlyx D30): רק אם שם של חברה שכבר קיימת מופיע בשם המוצר.
export function siteCompany(companies, p, list) {
  if (p.brand) {
    const c = findCo(companies, p.brand);
    return c ? { id: c.id } : { fresh: { name: parts(p.brand)[0].slice(0, 60), logo: p.logo || '' } };
  }
  const t = textOf(p);
  for (const b of new Set(list.map((x) => x.brand).filter(Boolean))) {
    if (!parts(b).some((n) => norm(n).length > 2 && t.includes(` ${norm(n)} `))) continue;
    const c = findCo(companies, b);
    if (c) return { id: c.id };
  }
  return null;
}
