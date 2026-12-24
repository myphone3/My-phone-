/* הבסיס המשותף לשלושת המשחקים: לובי, מסכי טלפון, במה לטלוויזיה, שחקני מחשב, צליל ושמירה.
   כל משחק מגדיר אובייקט אחד ל-Start(). המצב G הוא JSON פשוט, והטלוויזיה (או הטלפון במשחק לבד) היא היחידה שמשנה אותו. */
const P4 = [0, 1, 2, 3], $ = i => document.getElementById(i), rnd = n => Math.floor(Math.random() * n), sum = a => a.reduce((x, y) => x + y, 0), any = a => a[rnd(a.length)];
const shuf = a => { for (let i = a.length; i > 1;) { const j = rnd(i--); [a[i], a[j]] = [a[j], a[i]]; } return a; }, T4 = f => P4.map(f);
const COL = ['#d5322c', '#1f62cf', '#e8a71c', '#1f8f52'], INK = ['#fff', '#fff', '#2a1a04', '#fff'], DEF = ['אדום', 'כחול', 'צהוב', 'ירוק'], BOT = ['רובו־רינה', 'רובו־רמי', 'רובו־רותי', 'רובו־רון'];
let G = null, U = {}, D = null;
const nm = p => G.names[p], others = p => G.on.filter(q => q !== p), after = p => G.on[(G.on.indexOf(p) + 1) % G.on.length], fr = n => new Intl.NumberFormat('he').format(n);
const tag = p => `<b class="tg" style="--c:${COL[p]};--t:${INK[p]}">${nm(p)}</b>`;
const say = s => { G.msg = s; G.log.unshift(s); G.log.length = Math.min(G.log.length, 8); };
const fx = (t, d = 0) => { G.fx.push({ n: ++G.fxn, t, d }); if (G.fx.length > 8) G.fx.shift(); };
const to = ph => { G.phase = ph; G.auto = null; }, wait = (ms, fn) => { G.auto = { ms, fn, id: ++G.aid }; };
const B = (a, v, h, cls = '', off = 0) => `<button class="bt ${cls}" data-a="${a}" data-v="${v}" ${off ? 'disabled' : ''}>${h}</button>`;
const L = (a, v, h, cls = '', off = 0) => `<button class="bt ${cls}" data-l="${a}" data-v="${v}" ${off ? 'disabled' : ''}>${h}</button>`;
const put = (el, h) => { if (typeof el === 'string') el = $(el); if (el && el._h !== h) { el._h = h; el.innerHTML = h; } };
const ints = v => String(v).split(',').filter(Boolean).map(Number).filter(Number.isInteger);

/* ---- צליל ---- */
const Snd = (() => {
  let ac, nb, mast; const C = () => { if (!ac) { ac = new (self.AudioContext || self.webkitAudioContext)(); mast = ac.createGain(); mast.connect(ac.destination); } if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; };
  const ok = () => Net.auth() && !document.hidden && !(G && G.mute);
  const env = (g, n, v, d, a = .008) => { g.gain.setValueAtTime(.0001, n); g.gain.linearRampToValueAtTime(v, n + a); g.gain.exponentialRampToValueAtTime(.0001, n + d); };
  function beep(f, d = .15, ty = 'triangle', v = .1, f2 = f, at = 0) { if (!ok()) return; try { const c = C(), o = c.createOscillator(), g = c.createGain(), n = c.currentTime + at; o.type = ty; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + d); env(g, n, v, d); o.connect(g).connect(mast); o.start(n); o.stop(n + d + .05); } catch (e) {} }
  function noise(d = .4, v = .15, f = 800, f2 = f, q = .8, at = 0, a = .01) { if (!ok()) return; try { const c = C(); if (!nb) { nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const x = nb.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; } const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), n = c.currentTime + at; s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), n + d); env(g, n, v, d, a); s.connect(b).connect(g).connect(mast); s.start(n); s.stop(n + d + .05); } catch (e) {} }
  const tune = (a, st = .11, ty = 'triangle', v = .1, d = .28) => a.forEach((f, i) => f && beep(f, d, ty, v, f, i * st));
  return { beep, noise, tune, ok };
})();

function Start(def) {
  D = def; let seq = 0, tm = 0, tid = 0, bt = 0, lastFx = 0, key = '', bye = '';
  const auth = Net.auth;
  document.body.insertAdjacentHTML('beforeend', `
  <section id="home"><img class="art" src="img/cover.jpg" alt=""><div class="jo"><h1>${D.title}</h1><p>${D.sub}</p>
    <label>השם שלך<input id="nm" maxlength="10" autocomplete="off" placeholder="איך לקרוא לך?"></label>
    <label>הקוד שמופיע בטלוויזיה<input id="code" inputmode="numeric" maxlength="7" placeholder="000 000" autocomplete="off"></label><p id="err" role="alert"></p>
    <p><b>בוחרים צבע ונכנסים</b></p><div id="seats">${P4.map(p => `<button data-s="${p}" style="--c:${COL[p]};--t:${INK[p]}">${DEF[p]}</button>`).join('')}</div>
    <button id="solo">בלי טלוויזיה: לבד נגד המחשב</button><p class="hint">בטלוויזיה: פותחים את ״${D.title}״ מהחנות, והקוד מופיע על המסך.</p></div></section>
  <section id="tv"><div id="stage"><div id="sc"></div><div id="cur"></div><div id="pair"></div><div id="net"></div></div></section>
  <section id="ph"><header><span id="who"></span><button id="mn">תפריט</button></header><p id="st" role="status"></p><div id="pm"></div></section>
  <div id="ov" hidden><div id="ob" role="dialog" aria-modal="true"></div></div>`);
  $('sc').innerHTML = D.stage;

  const blank = () => ({ phase: 'lobby', on: [], bots: [], names: G ? G.names : [...DEF], nb: 0, msg: '', log: [], fx: [], fxn: G ? G.fxn : 0, aid: 0, auto: null, cur: 0, win: -1, mute: G ? G.mute : false });
  function begin(on, bots) { seq++; G = { ...blank(), on, bots }; bots.forEach(p => { G.names[p] = BOT[p]; }); D.init(); changed(); }
  function lobby() { seq++; G = blank(); changed(); }
  function menuAct(p, a, v) {
    if (a === 'nb') { if (G.phase === 'lobby') G.nb = Math.max(0, Math.min(3, v | 0)); return changed(); }
    if (a === 'go') { if (G.phase !== 'lobby' && G.phase !== 'end') return; const s = G.phase === 'end' ? G.on.filter(q => !G.bots.includes(q)) : Net.seats(), free = P4.filter(q => !s.includes(q)), nb = G.phase === 'end' ? G.bots.length : G.nb, bots = G.phase === 'end' ? G.bots : free.slice(0, nb); const on = [...s, ...bots].sort(); if (on.length < 2 || on.length > 4) return; bots.forEach(q => { G.names[q] = BOT[q]; }); return begin(on, bots); }
    if (a === 'new') return Net.role === 'all' ? begin([0, 1], [1]) : lobby();
    if (a === 'mute') { G.mute = !G.mute; return changed(); }
    if (a === 'sub') { const q = v | 0; if (G.on.includes(q) && !Net.linked(q) && q !== p && !G.bots.includes(q)) { G.bots.push(q); say(`המחשב משחק עכשיו במקום ${nm(q)}`); changed(); } }
  }
  const act = (p, a, v) => { if (!auth()) return; if (a[0] === 'm' && a[1] === '_') return menuAct(p, a.slice(2), v); if (!G.on.includes(p) || G.phase === 'lobby') return; try { D.act(p, a, v); } catch (e) { console.error(e); } };
  const go = (a, v) => auth() ? act(0, a, v) : Net.act(a, v);

  function changed() {
    if (auth()) {
      const au = G.auto; if (!au) { clearTimeout(tm); tid = 0; } else if (tid !== seq * 1e5 + au.id) { clearTimeout(tm); tid = seq * 1e5 + au.id; const k = tid; tm = setTimeout(() => { if (k !== tid || !G.auto) return; const f = G.auto.fn; G.auto = null; tid = 0; D[f](); changed(); }, au.ms); }
      mem('save', { t: Date.now(), G, solo: Net.role === 'all' }); Net.push(); drawTv(); bots();
    }
    drawPh();
  }
  self.changed = changed;
  function bots() { if (bt || !G.bots.length || G.phase === 'lobby' || G.phase === 'end') return; const k = seq; bt = setTimeout(() => { bt = 0; if (k !== seq || !auth()) return; for (const p of G.bots) if (D.bot(p)) return; }, D.botMs || 1100); }

  function drawTv() {
    const lob = G.phase === 'lobby', pair = Net.role === 'tv' && lob; $('pair').hidden = !pair;
    if (pair) put('pair', `<div class="pl"><h1>${D.title}</h1><p>${D.sub}</p><ol><li>סורקים בטלפון את הקוד</li><li>כותבים שם ובוחרים צבע</li><li>לוחצים ״מתחילים״ באחד הטלפונים</li></ol><div class="who">${P4.map(p => `<b class="${Net.linked(p) ? 'here' : ''}" style="--c:${COL[p]};--t:${INK[p]}">${Net.linked(p) ? nm(p) : DEF[p]}</b>`).join('')}</div></div><div class="qr"><div>${qr()}</div><strong>${Net.code.slice(0, 3)} ${Net.code.slice(3)}</strong></div>`);
    if (!lob) { try { D.tv(); } catch (e) { console.error(e); } for (const f of G.fx) if (f.n > lastFx) { lastFx = f.n; try { D.fx && D.fx(f.t, f.d); } catch (e) { console.error(e); } } }
    status();
  }
  let qh = ''; const qr = () => { if (qh) return qh; const k = qrcode(0, 'M'); k.addData(location.origin + location.pathname.replace(/tv\/?$/, '') + '?tv=' + Net.code); k.make(); return qh = k.createSvgTag({ cellSize: 8, margin: 0, scalable: true }); };

  function drawPh() {
    if (!document.body.classList.contains('play')) return; const p = Net.me(); if (p < 0 || !G) return;
    document.body.style.setProperty('--c', COL[p]); document.body.style.setProperty('--t', INK[p]); put('who', `${nm(p)}${G.on.includes(p) && D.badge ? `<small>${D.badge(p)}</small>` : ''}`);
    let h;
    if (G.phase === 'lobby') h = lob(p);
    else if (!G.on.includes(p)) h = '<p class="big">המשחק כבר התחיל. אפשר להצטרף בסיבוב הבא.</p>';
    else if (G.phase === 'end') h = D.endPhone(p) + B('m_go', 0, 'עוד משחק', 'go') + B('m_new', 0, 'לשנות שחקנים');
    else { const k = D.key(p); if (k !== key) { key = k; U = {}; if (navigator.vibrate && D.mine(p)) try { navigator.vibrate(60); } catch (e) {} } h = (Net.role === 'all' || D.feed) && G.msg ? `<p class="feed">${G.msg}</p>` : ''; try { h += D.phone(p, U); } catch (e) { console.error(e); h = '<p>טוען…</p>'; } }
    put('pm', h);
  }
  self.redraw = drawPh;
  function lob(p) {
    const s = G.lk || [], n = s.length + G.nb;
    return `<p class="big">מי משחק?</p><div class="who2">${P4.filter(q => s.includes(q)).map(tag).join('')}</div><p>${s.length < 2 ? 'מחכים לעוד טלפון, או מוסיפים שחקני מחשב' : 'כולם כאן? יאללה'}</p><div class="nb"><span>שחקני מחשב</span>${[0, 1, 2, 3].map(i => B('m_nb', i, i, G.nb === i ? 'on' : '', s.length + i > 4)).join('')}</div>${B('m_go', 0, 'מתחילים', 'go', n < 2 || n > 4)}<details><summary>איך משחקים?</summary>${D.rules}</details>`;
  }
  function status() {
    if (Net.role === 'tv') { const m = G.phase === 'lobby' ? [] : G.on.filter(p => !G.bots.includes(p) && !Net.linked(p)); put('net', G.phase === 'lobby' ? '' : (m.length ? `<b>${m.map(nm).join(', ')}: הטלפון מנותק</b>` : '') + `קוד ${Net.code.slice(0, 3)} ${Net.code.slice(3)}`); }
    else if (Net.role[0] === 'p') { const s = Net.phoneStatus(); put('st', { ok: '', taken: 'הצבע הזה כבר תפוס. יוצאים מהתפריט ובוחרים צבע אחר', lost: 'מחפש את הטלוויזיה. בודקים שהקוד נכון ושהמשחק פתוח בה', wait: 'מתחבר…' }[s]); }
    else put('st', '');
  }
  const scrub = x => typeof x === 'string' ? x.replace(/<(?!\/?b>)|["'`\\]/g, '').slice(0, 300) : Array.isArray(x) ? x.slice(0, 400).map(scrub) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).slice(0, 80).map(([k, v]) => [k, scrub(v)])) : x;
  let lastS = '';

  function menu() {
    const p = Net.me(), off = Net.role[0] === 'p' && G.phase !== 'lobby' ? G.on.filter(q => q !== p && !G.bots.includes(q) && !(G.lk || []).includes(q)) : [];
    $('ob').innerHTML = `<h2>${D.title}</h2>${off.map(q => B('m_sub', q, `${nm(q)} מנותק: שהמחשב ימשיך במקומו`)).join('')}${B('m_mute', 0, G.mute ? 'להפעיל צליל' : 'להשתיק צליל')}<button class="bt" data-x="new">משחק חדש</button><button class="bt" data-x="out">יציאה למסך הראשי</button><details open><summary>איך משחקים?</summary>${D.rules}</details><button class="bt go" data-x="x">חזרה למשחק</button>`; $('ov').hidden = false;
  }
  addEventListener('click', e => {
    const b = e.target.closest('button,[data-l],[data-a]'); if (e.target.id === 'ov') $('ov').hidden = true; if (!b || b.disabled) return; const d = b.dataset, v = /^-?\d+$/.test(d.v) ? +d.v : d.v || '';
    if (d.a) { go(d.a, v); if (d.a.startsWith('m_')) $('ov').hidden = true; else if (Net.role[0] === 'p' && b.tagName === 'BUTTON') { b.disabled = true; setTimeout(() => { b.disabled = false; }, 900); } return; }
    if (d.l) { D.local(Net.me(), d.l, v, U); return drawPh(); }
    if (d.s) { const c = $('code').value.replace(/\D/g, ''); if (c.length !== 6) { $('err').textContent = 'כותבים את 6 הספרות שמופיעות בטלוויזיה'; return $('code').focus(); } $('err').textContent = ''; G = blank(); return Net.go(c, +d.s, $('nm').value); }
    if (b.id === 'solo') { const n = clean($('nm').value) || 'אני'; mem('name', n); Net.set('all'); const s = mem('save'); if (s && s.solo && s.G.phase !== 'end' && Date.now() - s.t < 864e5) { G = s.G; seq++; lastFx = G.fxn; } else { G = blank(); G.names[0] = n; begin([0, 1], [1]); } changed(); return fit(); }
    if (b.id === 'mn') return menu();
    if (d.x === 'x') $('ov').hidden = true;
    if (d.x === 'new') { if (b._s) { $('ov').hidden = true; return go('m_new', 0); } b._s = 1; b.textContent = 'בטוח? המשחק הנוכחי יימחק'; }
    if (d.x === 'out') { $('ov').hidden = true; clearTimeout(tm); tid = 0; seq++; Net.set('home'); }
  });
  const fit = () => { const t = $('tv'), w = t.clientWidth, h = Net.role === 'tv' ? innerHeight : w * 9 / 16, k = Math.min(w / 1920, h / 1080); if (Net.role !== 'tv') t.style.height = h + 'px'; else t.style.height = ''; $('stage').style.transform = `translate(${(w - 1920 * k) / 2}px,${(h - 1080 * k) / 2}px) scale(${k})`; };
  addEventListener('resize', fit);
  $('nm').value = clean(mem('name'));
  Net.start({
    act, view: () => { G.lk = Net.seats(); return G; }, status: () => { if (G) status(); }, code: q => { $('code').value = q; },
    name: (p, n) => { n = n || DEF[p]; if (G.names[p] === n) return 0; G.names[p] = n; changed(); return 1; },
    link: p => { const i = G.bots.indexOf(p); if (i >= 0) { G.bots.splice(i, 1); say(`${nm(p)} משחק עכשיו במקום המחשב`); } changed(); },
    links: () => { if (G) { if (Net.role === 'tv') changed(); } },
    state: s => { const j = JSON.stringify(s); if (j === lastS || !s || !Array.isArray(s.on) || !Array.isArray(s.names)) return; lastS = j; G = scrub(s); drawPh(); },
    role: r => { lastS = ''; if (r === 'tv') { const s = mem('save'); G = s && !s.solo && Date.now() - s.t < 6 * 36e5 ? s.G : blank(); seq++; lastFx = G.fxn; changed(); } else if (r[0] === 'p') { G = blank(); G.names[+r[1]] = clean(mem('name')) || DEF[+r[1]]; drawPh(); } setTimeout(fit); },
  });
  fit();
  self.__t = { act, begin, changed, get G() { return G; }, set G(x) { G = x; seq++; }, D };
}
