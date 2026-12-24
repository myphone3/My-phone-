/* אין מה להצהיר: בכל סיבוב שחקן אחד הוא המוכס, והשאר אורזים מזוודה, מצהירים ומקווים לטוב */
const KIND = [['תמרים', 2], ['קפה שחור', 3], ['חומוס', 3], ['טחינה', 4], ['סלמי ענק', 6], ['תוכי שמקלל', 8], ['שעון ״מקורי״', 7], ['גבינה מהלכת', 6], ['פסל מהמוזיאון', 11]];
const CNT = [14, 12, 12, 10, 5, 4, 5, 5, 2], FINE = [2, 2, 2, 2, 4, 4, 4, 4, 5], legal = k => k < 4, NEED = [0, 0, 0, 0, 2, 1, 2, 2, 1], KING = 7, MAXB = 15;
const EV = [['יום רגיל בטרמינל', 'אין חוקים מיוחדים. בהצלחה למי שמזיע'], ['כלב הגישוש במשמרת', 'המוכס מקבל שיקוף אחד חינם לכל נוסע'], ['מבצע אכיפה', 'כל הקנסות כפולים הסיבוב'], ['שביתת סבלים', 'עד 3 פריטים במזוודה'], ['יום המשפחה', 'כל פריט חוקי שעובר מזכה במטבע נוסף'], ['מצלמות נסתרות', 'אסור לתת שוחד הסיבוב'], ['המוכס בהפסקת קפה', 'פתיחת מזוודה עולה למוכס 2 מטבעות']];
const ORD = { 4: 'דודה ז׳קלין פותחת מעדנייה בסלון, ומחכה ל־2 סלמי', 5: 'השכן רוצה תוכי. עדיף אחד שמקלל', 6: 'בן הדוד מתחתן. צריך 2 שעונים, ושלא ישאלו מאיפה', 7: 'מועדון הגבינות של יום שלישי צריך 2 גבינות', 8: 'אספן אנונימי: פסל אחד, בלי שאלות' };
const QS = [
  ['מי ארז לך את המזוודה?', 'אמא. ואין לי אומץ לפתוח', 'אני, בשתיים בלילה, בבכי', 'היא הגיעה ככה מהמפעל'],
  ['למה המזוודה זזה לבד?', 'הגלגלים מתרגשים לחזור הביתה', 'זו מזוודה חכמה. בינה מלאכותית', 'איזו מזוודה?'],
  ['מה זה הריח הזה?', 'בושם. צרפתי. יקר מאוד', 'זה הנוסע שהיה פה לפניי', 'ככה מריח חופש'],
  ['מה כל הזיעה הזאת?', 'המזגן שלכם על חימום', 'זו לא זיעה, זה זוהר', 'ככה זה כשדוברים אמת'],
  ['כמה ימים הייתם בחו״ל?', 'יומיים. המזוודה הייתה שבוע', 'מספיק כדי לשכוח מה יש בתיק', 'לא טסתי. אני פשוט גר בטרמינל'],
  ['הכול לשימוש אישי?', 'יש לי משפחה גדולה', 'אצלנו אוכלים מתוך לחץ', 'תלוי מי שואל'],
  ['למה זה קשור בחבל?', 'מסורת משפחתית', 'הרוכסן התפטר', 'זו אופנה. מילאנו'],
  ['מה צייץ שם עכשיו?', 'זה הטלפון', 'זו הבטן', 'ציוץ? פה? בשדה תעופה?'],
  ['אפשר להסתכל לי בעיניים?', 'אפשר. איזו מהן?', 'השמש מסנוורת. כן, גם בלילה', 'לצערי יש לי ביישנות רשמית'],
  ['מי מחכה לך בחוץ?', 'דודה עם בלונים ושלט', 'עורך הדין שלי. במקרה', 'אף אחד. וזה לא קשור לשוטרים'],
  ['מה יקרה אם אני פותח?', 'נתגלה שזה לא שלי', 'נהיה בהלם שנינו, יחד', 'תסגור מהר, זה יברח'],
  ['יש לך קבלות על זה?', 'יש קבלה עצמית', 'הכלב אכל. הוא מרגיש טוב, תודה', 'בענן. והענן נחת בקפריסין'],
  ['למה המזוודה כל כך כבדה?', 'הבאתי ספרים. קראתי את כולם', 'זה המשקל הרגשי', 'העצמות שלי רחבות'],
  ['כבר נתפסת אצלנו פעם?', 'זה היה התאום שלי', 'נתפסתי בעיקר בגב', 'תגדיר נתפסת'],
];
const CAUGHT = ['״זה לא שלי״, נשמע קול חלש', 'המזוודה מבקשת עורך דין', 'רשות המכס מודה לך על התרומה', 'שקט מביך בתור'], CLEAN = ['המוכס מתנצל. בשקט, אבל מתנצל', 'מישהו בתור מוחא כפיים', 'אמת טהורה. מי היה מאמין'], PASS = ['נסיעה טובה. ולא להסתכל אחורה', 'חותמת, חיוך, קדימה', 'המזוודה עברה. מה היה בה? לך תדע'];
const im = (k, c = '') => `<img class="${c}" src="img/g${k}.webp" alt="${KIND[k][0]}">`, coin = '<img class="co" src="img/coin.webp" alt="מטבעות">';
const trav = () => G.on.filter(p => p !== G.off), cap = () => G.ev === 3 ? 3 : 5, fine = k => FINE[k] * (G.ev === 2 ? 2 : 1), goods = p => sum(G.stall[p]);
const cardOut = () => { if (!G.deck.length) { G.deck = shuf(G.disc); G.disc = []; } return G.deck.pop(); };
const fill = p => { while (G.H[p].length < 6) { const k = cardOut(); if (k == null) break; G.H[p].push(k); } G.H[p].sort((a, b) => a - b); };
const table = () => { const kings = [0, 1, 2, 3].map(k => { const m = Math.max(...G.on.map(p => G.stall[p][k])); return m > 0 ? G.on.filter(p => G.stall[p][k] === m) : []; });
  return G.on.map(p => { const g = sum(G.stall[p].map((n, k) => n * KIND[k][1])), kn = kings.reduce((s, l) => s + (l.includes(p) ? Math.floor(KING / l.length) : 0), 0), o = G.stall[p][G.ord[p]] >= NEED[G.ord[p]] ? 12 : 0; return { p, c: G.coins[p], g, kn, o, t: G.coins[p] + g + kn + o, sm: G.stall[p].slice(4) }; }).sort((a, b) => b.t - a.t); };

Start({
  title: 'אין מה להצהיר', sub: 'מבריחים, משקרים בפרצוף ומשחדים את המוכס. 2 עד 4 שחקנים.', botMs: 1500,
  rules: `<p><b>המטרה:</b> לסיים עם הכי הרבה כסף. סופרים מטבעות, את שווי הסחורה שהעברתם ובונוסים.</p><p><b>בכל סיבוב</b> שחקן אחד הוא המוכס. השאר מחליפים עד 3 קלפים, אורזים מזוודה ומצהירים על סוג אחד של סחורה חוקית.</p><p><b>המספר תמיד אמיתי, הסוג לא חייב.</b> אפשר להצהיר ״3 חומוס״ ולהעביר תוכי.</p><p><b>המוכס</b> שואל שאלה, ואז מחליט: להעביר (ולקחת את השוחד), לדרוש יותר, לשקף פריט אחד (3 פעמים בכל המשחק) או לפתוח.</p><p><b>פתחו ושיקרתם?</b> מה שלא תואם להצהרה מוחרם, ומשלמים למוכס קנס. <b>פתחו ואמרתם אמת?</b> המוכס משלם לכם.</p><p><b>בסוף:</b> ${KING} מטבעות למי שיש לו הכי הרבה מכל סחורה חוקית, ו־12 על ההזמנה הסודית שלכם.</p>`,
  stage: `<img src="img/bg.jpg" width="1920" height="1080" alt=""><div id="bd"></div><div id="scr"></div><div id="ppl"></div><div id="blt"></div><div id="bub"></div><div id="rev"></div><div id="chips"></div><div id="fin"></div>`,
  badge: p => `${G.coins[p]} מטבעות`,
  init() {
    Object.assign(G, { deck: shuf(CNT.flatMap((n, k) => Array(n).fill(k))), disc: [], H: T4(() => []), bag: T4(() => []), dec: T4(() => 0), st: T4(() => 0), coins: T4(() => 25), stall: T4(() => Array(9).fill(0)), xr: T4(() => 3), round: 0, rounds: { 2: 10, 3: 6, 4: 4 }[G.on.length], off: G.on[0], ev: 0, evs: shuf([1, 2, 3, 4, 5, 6, 0]), qp: shuf(QS.map((_, i) => i)), qs: [], q: 0, ans: 0, bribe: 0, seen: [], free: 0, dem: 0, demd: 0, res: null, i: 0 });
    const os = shuf([4, 5, 6, 7, 8]); G.ord = T4(p => os[p]); D.round();
  },
  round() {
    if (G.round >= G.rounds) return D.finish();
    G.round++; G.off = G.on[(G.round - 1) % G.on.length]; G.ev = G.round === 1 ? 0 : G.evs[(G.round - 2) % 7]; G.st = T4(() => 0); G.bag = T4(() => []); G.res = null; G.cur = -1; G.on.forEach(fill); to('prep'); say(`סיבוב ${G.round}: ${nm(G.off)} במכס. ${EV[G.ev][0]}`); fx('chime');
  },
  inspect(i) { const t = trav(); G.i = i; if (i >= t.length) return D.round(); G.cur = t[i]; G.res = null; G.seen = []; G.free = G.ev === 1 ? 1 : 0; G.demd = 0; G.dem = 0; G.bribe = 0; if (G.qp.length < 3) G.qp = shuf(QS.map((_, j) => j)); G.qs = G.qp.splice(0, 3); to('ask'); fx('roll'); say(`ההצהרה של ${nm(G.cur)}: ${G.bag[G.cur].length} ${KIND[G.dec[G.cur]][0]}`); },
  next() { D.inspect(G.i + 1); },
  settle(open) {
    const c = G.cur, o = G.off, bag = G.bag[c], d = G.dec[c], r = { open, ok: [], bad: [], pay: 0, from: -1, bribe: 0, line: '' };
    if (open) { if (G.ev === 6) G.coins[o] = Math.max(0, G.coins[o] - 2); r.ok = bag.filter(k => k === d); r.bad = bag.filter(k => k !== d); r.from = r.bad.length ? c : o; r.pay = Math.min(G.coins[r.from], sum((r.bad.length ? r.bad : r.ok).map(fine))); G.coins[r.from] -= r.pay; G.coins[r.from === c ? o : c] += r.pay; G.disc.push(...r.bad); r.line = any(r.bad.length ? CAUGHT : CLEAN); }
    else { r.ok = bag; r.bribe = G.bribe; G.coins[c] -= r.bribe; G.coins[o] += r.bribe; r.line = any(PASS); }
    r.ok.forEach(k => { G.stall[c][k]++; if (G.ev === 4 && legal(k)) G.coins[c]++; }); G.res = r; to('reveal'); fx(open ? (r.bad.length ? 'caught' : 'clean') : 'pass');
    say(open ? r.bad.length ? `נתפס! קנס של ${r.pay} על ${nm(c)}` : `הכול אמת! ${nm(o)} במינוס ${r.pay}` : `המזוודה של ${nm(c)} עברה${r.bribe ? ` תמורת ${r.bribe} מטבעות` : ' בלי שוחד'}`); wait(open ? 4200 + bag.length * 700 : 4300, 'next');
  },
  finish() { G.fin = table(); G.win = G.fin[0].p; to('end'); fx('win'); say(`${nm(G.win)} עם הכי הרבה כסף`); },
  act(p, a, v) {
    const ph = G.phase, H = G.H[p];
    if (ph === 'prep' && p !== G.off) {
      const ix = [...new Set(ints(String(v).split('|').pop()))].filter(i => i >= 0 && i < H.length);
      if (a === 'swap' && G.st[p] === 0) { if (ix.length > 3) return; const x = ix.map(i => H[i]); G.H[p] = H.filter((_, i) => !ix.includes(i)); fill(p); G.disc.push(...x); G.st[p] = 1; fx('tap'); return changed(); }
      if (a === 'pack' && G.st[p] === 1) { const t = +String(v).split('|')[0]; if (!(t >= 0 && t < 4) || !ix.length || ix.length > cap()) return; G.bag[p] = ix.map(i => H[i]); G.dec[p] = t; G.H[p] = H.filter((_, i) => !ix.includes(i)); G.st[p] = 2; fx('zip'); if (trav().every(q => G.st[q] === 2)) D.inspect(0); return changed(); }
      return;
    }
    const off = p === G.off, me = p === G.cur;
    if (ph === 'ask' && off && a === 'q' && G.qs.includes(v)) { G.q = v; to('answer'); fx('talk'); return changed(); }
    if (ph === 'answer' && me && a === 'ans') { const [x, b] = ints(v); if (!(x >= 1 && x <= 3)) return; G.ans = x; G.bribe = G.ev === 5 ? 0 : Math.max(0, Math.min(MAXB, G.coins[p], b || 0)); to('judge'); fx(G.bribe ? 'coin' : 'talk'); return changed(); }
    if (ph === 'judge' && off) {
      if (a === 'xray') { const l = G.bag[G.cur].map((_, i) => i).filter(i => !G.seen.includes(i)); if (!l.length || !(G.free || G.xr[p])) return; if (G.free) G.free = 0; else G.xr[p]--; G.seen.push(any(l)); fx('xray'); say(`שיקוף של פריט אחד. התוצאה רק אצל המוכס`); return changed(); }
      if (a === 'dem' && !G.demd && G.ev !== 5 && v > G.bribe && v <= Math.min(20, G.coins[G.cur])) { G.dem = v; G.demd = 1; to('demand'); fx('talk'); say(`${nm(p)}: ״${v} מטבעות, ולא ראיתי כלום״`); return changed(); }
      if (a === 'pass') { D.settle(false); return changed(); } if (a === 'open') { D.settle(true); return changed(); }
    }
    if (ph === 'demand' && me) { if (a === 'yes') { G.bribe = G.dem; D.settle(false); return changed(); } if (a === 'no') { to('judge'); say(`${nm(p)}: ״לא משלמים״`); return changed(); } }
  },
  bot(p) {
    const ph = G.phase, H = G.H[p];
    if (ph === 'prep' && p !== G.off && G.st[p] < 2) {
      const n = [0, 1, 2, 3].map(k => H.filter(x => x === k).length), best = n.indexOf(Math.max(...n)), con = H.map((k, i) => i).filter(i => !legal(H[i]));
      if (!G.st[p]) { D.act(p, 'swap', H.map((k, i) => i).filter(i => legal(H[i]) && H[i] !== best).slice(0, 3).join()); return 1; }
      const same = H.map((k, i) => i).filter(i => H[i] === best), bluff = Math.random() < .5 && con.length; let l = bluff ? [...con.slice(0, 1 + rnd(2)), ...same] : same.length ? same : [0]; D.act(p, 'pack', `${best}|${l.slice(0, cap()).join()}`); return 1;
    }
    if (ph === 'ask' && p === G.off) { D.act(p, 'q', any(G.qs)); return 1; }
    if (ph === 'answer' && p === G.cur) { const lies = G.bag[p].filter(k => k !== G.dec[p]).length, b = lies ? (Math.random() < .7 ? 2 + rnd(5) : 0) : Math.random() < .25 ? 1 + rnd(3) : 0; D.act(p, 'ans', `${1 + rnd(3)},${b}`); return 1; }
    if (ph === 'judge' && p === G.off) {
      const bag = G.bag[G.cur], bad = G.seen.some(i => bag[i] !== G.dec[G.cur]), n = bag.length; if (bad) { D.act(p, 'open', 0); return 1; }
      let s = .16 + .09 * n + (G.bribe ? .12 : 0) - G.bribe * .035 - G.seen.length * .16; if (!G.seen.length && (G.free || G.xr[p]) && Math.random() < .35) { D.act(p, 'xray', 0); return 1; }
      if (!G.demd && G.ev !== 5 && G.bribe < 5 && G.coins[G.cur] > 7 && Math.random() < .22) { D.act(p, 'dem', G.bribe + 3 + rnd(3)); return 1; } D.act(p, Math.random() < s ? 'open' : 'pass', 0); return 1;
    }
    if (ph === 'demand' && p === G.cur) { const l = sum(G.bag[p].filter(k => k !== G.dec[p]).map(k => KIND[k][1] + fine(k))); D.act(p, l > G.dem * 1.6 ? 'yes' : 'no', 0); return 1; }
    return 0;
  },
  mine: p => G.phase === 'prep' ? p !== G.off && G.st[p] < 2 : ['ask', 'judge'].includes(G.phase) ? p === G.off : ['answer', 'demand'].includes(G.phase) && p === G.cur,
  key: p => G.phase + G.round + '-' + G.cur + '-' + G.st[p] + '-' + G.demd,
  local(p, a, v, u) {
    if (a === 'c') { u.s = u.s || []; const m = G.st[p] ? cap() : 3; u.s = u.s.includes(v) ? u.s.filter(x => x !== v) : u.s.length < m ? [...u.s, v] : u.s; if (G.st[p] && u.d == null) { const k = u.s.map(i => G.H[p][i]).find(legal); u.auto = k ?? 0; } }
    if (a === 'd') u.d = v; if (a === 'a') u.a = v; if (a === 'b') u.b = Math.max(0, Math.min(MAXB, G.coins[p], (u.b || 0) + v)); if (a === 'm') u.m = Math.max(G.bribe + 1, Math.min(20, G.coins[G.cur], (u.m || G.bribe + 4) + v)); if (a === 'o') u.o = !u.o;
  },
  phone(p, u) {
    const H = G.H[p], ph = G.phase, off = p === G.off, me = p === G.cur, own = `<details class="own"><summary>פריטים במחסן שלי: ${goods(p)}</summary><div class="st">${G.stall[p].map((n, k) => n ? `<span class="${legal(k) ? '' : 'ill'}">${im(k)}<b>${n}</b></span>` : '').join('') || 'עוד ריק'}</div></details><p class="ord">${im(G.ord[p])}<span><b>הזמנה סודית, 12 מטבעות</b>${ORD[G.ord[p]]} (${Math.min(G.stall[p][G.ord[p]], NEED[G.ord[p]])} מתוך ${NEED[G.ord[p]]})</span></p>`;
    const cards = s => `<div class="cards">${H.map((k, i) => `<button data-l="c" data-v="${i}" aria-pressed="${s.includes(i)}" class="${legal(k) ? '' : 'ill'}">${im(k)}<b>${KIND[k][0]}</b><i>${KIND[k][1]}</i></button>`).join('')}</div>`;
    const ev = `<p class="ev"><b>${EV[G.ev][0]}.</b> ${EV[G.ev][1]}</p>`;
    if (ph === 'prep') {
      if (off) return `<p class="big">המשמרת שלך במכס</p>${ev}<p>הנוסעים אורזים. זה הזמן להסתכל להם בעיניים.</p><p class="xr">נשארו לך <b>${G.xr[p]}</b> שיקופים לכל המשחק</p>${own}`;
      const s = u.s || [];
      if (!G.st[p]) return `<p class="big">מה זורקים?</p>${ev}<p>בוחרים עד 3 קלפים להחלפה. אדום = אסור בהצהרה, אבל שווה הרבה.</p>${cards(s)}${B('swap', s.join(), s.length ? `להחליף ${s.length === 1 ? 'קלף אחד' : s.length + ' קלפים'}` : 'הכול טוב, ממשיכים לאריזה', 'go')}${own}`;
      if (G.st[p] === 1) { const d = u.d ?? u.auto ?? 0, bad = s.map(i => H[i]).filter(k => k !== d), f = sum(bad.map(fine)); return `<p class="big">אורזים מזוודה</p>${ev}<p>עד ${cap()} פריטים.</p>${cards(s)}<p><b>ומצהירים שיש כאן ${s.length || ''}</b></p><div class="dec">${[0, 1, 2, 3].map(k => L('d', k, im(k) + KIND[k][0], d === k ? 'on' : '')).join('')}</div><p class="${bad.length ? 'lie' : 'true'}">${!s.length ? 'בחרו לפחות פריט אחד' : bad.length ? `שקר: ${bad.length} לא תואמים. אם יפתחו, קנס ${f}` : 'אמת לאמיתה. אם יפתחו, המוכס משלם לך'}</p>${B('pack', d + '|' + s.join(), 'לסגור מזוודה', 'go', !s.length)}${own}`; }
      return `<p class="big">המזוודה סגורה</p><p>הצהרת על ${G.bag[p].length} ${KIND[G.dec[p]][0]}. להיראות רגוע.</p><div class="st">${G.bag[p].map(k => `<span class="${legal(k) ? '' : 'ill'}">${im(k)}</span>`).join('')}</div>${own}`;
    }
    const c = G.cur, n = G.bag[c]?.length, decl = `<p class="decl">${im(G.dec[c])}<span>${nm(c)}: <b>${n} ${KIND[G.dec[c]][0]}</b></span></p>`;
    if (ph === 'ask') return off ? `<p class="big">מה שואלים?</p>${decl}<div class="opt">${G.qs.map(q => B('q', q, QS[q][0])).join('')}</div>${own}` : `<p class="big">${me ? 'המוכס בודק אותך' : 'בודקים את ' + nm(c)}</p>${decl}${own}`;
    if (ph === 'answer') { if (!me) return `<p class="big">״${QS[G.q][0]}״</p><p>${nm(c)} בחיפוש אחר תשובה טובה.</p>${decl}${own}`; const b = u.b || 0; return `<p class="big">״${QS[G.q][0]}״</p><div class="opt">${[1, 2, 3].map(i => L('a', i, QS[G.q][i], u.a === i ? 'on' : '')).join('')}</div>${G.ev === 5 ? '<p class="ev">מצלמות נסתרות: בלי שוחד הסיבוב</p>' : `<div class="brb">${coin}<span>שוחד קטן?</span>${L('b', -1, '−', '', b < 1)}<b>${b}</b>${L('b', 1, '+', '', b >= Math.min(MAXB, G.coins[p]))}</div>`}${B('ans', `${u.a || 0},${b}`, 'לענות למוכס', 'go', !u.a)}<div class="st">${G.bag[p].map(k => `<span class="${legal(k) ? '' : 'ill'}">${im(k)}</span>`).join('')}</div>`; }
    if (ph === 'judge') {
      if (!off) return `<p class="big">${me ? 'המוכס חושב' : 'מה יחליט המוכס?'}</p>${decl}${G.bribe ? `<p>על השולחן: ${G.bribe} מטבעות</p>` : ''}${me && G.seen.length ? '<p class="lie">הוא שיקף לך פריט</p>' : ''}${own}`;
      const left = G.seen.length < n, m = u.m || Math.min(20, G.coins[c], G.bribe + 4);
      return `<p class="big">לפתוח או לא?</p>${decl}<p>״${QS[G.q][G.ans]}״</p>${G.bribe ? `<p class="mon">${coin}<b>${G.bribe} מטבעות</b> מונחים על הדלפק</p>` : ''}${G.seen.length ? `<div class="xrs">${G.seen.map(i => `<span>${im(G.bag[c][i])}<b>${KIND[G.bag[c][i]][0]}</b></span>`).join('')}</div>` : ''}${B('xray', 0, `שיקוף פריט אחד (${G.free ? 'חינם' : 'נשארו ' + G.xr[p]})`, '', !left || !(G.free || G.xr[p]))}<div class="two">${B('pass', 0, G.bribe ? `להעביר ולקחת ${G.bribe}` : 'להעביר', 'okb')}${B('open', 0, 'לפתוח!' + (G.ev === 6 ? ' (עולה 2)' : ''), 'bad')}</div>${!G.demd && G.ev !== 5 && G.coins[c] > G.bribe ? `<div class="brb">${L('m', -1, '−', '', m <= G.bribe + 1)}<b>${m}</b>${L('m', 1, '+', '', m >= Math.min(20, G.coins[c]))}${B('dem', m, 'לדרוש יותר')}</div>` : ''}`;
    }
    if (ph === 'demand') return me ? `<p class="big">המוכס רוצה ${G.dem} מטבעות</p><p>יש לך ${G.coins[p]}. משלמים ועוברים, או מסתכנים.</p><div class="st">${G.bag[p].map(k => `<span class="${legal(k) ? '' : 'ill'}">${im(k)}</span>`).join('')}</div>${B('yes', 0, `לשלם ${G.dem} ולעבור`, 'go')}${B('no', 0, 'לא משלם. שיפתח', 'bad')}` : `<p class="big">${G.dem} מטבעות על השולחן</p><p>ההחלטה אצל ${nm(c)}.</p>`;
    if (ph === 'reveal') return `<p class="big">${G.msg}</p><p>${G.res.line}</p>${own}`;
    return '';
  },
  endPhone: p => { const i = G.fin.findIndex(r => r.p === p), r = G.fin[i]; return `<p class="big">${i ? 'מקום ' + (i + 1) : 'ניצחת! חף מפשע'}</p><div class="sumr"><p>מטבעות<b>${r.c}</b></p><p>סחורה<b>${r.g}</b></p><p>הכי הרבה מסוג<b>${r.kn}</b></p><p>הזמנה סודית<b>${r.o}</b></p><p>סך הכול<b>${r.t}</b></p></div>`; },
  tv() {
    const ph = G.phase, c = G.cur, o = G.off, end = ph === 'end', insp = !end && ph !== 'prep';
    put('bd', end ? '' : `<span>סיבוב ${G.round}/${G.rounds}</span><b>${EV[G.ev][0]}</b><span>${EV[G.ev][1]}</span>`); $('bd').hidden = end;
    let s = ''; if (ph === 'prep') s = `<h2>${nm(o)} במכס</h2><p>הנוסעים אורזים מזוודה</p>`; else if (insp) { const d = G.dec[c], n = G.bag[c].length; s = ph === 'reveal' ? '' : `<p>מוצהר על ידי ${nm(c)}</p><h2>${n} ${KIND[d][0]}</h2><div class="x">${G.seen.length ? '<img class="scan" src="img/g' + G.dec[c] + '.webp" alt=""><em>שיקוף… התוצאה אצל המוכס</em>' : im(d).repeat(n)}</div>`; }
    put('scr', s); $('scr').hidden = end || ph === 'reveal';
    const t = trav(); put('ppl', end ? '' : `<div class="off"><img src="img/off.webp" alt=""><b style="--c:${COL[o]};--t:${INK[o]}">${nm(o)}, המוכס</b></div>` + (insp ? `<div class="trv${ph === 'reveal' && G.res.open && G.res.bad.length ? ' shk' : ''}"><img src="img/p${c}.webp" alt=""><b style="--c:${COL[c]};--t:${INK[c]}">${nm(c)}</b></div>` : t.map((q, i) => `<div class="wt w${t.length}" style="--i:${i}"><img src="img/p${q}.webp" alt=""><b style="--c:${COL[q]};--t:${INK[q]}">${nm(q)}: ${['בחירת קלפים', 'אריזה', 'הכול ארוז'][G.st[q]]}</b>${G.st[q] === 2 ? `<img class="sb" src="img/bag${q}.webp" alt="">` : ''}</div>`).join('')));
    put('blt', insp && ph !== 'reveal' ? `<img class="cb" src="img/bag${c}.webp" alt="">${G.bribe && ph !== 'answer' ? `<div class="br">${coin}<b>${ph === 'demand' ? G.dem + '?' : G.bribe}</b></div>` : ''}` : '');
    put('bub', insp && ph !== 'reveal' && ph !== 'ask' ? `<div class="bo">${ph === 'demand' ? `${G.dem} מטבעות, ולא ראיתי כלום` : QS[G.q][0]}</div>${ph === 'judge' || ph === 'demand' ? `<div class="bt_">${QS[G.q][G.ans]}</div>` : ''}` : '');
    const r = G.res; put('rev', ph === 'reveal' ? r.open ? `<div class="its">${[...r.ok.map(k => [k, 1]), ...r.bad.map(k => [k, 0])].map(([k, y], i) => `<div class="${y ? 'y' : 'n'}" style="--d:${.6 + i * .55}s">${im(k)}<b>${KIND[k][0]}</b></div>`).join('')}</div><img class="opn" src="img/bago${c}.webp" alt=""><div class="stamp ${r.bad.length ? 'red' : 'grn'}" style="--d:${.9 + (r.ok.length + r.bad.length) * .55}s">${r.bad.length ? 'נתפס!' : 'נקי!'}</div><p style="--d:${1.3 + (r.ok.length + r.bad.length) * .55}s">${r.bad.length ? `קנס של ${r.pay} על ${nm(c)}` : `פיצוי של ${r.pay} ל${nm(c)}`}. ${r.line}</p>` : `<img class="go_" src="img/bag${c}.webp" alt=""><div class="stamp grn" style="--d:.2s">עבר!</div><p style="--d:.8s">${r.bribe ? `${r.bribe} מטבעות החליפו כיס. ` : ''}${r.line}</p>` : '');
    put('chips', end ? '' : G.on.map(p => `<div style="--c:${COL[p]};--t:${INK[p]}"><b>${nm(p)}</b>${coin}<span>${G.coins[p]}</span><i>במחסן: ${goods(p)}</i></div>`).join(''));
    put('fin', end ? `<h1>${nm(G.win)}: אין הוכחות</h1><div class="rows">${G.fin.map((x, i) => `<div class="r" style="--c:${COL[x.p]};--t:${INK[x.p]};--d:${.4 + (G.fin.length - i) * .9}s"><img src="img/p${x.p}.webp" alt=""><b>${nm(x.p)}</b><div class="sm">${x.sm.map((n, k) => im(k + 4).repeat(Math.min(4, n))).join('') || '<small>אפס הברחות. חשוד מאוד</small>'}</div><span>${x.c} מטבעות + ${x.g} סחורה + ${x.kn} הכי הרבה + ${x.o} הזמנה</span><strong>${x.t}</strong></div>`).join('')}</div>` : ''); $('fin').hidden = !end;
  },
  fx(t) {
    const S = Snd; ({ chime: () => S.tune([659, 523, 587, 392], .28, 'sine', .14, .7), roll: () => S.noise(1.1, .1, 240, 160, 1.2), tap: () => S.beep(420, .07, 'square', .04), zip: () => S.noise(.4, .12, 900, 3400, 3), talk: () => [0, 1, 2, 3].map(i => S.beep(180 + rnd(140), .07, 'sawtooth', .035, 150 + rnd(100), i * .09)), coin: () => [0, 1, 2].map(i => S.beep(1500 + i * 260, .2, 'sine', .08, 1500 + i * 260, i * .07)), xray: () => { S.beep(90, 1.1, 'sawtooth', .05, 700); S.beep(1200, .3, 'sine', .07, 1200, 1.1); }, pass: () => { S.noise(.12, .3, 200, 90, .7); S.tune([523, 659, 784], .1, 'triangle', .1); }, caught: () => { const n = G.res.ok.length + G.res.bad.length; for (let i = 0; i < n; i++) S.beep(i < G.res.ok.length ? 660 : 170, .22, i < G.res.ok.length ? 'sine' : 'sawtooth', .08, i < G.res.ok.length ? 660 : 110, .6 + i * .55); [0, 1, 2, 3].map(i => S.beep(i % 2 ? 660 : 880, .3, 'square', .05, i % 2 ? 660 : 880, .9 + n * .55 + i * .3)); }, clean: () => { const n = G.res.ok.length; for (let i = 0; i < n; i++) S.beep(560 + i * 70, .22, 'sine', .08, 560 + i * 70, .6 + i * .55); S.tune([0, 0, 0, 0, 0, 0, 0, 0, 0, 523, 659, 784, 1047], (.9 + n * .55) / 9, 'triangle', .1); }, win: () => S.tune([392, 523, 659, 784, 659, 784, 1047], .16, 'triangle', .13, .5) }[t] || (() => {}))();
  },
});
