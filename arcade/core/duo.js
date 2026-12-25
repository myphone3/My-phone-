/* משחקי פעולה קצרים לשניים (לילה באיילון, על הקו): כניסה, חיבור לטלוויזיה, שלט בטלפון, צליל.
   כל משחק נותן אובייקט אחד ל-Duo(): make(players, snd, opt) מחזיר משחק עם press/release/update/draw. */
const $ = i => document.getElementById(i);
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };

const Sound = (() => {
  let ac, out, nb, eng = [], pr = [], live = false;
  const wake = () => { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination); nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { ac = null; } if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); };
  const beep = (f, d = .15, v = .12, f2 = f, ty = 'triangle', at = 0) => { const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + at; o.type = ty; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f2, n + d); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + d); o.connect(g).connect(out); o.start(n); o.stop(n + d); };
  const hiss = (f, q, v, d) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = v; s.connect(b).connect(g).connect(out); s.start(); if (d) { g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + d); s.stop(ac.currentTime + d); } return { s, b }; };
  const off = i => { if (pr[i]) { try { pr[i].s.stop(); } catch (e) {} pr[i] = null; } };
  const hush = () => { eng.forEach(e => { try { e.o.stop(); e.o2.stop(); } catch (x) {} }); eng = []; off(0); off(1); };
  const chord = (a, d, s) => a.forEach((f, j) => beep(f, d, .14, f, 'triangle', j * s));
  const S = {
    lamp: () => beep(330, .18, .16), green: () => beep(760, .4, .2), launch: () => hiss(1100, .8, .3, .7), shift: () => beep(150, .1, .2, 70, 'square'), perfect: () => { beep(880, .12, .13); beep(1320, .22, .13, 1320, 'triangle', .07); },
    bad: () => beep(170, .25, .16, 80, 'sawtooth'), nitro: () => hiss(2400, .5, .35, 2.2), finish: () => chord([523, 659, 784], .3, .09), win: () => chord([523, 659, 784, 1047], .45, .12), ding: () => beep(1560, .5, .09), off: () => beep(220, .3, .18, 60), spill: () => hiss(700, .6, .35, .8),
    pour: i => { off(i); pr[i] = hiss(500, 5, .55); }, level: (i, x) => { if (pr[i]) pr[i].b.frequency.value = 420 + 1500 * x * x; }, stop: i => { off(i); beep(1900, .12, .05); },
  };
  const play = (k, i, x) => { if (ac && live && S[k]) try { S[k](i, x); } catch (e) {} };
  /* מנועים: רק במרוץ */
  const engines = g => { if (!ac || !live || !g.cars) return; g.cars.forEach((c, i) => { if (!eng[i]) { const o = ac.createOscillator(), o2 = ac.createOscillator(), l = ac.createBiquadFilter(), v = ac.createGain(); o.type = 'sawtooth'; o2.type = 'square'; l.type = 'lowpass'; v.gain.value = 0; o.connect(l); o2.connect(l); l.connect(v).connect(out); o.start(); o2.start(); eng[i] = { o, o2, l, v }; } const e = eng[i], r = c.started ? c.rpm : .16 + .08 * Math.sin(g.t * 9), f = 46 + r * 150, n = ac.currentTime; e.o.frequency.setTargetAtTime(f, n, .03); e.o2.frequency.setTargetAtTime(f / 2, n, .03); e.l.frequency.setTargetAtTime(260 + r * 1500, n, .04); e.v.gain.setTargetAtTime(g.phase === 'end' ? 0 : .045 * (c.lag > 0 ? .3 : 1), n, .04); }); };
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume().catch(() => {}); });
  return { wake, play, engines, hush, on: v => { live = v; if (!v) hush(); } };
})();

function Duo(D) {
  document.body.insertAdjacentHTML('beforeend', `
  <div id="screen"><canvas id="cv" width="1280" height="720" role="img" aria-label="${D.title}"></canvas></div>
  <section id="home"><h1>${D.title}</h1><p>${D.how}</p>
    <label>השם שלך<input id="nm" maxlength="10" autocomplete="off" placeholder="איך לקרוא לך?"></label>
    <label>הקוד שמופיע בטלוויזיה<input id="code" inputmode="numeric" maxlength="7" placeholder="000 000" autocomplete="off"></label><p id="err" role="alert"></p>
    <div class="two">${[0, 1].map(p => `<button class="seat" data-s="${p}" style="--c:${D.col[p]};--t:${D.ink[p]}">${D.side[p]}</button>`).join('')}</div>
    <p class="or">בלי טלוויזיה</p><div class="two"><button class="bt" data-d="solo">נגד המחשב</button><button class="bt" data-d="both">שניים על הטלפון הזה</button></div></section>
  <section id="lob"><div class="pl"><h1>${D.title}</h1><p>${D.how}</p><ol><li>סורקים את הקוד בטלפון</li><li>כותבים שם ובוחרים צד</li><li>לוחצים ״מתחילים״</li></ol><div id="who"></div></div><div class="qr"><div id="qr"></div><strong id="num"></strong></div></section>
  <div id="net"></div>
  <section id="ph"><p id="st" role="status"></p><div id="pm"></div></section>`);
  const cv = $('cv'), cx = cv.getContext('2d'), auth = () => Net.role === 'tv' || Net.role === 'all', DEF = ['שחקן א', 'שחקן ב'];
  let game = null, mode = 'demo', names = [...DEF], on = [], bots = [], S = null, last = 0, page = '', lag = [], sentAt = 0, car = null, arm = null, armed = '', gid = '', res = 1920, slow = 0, frames = 0, nPack = 0;
  const L = () => { if (!lag.length) return .06; const a = [...lag].sort((x, y) => x - y); return Math.min(.25, a[a.length >> 1] / 2); };
  const buzz = n => { if (navigator.vibrate) try { navigator.vibrate(n); } catch (e) {} };

  /* ---- משחק ---- */
  function boot(m) {
    mode = m; Sound.on(m !== 'demo');
    const P = m === 'demo' ? D.side.map(n => ({ name: n, bot: true })) : m === 'both' ? DEF.map(n => ({ name: n })) : m === 'solo' ? [{ name: clean(mem('name')) || 'שחקן א' }, { name: 'המחשב', bot: true }] : [0, 1].map(p => on.includes(p) ? { name: names[p], remote: true } : { name: 'המחשב', bot: true });
    gid = Math.random().toString(36).slice(2, 8); game = D.make(P, Sound.play, { onRound: (r, go) => { arm = { id: `${gid}.${r}`, r, go, at: performance.now() }; if (m === 'tv') Net.msg({ k: 'rd', id: arm.id, r, go }); }, onPhase: () => { if (m === 'tv') Net.push(); } });
    page = ''; if (m === 'tv') Net.push(); ui();
  }
  const phase = () => mode === 'demo' || !game ? 'lobby' : game.phase === 'end' ? 'end' : 'play';
  function start() { if (Net.role !== 'tv' || phase() === 'play') return; const s = Net.seats().filter(p => p < 2); if (!s.length) return; on = s; boot('tv'); }

  /* ---- מסך הטלפון ---- */
  const ctl = i => `<div class="ctl">${D.controls(i)}</div>`;
  function ui() {
    const r = Net.role; if (r === 'tv') { document.body.classList.toggle('lobby', phase() === 'lobby'); $('who').innerHTML = [0, 1].map(p => `<b class="${Net.linked(p) ? 'here' : ''}" style="--c:${D.col[p]};--t:${D.ink[p]}">${Net.linked(p) ? names[p] : D.side[p]}</b>`).join(''); const m = phase() === 'play' ? on.filter(p => !Net.linked(p)) : []; $('net').textContent = m.length ? `${m.map(p => names[p]).join(', ')}: הטלפון מנותק` : phase() === 'lobby' ? '' : `קוד ${Net.code.slice(0, 3)} ${Net.code.slice(3)}`; return; }
    if (r === 'home' || (r === 'all' && mode === 'demo')) return;
    const me = Net.me(), ph = r === 'all' ? phase() : S ? S.ph : 'wait', mine = r === 'all' || (S && S.on.includes(me)), k = [r, mode, ph, mine, ph === 'lobby' && S ? S.here.join() + S.names.join() : ''].join('|');
    if (r !== 'all') { const s = Net.phoneStatus(); $('st').textContent = { ok: '', taken: 'הצד הזה כבר תפוס. יוצאים ובוחרים את השני', lost: 'מחפש את הטלוויזיה. בודקים שהקוד נכון ושהמשחק פתוח בה', wait: 'מתחבר…' }[s]; } else $('st').textContent = '';
    if (k === page) return; page = k;
    const out = '<button class="bt" data-d="out">יציאה</button>';
    $('pm').innerHTML = ph === 'play' && mine ? (mode === 'both' && r === 'all' ? `<div class="two">${ctl(0)}${ctl(1)}</div>` : ctl(r === 'all' ? 0 : me)) + out
      : ph === 'play' ? '<p class="big">המשחק כבר התחיל. נכנסים בסיבוב הבא.</p>' + out
      : ph === 'end' ? `<p class="big">${r === 'all' ? '' : 'התוצאה על הטלוויזיה'}</p><button class="bt go" data-d="again">עוד משחק</button>${out}`
      : ph === 'lobby' ? `<p class="big">${S.here.length < 2 ? 'מחכים לעוד טלפון' : 'שניכם כאן'}</p><p>${[0, 1].filter(p => S.here.includes(p)).map(p => S.names[p]).join(' נגד ')}</p><button class="bt go" data-d="again">${S.here.length < 2 ? 'מתחילים נגד המחשב' : 'מתחילים'}</button><p>${D.how}</p>${out}` : out;
    $('pm').querySelectorAll('canvas').forEach(c => { const b = c.parentElement.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); c.width = b.width * d; c.height = b.height * d; c._d = d; });
  }

  /* ---- קלט ---- */
  const down = (i, k) => { Sound.wake(); if (Net.role === 'all') return game.press(i, k); buzz(12); if (D.localCar) { if (car) { car.press(i, k); send(); } } else Net.msg({ k: 'dn', t: 1 }); };
  const up = i => { if (Net.role === 'all') return game.release(i); if (!D.localCar) Net.msg({ k: 'up', l: L() }); };
  function send() { if (car && car.phase !== 'idle') { nPack = 0; Net.msg({ k: 'car', l: L(), c: car.pack(Net.me()) }); } }
  const pm = $('pm');
  pm.addEventListener('pointerdown', e => { const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} b.classList.add('on'); down(+b.dataset.p, b.dataset.k); });
  ['pointerup', 'pointercancel'].forEach(t => pm.addEventListener(t, e => { const b = e.target.closest('[data-k]'); if (b && b.classList.contains('on')) { b.classList.remove('on'); up(+b.dataset.p); } }));
  addEventListener('contextmenu', e => { if (e.target.closest('#pm')) e.preventDefault(); });
  addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.s) { const c = $('code').value.replace(/\D/g, ''); if (c.length !== 6) { $('err').textContent = 'כותבים את 6 הספרות שמופיעות בטלוויזיה'; return $('code').focus(); } $('err').textContent = ''; return Net.go(c, +d.s, $('nm').value); }
    if (d.d === 'solo' || d.d === 'both') { mem('name', clean($('nm').value)); Sound.wake(); Net.set('all'); boot(d.d); }
    if (d.d === 'again') Net.role === 'all' ? boot(mode) : Net.act('go');
    if (d.d === 'out') Net.set('home');
  });
  addEventListener('keydown', e => { if (Net.role === 'tv') { Sound.wake(); if (e.key === 'Enter' || e.key === ' ') start(); } });
  window.__tvBack = () => { if (phase() === 'lobby') return false; boot('demo'); return true; };

  /* ---- חיבור ---- */
  function msg(d) {
    const l = Math.max(0, Math.min(.25, Number(d.l) || 0));
    if (Net.role === 'tv') {
      if (d.k === 'pi') { Net.msg({ k: 'po', to: d.p, t: d.t }); if (arm && mode === 'tv' && game.phase === 'ready' && d.r !== arm.id) Net.msg({ k: 'rd', id: arm.id, to: d.p, r: arm.r, go: arm.go, ago: (performance.now() - arm.at) / 1000 }); return; }
      if (mode !== 'tv' || !on.includes(d.p)) return;
      if (d.k === 'car' && d.c && game.unpack) game.unpack(d.p, d.c, l);
      if (d.k === 'dn' && game.G) game.press(d.p); if (d.k === 'up' && game.G) game.release(d.p, l);
    } else {
      if (d.k === 'po') { lag.push((performance.now() - d.t) / 1000); if (lag.length > 7) lag.shift(); }
      if (d.k === 'rd' && D.localCar) { car = car || D.make([{ name: '' }, { name: '' }], (k, i) => { if (k === 'green') buzz(30); if (k === 'perfect') buzz([10, 30, 10]); }, { only: Net.me() }); if (armed !== d.id) { armed = d.id; car.arm(d.r | 0, Number(d.go) || 3, (Number(d.ago) || 0) + L()); } }
    }
  }
  const ping = () => { if (Net.role[0] === 'p') Net.msg({ k: 'pi', t: performance.now(), r: armed }); };
  setInterval(ping, 1200);
  Net.start({
    msg, act: (p, a) => { if (a === 'go') start(); }, status: ui, code: q => { $('code').value = q; }, links: ui, link: () => { ui(); },
    name: (p, n) => { n = n || DEF[p]; if (names[p] === n) return 0; names[p] = n; ui(); return 1; },
    view: () => ({ ph: phase(), on, names, here: Net.seats().filter(p => p < 2), ...(game && game.G ? { k: game.k, gp: game.phase } : {}) }),
    state: s => { if (!s || !Array.isArray(s.on) || !Array.isArray(s.names) || !Array.isArray(s.here)) return; S = { ph: String(s.ph), on: s.on.map(Number), here: s.here.map(Number), names: s.names.slice(0, 2).map(n => clean(n)), k: s.k | 0, gp: String(s.gp || '') }; ui(); },
    role: r => { S = null; car = null; armed = ''; page = ''; lag = []; Sound.hush(); boot('demo'); if (r === 'tv') { Sound.wake(); const k = qrcode(0, 'M'); k.addData(location.origin + location.pathname.replace(/tv\/?$/, '') + '?tv=' + Net.code); k.make(); $('qr').innerHTML = k.createSvgTag({ cellSize: 8, margin: 0, scalable: true }); $('num').textContent = Net.code.slice(0, 3) + ' ' + Net.code.slice(3); } ui(); },
  });
  $('nm').value = clean(mem('name'));

  /* ---- ציור ---- */
  function size() { const max = Net.role === 'tv' ? res : 1920, w = Math.min(max, Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1))) || 1280; if (cv.width !== w) { cv.width = w; cv.height = Math.round(w * 9 / 16); } }
  function loop(t) {
    requestAnimationFrame(loop); const raw = (t - last) / 1000 || 0; last = t; if (document.hidden || self.__hold) return; tick(Math.min(mode === 'tv' ? .5 : .05, raw));
    // טלוויזיה חלשה: אם הציור לא מספיק חלק, מורידים את הרזולוציה של הסצנה מדרגה אחת
    if (Net.role === 'tv' && raw < .3) { frames++; if (raw > .027) slow++; if (frames >= 90) { if (slow > 40 && res > 960) res = res === 1920 ? 1280 : 960; frames = slow = 0; } }
  }
  function tick(dt) {
    if (car && Net.role[0] === 'p') { car.update(dt); const c = car.cars[Net.me()]; nPack += dt; if (car.phase === 'run' && (c.started || c.foul) && (nPack > .16 || (c.done && !c.told)) && !(c.told > 4)) { if (c.done) c.told = (c.told || 0) + 1; send(); } }
    if (Net.role[0] !== 'p' && game) { // בצעדים קטנים: מול טלפונים הזמן חייב להיות אמיתי גם כשהציור מקרטע
      for (let left = dt; left > 0; left -= .04) game.update(Math.min(.04, left)); if (game.phase === 'end' && mode === 'demo' && game.pt > 4) boot('demo'); Sound.engines(game);
      if (cv.clientWidth) { size(); cx.setTransform(cv.width / 1280, 0, 0, cv.width / 1280, 0, 0); game.draw(cx); }
    }
    if (Net.role !== 'tv' && Net.role !== 'home') D.pad(pm, Net.role === 'all' ? game : D.localCar ? car : S, Net.role === 'all');
    const p = phase(); if (p !== tick.p) { tick.p = p; if (Net.role === 'tv') Net.push(); ui(); }
  }
  requestAnimationFrame(loop); D.fonts.forEach(f => { if (document.fonts) document.fonts.load(f, 'אב1'); });
  self.__t = { tick, start, boot, get game() { return game; }, get car() { return car; }, get S() { return S; }, L };
}
