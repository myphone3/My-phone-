/* לילה באיילון: מרוץ דראג לשניים. הלוגיקה והציור לא תלויים בדף, כדי שאותו קובץ ירוץ גם בטלוויזיה.
   press(i,'main') = גז בזינוק ואחר כך העברת הילוך, press(i,'nitro') = ניטרו פעם אחת במרוץ.
   משחק עם טלפונים: כל טלפון מחשב את המכונית שלו (opt.only) ושולח אותה, והטלוויזיה מציירת לפי הדיווח (players[i].remote).
   ככה עיכוב ברשת לא משנה את התזמון של אף אחד. */
const NOTES = ['זינוק מוקדם', '', 'ניטרו', 'מושלם', 'קצת מאוחר', 'קצת מוקדם', 'מוקדם מדי'];
const VMAX = [70, 112, 154, 200, 250, 310].map(k => k / 3.6), PULL = [13, 10.5, 8.6, 7.2, 6, 5], TRACK = 600, ZONE = [.87, .955];
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

class Race {
  constructor(players, snd = () => {}, opt = {}) {
    this.opt = opt; this.P = players; this.snd = snd; this.wins = [0, 0]; this.round = 0; this.parts = []; this.t = 0; this.shake = 0; this.cam = 0;
    if (opt.only === undefined) { this.art(); this.next(); } else { this.next(); this.phase = 'idle'; }
  }
  /* בטלפון: הטלוויזיה הודיעה על מרוץ. ago = כמה זמן ההודעה הייתה בדרך */
  arm(round, go, ago) { this.round = round - 1; this.next(); this.go = go; this.pt = ago; }
  next() {
    this.round++; this.phase = 'ready'; this.pt = 0; this.wait = 0; this.go = rand(3, 4.4); this.first = -1; this.flash = 0;
    this.cars = this.P.map(p => ({ x: 0, v: 0, g: 0, rpm: 0, lag: 0, kick: 0, nitro: 1, nt: 0, hold: 0, started: false, react: null, foul: false, note: '', nAt: -9, sn: 0, nk: 0, fix: 0, seen: 0, done: 0, wheel: 0, aim: rand(.84, .97), start: rand(.24, .46), nGear: 2 + Math.floor(Math.random() * 3) }));
    if (this.opt.onRound) this.opt.onRound(this.round, this.go);
  }
  /* מה שהטלפון שולח על המכונית שלו, ומה שהטלוויזיה עושה עם זה */
  pack(i) { const c = this.cars[i], r = v => Math.round(v * 1000) / 1000; return { r: this.round, x: r(c.x), v: r(c.v), g: c.g, q: r(c.rpm), l: r(c.lag), k: r(c.kick), t: r(c.nt), n: c.nitro, s: c.started ? 1 : 0, e: r(c.react || 0), f: c.foul ? 1 : 0, d: r(c.done), sn: c.sn, nk: c.nk, w: c.good || 0 }; }
  unpack(i, m, late) {
    const c = this.cars[i], n = (v, a, b) => clamp(Number(v) || 0, a, b); if (m.r !== this.round || c.done) return;
    c.seen = this.t; if (m.s && !c.started && this.phase === 'run') { c.started = true; this.smoke(i, 16); }
    c.foul = !!m.f; c.react = n(m.e, 0, 9); c.v = n(m.v, 0, 95); c.g = n(m.g, 0, 5) | 0; c.rpm = n(m.q, 0, 1); c.lag = n(m.l, 0, 1); c.kick = n(m.k, -9, 1); c.nitro = m.n ? 1 : 0; c.nt = n(m.t, 0, 2.4);
    if (!m.d) c.fix = n(m.x, 0, TRACK) + c.v * late - c.x;
    if ((m.sn | 0) > c.sn) { c.sn = m.sn | 0; const k = m.nk | 0; this.note(c, k === 1 ? c.react.toFixed(2) + ' שנ׳' : NOTES[k] || '', n(m.w, 0, 2) | 0, k, true); this.snd(['bad', 'launch', 'nitro', 'perfect', 'shift', 'shift', 'bad'][k], i); if (k === 2) this.shake = 1; }
    if (m.d) { c.done = n(m.d, 5, 60); c.x = Math.max(c.x, TRACK); if (this.phase === 'run' && !this.wait) this.wait = this.t + .5; }
  }
  finish() {
    const T = this.cars.map(c => c.done || 1e9), i = T[0] === T[1] ? (this.cars[0].x >= this.cars[1].x ? 0 : 1) : T[0] < T[1] ? 0 : 1, o = this.cars[1 - i];
    this.gap = o.done && this.cars[i].done ? (o.done - this.cars[i].done) * Math.max(o.v, 40) : Math.max(0, TRACK - o.x); this.first = i; this.wins[i]++; this.flash = 1; this.phase = 'over'; this.pt = 0; this.wait = 0; this.snd('finish', i);
  }
  note(c, s, good, k, far) { if (!far) { c.sn++; c.nk = k; } c.note = s; c.good = good; c.nAt = this.t; }
  press(i, k) {
    const c = this.cars[i];
    if (this.phase === 'ready' && k === 'main' && !c.foul) {
      if (this.pt < this.go - .05) { c.foul = true; c.hold = .9; this.note(c, 'זינוק מוקדם', 0, 0); this.snd('bad'); }
    } else if (this.phase === 'run' && !c.done) {
      if (!c.started) { if (c.foul) return; c.started = true; c.react = Math.max(0, this.pt - this.go); this.note(c, c.react.toFixed(2) + ' שנ׳', c.react < .35 ? 2 : 1, 1); this.snd('launch', i); this.smoke(i, 16); return; }
      if (k === 'nitro') { if (c.nitro) { c.nitro = 0; c.nt = 2.4; this.shake = 1; this.snd('nitro', i); this.note(c, 'ניטרו', 2, 2); } return; }
      if (c.g >= 5 || c.lag > 0) return;
      const r = c.rpm; c.g++;
      if (r >= ZONE[0] && r <= ZONE[1]) { c.lag = .05; c.kick = 1; this.note(c, 'מושלם', 2, 3); this.snd('perfect', i); }
      else if (r > .76) { c.lag = .16; this.note(c, r > ZONE[1] ? 'קצת מאוחר' : 'קצת מוקדם', 1, r > ZONE[1] ? 4 : 5); this.snd('shift', i); }
      else { c.lag = .42; this.note(c, 'מוקדם מדי', 0, 6); this.snd('bad', i); }
    }
  }
  release() {}
  smoke(i, n) { for (let k = 0; k < n; k++) this.parts.push({ i, x: rand(-10, 30), y: rand(-6, 2), vx: rand(-190, -40), vy: rand(-46, -6), r: rand(8, 20), a: 1, s: 1 }); }
  update(dt) {
    this.t += dt; this.pt += dt; this.shake = Math.max(0, this.shake - dt * .9); this.flash = Math.max(0, this.flash - dt * 2);
    if (this.phase === 'ready') {
      const L = Math.floor(this.pt / .75); if (L !== this._l && L >= 1 && L <= 3) this.snd('lamp'); this._l = L;
      if (this.pt >= this.go) { this.phase = 'run'; this.snd('green'); }
    }
    if (this.phase === 'run' || this.phase === 'over') this.cars.forEach((c, i) => { if (this.opt.only === undefined || this.opt.only === i) this.drive(c, i, dt); });
    if (this.phase === 'run' && this.opt.only === undefined && (this.wait ? this.t > this.wait : this.pt - this.go > 32)) this.finish();
    if (this.phase === 'over' && this.pt > 4.2) { if (Math.max(...this.wins) >= 2) { this.phase = 'end'; this.pt = 0; this.snd('win'); } else this.next(); }
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.r += 34 * dt; p.a -= dt * (p.s ? 1.1 : 3); } this.parts = this.parts.filter(p => p.a > 0);
    const m = Math.max(...this.cars.map(c => c.x)) * .5 + Math.min(...this.cars.map(c => c.x)) * .5; this.cam = m;
  }
  drive(c, i, dt) {
    const far = this.P[i].remote; if (c.foul && !c.started && !far) { if (this.phase === 'run' && (c.hold -= dt) <= 0) { c.started = true; this.smoke(i, 10); } }
    if (far && c.fix) { const s = c.fix * Math.min(1, dt * 7); c.x += s; c.fix -= s; }
    if (this.P[i].bot && this.phase === 'run') {
      if (!c.started && !c.foul && this.pt - this.go > c.start) this.press(i, 'main');
      else if (c.started && c.g < 5 && c.rpm >= c.aim) { this.press(i, 'main'); c.aim = rand(.82, .985); }
      if (c.g === c.nGear && c.nitro && c.rpm > .5) this.press(i, 'nitro');
    }
    if (!c.started) return;
    if (c.done && this.phase === 'over') { c.v = Math.max(18, c.v - 16 * dt); }
    else {
      const top = VMAX[c.g], q = c.v / top, tq = .42 + .58 * Math.sin(clamp(q, 0, 1) * Math.PI * .62 + .12);
      if (c.lag > 0) { c.lag -= dt; c.v -= 1.5 * dt; } else c.v += PULL[c.g] * tq * (c.nt > 0 ? 1.55 : 1) * (c.kick > 0 ? 1.4 : 1) * dt;
      if (c.v > top) c.v = top - (Math.random() < .5 ? .5 : 0);
      c.kick -= dt; if (c.nt > 0) { c.nt -= dt; this.shake = Math.max(this.shake, .5); }
    }
    c.v = Math.max(0, c.v); c.x += c.v * dt; c.wheel += c.v * dt / .33; c.rpm += (c.v / VMAX[c.g] - c.rpm) * Math.min(1, dt * 16);
    if (c.g === 0 && c.v < 14 && Math.random() < dt * 40) this.smoke(i, 1);
    if (!c.done && !far && c.x >= TRACK && this.phase === 'run') { c.done = this.pt - this.go - (c.x - TRACK) / c.v; if (this.opt.only === undefined) { if (this.P[1 - i].remote) this.wait = this.wait || this.t + .5; else this.finish(); } }
  }
  /* ---------- ציור ---------- */
  art() {
    const s = 2, body = col => { const c = mk(340 * s, 130 * s), g = c.getContext('2d'); g.scale(s, s); g.translate(20, 118);
      const path = () => { g.beginPath(); g.moveTo(5, -30); g.bezierCurveTo(-1, -44, 1, -58, 12, -63); g.lineTo(40, -67); g.bezierCurveTo(78, -72, 98, -98, 146, -99); g.bezierCurveTo(184, -99, 204, -78, 226, -68); g.bezierCurveTo(262, -63, 292, -54, 297, -38); g.bezierCurveTo(300, -28, 296, -20, 288, -17); g.lineTo(274, -17); g.arc(240, -29, 35, .35, Math.PI - .35, true); g.lineTo(97, -15); g.arc(64, -29, 35, .35, Math.PI - .35, true); g.lineTo(14, -18); g.closePath(); };
      path(); let l = g.createLinearGradient(0, -100, 0, -14); col.forEach((x, i) => l.addColorStop([0, .36, .5, .72, 1][i], x)); g.fillStyle = l; g.fill();
      g.save(); path(); g.clip(); l = g.createLinearGradient(0, -60, 0, -46); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(.5, 'rgba(255,240,220,.55)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.beginPath(); g.moveTo(0, -56); g.quadraticCurveTo(150, -66, 300, -46); g.lineTo(300, -40); g.quadraticCurveTo(150, -56, 0, -48); g.fill();
      l = g.createLinearGradient(0, -34, 0, -14); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,0,0,.75)'); g.fillStyle = l; g.fillRect(0, -34, 300, 22);
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(112, -68); g.bezierCurveTo(106, -46, 108, -28, 112, -19); g.moveTo(196, -70); g.bezierCurveTo(204, -48, 200, -30, 196, -19); g.stroke();
      g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.moveTo(84, -58); g.lineTo(106, -56); g.lineTo(102, -42); g.lineTo(92, -44); g.fill(); g.restore();
      const win = () => { g.beginPath(); g.moveTo(74, -70); g.bezierCurveTo(96, -90, 118, -94, 146, -94); g.bezierCurveTo(174, -94, 192, -80, 206, -70); g.closePath(); }; win(); l = g.createLinearGradient(80, -96, 190, -66); l.addColorStop(0, '#0a0c10'); l.addColorStop(.5, '#222a30'); l.addColorStop(.56, '#6b6a62'); l.addColorStop(.62, '#1a2026'); l.addColorStop(1, '#07090c'); g.fillStyle = l; g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.stroke(); g.fillStyle = '#0b0d10'; g.fillRect(140, -95, 5, 26);
      g.fillStyle = '#0c0d0f'; g.beginPath(); g.moveTo(2, -72); g.lineTo(34, -76); g.lineTo(34, -72); g.lineTo(4, -68); g.fill(); g.fillRect(20, -73, 4, 8);
      g.fillStyle = '#ff3a22'; g.beginPath(); g.moveTo(3, -56); g.lineTo(22, -58); g.lineTo(20, -52); g.lineTo(2, -50); g.fill(); g.fillStyle = '#fff6dc'; g.beginPath(); g.moveTo(266, -54); g.lineTo(291, -45); g.lineTo(293, -40); g.lineTo(270, -47); g.fill();
      return c; };
    this.body = [body(['#ff9a80', '#d9200f', '#8f0d05', '#c51a0c', '#3a0502']), body(['#ffffff', '#e8e6df', '#8d8f90', '#d5d4ce', '#3b3d3f'])];
    const W = 2400; this.TW = W;
    const far = mk(W, 420), g = far.getContext('2d'); const bld = (x, w, h, c, lit, seed = 1) => { g.fillStyle = c; g.fillRect(x, 420 - h, w, h); for (let yy = 420 - h + 8; yy < 412; yy += 9) for (let xx = x + 5; xx < x + w - 6; xx += 8) if (Math.random() < lit) { g.fillStyle = Math.random() < .7 ? `rgba(255,${195 + rand(0, 40) | 0},${120 + rand(0, 60) | 0},${rand(.25, .9)})` : `rgba(190,225,235,${rand(.2, .7)})`; g.fillRect(xx, yy, 4, 4.5); } };
    for (let x = -20; x < W; x += rand(40, 92)) bld(x, rand(46, 110), rand(60, 170), '#1b1d22', .18);
    for (let x = 60; x < W; x += rand(170, 330)) bld(x, rand(44, 70), rand(200, 300), '#16181d', .3);
    // שלושת מגדלי עזריאלי
    const az = 1040; bld(az, 92, 330, '#23262c', .5); g.fillStyle = '#23262c'; g.beginPath(); g.ellipse(az + 46, 90, 46, 9, 0, 0, 7); g.fill(); bld(az + 122, 74, 296, '#1e2127', .5); g.fillStyle = '#1e2127'; g.beginPath(); g.moveTo(az + 122, 124); g.lineTo(az + 196, 124); g.lineTo(az + 196, 104); g.fill(); bld(az + 222, 82, 268, '#23262c', .5);
    g.fillStyle = '#ff5238'; [[az + 46, 78], [az + 194, 100], [az + 262, 148]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); });
    this.far = far;
    const sky = mk(64, 720), k = sky.getContext('2d'), l = k.createLinearGradient(0, 0, 0, 440);[[0, '#05080b'], [.45, '#121a1f'], [.78, '#4a2f22'], [1, '#c8692c']].forEach(([a, b]) => l.addColorStop(a, b)); k.fillStyle = l; k.fillRect(0, 0, 64, 440);
    const r = k.createLinearGradient(0, 430, 0, 720);[[0, '#5b3620'], [.12, '#26211f'], [.5, '#15161a'], [1, '#0a0b0e']].forEach(([a, b]) => r.addColorStop(a, b)); k.fillStyle = r; k.fillRect(0, 430, 64, 290); this.sky = sky;
    const glow = (c, n = 256) => { const q = mk(n, n), z = q.getContext('2d'), e = z.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); e.addColorStop(0, c + 'ff'); e.addColorStop(.25, c + '77'); e.addColorStop(1, c + '00'); z.fillStyle = e; z.fillRect(0, 0, n, n); return q; };
    this.amber = glow('#ffb163'); this.red = glow('#ff3018'); this.blue = glow('#9fe8ff'); this.warm = glow('#fff1cf');
    const sm = glow('#b9b4ad', 96); this.smk = sm;
  }
  draw(g) {
    const t = this.t, px = 62, cam = this.cam * px, sp = Math.max(...this.cars.map(c => c.v)); g.save();
    g.drawImage(this.sky, 0, 0, 1280, 720);
    if (this.shake > 0 || sp > 60) { const s = this.shake * 5 + Math.max(0, sp - 55) * .06; g.translate(rand(-s, s), rand(-s, s) * .6); }
    const fx = -(cam * .035 + 640) % this.TW; for (let x = fx; x < 1280; x += this.TW) g.drawImage(this.far, x, 20);
    g.save(); g.globalAlpha = .2; g.scale(1, -1); for (let x = fx; x < 1280; x += this.TW) g.drawImage(this.far, x, -640, this.TW, 200); g.restore();
    // מעקה ועמודי תאורה
    g.fillStyle = '#0d0f12'; g.fillRect(-20, 424, 1320, 18); g.fillStyle = 'rgba(255,190,120,.35)'; g.fillRect(-20, 424, 1320, 2);
    const gapL = 30 * px, off = cam * .8 % gapL; g.globalCompositeOperation = 'lighter';
    for (let x = -off - 300; x < 1700; x += gapL / 2) { const st = Math.min(260, sp * 3.4); g.globalAlpha = .5; g.drawImage(this.amber, x - 210 - st / 2, 40, 420 + st, 300); g.globalAlpha = .28; g.drawImage(this.amber, x - 260 - st / 2, 440, 520 + st, 240); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (let x = -off - 300; x < 1700; x += gapL / 2) { g.fillStyle = '#101216'; g.fillRect(x - 4, 176, 7, 262); g.fillRect(x - 60, 174, 120, 5); g.fillStyle = '#fff0cf'; g.fillRect(x - 62, 179, 34, 5); g.fillRect(x + 28, 179, 34, 5); }
    // סימוני כביש
    const blur = clamp(sp * 1.1, 0, 80); g.fillStyle = 'rgba(240,232,214,.5)'; for (let x = -(cam % (6 * px)); x < 1400; x += 6 * px) g.fillRect(x - blur, 566, 130 + blur * 2, 5);
    g.fillStyle = 'rgba(240,232,214,.28)'; g.fillRect(-20, 462, 1320, 3); g.fillRect(-20, 702, 1320, 5);
    for (const m of [0, TRACK]) { const x = 640 + (m - this.cam) * px + 150; if (x > -200 && x < 1500) for (let a = 0; a < 2; a++) for (let b = 0; b < 12; b++) { g.fillStyle = (a + b) % 2 ? '#f4efe4' : '#15161a'; g.fillRect(x + a * 22, 464 + b * 20, 22, 20); } }
    this.cars.forEach((c, i) => this.car(g, c, i, sp));
    if (sp > 30) { g.strokeStyle = `rgba(255,226,190,${clamp((sp - 30) / 160, 0, .32)})`; g.lineWidth = 2; g.beginPath(); for (let k = 0; k < 16; k++) { const y = 60 + (k * 137 % 620), x = 1400 - ((t * sp * 60 * (1 + k % 3 * .3) + k * 431) % 1900); g.moveTo(x, y); g.lineTo(x + 90 + sp, y); } g.stroke(); }
    if (this.flash > 0) { g.fillStyle = `rgba(255,250,235,${this.flash * .8})`; g.fillRect(-20, -20, 1320, 760); }
    g.restore(); this.hud(g);
  }
  car(g, c, i, sp) {
    const d = (c.x - this.cam) * 62, x = 490 + 330 * Math.tanh(d / 420), y = i ? 688 : 548, k = i ? 1.06 : .94; c.sx = x; c.sy = y; g.save(); g.translate(x, y); g.scale(k, k);
    for (const p of this.parts) if (p.i === i) { g.globalAlpha = p.a * .5; g.drawImage(this.smk, 40 + p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); } g.globalAlpha = 1;
    g.save(); g.globalAlpha = .22; g.scale(1, -.55); g.drawImage(this.body[i], -20, -118, 340, 130); g.restore();
    g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.ellipse(152, 0, 158, 9, 0, 0, 7); g.fill();
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55; g.drawImage(this.warm, 200, -100, 560, 130); g.globalAlpha = .9; g.drawImage(this.warm, 258, -76, 64, 58); g.drawImage(this.red, -52, -92, 110, 78); g.globalAlpha = .35; g.drawImage(this.red, -190, -30, 280, 50);
    if (c.nt > 0) { const f = 1 + Math.random() * .3; g.globalAlpha = .95; g.drawImage(this.blue, -210 * f, -56, 240 * f, 62); g.drawImage(this.warm, -96 * f, -42, 112 * f, 32); g.globalAlpha = .4; g.drawImage(this.blue, -330, -130, 640, 220); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const jig = c.started ? Math.sin(this.t * 60) * .5 : Math.sin(this.t * 40) * .3, sq = c.started && c.g < 2 ? -.012 : 0;
    g.save(); g.rotate(sq); g.fillStyle = '#060708'; g.fillRect(30, -46, 244, 30); g.drawImage(this.body[i], -20, -118 + jig, 340, 130); g.restore();
    for (const wx of [64, 240]) this.wheel(g, wx, -29, c, sp); g.restore();
    const a = this.t - c.nAt; if (a < 1.1) { g.save(); g.globalAlpha = clamp((1.1 - a) * 2.5, 0, 1); g.font = '700 58px Karantina,Heebo,sans-serif'; g.textAlign = 'center'; g.fillStyle = ['#ff8a70', '#fff4e0', '#ffd23d'][c.good]; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 7; g.lineJoin = 'round'; const ty = y - 122 - a * 24; g.strokeText(c.note, x + 150, ty); g.fillText(c.note, x + 150, ty); g.restore(); }
  }
  wheel(g, x, y, c) {
    g.save(); g.translate(x, y); g.fillStyle = '#0b0c0e'; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill(); g.strokeStyle = '#25282c'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 27, 0, 7); g.stroke();
    g.fillStyle = '#2b2e33'; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill(); const f = clamp(c.v / 26, 0, 1); g.globalAlpha = 1 - f * .75; g.rotate(c.wheel); g.fillStyle = '#c3c6c9'; for (let k = 0; k < 5; k++) { g.rotate(Math.PI * .4); g.beginPath(); g.moveTo(-3.4, -4); g.lineTo(-5, -20); g.lineTo(5, -20); g.lineTo(3.4, -4); g.fill(); }
    g.globalAlpha = f * .5; g.strokeStyle = '#d4d6d8'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.stroke(); g.globalAlpha = 1; g.strokeStyle = '#e4e4e2'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.stroke(); g.fillStyle = '#8f9397'; g.beginPath(); g.arc(0, 0, 4.5, 0, 7); g.fill(); g.restore();
  }
  hud(g) {
    const F = (s, w = 700) => g.font = `${w} ${s}px Karantina,Heebo,sans-serif`; g.save(); g.textBaseline = 'alphabetic';
    // לוח דרך: מי איפה
    g.fillStyle = 'rgba(5,7,9,.62)'; g.beginPath(); g.roundRect(340, 26, 600, 12, 6); g.fill(); this.cars.forEach((c, i) => { g.fillStyle = i ? '#f1efe8' : '#e3281a'; g.beginPath(); g.arc(346 + 588 * clamp(c.x / TRACK, 0, 1), 32, 11, 0, 7); g.fill(); });
    this.P.forEach((p, i) => {
      const c = this.cars[i], L = i === 0, x = L ? 30 : 1250; g.textAlign = L ? 'left' : 'right'; F(50); g.fillStyle = '#fff6e6'; g.fillText(p.name, x, 58);
      for (let w = 0; w < 2; w++) { g.fillStyle = w < this.wins[i] ? '#ffd23d' : 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(L ? x + 8 + w * 24 : x - 8 - w * 24, 80, 8, 0, 7); g.fill(); }
      F(84); g.fillStyle = i ? '#f1efe8' : '#ff6a52'; const s = String(Math.round(c.v * 3.6)); g.fillText(s, x, 164); const w = g.measureText(s).width; F(30, 400); g.fillStyle = '#e4d6c3'; g.fillText('קמ״ש', L ? x + w + 10 : x - w - 10, 164);
    });
    if (this.phase === 'ready' || (this.phase === 'run' && this.pt - this.go < .9)) {
      const n = this.phase === 'run' ? 4 : Math.min(3, Math.floor(this.pt / .75)); g.fillStyle = '#0c0e11'; g.beginPath(); g.roundRect(490, 92, 300, 108, 24); g.fill(); g.strokeStyle = '#3b3f45'; g.lineWidth = 3; g.stroke();
      for (let k = 0; k < 3; k++) { const on = n === 4 || k < n, col = n === 4 ? '#5bff8a' : '#ff3a22', x = 550 + k * 90; g.fillStyle = on ? col : '#24272c'; g.beginPath(); g.arc(x, 146, 32, 0, 7); g.fill(); if (on) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .7; g.drawImage(n === 4 ? this.blue : this.red, x - 90, 56, 180, 180); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }
      if (this.phase === 'ready') { F(44, 400); g.textAlign = 'center'; g.fillStyle = '#fff6e6'; g.fillText(`מרוץ ${this.round}: מחכים לירוק`, 640, 250); }
    }
    if (this.phase === 'over' || this.phase === 'end') {
      const w = this.phase === 'end' ? (this.wins[0] > this.wins[1] ? 0 : 1) : this.first; g.fillStyle = 'rgba(6,8,10,.66)'; g.fillRect(0, 190, 1280, 176); g.textAlign = 'center'; F(110); g.fillStyle = '#ffd23d'; g.fillText(this.phase === 'end' ? `הלילה של ${this.P[w].name}` : `${this.P[w].name} במקום הראשון`, 640, 292); F(42, 400); g.fillStyle = '#fff6e6';
      g.fillText(this.phase === 'end' ? `${Math.max(...this.wins)} : ${Math.min(...this.wins)}` : `הפרש של ${Math.max(.1, this.gap).toFixed(1)} מטר`, 640, 344);
    }
    g.restore();
  }
}

/* ---------- השלט בטלפון ---------- */
function gauge(c, race, i) {
  const g = c.getContext('2d'), d = c._d, w = c.width / d, h = c.height / d, o = race && race.phase !== 'idle' ? race.cars[i] : null, R = Math.min(w * .44, h * .46), x = w / 2, y = h * .54, a = v => Math.PI * (.86 + v * 1.28), run = o && race.phase === 'run';
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); if (run && !o.started && !o.foul) { g.fillStyle = '#1f9d4d'; g.fillRect(0, 0, w, h); }
  const arc = (p, q, col) => { g.strokeStyle = col; g.lineWidth = 22; g.beginPath(); g.arc(x, y, R, a(p), a(q)); g.stroke(); }; g.lineCap = 'butt'; arc(0, 1, '#0b0c0e'); arc(ZONE[0] - .02, ZONE[1] + .01, '#ffd23d'); arc(ZONE[1] + .01, 1, '#d9200f');
  const live = run && o.started, v = live ? Math.min(1, o.rpm) : .12, hot = live && o.rpm >= ZONE[0] && o.rpm <= ZONE[1] && o.g < 5; g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a(v)) * (R + 6), y + Math.sin(a(v)) * (R + 6)); g.stroke();
  g.fillStyle = '#17191c'; g.beginPath(); g.arc(x, y, R * .46, 0, 7); g.fill(); g.fillStyle = hot ? '#ffd23d' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${R * .62}px Karantina,sans-serif`; g.fillText(live ? o.g + 1 : 'גז', x, y + 2);
  g.font = `400 ${Math.max(20, R * .22)}px Karantina,sans-serif`; g.fillStyle = '#eee7da'; g.fillText(!o ? 'מתכוננים' : o.done ? 'סיימת' : o.foul && !o.started ? 'זינוק מוקדם' : !live ? 'לוחצים בירוק' : o.g >= 5 ? 'הילוך אחרון' : hot ? 'עכשיו!' : 'להעביר בצהוב', x, Math.min(h - 20, y + R * .78));
}
if (self.Duo) Duo({
  title: 'לילה באיילון', how: 'יוצאים כשהאור ירוק, מעבירים הילוך כשהמחט בצהוב, וניטרו אחד לכל מרוץ. הראשון לשני ניצחונות לוקח.', side: ['אדום', 'לבן'], col: ['#d9200f', '#efece4'], ink: ['#fff', '#17191c'], fonts: ['700 40px Karantina', '400 40px Karantina'],
  localCar: true, make: (p, s, o) => new Race(p, s, o),
  controls: i => `<button class="hit" data-p="${i}" data-k="main" aria-label="גז והעברת הילוך"><canvas data-g="${i}"></canvas></button><button class="nit" data-p="${i}" data-k="nitro">ניטרו</button>`,
  pad: (el, race) => { el.querySelectorAll('[data-g]').forEach(c => gauge(c, race, +c.dataset.g)); el.querySelectorAll('.nit').forEach(b => { b.disabled = !!race && !race.cars[+b.dataset.p].nitro; }); },
});
