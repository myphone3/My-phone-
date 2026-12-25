/* על הקו: מי מוזג בול לקו. לוחצים ומחזיקים כדי למזוג, עוזבים כדי לעצור. חמישה משקאות, כל אחד מתנהג אחרת.
   press(i) / release(i). r(h) הוא חצי הרוחב של הכוס בגובה h (0 עד 1), ולכן כוס צרה מתמלאת מהר יותר. */
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const DRINKS = [
  { n: 'ויסקי', tip: 'למזוג עד הקו', H: 170, top: 74, r: h => 66 + 8 * h, flow: .30, aim: .46, c: ['#5a2203', '#b85a0c', '#f0a030'], ice: 1 },
  { n: 'בירה', tip: 'הקצף ממשיך לעלות אחרי שעוצרים', H: 270, r: h => 52 + 20 * h, flow: .27, aim: .84, c: ['#8a4a04', '#dc9412', '#ffd35c'], foam: .2, bub: 1 },
  { n: 'קוסמופוליטן', tip: 'הכוס נפתחת, הקצב משתנה', H: 128, stem: 130, r: h => 6 + 104 * h, flow: .24, aim: .72, c: ['#7a0c2c', '#d4244f', '#ff7d92'] },
  { n: 'נגרוני בחושך', tip: 'באמצע המזיגה האור כבה', H: 170, r: h => 66 + 8 * h, flow: .28, aim: .62, c: ['#5c0a02', '#c22a0a', '#ff6a30'], ice: 1, dark: 1 },
  { n: 'שמפניה', tip: 'נמזגת מהר. נקודות כפולות', H: 230, stem: 90, r: h => 13 + 27 * Math.sin(Math.min(1, h * 1.25 + .12) * 1.6), flow: .62, aim: .78, c: ['#a8791c', '#e6bd55', '#fff0b4'], bub: 2, x2: 1 },
];
DRINKS.forEach(d => { const N = 200; d.vol = [0]; for (let i = 0; i < N; i++) d.vol.push(d.vol[i] + d.r((i + .5) / N) ** 2); const m = d.vol[N]; d.vol = d.vol.map(v => v / m); d.level = v => { if (v >= 1) return 1 + (v - 1); let a = 0, b = N; while (b - a > 1) { const c = a + b >> 1; d.vol[c] <= v ? a = c : b = c; } return (a + (v - d.vol[a]) / (d.vol[b] - d.vol[a])) / N; }; });

class Bar {
  constructor(players, snd = () => {}, opt = {}) { this.opt = opt; this.P = players; this.snd = snd; this.score = [0, 0]; this.k = -1; this.t = 0; this.art(); this.next(); }
  get d() { return DRINKS[this.k]; }
  next() {
    this.k++; this.phase = 'intro'; this.pt = 0; this.light = 1; const d = this.d;
    this.G = this.P.map(p => ({ v: 0, lv: 0, foam: 0, on: false, done: false, wave: 0, hist: [], pts: null, tilt: 0, bub: [], drops: [], wait: rand(.25, .9), goal: d.aim + (rand(-1, 1) + rand(-1, 1)) * (d.dark ? .06 : .042) }));
  }
  press(i) { const g = this.G[i]; if (this.phase === 'pour' && !g.done && !g.on) { g.on = true; this.snd('pour', i); } }
  /* late = כמה זמן העזיבה הייתה בדרך מהטלפון: מחזירים את המפלס למה שהשחקן ראה כשעזב */
  release(i, late = 0) { const g = this.G[i]; if (g.on) { if (late > 0) { const h = g.hist.find(q => q[0] >= this.t - late); if (h) g.back = h[1]; } g.on = false; g.done = true; this.snd('stop', i); } }
  topOf(g) { return g.lv + g.foam; }
  update(dt) {
    this.t += dt; this.pt += dt; const d = this.d;
    const was = this.phase; if (this.phase === 'intro' && this.pt > 2.3) { this.phase = 'pour'; this.pt = 0; this.snd('ding'); }
    this.G.forEach((g, i) => {
      if (this.phase === 'pour' && this.P[i].bot && !g.done) { if (!g.on && this.pt > g.wait) this.press(i); else if (g.on && g.lv * (1 + (d.foam || 0)) >= g.goal) this.release(i); }
      g.tilt += ((g.on ? 1 : 0) - g.tilt) * Math.min(1, dt * 14);
      if (g.back !== undefined) { g.v += (g.back - g.v) * Math.min(1, dt * 12); if (Math.abs(g.v - g.back) < .0005) { g.v = g.back; g.back = undefined; } }
      if (g.on) { g.hist.push([this.t, g.v]); if (g.hist.length > 90) g.hist.shift(); g.v += d.flow * dt * Math.min(1, g.tilt * 1.2); g.wave = Math.min(1, g.wave + dt * 5); if (g.v > 1.05) { g.over = true; this.release(i); this.snd('spill', i); } this.snd('level', i, g.lv); } else g.wave = Math.max(0, g.wave - dt * 1.3);
      g.lv = Math.min(1, d.level(g.v)); const f = (d.foam || 0) * g.lv; g.foam += ((g.on ? f * .42 : f) - g.foam) * Math.min(1, dt * (g.on ? 6 : 2.4));
      if (g.over && Math.random() < dt * 40) g.drops.push({ s: Math.random() < .5 ? -1 : 1, y: 0, v: rand(120, 260) }); g.drops.forEach(q => { q.y += q.v * dt; }); g.drops = g.drops.filter(q => q.y < d.H + 20);
      if (d.bub && g.lv > .05 && Math.random() < dt * 34 * d.bub) g.bub.push({ x: rand(-.85, .85), h: 0, v: rand(.2, .5), r: rand(1, 2.8) }); g.bub.forEach(b => { b.h += b.v * dt; }); g.bub = g.bub.filter(b => b.h < g.lv);
    });
    const lit = !(d.dark && this.phase === 'pour' && this.pt > 1.3); this.light += ((lit ? 1 : .035) - this.light) * Math.min(1, dt * (lit ? 4 : 9)); if (!lit && !this._d) { this._d = 1; this.snd('off'); } if (lit) this._d = 0;
    if (this.phase === 'pour' && (this.G.every(g => g.done) || this.pt > 10)) { this.G.forEach((g, i) => { if (g.on) this.release(i); g.done = true; }); this.phase = 'settle'; this.pt = 0; }
    if (this.phase === 'settle' && this.pt > (d.foam ? 1.9 : 1)) {
      this.phase = 'show'; this.pt = 0; this.G.forEach((g, i) => { g.err = this.topOf(g) - d.aim; g.pts = g.over || g.lv < .02 ? 0 : Math.round(100 * Math.exp(-((Math.abs(g.err) / .075) ** 1.25))) * (d.x2 ? 2 : 1); this.score[i] += g.pts; }); this.snd(Math.max(...this.G.map(g => g.pts)) >= 88 ? 'perfect' : 'ding');
    }
    if (this.phase === 'show' && this.pt > 3.4) { if (this.k >= DRINKS.length - 1) { this.phase = 'end'; this.pt = 0; this.snd('win'); } else this.next(); }
    if (this.phase !== was && this.opt.onPhase) this.opt.onPhase();
  }
  /* ---------- ציור ---------- */
  art() {
    const s = mk(320, 180), g = s.getContext('2d'); let l = g.createLinearGradient(0, 0, 0, 180); l.addColorStop(0, '#1c0709'); l.addColorStop(.5, '#4a1514'); l.addColorStop(1, '#22090a'); g.fillStyle = l; g.fillRect(0, 0, 320, 180);
    const cols = ['#c4691a', '#7a1f12', '#e2b45a', '#2f5a3a', '#a33b18', '#f1dfae', '#5d2b12', '#9c1d2a'];
    for (const y of [54, 106]) { l = g.createLinearGradient(0, y - 46, 0, y); l.addColorStop(0, 'rgba(255,170,80,0)'); l.addColorStop(1, 'rgba(255,176,90,.75)'); g.fillStyle = l; g.fillRect(0, y - 46, 320, 46); for (let x = 3; x < 318;) { const w = rand(7, 12), h = rand(22, 36); g.globalAlpha = .88; g.fillStyle = cols[Math.random() * cols.length | 0]; g.beginPath(); g.roundRect(x, y - h * .68, w, h * .68, 2); g.fill(); g.fillRect(x + w * .33, y - h, w * .34, h * .4); g.fillStyle = 'rgba(255,240,210,.5)'; g.fillRect(x + 1, y - h * .6, 1.4, h * .5); x += w + rand(1, 5); } g.globalAlpha = 1; g.fillStyle = '#180506'; g.fillRect(0, y, 320, 4); }
    const b = mk(1280, 720), q = b.getContext('2d'); q.imageSmoothingQuality = 'high'; const sm = mk(160, 90); sm.getContext('2d').drawImage(s, 0, 0, 160, 90); const s2 = mk(90, 51); s2.getContext('2d').drawImage(sm, 0, 0, 90, 51); q.drawImage(s2, 0, -20, 1280, 720);
    q.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { const x = rand(0, 1280), y = rand(20, 420), r = rand(16, 58), e = q.createRadialGradient(x, y, 0, x, y, r), c = Math.random() < .75 ? '255,176,88' : '255,96,70'; e.addColorStop(0, `rgba(${c},.13)`); e.addColorStop(.86, `rgba(${c},.2)`); e.addColorStop(1, `rgba(${c},0)`); q.fillStyle = e; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); } q.globalCompositeOperation = 'source-over';
    // הדלפק
    l = q.createLinearGradient(0, 560, 0, 720);[[0, '#8a4a20'], [.05, '#5a2a10'], [.5, '#2f1408'], [1, '#170904']].forEach(([a, c]) => l.addColorStop(a, c)); q.fillStyle = l; q.fillRect(0, 560, 1280, 160); q.globalAlpha = .25; for (let i = 0; i < 60; i++) { q.fillStyle = Math.random() < .5 ? '#120502' : '#a35a2a'; q.fillRect(rand(-100, 1200), rand(566, 720), rand(100, 500), rand(1, 2.4)); } q.globalAlpha = 1;
    for (const x of [465, 815]) { const e = q.createRadialGradient(x, 604, 10, x, 604, 230); e.addColorStop(0, 'rgba(255,200,130,.5)'); e.addColorStop(1, 'rgba(255,190,110,0)'); q.save(); q.translate(0, 604); q.scale(1, .28); q.translate(0, -604); q.fillStyle = e; q.fillRect(x - 240, 360, 480, 480); q.restore(); const c = q.createLinearGradient(0, 0, 0, 600); c.addColorStop(0, 'rgba(255,214,150,.26)'); c.addColorStop(1, 'rgba(255,200,130,0)'); q.fillStyle = c; q.beginPath(); q.moveTo(x - 40, 0); q.lineTo(x + 40, 0); q.lineTo(x + 210, 604); q.lineTo(x - 210, 604); q.fill(); }
    this.bg = b;
  }
  draw(g) {
    g.drawImage(this.bg, 0, 0); this.G.forEach((o, i) => this.glass(g, o, i, i ? 815 : 465));
    if (this.light < .99) { g.fillStyle = `rgba(6,2,3,${1 - this.light})`; g.fillRect(0, 0, 1280, 720); }
    this.hud(g);
  }
  glass(g, o, i, cx) {
    const d = this.d, H = d.H, st = d.stem || 0, base = 606, bot = base - st - (st ? 6 : 10), Y = h => bot - h * H, N = 40, t = this.t;
    const side = (a, b, inset = 0) => { g.beginPath(); for (let k = 0; k <= N; k++) { const h = lerp(a, b, k / N); g.lineTo(cx - d.r(h) + inset, Y(h)); } for (let k = N; k >= 0; k--) { const h = lerp(a, b, k / N); g.lineTo(cx + d.r(h) - inset, Y(h)); } g.closePath(); };
    // השתקפות על הדלפק
    g.save(); g.globalAlpha = .28; g.fillStyle = d.c[1]; g.beginPath(); g.ellipse(cx, base + 8, 40 + d.r(.5) * .7 * Math.min(1, o.lv * 3), 9, 0, 0, 7); g.fill(); g.globalAlpha = .5; g.fillStyle = '#120402'; g.beginPath(); g.ellipse(cx, base + 1, st ? 52 : d.r(0) + 4, 6, 0, 0, 7); g.fill(); g.restore();
    g.fillStyle = 'rgba(255,244,230,.07)'; side(0, 1); g.fill();
    const sy = Y(Math.min(o.lv, 1)), wv = Math.sin(t * 13) * 3 * o.wave;
    if (o.lv > .004) {
      g.save(); side(0, 1, 5); g.clip(); const R = d.r(o.lv), l = g.createLinearGradient(cx - R, 0, cx + R, 0); l.addColorStop(0, d.c[0]); l.addColorStop(.25, d.c[1]); l.addColorStop(.62, d.c[2]); l.addColorStop(.8, d.c[1]); l.addColorStop(1, d.c[0]); g.fillStyle = l; g.beginPath(); g.moveTo(cx - 140, bot + 20); g.lineTo(cx - 140, sy - wv); g.quadraticCurveTo(cx - R / 2, sy + wv, cx, sy); g.quadraticCurveTo(cx + R / 2, sy - wv, cx + 140, sy + wv); g.lineTo(cx + 140, bot + 20); g.fill();
      const e = g.createLinearGradient(0, sy, 0, bot); e.addColorStop(0, 'rgba(255,240,200,.28)'); e.addColorStop(.3, 'rgba(255,220,160,0)'); e.addColorStop(1, 'rgba(20,0,0,.35)'); g.fillStyle = e; g.fillRect(cx - 140, sy, 280, bot - sy);
      g.fillStyle = 'rgba(255,250,225,.75)'; for (const b of o.bub) { g.beginPath(); g.arc(cx + b.x * (d.r(b.h) - 8) + Math.sin(t * 6 + b.r * 9) * 1.4, Y(b.h), b.r, 0, 7); g.fill(); }
      if (o.foam > .002) { const fy = Y(o.lv + o.foam), f = g.createLinearGradient(0, fy, 0, sy); f.addColorStop(0, '#fffaf0'); f.addColorStop(1, '#f0dcb0'); g.fillStyle = f; g.fillRect(cx - 140, fy + 5, 280, sy - fy); for (let x = -130; x <= 130; x += 15) { g.beginPath(); g.arc(cx + x, fy + 7 + Math.sin(x) * 2, 10, 0, 7); g.fill(); } }
      g.restore(); if (!o.foam) { g.fillStyle = d.c[2]; g.globalAlpha = .65; g.beginPath(); g.ellipse(cx, sy, Math.max(2, R - 5), R * .1 + 1, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    }
    if (d.ice) for (const [x, a, s] of [[-24, .2, 48], [22, -.3, 44]]) { const y = Math.min(bot - s / 2 - 4, sy + s * .16) + (x > 0 ? -6 : 0) + Math.sin(t * 2 + x) * 1.5 * (o.lv > .1); g.save(); g.translate(cx + x, y); g.rotate(a); const l = g.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2); l.addColorStop(0, 'rgba(255,255,255,.62)'); l.addColorStop(.5, 'rgba(255,240,225,.14)'); l.addColorStop(1, 'rgba(255,255,255,.4)'); g.fillStyle = l; g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s, 8); g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.5; g.stroke(); g.restore(); }
    // בקבוק וזרם
    const dir = i ? 1 : -1, ty = Y(1) - 66, bx = cx + dir * 12, up = 1 - o.tilt; g.save(); g.translate(bx + dir * up * 40, ty - up * 70); g.rotate(dir * (1.02 - up * .75)); g.scale(.86, .86); let l = g.createLinearGradient(-44, 0, 44, 0); l.addColorStop(0, '#0d0705'); l.addColorStop(.3, '#3b2110'); l.addColorStop(.42, '#b98a52'); l.addColorStop(.5, '#4a2a14'); l.addColorStop(1, '#0b0504'); g.fillStyle = l; g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.lineTo(11, -74); g.bezierCurveTo(12, -108, 42, -104, 42, -140); g.lineTo(42, -330); g.lineTo(-42, -330); g.lineTo(-42, -140); g.bezierCurveTo(-42, -104, -12, -108, -11, -74); g.fill(); g.fillStyle = '#caa055'; g.fillRect(-12, -16, 24, 16); g.fillStyle = '#efe0c0'; g.fillRect(-42, -270, 84, 96); g.fillStyle = '#6b1512'; g.fillRect(-42, -262, 84, 4); g.fillRect(-42, -186, 84, 4); g.restore();
    if (o.on && o.tilt > .5) { const w = d.flow > .4 ? 11 : 7.5, end = Math.min(bot, sy), s = g.createLinearGradient(bx - w, 0, bx + w, 0); s.addColorStop(0, d.c[1]); s.addColorStop(.5, d.c[2]); s.addColorStop(1, d.c[1]); g.fillStyle = s; g.beginPath(); g.moveTo(bx - w * .75, ty); g.quadraticCurveTo(cx + dir * 2 - w * .7 + Math.sin(t * 30), (ty + end) / 2, cx - w * .5, end); g.lineTo(cx + w * .5, end); g.quadraticCurveTo(cx + dir * 2 + w * .7, (ty + end) / 2, bx + w * .75, ty); g.fill(); }
    // זכוכית
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,246,232,.62)'; g.lineWidth = 3; g.beginPath(); for (let k = 0; k <= N; k++) g.lineTo(cx - d.r(1 - k / N), Y(1 - k / N)); for (let k = 0; k <= N; k++) g.lineTo(cx + d.r(k / N), Y(k / N)); g.stroke(); if (!st) { g.fillStyle = 'rgba(255,240,220,.3)'; g.beginPath(); g.roundRect(cx - d.r(0), bot, d.r(0) * 2, 11, 5); g.fill(); }
    else { g.beginPath(); g.moveTo(cx, bot); g.lineTo(cx, base - 5); g.lineWidth = 7; g.strokeStyle = 'rgba(255,246,232,.5)'; g.stroke(); g.fillStyle = 'rgba(255,246,232,.45)'; g.beginPath(); g.ellipse(cx, base - 3, 50, 7, 0, 0, 7); g.fill(); }
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,250,240,.7)'; g.beginPath(); g.ellipse(cx, Y(1), d.r(1), d.r(1) * .09 + 2, 0, 0, 7); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); for (let k = 3; k <= 16; k++) { const h = .2 + k / 24; if (h < .92) g.lineTo(cx - d.r(h) + 13, Y(h)); } g.stroke(); g.lineCap = 'butt';
    g.fillStyle = d.c[2]; for (const q of o.drops) { const h = clamp(1 - q.y / H, 0, 1); g.beginPath(); g.ellipse(cx + q.s * (d.r(h) + 3), Y(1) + q.y, 4, 9, 0, 0, 7); g.fill(); }
    // הקו
    const ly = Y(d.aim), lr = d.r(d.aim) + 34; g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.setLineDash([12, 8]); g.beginPath(); g.moveTo(cx - lr, ly); g.lineTo(cx + lr, ly); g.stroke(); g.setLineDash([]); g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * lr, ly); g.lineTo(cx + s * (lr + 16), ly - 9); g.lineTo(cx + s * (lr + 16), ly + 9); g.fill(); }
  }
  hud(g) {
    const F = (s, f = 'Bellefair') => g.font = `400 ${s}px ${f},Heebo,serif`, d = this.d; g.save(); g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 10;
    this.P.forEach((p, i) => { const x = i ? 1165 : 115; g.fillStyle = '#ffe9c8'; F(44); g.fillText(p.name, x, 70); F(92); g.fillStyle = '#fff'; g.fillText(this.score[i], x, 158); });
    if (this.phase !== 'end') { F(30); g.fillStyle = '#ffd9a0'; g.fillText(`${this.k + 1} מתוך ${DRINKS.length}`, 640, 690); }
    if (this.phase === 'intro') { const a = clamp(Math.min(this.pt * 4, (2.3 - this.pt) * 4), 0, 1); g.globalAlpha = a; g.fillStyle = 'rgba(24,6,7,.72)'; g.shadowBlur = 0; g.fillRect(0, 236, 1280, 196); F(118); g.fillStyle = '#fff'; g.fillText(d.n, 640, 348); F(44); g.fillStyle = '#ffd9a0'; g.fillText(d.tip, 640, 404); g.globalAlpha = 1; }
    if (this.phase === 'pour' && this.pt < 1.4) { F(76); g.globalAlpha = clamp((1.4 - this.pt) * 3, 0, 1); g.fillStyle = '#fff'; g.fillText('למזוג!', 640, 330); g.globalAlpha = 1; }
    if (this.phase === 'show') this.G.forEach((o, i) => { const x = i ? 1165 : 115, a = clamp(this.pt * 5, 0, 1); F(78 * a + 4); g.fillStyle = o.pts >= 88 ? '#ffd23d' : '#fff'; g.fillText('\u200e+' + o.pts, x, 262); F(34); g.fillStyle = '#ffd9a0'; g.fillText(o.over ? 'נשפך' : o.lv < .02 ? 'לא מזגת' : Math.abs(o.err) < .012 ? 'בול על הקו' : o.err > 0 ? 'קצת יותר מדי' : 'קצת פחות מדי', x, 306); });
    if (this.phase === 'end') { const [a, b] = this.score, w = a > b ? 0 : 1; g.shadowBlur = 0; g.fillStyle = 'rgba(24,6,7,.78)'; g.fillRect(0, 210, 1280, 236); F(116); g.fillStyle = '#ffd23d'; g.fillText(a === b ? 'תיקו מושלם' : `${this.P[w].name} על הבר`, 640, 330); F(46); g.fillStyle = '#fff'; g.fillText(a === b ? 'עוד סיבוב?' : `הדרינק הבא על ${this.P[1 - w].name}`, 640, 400); }
    g.restore();
  }
}

/* ---------- השלט בטלפון ---------- */
if (self.Duo) Duo({
  title: 'על הקו', how: 'לוחצים ומחזיקים כדי למזוג, עוזבים כדי לעצור. מי שקרוב יותר לקו לוקח יותר נקודות. חמישה משקאות.', side: ['שמאל', 'ימין'], col: ['#b8590d', '#a3222b'], ink: ['#fff', '#fff'], fonts: ['40px Bellefair'],
  make: (p, s, o) => new Bar(p, s, o),
  controls: i => `<button class="hit pour" data-p="${i}" data-k="main"><b></b><span></span></button>`,
  pad: (el, s, local) => { if (!s) return; const d = DRINKS[s.k] || DRINKS[0], ph = local ? s.phase : s.gp, t = ph === 'pour' ? 'להחזיק ולמזוג' : ph === 'intro' ? d.tip : 'רגע…'; el.querySelectorAll('.pour').forEach(b => { if (b._t !== d.n + t) { b._t = d.n + t; b.children[0].textContent = d.n; b.children[1].textContent = t; b.classList.toggle('now', ph === 'pour'); } }); },
});
