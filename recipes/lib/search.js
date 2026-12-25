import { groups } from './recipe';

// אותיות סופיות = אותיות רגילות (במקלדת של הטלוויזיה אין סופיות), בלי ניקוד וגרשיים
const FINAL = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
export const plain = (t) => String(t || '').toLowerCase().replace(/[\u0591-\u05C7'"׳״]/g, '').replace(/[ךםןףץ]/g, (c) => FINAL[c]);

// כל המילים צריכות להופיע. קודם מתכונים שהשם שלהם מתאים, ואחריהם לפי מצרכים, קטגוריה, תיאור, הערות ותגיות.
export function searchRecipes(recipes, q) {
  const words = plain(q).split(/\s+/).filter(Boolean);
  if (!words.length) return recipes;
  const byName = [], byRest = [];
  for (const r of recipes) {
    const title = plain(r.title);
    if (words.every((w) => title.includes(w))) { byName.push(r); continue; }
    const all = [title, ...[r.category, r.description, r.notes, ...(r.tags || [])].map(plain), ...groups(r.ingredients).flatMap((g) => g.items.map(plain))].join('\n');
    if (words.every((w) => all.includes(w))) byRest.push(r);
  }
  return [...byName, ...byRest];
}
