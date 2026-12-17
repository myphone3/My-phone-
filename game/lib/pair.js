// חיבור טלוויזיה: על המסך מופיע קוד, הטלפון שולח אליו את המשחק
import { supabase } from './supabase';
const chan = (code) => supabase.channel('sg-pair-' + code, { config: { broadcast: { self: false } } });
export const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
export function listen(code, onGame) {
  const c = chan(code);
  c.on('broadcast', { event: 'game' }, ({ payload }) => {
    if (!/^[0-9a-f-]{36}$/i.test(payload?.id || '')) return;
    c.send({ type: 'broadcast', event: 'ok', payload: {} });
    setTimeout(() => onGame(payload.id), 500);
  });
  c.subscribe();
  return () => supabase.removeChannel(c);
}
export function sendToTv(code, id) {
  return new Promise((resolve) => {
    const c = chan(code); let iv, done = false;
    const end = (ok) => { if (done) return; done = true; clearInterval(iv); clearTimeout(to); supabase.removeChannel(c); resolve(ok); };
    const to = setTimeout(() => end(false), 10000);
    c.on('broadcast', { event: 'ok' }, () => end(true));
    c.subscribe((s) => { if (s === 'SUBSCRIBED') { const go = () => c.send({ type: 'broadcast', event: 'game', payload: { id } }); go(); iv = setInterval(go, 1500); } });
  });
}
