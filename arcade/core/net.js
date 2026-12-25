/* חיבור טלוויזיה לעד ארבעה טלפונים בלי חשבון: ערוץ Realtime ציבורי לפי קוד בן 6 ספרות. הטלוויזיה מריצה את המשחק.
   שום דבר לא נשמר בבסיס הנתונים. המפתח כאן הוא המפתח הציבורי (anon) של פרויקט myphone, כמו בשאר האפליקציות. */
const mem = (k, v) => { k = APP + '_' + k; try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
const clean = (s, n = 10) => String(s ?? '').replace(/[<>&"'`\\]/g, '').trim().slice(0, n);
const Net = (() => {
  const URL_ = 'https://iiaxizrezhczgutqijbe.supabase.co', KEY = 'sb_publishable_GlpxeLkaiEs9zbILs_oeUg_HU5xMKfu', S4 = [0, 1, 2, 3], now = () => Date.now();
  let sb = null, ch = null, up = false, role = 'home', code = '', name = '', seen = [0, 0, 0, 0], ids = ['', '', '', ''], tvAt = 0, h = {}, timer = 0, taken = false, was = '';
  const my = mem('id') || Math.random().toString(36).slice(2, 10); mem('id', my);
  const me = () => /^p[0-3]$/.test(role) ? +role[1] : role === 'all' ? 0 : -1;
  const linked = p => now() - seen[p] < 9000;
  const send = (event, payload) => { if (ch && up) ch.send({ type: 'broadcast', event, payload }); };
  const push = () => { if (role === 'tv' && !timer) timer = setTimeout(() => { timer = 0; send('st', { s: h.view(), ids }); }, 50); };
  const act = (a, v = '') => send('act', { p: me(), a, v, id: my, n: name });
  function join(c) {
    if (ch) { sb.removeChannel(ch); ch = null; up = false; }
    if (!c || !window.supabase) return;
    sb = sb || supabase.createClient(URL_, KEY, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 20 }, heartbeatIntervalMs: 15000 } });
    ch = sb.channel(APP + '-' + c, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'act' }, ({ payload: d }) => {
      const p = d?.p; if (role !== 'tv' || !S4.includes(p)) return;
      const id = clean(d.id); if (linked(p) && ids[p] !== id) return push();
      const first = !linked(p); seen[p] = now(); ids[p] = id;
      if (h.name(p, clean(d.n)) || first) { h.link(p); push(); }
      if (d.a !== 'hi') h.act(p, clean(d.a, 12), typeof d.v === 'number' ? d.v | 0 : clean(d.v, 40));
    });
    // הודעות מהירות של משחקי הפעולה (core/duo.js): לא נשמרות ולא עוברות דרך המצב
    ch.on('broadcast', { event: 'm' }, ({ payload: d }) => {
      if (!d || !h.msg) return;
      if (role === 'tv' ? S4.includes(d.p) && linked(d.p) && ids[d.p] === d.id : role[0] === 'p' && !taken && (d.to === undefined || d.to === me())) h.msg(d);
    });
    ch.on('broadcast', { event: 'st' }, ({ payload: d }) => {
      if (role[0] !== 'p' || !d) return; const o = d.ids?.[me()]; taken = !!o && o !== my; tvAt = now(); h.state(d.s);
    });
    ch.subscribe(s => { up = s === 'SUBSCRIBED'; if (up) { if (role[0] === 'p') act('hi'); push(); } h.status(); });
  }
  const msg = d => send('m', role === 'tv' ? d : { ...d, p: me(), id: my });
  const phoneStatus = () => taken ? 'taken' : now() - tvAt < 6500 ? 'ok' : up ? 'lost' : 'wait';
  function set(r) {
    role = r; document.body.className = r === 'tv' ? 'tv' : r === 'home' ? 'home' : r === 'all' ? 'all play' : 'phone play';
    tvAt = 0; taken = false; if (r === 'home' || r === 'all') { join(''); mem('seat', null); }
    h.role(r); h.status(); scrollTo(0, 0);
  }
  const go = (c, p, n) => { code = c; name = clean(n); mem('name', name); set('p' + p); mem('seat', { c, p, t: now() }); join(c); };
  function start(hooks) {
    h = hooks;
    if (/\/tv\/?$/.test(location.pathname)) {
      code = mem('tv') || ''; if (!/^\d{6}$/.test(code)) { code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000); mem('tv', code); }
      set('tv'); join(code);
    } else {
      const q = new URLSearchParams(location.search).get('tv') || '', o = mem('seat'); set('home');
      if (/^\d{6}$/.test(q)) { h.code(q); history.replaceState(null, '', location.pathname); }
      else if (o && now() - o.t < 6 * 36e5 && /^\d{6}$/.test(o.c) && S4.includes(o.p)) go(o.c, o.p, mem('name'));
    }
    setInterval(() => { if (role === 'tv') push(); else if (role[0] === 'p') act('hi'); const k = S4.filter(linked).join(); if (k !== was) { was = k; h.links(); } h.status(); }, 1500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && role[0] === 'p') act('hi'); });
  }
  return { start, push, act, msg, me, go, set, linked, phoneStatus, seats: () => S4.filter(linked), get code() { return code; }, get role() { return role; }, auth: () => role === 'tv' || role === 'all' };
})();
