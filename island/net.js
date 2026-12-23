/* חיבור טלוויזיה לעד ארבעה טלפונים בלי חשבון: ערוץ Realtime ציבורי לפי קוד בן 6 ספרות. הטלוויזיה מריצה את המשחק.
   שום דבר לא נשמר בבסיס הנתונים. המפתח כאן הוא המפתח הציבורי (anon) של פרויקט myphone, כמו בשאר האפליקציות. */
const Net = (() => {
  const URL_ = 'https://iiaxizrezhczgutqijbe.supabase.co', KEY = 'sb_publishable_GlpxeLkaiEs9zbILs_oeUg_HU5xMKfu';
  const DEF = ['ורוד', 'כחול', 'לבן', 'שחור'], P4 = [0, 1, 2, 3], now = () => Date.now(), $ = id => document.getElementById(id);
  const mem = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  const clean = s => String(s ?? '').replace(/[<>&"'`\\]/g, '').trim().slice(0, 10);
  let sb = null, ch = null, up = false, role = 'home', code = '', name = '', seen = [0, 0, 0, 0], ids = ['', '', '', ''], tvAt = 0, hooks = {}, get = null, timer = 0, taken = false;
  const my = mem('haiy_id') || Math.random().toString(36).slice(2, 10); mem('haiy_id', my);
  const me = () => /^p[0-3]$/.test(role) ? +role[1] : -1;
  const linked = p => now() - seen[p] < 9000;
  const send = (event, payload) => { if (ch && up) ch.send({ type: 'broadcast', event, payload }); };
  const push = () => { if (role === 'tv' && !timer) timer = setTimeout(() => { timer = 0; send('st', { s: get(), ids }); }, 60); };
  const act = (a, v = '') => send('act', { p: me(), a, v, id: my, n: name });
  function join(c) {
    if (ch) { sb.removeChannel(ch); ch = null; up = false; }
    if (!c || !window.supabase) return;
    sb = sb || supabase.createClient(URL_, KEY, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 20 }, heartbeatIntervalMs: 15000 } });
    ch = sb.channel('haiy-' + c, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'act' }, ({ payload: d }) => {
      const p = d?.p; if (role !== 'tv' || !P4.includes(p)) return;
      const id = clean(d.id); if (linked(p) && ids[p] !== id) return push();
      const first = !linked(p); seen[p] = now(); ids[p] = id;
      if (hooks.name(p, clean(d.n) || DEF[p]) || first) { push(); status(); }
      if (d.a !== 'hi') hooks.act(p, String(d.a).slice(0, 12), typeof d.v === 'number' ? d.v | 0 : String(d.v ?? '').slice(0, 12));
    });
    ch.on('broadcast', { event: 'st' }, ({ payload: d }) => {
      if (me() < 0 || !d) return; const o = d.ids?.[me()]; taken = !!o && o !== my; const first = !tvAt; tvAt = now(); if (first) status();
      try { hooks.state(d.s); } catch (e) {}
    });
    ch.on('broadcast', { event: 'pos' }, ({ payload: d }) => { if (me() >= 0 && Array.isArray(d)) hooks.pos(d.map(Number)); });
    ch.subscribe(s => { up = s === 'SUBSCRIBED'; if (up) { if (me() >= 0) act('hi'); push(); } status(); });
  }
  let was = '';
  function status() {
    let s = '';
    if (role === 'tv') s = 'קוד \u2066' + code.slice(0, 3) + ' ' + code.slice(3) + '\u2069 · ' + (P4.filter(linked).map(i => hooks.names()[i]).join(', ') || 'מחכים לשחקנים') + P4.filter(i => hooks.plays(i) && !linked(i)).map(i => ' · ' + hooks.names()[i] + ': הטלפון מנותק').join('');
    else if (me() >= 0) s = taken ? 'הצבע הזה כבר תפוס. יוצאים ובוחרים צבע אחר' : now() - tvAt < 6000 ? 'מחובר לטלוויזיה' : up ? 'מחפש את הטלוויזיה. בודקים שהקוד נכון' : 'מתחבר…';
    $('net').textContent = s;
    if (role === 'tv') { P4.forEach(i => { $('w' + i).textContent = linked(i) ? hooks.names()[i] : DEF[i]; $('w' + i).className = linked(i) ? 'here' : ''; }); $('pair').hidden = hooks.busy(); $('ready').textContent = P4.some(linked) ? 'כשכולם כאן, לוחצים ״מתחילים״ באחד הטלפונים' : ''; }
  }
  function set(r) {
    role = r; document.body.className = r === 'tv' ? 'tvmode' : r === 'home' ? 'home' : r === 'all' ? '' : 'phone ' + r;
    $('pair').hidden = r !== 'tv'; tvAt = 0; taken = false;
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
    setInterval(() => { if (role === 'tv') push(); else if (me() >= 0) act('hi'); const k = P4.filter(linked).join(); if (role === 'tv' && k !== was) { was = k; hooks.role(role); } status(); }, 1500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && me() >= 0) act('hi'); });
  }
  return { any: () => seen.some(Boolean), seats: () => P4.filter(linked), start, push, act, send, me, get role() { return role; }, isPhone: () => me() >= 0 };
})();
