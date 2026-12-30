/* חיבור טלוויזיה לעד ארבעה טלפונים בלי חשבון: ערוץ Realtime ציבורי לפי קוד בן 6 ספרות. הטלוויזיה מריצה את המשחק.
   שום דבר לא נשמר בבסיס הנתונים. המפתח כאן הוא המפתח הציבורי (anon) של פרויקט myphone, כמו בשאר האפליקציות. */
const Net = (() => {
  const URL_ = 'https://iiaxizrezhczgutqijbe.supabase.co', KEY = 'sb_publishable_GlpxeLkaiEs9zbILs_oeUg_HU5xMKfu';
  const DEF = ['ורוד', 'כחול', 'לבן', 'שחור'], P4 = [0, 1, 2, 3], now = () => Date.now(), $ = id => document.getElementById(id);
  const mem = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  const clean = s => String(s ?? '').replace(/[<>&"'`\\]/g, '').trim().slice(0, 10);
  let sb = null, ch = null, up = false, role = 'home', code = '', name = '', seen = [0, 0, 0, 0], ids = ['', '', '', ''], tvAt = 0, off = 0, pings = [], hears = [0, 0, 0, 0], hooks = {}, get = null, timer = 0, taken = false;
  const my = mem('haiy_id') || Math.random().toString(36).slice(2, 10); mem('haiy_id', my);
  const me = () => /^p[0-3]$/.test(role) ? +role[1] : -1;
  const linked = p => now() - seen[p] < 9000;
  const send = (event, payload) => { if (ch && up) ch.send({ type: 'broadcast', event, payload }); };
  const push = () => { if (role === 'tv' && !timer) timer = setTimeout(() => { timer = 0; send('st', { s: get(), ids }); }, 60); };
  const act = (a, v = '', k = '') => send('act', { p: me(), a, v, k, id: my, n: name, h: hooks.voice?.() ? 1 : 0 });
  /* one clock for everybody: a phone asks the TV what time it is, and trusts the quickest answers. Challenges open by this clock, at the same moment on every screen */
  const ping = () => { if (me() >= 0) send('pi', { t: now(), id: my }); };
  function join(c) {
    if (ch) { sb.removeChannel(ch); ch = null; up = false; }
    if (!c || !window.supabase) return;
    sb = sb || supabase.createClient(URL_, KEY, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 20 }, heartbeatIntervalMs: 15000 } });
    ch = sb.channel('haiy-' + c, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'act' }, ({ payload: d }) => {
      const p = d?.p; if (role !== 'tv' || !P4.includes(p)) return;
      const id = clean(d.id); if (linked(p) && ids[p] !== id) return push();
      const first = !linked(p); seen[p] = now(); ids[p] = id; hears[p] = d.h ? 1 : 0;
      if (hooks.name(p, clean(d.n) || DEF[p]) || first) { push(); status(); }
      if (d.a !== 'hi') hooks.act(p, String(d.a).slice(0, 12), typeof d.v === 'number' ? d.v | 0 : String(d.v ?? '').slice(0, 200), String(d.k || '').slice(0, 80));
    });
    ch.on('broadcast', { event: 'st' }, ({ payload: d }) => {
      if (me() < 0 || !d) return; const o = d.ids?.[me()]; taken = !!o && o !== my; const first = !tvAt; tvAt = now(); if (first) status();
      try { hooks.state(d.s); } catch (e) {}
    });
    ch.on('broadcast', { event: 'pi' }, ({ payload: d }) => { if (role === 'tv' && Number.isFinite(d?.t)) send('po', { t: d.t, id: clean(d.id), T: now() }); });
    ch.on('broadcast', { event: 'po' }, ({ payload: d }) => {
      if (me() < 0 || d?.id !== my || !Number.isFinite(d.T) || !Number.isFinite(d.t)) return; const n = now(), rtt = n - d.t; if (rtt < 0 || rtt > 5000) return;
      pings.push({ rtt, off: d.T + rtt / 2 - n }); if (pings.length > 10) pings.shift(); off = Math.round(pings.reduce((a, b) => b.rtt < a.rtt ? b : a).off);
    });
    ch.on('broadcast', { event: 'say' }, ({ payload: d }) => { if (me() >= 0 && d?.p === me() && d.id === my) hooks.say?.(String(d.s || '').slice(0, 200)); });
    ch.on('broadcast', { event: 'pos' }, ({ payload: d }) => { if (me() >= 0 && Array.isArray(d)) hooks.pos(d.map(Number)); });
    ch.subscribe(s => { up = s === 'SUBSCRIBED'; if (up) { if (me() >= 0) { act('hi'); for (let i = 0; i < 5; i++) setTimeout(ping, i * 350); } push(); } status(); });
  }
  let was = '', beat = 0;
  /* the TV has no Hebrew voice: let one phone that has one do the talking */
  const sayOn = s => { const p = P4.find(i => linked(i) && hears[i] && now() > deaf[i]); if (role !== 'tv' || p === undefined) return false; talker = p; send('say', { p, id: ids[p], s }); return true; };
  /* that phone promised to talk and nothing was heard: skip it for two minutes */
  let talker = -1; const deaf = [0, 0, 0, 0], dumb = () => { if (talker >= 0) deaf[talker] = now() + 12e4; };
  function status() {
    let s = '';
    if (role === 'tv') s = 'קוד \u2066' + code.slice(0, 3) + ' ' + code.slice(3) + '\u2069 · ' + (P4.filter(linked).map(i => hooks.names()[i]).join(', ') || 'מחכים לשחקנים') + P4.filter(i => hooks.plays(i) && !linked(i)).map(i => ' · ' + hooks.names()[i] + ': הטלפון מנותק').join('');
    else if (me() >= 0) s = taken ? 'הצבע תפוס. יוצאים ובוחרים אחר' : now() - tvAt < 6000 ? '● מחובר' : up ? 'מחפש את הטלוויזיה…' : 'מתחבר…';
    $('net').textContent = s;
    if (role === 'tv') { P4.forEach(i => { $('w' + i).textContent = linked(i) ? hooks.names()[i] : DEF[i]; $('w' + i).className = linked(i) ? 'here' : ''; }); $('pair').hidden = hooks.busy(); $('ready').textContent = P4.some(linked) ? 'כשכולם כאן, לוחצים ״מתחילים״ באחד הטלפונים' : ''; }
  }
  function set(r) {
    role = r; document.body.className = r === 'tv' ? 'tvmode' : r === 'home' ? 'home' : r === 'all' ? '' : 'phone ' + r;
    $('pair').hidden = r !== 'tv'; tvAt = 0; taken = false; off = 0; pings = [];
    if (r === 'home' || r === 'all') { join(''); mem('haiy_seat', null); }
    hooks.role(r); status(); scrollTo(0, 0);
  }
  function start(h, g) {
    hooks = h; get = g;
    $('full').onclick = () => { const d = document; d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen?.().catch(() => {}); };
    $('leave').onclick = () => set('home');
    $('one').onclick = () => set('all');
    const q = new URLSearchParams(location.search).get('tv') || '';
    if (location.pathname === '/tv') {
      code = mem('haiy_tv') || ''; if (!/^\d{6}$/.test(code)) { code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000); mem('haiy_tv', code); }
      const k = qrcode(0, 'M'); k.addData(location.origin + '/?tv=' + code); k.make(); $('qr').innerHTML = k.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
      $('num').textContent = code.slice(0, 3) + ' ' + code.slice(3); set('tv'); join(code);
    } else {
      $('nm').value = clean(mem('haiy_name')); if (/^\d{6}$/.test(q)) { $('code').value = q; history.replaceState(null, '', '/'); }
      const go = p => { const c = $('code').value.replace(/\D/g, ''); if (c.length !== 6) { $('err').textContent = 'כותבים את 6 הספרות שמופיעות בטלוויזיה'; $('code').focus(); return; } $('err').textContent = ''; code = c; name = clean($('nm').value); mem('haiy_name', name); set('p' + p); mem('haiy_seat', { c, p, t: now() }); join(c); };
      P4.forEach(i => { $('b' + i).onclick = () => go(i); });
      const o = mem('haiy_seat'); set('home');
      if (!q && o && now() - o.t < 6 * 36e5 && /^\d{6}$/.test(o.c)) { $('code').value = o.c; go(P4.includes(o.p) ? o.p : 0); }
    }
    setInterval(() => { if (role === 'tv') push(); else if (me() >= 0) { act('hi'); if (++beat % 3 === 0) ping(); } const k = P4.filter(linked).join(); if (role === 'tv' && k !== was) { was = k; hooks.role(role); } status(); }, 1500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && me() >= 0) act('hi'); });
  }
  return { now: () => now() + off, sayOn, dumb, any: () => seen.some(Boolean), seats: () => P4.filter(linked), start, push, act, send, me, get role() { return role; }, isPhone: () => me() >= 0 };
})();
