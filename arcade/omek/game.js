/* דממה במעמקים: כל צוללת סמויה. כולם שומעים לאן כל אחד זז, ואף אחד לא יודע מאיפה הוא התחיל */
const W = 12, H = 9, N = W * H, ISL = [[2, 1], [3, 1], [9, 1], [6, 2], [1, 4], [4, 4], [4, 5], [8, 4], [10, 5], [7, 6], [2, 7], [5, 7], [9, 7]], LAND = new Set(ISL.map(([x, y]) => y * W + x));
const X = i => i % W, Y = i => i / W | 0, at = (x, y) => x < 0 || y < 0 || x >= W || y >= H || LAND.has(y * W + x) ? -1 : y * W + x, SEA = [...Array(N).keys()].filter(i => !LAND.has(i));
const DR = { u: [0, -1, 'צפונה'], d: [0, 1, 'דרומה'], l: [-1, 0, 'מערבה'], r: [1, 0, 'מזרחה'] }, step = (i, k) => at(X(i) + DR[k][0], Y(i) + DR[k][1]), sec = i => (Y(i) / 3 | 0) * 3 + (X(i) / 4 | 0), cheb = (a, b) => Math.max(Math.abs(X(a) - X(b)), Math.abs(Y(a) - Y(b)));
const SY = [['טורפדו', 3, 'torp', 'פוגע עד 4 צעדים מכם'], ['סונאר', 2, 'sonar', 'שואלים אם האויב באזור מסוים'], ['דממה', 3, 'quiet', 'זזים עד 4 צעדים בלי שאף אחד שומע'], ['מוקש', 3, 'mine', 'משאירים במקום, ומפוצצים כשרוצים']];
const RANGE = Array.from({ length: N }, (_, s) => { const d = { [s]: 0 }, q = [s]; if (LAND.has(s)) return d; while (q.length) { const c = q.shift(); if (d[c] < 4) for (const k in DR) { const n = step(c, k); if (n >= 0 && d[n] == null) { d[n] = d[c] + 1; q.push(n); } } } return d; });
const SN = ['צפון־מערב', 'צפון', 'צפון־מזרח', 'מערב', 'המרכז', 'מזרח', 'דרום־מערב', 'דרום', 'דרום־מזרח'];
const CREW = ['הטבח שואל אם אפשר לטגן בשקט', 'מישהו בצוות מזמזם. זה חייב להיפסק', 'המכונאי נשבע שהרעש הזה תקין', 'הקפה נגמר. המורל בסכנה', 'הסונאר שומע לוויתן. או את הבטן של יוסי', 'מי השאיר את הפריסקופ פתוח?', 'הקברניט לוחש. כולם שואלים ״מה?״', 'תרגול שקט: נכשל'];
const loud = () => G.round % 3 === 0; // סופה מעל המים: לא שומעים לאן זזים
const alive = () => G.on.filter(p => G.hull[p] > 0), dirs = p => Object.keys(DR).filter(k => { const n = step(G.pos[p], k); return n >= 0 && !G.trail[p].includes(n) && n !== G.kr; });
const near = i => SEA.filter(j => cheb(i, j) <= 1), keep = (p, f) => { const l = G.poss[p].filter(f); G.poss[p] = l.length ? l : [G.pos[p]]; };
const img = (k, c = '') => `<img class="${c}" src="img/${k}.webp" alt="">`;

Start({
  title: 'דממה במעמקים', sub: 'צוללות סמויות, מפה אחת וקראקן רעב. 2 עד 4 קברניטים.', botMs: 1500,
  rules: `<p><b>המטרה:</b> להטביע את כולם ולהישאר אחרונים.</p><p><b>המיקום שלכם סודי</b> ומופיע רק בטלפון. כל תזוזה מוכרזת בטלוויזיה (״צפונה״, ״מזרחה״), וככה כולם מנסים להבין איפה אתם. האזורים הצבועים בטלוויזיה הם המקומות שבהם כל צוללת עדיין יכולה להיות.</p><p><b>בכל תור:</b> זזים צעד אחד, טוענים מערכת אחת, ואם משהו מוכן אפשר להפעיל אותו.</p><p><b>בכל סיבוב שלישי יש סופה:</b> אף אחד לא שומע לאן זזתם. זה הזמן להיעלם.</p><p><b>אסור לחצות את השובל שלכם.</b> נתקעתם? עולים לפני השטח: השובל נמחק וכל המערכות נטענות קצת, אבל כולם יודעים באיזה אזור אתם, ומפסידים תור.</p><p><b>טורפדו ומוקש:</b> פגיעה ישירה 2 נזק, משבצת ליד 1. גם לכם. <b>סונאר:</b> שאלה של כן או לא על אזור. <b>דממה:</b> תזוזה שאף אחד לא שומע.</p><p><b>הקראקן</b> שוחה לעבר הרעש האחרון. צוללת שהוא תופס סופגת נזק ומתגלה.</p>`,
  stage: `<img src="img/sea.jpg" width="1920" height="1080" alt=""><svg id="mp" viewBox="0 0 1920 1080" width="1920" height="1080"></svg><div id="subs"></div><img id="krk" src="img/kraken.webp" alt=""><div id="boom"></div><div id="msg"></div><div id="pl"></div><div id="crew"></div><div id="big"></div><div id="fin"></div>`,
  badge: p => `${G.hull[p]} שריון`, feed: 1,
  init() { const hp = 3; Object.assign(G, { pos: T4(() => -1), trail: T4(() => []), en: T4(() => [0, 0, 0, 0]), hull: T4(p => G.on.includes(p) ? hp : 0), hp, mines: T4(() => []), poss: T4(() => [...SEA]), hist: T4(() => []), skip: T4(() => 0), kr: at(5, 3), noise: -1, round: 1, cur: any(G.on), crew: any(CREW), turn: 0, res: null }); to('place'); say('קברניטים, בוחרים בסוד מאיפה מתחילים'); fx('dive'); },
  boom(i, by, kind) {
    fx('boom', i); G.noise = i; const hit = [];
    for (const p of alive()) { const d = cheb(G.pos[p], i), n = d === 0 ? 2 : d === 1 ? 1 : 0; if (n) { G.hull[p] = Math.max(0, G.hull[p] - n); hit.push(`${n === 2 ? 'פגיעה ישירה ב' : 'נזק ל'}${nm(p)}`); } if (n === 2) G.poss[p] = [i]; else keep(p, c => (cheb(c, i) === 1) === (n === 1) && (n === 1 || c !== i)); }
    say(`${kind} של ${nm(by)}: ${hit.length ? hit.join(', ') : 'החטיא. הדגים בהלם'}`); D.dead();
  },
  dead() { for (const p of G.on) if (G.hull[p] <= 0 && !G.skip[p + 'x']) { if (G.sunk?.includes(p)) continue; G.sunk = [...(G.sunk || []), p]; fx('sink', G.pos[p]); say(`${nm(p)} בקרקעית הים. ${any(['הדגים מודים על הדירה החדשה', 'הקברניט ירד אחרון. עם הקפה', 'לפחות עכשיו שקט'])}`); } },
  over() { const a = alive(); if (a.length > 1) return false; G.win = a.length ? a[0] : -1; to('end'); fx('win'); say(a.length ? `הים של ${nm(G.win)}` : 'כולם טבעו. הקראקן ניצח'); return true; },
  end() {
    if (D.over()) return; const a = alive(); let i = G.on.indexOf(G.cur), g = 0;
    do { i++; if (i >= G.on.length) { i = 0; G.round++; D.kraken(); if (D.over()) return; if (loud()) fx('surf'); } const p = G.on[i]; if (G.hull[p] > 0) { if (G.skip[p]) { G.skip[p] = 0; say(`${nm(p)} על פני השטח, בלי תור`); } else break; } } while (++g < 12);
    G.cur = G.on[i]; G.turn++; if (G.turn % 4 === 0) G.crew = any(CREW); to('move');
  },
  kraken() {
    for (let s = 0; s < (G.noise >= 0 ? 2 : 1); s++) {
      const nb = SEA.filter(j => cheb(j, G.kr) === 1); if (!nb.length) break; let t = any(nb);
      if (G.noise >= 0) { const d = { [G.noise]: 0 }, q = [G.noise]; while (q.length) { const c = q.shift(); for (const j of SEA) if (d[j] == null && cheb(j, c) === 1) { d[j] = d[c] + 1; q.push(j); } } t = nb.sort((a, b) => (d[a] ?? 99) - (d[b] ?? 99))[0]; }
      G.kr = t; if (t === G.noise) G.noise = -1; const v = alive().filter(p => G.pos[p] === t);
      if (v.length) { v.forEach(p => { G.hull[p]--; G.poss[p] = [t]; }); fx('kraken', t); say(`הקראקן תפס את ${v.map(nm).join(' ואת ')}! נזק, והמיקום נחשף`); const far = SEA.filter(j => alive().every(p => cheb(G.pos[p], j) >= 4)); G.kr = far.length ? any(far) : any(SEA.filter(j => alive().every(p => G.pos[p] !== j))); G.noise = -1; D.dead(); return; }
      alive().forEach(p => keep(p, c => c !== t));
    }
  },
  act(p, a, v) {
    const ph = G.phase, me = p === G.cur && G.hull[p] > 0, pos = G.pos[p];
    if (ph === 'place') { if (a !== 'place' || G.pos[p] >= 0 || !SEA.includes(v) || cheb(v, G.kr) < 2) return; G.pos[p] = v; G.trail[p] = [v]; G.hist[p] = [v]; fx('ping'); if (G.on.every(q => G.pos[q] >= 0)) { alive().forEach(q => keep(q, c => cheb(c, G.kr) >= 2)); to('move'); say(`${nm(G.cur)} בתור הראשון. דממה בבקשה`); fx('dive'); } return changed(); }
    if (!me) return;
    if (ph === 'move') {
      if (a === 'go' && dirs(p).includes(v)) { const n = step(pos, v); G.pos[p] = n; G.trail[p].push(n); G.hist[p].push(n); const s = new Set((loud() ? Object.keys(DR) : [v]).flatMap(k => G.poss[p].map(c => step(c, k))).filter(c => c >= 0 && c !== G.kr)); G.poss[p] = s.size ? [...s] : [n]; say(loud() ? `${nm(p)}: שששש, הסופה מכסה על הרעש` : `${nm(p)}: ${DR[v][2]}`); fx('ping'); D.charge(p); return changed(); }
      if (a === 'quiet' && G.en[p][2] >= 3) { const [k, m] = String(v).split(','), n = +m; if (!DR[k] || !(n >= 0 && n <= 4)) return; let c = pos; const l = []; for (let i = 0; i < n; i++) { c = step(c, k); if (c < 0 || c === G.kr || G.trail[p].includes(c)) return; l.push(c); } G.en[p][2] = 0; G.pos[p] = c; G.trail[p].push(...l); G.hist[p].push(...l); const s = new Set(); G.poss[p].forEach(b => { s.add(b); for (const d in DR) { let q = b; for (let i = 0; i < 4; i++) { q = step(q, d); if (q < 0 || q === G.kr) break; s.add(q); } } }); G.poss[p] = [...s]; say(`${nm(p)}: דממה. לאן? אין לדעת`); fx('quiet'); D.charge(p); return changed(); }
      if (a === 'surf') { G.trail[p] = [pos]; G.skip[p] = 1; G.en[p] = G.en[p].map((e, i) => Math.min(SY[i][1], e + 1)); const s = sec(pos); keep(p, c => sec(c) === s); const w = SEA.filter(c => sec(c) === s); G.noise = w[w.length >> 1]; say(`${nm(p)} עולה לפני השטח! אזור: ${SN[s]}`); fx('surf'); D.end(); return changed(); }
      return;
    }
    if (ph === 'charge' && a === 'ch' && SY[v] && G.en[p][v] < SY[v][1]) { G.en[p][v]++; fx('charge'); D.ready(p) ? to('fire') : D.end(); return changed(); }
    if (ph === 'fire') {
      if (a === 'done') { D.end(); return changed(); }
      if (a === 'torp' && G.en[p][0] >= 3 && RANGE[pos][v] != null) { G.en[p][0] = 0; keep(p, c => RANGE[c][v] != null); D.boom(v, p, 'טורפדו'); D.end(); return changed(); }
      if (a === 'sonar' && G.en[p][1] >= 2) { const [q, s] = ints(v); if (q === p || !alive().includes(q) || !SN[s]) return; G.en[p][1] = 0; const y = sec(G.pos[q]) === s; keep(q, c => (sec(c) === s) === y); G.res = { q, s, y }; say(`סונאר של ${nm(p)}: ${nm(q)} באזור ${SN[s]}? ${y ? 'כן!' : 'לא'}`); fx('sonar', { s, y }); D.end(); return changed(); }
      if (a === 'mine' && G.en[p][3] >= 3 && !G.mines[p].includes(pos)) { G.en[p][3] = 0; G.mines[p].push(pos); say(`${nm(p)}: מוקש במים. אף אחד לא יודע איפה`); fx('mine'); D.end(); return changed(); }
      if (a === 'det' && G.mines[p].includes(v)) { G.mines[p] = G.mines[p].filter(m => m !== v); D.boom(v, p, 'מוקש'); D.end(); return changed(); }
    }
  },
  charge(p) { G.en[p].some((e, i) => e < SY[i][1]) ? to('charge') : D.ready(p) ? to('fire') : D.end(); },
  ready: p => G.en[p][0] >= 3 || G.en[p][1] >= 2 || G.en[p][3] >= 3 && !G.mines[p].includes(G.pos[p]) || G.mines[p].length > 0,
  score(p, i) { let s = 0; for (const q of alive()) if (q !== p) { const l = G.poss[q]; s += l.reduce((x, c) => x + (c === i ? 2 : cheb(c, i) === 1 ? 1 : 0), 0) / l.length; } const d = cheb(G.pos[p], i); return s - (d === 0 ? 3 : d === 1 ? 1.4 : 0); },
  bot(p) {
    if (G.phase === 'place') { if (G.pos[p] >= 0) return 0; D.act(p, 'place', any(SEA.filter(c => cheb(c, G.kr) >= 2))); return 1; } if (p !== G.cur || !(G.hull[p] > 0)) return 0; const en = G.en[p];
    if (G.phase === 'move') {
      const free = (c, t) => { const s = new Set([c]), q = [c]; while (q.length && s.size < 24) { const x = q.shift(); for (const k in DR) { const n = step(x, k); if (n >= 0 && !t.includes(n) && !s.has(n) && n !== G.kr) { s.add(n); q.push(n); } } } return s.size; };
      if (en[2] >= 3 && G.poss[p].length < 9) { const o = []; for (const k in DR) { let c = G.pos[p]; for (let n = 1; n < 5; n++) { c = step(c, k); if (c < 0 || c === G.kr || G.trail[p].includes(c)) break; o.push([k, n, free(c, G.trail[p])]); } } if (o.length) { const b = o.sort((x, y) => y[2] - x[2] + Math.random() * 4 - 2)[0]; D.act(p, 'quiet', `${b[0]},${b[1]}`); return 1; } }
      const ds = dirs(p); if (!ds.length) { D.act(p, 'surf', 0); return 1; }
      const foe = alive().filter(q => q !== p).sort((a, b) => G.poss[a].length - G.poss[b].length)[0], l = G.poss[foe], val = k => { const n = step(G.pos[p], k), av = sum(l.map(c => Math.abs(X(c) - X(n)) + Math.abs(Y(c) - Y(n)))) / l.length; return free(n, G.trail[p]) * .5 - (en[0] >= 2 ? av : 0) * .8 - (cheb(n, G.kr) <= 1 ? 4 : 0) + Math.random() * 2; };
      const sc = Object.fromEntries(ds.map(k => [k, val(k)])); D.act(p, 'go', ds.sort((a, b) => sc[b] - sc[a])[0]); return 1;
    }
    if (G.phase === 'charge') { const o = [0, 1, 0, 1, 2, 3].filter(i => en[i] < SY[i][1]); D.act(p, 'ch', en[0] < 3 && Math.random() < .55 ? 0 : any(o.length ? o : [3])); return 1; }
    if (G.phase === 'fire') {
      const best = (l) => l.map(i => [i, D.score(p, i)]).sort((a, b) => b[1] - a[1])[0], need = G.round > 14 ? .22 : .42, m = G.mines[p].length ? best(G.mines[p]) : null, t = en[0] >= 3 ? best(Object.keys(RANGE[G.pos[p]]).map(Number)) : null;
      if (t && t[1] >= need) { D.act(p, 'torp', t[0]); return 1; } if (m && m[1] >= .5) { D.act(p, 'det', m[0]); return 1; }
      if (en[1] >= 2) { const q = alive().filter(x => x !== p).sort((a, b) => G.poss[b].length - G.poss[a].length)[0], l = G.poss[q]; if (l.length > 6) { const c = SN.map((_, s) => l.filter(i => sec(i) === s).length), s = c.map((n, i) => [Math.abs(n - l.length / 2), i]).sort((a, b) => a[0] - b[0])[0][1]; D.act(p, 'sonar', `${q},${s}`); return 1; } }
      if (en[3] >= 3 && Math.random() < .5 && !G.mines[p].includes(G.pos[p])) { D.act(p, 'mine', 0); return 1; } D.act(p, 'done', 0); return 1;
    } return 0;
  },
  mine: p => G.phase === 'place' ? G.pos[p] < 0 : p === G.cur && G.hull[p] > 0,
  key: p => G.phase + G.turn + '-' + (G.pos[p] < 0),
  local(p, a, v, u) { if (a === 'm') { u.m = u.m === v ? '' : v; u.c = null; u.k = null; } if (a === 'c') u.c = v; if (a === 'q') { u.q = v; u.c = null; } if (a === 'k') { u.k = v; u.n = 1; } if (a === 'n') u.n = v; },
  phone(p, u) {
    const ph = G.phase, me = p === G.cur, en = G.en[p], pos = G.pos[p], foes = alive().filter(q => q !== p), kn = G.poss[p].length;
    if (ph === 'place') return pos >= 0 ? `<p class="big">ירדנו למים</p><p>מחכים לשאר הקברניטים.</p>${mapS(p, {})}` : `<p class="big">מאיפה מתחילים?</p><p>לוחצים על משבצת במים. רק אתם רואים את זה.</p>${mapS(p, { tap: SEA.filter(c => cheb(c, G.kr) >= 2), sel: u.c })}${B('place', u.c ?? -1, 'לצלול כאן', 'go', u.c == null)}`;
    if (G.hull[p] <= 0) return `<p class="big">נחים על הקרקעית</p><p>מכאן רואים הכול, אבל אסור לגלות.</p>${mapS(p, { all: 1 })}`;
    const heat = `<p class="kn ${kn < 7 ? 'hot' : ''}">${kn === 1 ? 'האויב יודע בדיוק איפה אתם!' : `האויב רואה <b>${kn}</b> מקומות שבהם אתם יכולים להיות`}</p>`;
    const sys = (f) => `<div class="sys">${SY.map((s, i) => `<${f ? 'button' : 'div'} ${f ? f(i) : ''} class="sy ${en[i] >= s[1] ? 'rd' : ''}">${img(s[2])}<b>${s[0]}</b><span>${'<i class="f"></i>'.repeat(en[i])}${'<i></i>'.repeat(s[1] - en[i])}</span></${f ? 'button' : 'div'}>`).join('')}</div>`;
    if (!me) return `<p class="big">התור של ${nm(G.cur)}</p>${mapS(p, {})}${heat}${sys()}`;
    if (ph === 'move') {
      if (u.m === 'quiet') { const mx = u.k ? (() => { let c = pos, n = 0; while (n < 4) { c = step(c, u.k); if (c < 0 || c === G.kr || G.trail[p].includes(c)) break; n++; } return n; })() : 0, k = Math.min(u.n || 1, mx); let c = pos; for (let i = 0; i < k; i++) c = step(c, u.k); return `<p class="big">דממה: לאן?</p>${mapS(p, { sel: u.k && k ? c : null })}<div class="two four">${Object.keys(DR).map(d => L('k', d, DR[d][2], u.k === d ? 'on' : '', !dirs(p).includes(d))).join('')}</div>${u.k ? `<div class="two four">${[1, 2, 3, 4].map(n => L('n', n, n, k === n ? 'on' : '', n > mx)).join('')}</div>` : ''}${B('quiet', `${u.k || 'u'},${k}`, 'להיעלם', 'go', !u.k || !k)}${L('m', 'quiet', 'ביטול')}`; }
      const ds = dirs(p); return `<p class="big">${ds.length ? (loud() ? 'סופה! לאן בורחים?' : 'לאן זזים?') : 'נתקענו!'}</p>${mapS(p, {})}${heat}<div class="pad">${['u', 'l', 'r', 'd'].map(k => `<button class="bt go k${k}" data-a="go" data-v="${k}" ${ds.includes(k) ? '' : 'disabled'}>${DR[k][2]}</button>`).join('')}</div><div class="two">${L('m', 'quiet', en[2] >= 3 ? 'דממה מוכנה' : `דממה ${en[2]}/3`, en[2] >= 3 ? 'on' : '', en[2] < 3)}${u.m === 'surf' ? B('surf', 0, 'בטוח? לעלות', 'bad') : L('m', 'surf', 'לעלות לפני השטח')}</div>${sys()}`;
    }
    if (ph === 'charge') return `<p class="big">איזו מערכת טוענים?</p>${sys(i => `data-a="ch" data-v="${i}" ${en[i] >= SY[i][1] ? 'disabled' : ''}`)}${mapS(p, {})}${heat}`;
    if (ph === 'fire') {
      if (u.m === 'torp') return `<p class="big">לאן יורים?</p><p>לוחצים על משבצת מסומנת. קרוב מדי, וגם אתם נפגעים.</p>${mapS(p, { tap: Object.keys(RANGE[pos]).map(Number), sel: u.c, hot: 1 })}${B('torp', u.c ?? -1, u.c != null && cheb(u.c, pos) <= 1 ? 'אש! (גם אתם תיפגעו)' : 'אש!', 'bad', u.c == null)}${L('m', 'torp', 'ביטול')}`;
      if (u.m === 'sonar') { const q = foes.includes(u.q) ? u.q : foes[0]; return `<p class="big">איזה אזור בודקים?</p>${foes.length > 1 ? `<div class="two">${foes.map(f => L('q', f, nm(f), q === f ? 'on' : '')).join('')}</div>` : ''}${mapS(p, { sec: 1, sel: u.c, foe: q })}${B('sonar', `${q},${u.c ?? 99}`, u.c == null ? 'לוחצים על אזור במפה' : `${nm(q)} ב${SN[u.c].replace(/^ה/, '')}?`, 'go', u.c == null)}${L('m', 'sonar', 'ביטול')}`; }
      if (u.m === 'det') return `<p class="big">איזה מוקש מפוצצים?</p>${mapS(p, { tap: G.mines[p], sel: u.c, hot: 1 })}${B('det', u.c ?? -1, 'בום!', 'bad', u.c == null)}${L('m', 'det', 'ביטול')}`;
      return `<p class="big">מפעילים משהו?</p>${mapS(p, {})}<div class="opt">${en[0] >= 3 ? L('m', 'torp', img('torp') + '<span><b>לירות טורפדו</b>עד 4 צעדים מכם</span>', 'ic') : ''}${en[1] >= 2 ? L('m', 'sonar', img('sonar') + '<span><b>להפעיל סונאר</b>האם האויב באזור מסוים?</span>', 'ic') : ''}${en[3] >= 3 && !G.mines[p].includes(pos) ? B('mine', 0, img('mine') + '<span><b>להשאיר כאן מוקש</b>ולהתרחק לפני שמפוצצים</span>', 'ic') : ''}${G.mines[p].length ? L('m', 'det', img('mine') + `<span><b>לפוצץ מוקש</b>יש לכם ${G.mines[p].length} במים</span>`, 'ic') : ''}</div>${B('done', 0, 'לשמור לתור הבא', 'go')}${heat}`;
    } return '';
  },
  endPhone: p => `<p class="big">${G.win === p ? 'הים שלך, קברניט' : G.win < 0 ? 'הקראקן ניצח את כולם' : 'טבענו בכבוד'}</p><p>בטלוויזיה רצים עכשיו המסלולים האמיתיים. מסתכלים כמה הייתם קרובים.</p>${mapS(p, { all: 1 })}`,
  tv() {
    const end = G.phase === 'end', c = i => [432 + X(i) * 96, 156 + Y(i) * 96]; let g = '';
    for (let x = 0; x <= W; x++) g += `<path d="M${384 + x * 96} 108V972" stroke="${x % 4 ? '#8fe3ff30' : '#c8f4ff90'}" stroke-width="${x % 4 ? 2 : 4}"/>`; for (let y = 0; y <= H; y++) g += `<path d="M384 ${108 + y * 96}H1536" stroke="${y % 3 ? '#8fe3ff30' : '#c8f4ff90'}" stroke-width="${y % 3 ? 2 : 4}"/>`;
    if (!end && G.phase !== 'place') { const al = alive(); al.forEach((p, n) => { const l = G.poss[p], o = Math.min(.8, .2 + 2.2 / l.length), w = 84 / al.length; l.forEach(i => { const [x, y] = c(i); g += `<rect x="${x - 42 + n * w}" y="${y - 42}" width="${w}" height="84" rx="${l.length < 5 ? 14 : 8}" fill="${COL[p]}" opacity="${o}"/>${l.length < 5 ? `<rect x="${x - 42 + n * w}" y="${y - 42}" width="${w}" height="84" rx="14" fill="none" stroke="#fff" stroke-width="4"/>` : ''}`; }); }); }
    if (end) G.on.forEach((p, n) => { const o = (n - (G.on.length - 1) / 2) * 12, pts = G.hist[p].map(i => c(i).map(v => v + o)); g += `<polyline points="${pts.join(' ')}" fill="none" stroke="#fff" stroke-width="15" stroke-linejoin="round" stroke-linecap="round" pathLength="100" class="rt"/><polyline points="${pts.join(' ')}" fill="none" stroke="${COL[p]}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" pathLength="100" class="rt"/><circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="13" fill="${COL[p]}" stroke="#fff" stroke-width="4"/>`; });
    put('mp', g); put('subs', end ? G.on.map(p => { const [x, y] = c(G.pos[p]); return `<img class="${G.hull[p] > 0 ? '' : 'sk'}" src="img/sub${p}.webp" alt="" style="left:${x}px;top:${y}px">`; }).join('') : '');
    const [kx, ky] = c(G.kr); $('krk').style.transform = `translate(${kx - 85}px,${ky - 85}px)`; $('msg').hidden = end; put('msg', G.phase === 'place' ? '<b>צוללים! כל קברניט בוחר מקום בסוד</b>' : `<b>${G.msg}</b>`);
    put('pl', G.on.map((p, i) => { const dd = G.hull[p] <= 0; return `<div class="pp ${p === G.cur && !end && G.phase !== 'place' ? 'on' : ''} ${dd ? 'dd' : ''}" style="--c:${COL[p]};--t:${INK[p]};top:${110 + (i >> 1) * 440}px;${i % 2 ? 'left:22px' : 'right:22px'}"><h3>${nm(p)}</h3>${img('sub' + p)}<div class="hl">${'<i class="f"></i>'.repeat(G.hull[p])}${'<i></i>'.repeat(G.hp - G.hull[p])}</div>${dd ? '<p>על הקרקעית</p>' : G.phase === 'place' ? `<p>${G.pos[p] < 0 ? 'בחירת מקום' : 'במים'}</p>` : `<p>${G.poss[p].length === 1 ? '<strong class="kk">המיקום ידוע!</strong>' : `<strong>${G.poss[p].length}</strong> מקומות אפשריים`}</p><div class="es">${SY.map((s, j) => `<span class="${G.en[p][j] >= s[1] ? 'rd' : ''}">${img(s[2])}<em>${G.en[p][j]}/${s[1]}</em></span>`).join('')}</div>`}</div>`; }).join(''));
    put('crew', end ? '' : loud() ? `סיבוב ${G.round} · <b>סופה מעל! הסיבוב אף אחד לא שומע לאן זזים</b>` : `סיבוב ${G.round} · ${G.crew}`); put('fin', end ? `<h1>${G.win < 0 ? 'הקראקן ניצח' : 'המעמקים של ' + nm(G.win)}</h1><p>אלה המסלולים האמיתיים</p>` : ''); $('fin').hidden = !end;
  },
  fx(t, d) {
    const S = Snd, c = i => [432 + X(i) * 96, 156 + Y(i) * 96], ping = (f = 1250, at = 0, v = .13) => { S.beep(f, 1.5, 'sine', v, f * .985, at); S.beep(f, 1.2, 'sine', v * .3, f * .985, at + .38); };
    const pop = (h, ms) => { const e = document.createElement('div'); e.innerHTML = h; $('boom').append(e); setTimeout(() => e.remove(), ms); };
    if (t === 'boom' || t === 'sink') { const [x, y] = c(d); pop(`<i class="bm" style="left:${x}px;top:${y}px"></i><i class="rg" style="left:${x}px;top:${y}px"></i><i class="rg b" style="left:${x}px;top:${y}px"></i>`, 1900); const s = $('stage'); s.classList.remove('sh'); void s.offsetWidth; s.classList.add('sh'); }
    if (t === 'kraken') { const [x, y] = c(d); pop(`<img class="kb" src="img/kraken.webp" alt="" style="left:${x}px;top:${y}px">`, 1900); }
    if (t === 'sonar') { const x = 384 + (d.s % 3) * 384, y = 108 + (d.s / 3 | 0) * 288; pop(`<i class="sn ${d.y ? 'y' : ''}" style="left:${x}px;top:${y}px"><b>${d.y ? 'כן!' : 'לא'}</b></i>`, 2600); }
    ({ ping: () => ping(), dive: () => { S.beep(330, .5, 'sawtooth', .06, 210); S.beep(330, .5, 'sawtooth', .06, 210, .6); S.noise(1.8, .12, 500, 90, .8, .9); }, charge: () => S.beep(300, .22, 'square', .04, 640), quiet: () => S.noise(1.6, .1, 700, 60, .7), surf: () => { S.noise(1.6, .25, 200, 1800, .7); S.beep(520, .5, 'square', .04, 520, .3); }, mine: () => { S.beep(150, .3, 'triangle', .15, 90); S.beep(900, .06, 'square', .05, 900, .4); }, boom: () => { S.beep(110, 1.4, 'sine', .4, 28); S.noise(1.6, .5, 500, 50, .5); }, sink: () => { S.beep(240, 2.4, 'sawtooth', .07, 40, .5); S.noise(2, .2, 300, 60, .8, .5); }, kraken: () => { S.beep(70, 1.6, 'sawtooth', .16, 38); S.beep(95, 1.4, 'sawtooth', .1, 50, .15); S.noise(1.2, .2, 260, 80, .8); }, sonar: () => { ping(1500); ping(d.y ? 1900 : 700, .9); }, win: () => S.tune([262, 330, 392, 523, 392, 523, 659], .18, 'triangle', .13, .6) }[t] || (() => {}))();
  },
});
function mapS(p, o) {
  const S = 30, foes = G.on.filter(q => q !== p && G.hull[q] > 0 && (o.foe == null || q === o.foe)), pos = G.pos[p], c = i => [X(i) * S + 15, Y(i) * S + 15]; let g = `<image href="img/map.jpg" width="360" height="270" preserveAspectRatio="none"/>`;
  for (let x = 1; x < W; x++) g += `<path d="M${x * S} 0V270" stroke="${x % 4 ? '#ffffff22' : '#ffffff88'}"/>`; for (let y = 1; y < H; y++) g += `<path d="M0 ${y * S}H360" stroke="${y % 3 ? '#ffffff22' : '#ffffff88'}"/>`;
  if (G.phase !== 'place' && !o.all) foes.forEach((q, n) => { const l = G.poss[q], w = 26 / foes.length; l.forEach(i => { g += `<rect x="${X(i) * S + 2 + n * w}" y="${Y(i) * S + 2}" width="${w}" height="26" rx="4" fill="${COL[q]}" opacity="${Math.min(.85, .28 + 1.8 / l.length)}"/>`; }); });
  if (o.hot) (o.tap || []).forEach(i => { g += `<rect x="${X(i) * S + 1}" y="${Y(i) * S + 1}" width="28" height="28" rx="5" fill="none" stroke="#ffe14d" stroke-width="2"/>`; });
  const line = (l, col) => { g += `<polyline points="${l.map(i => c(i)).join(' ')}" fill="none" stroke="#04121f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/><polyline points="${l.map(i => c(i)).join(' ')}" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" ${o.all ? '' : 'stroke-dasharray="1 6"'}/>`; };
  if (o.all) G.on.forEach(q => G.hist[q].length && line(G.hist[q], COL[q])); else if (pos >= 0) line(G.trail[p], '#fff');
  G.mines[p].forEach(i => { g += `<image href="img/mine.webp" x="${X(i) * S + 1}" y="${Y(i) * S + 1}" width="28" height="28"/>`; }); g += `<image href="img/kraken.webp" x="${X(G.kr) * S - 7}" y="${Y(G.kr) * S - 7}" width="44" height="44"/>`;
  if (o.sec) for (let s = 0; s < 9; s++) g += `<rect data-l="c" data-v="${s}" x="${(s % 3) * 120 + 2}" y="${(s / 3 | 0) * 90 + 2}" width="116" height="86" rx="8" fill="${o.sel === s ? '#ffe14d66' : 'transparent'}" stroke="${o.sel === s ? '#ffe14d' : '#ffffffaa'}" stroke-width="${o.sel === s ? 4 : 1.5}"/>`;
  else if (o.sel != null) { const [x, y] = c(o.sel); g += `<circle cx="${x}" cy="${y}" r="17" fill="#ffe14d55" stroke="#ffe14d" stroke-width="4"/>`; }
  (o.all ? G.on : [p]).forEach(q => { if (G.pos[q] >= 0) g += `<image href="img/sub${q}.webp" x="${X(G.pos[q]) * S - 6}" y="${Y(G.pos[q]) * S - 6}" width="42" height="42" pointer-events="none"/>`; });
  if (o.tap) o.tap.forEach(i => { g += `<rect data-l="c" data-v="${i}" x="${X(i) * S}" y="${Y(i) * S}" width="30" height="30" fill="transparent"/>`; });
  return `<svg class="map" viewBox="0 0 360 270" role="img" aria-label="מפת הים">${g}</svg>`;
}
