// תמונות מהאתר של כשר פון. האתר לא נותן לאתרים אחרים להציג את התמונות שלו, ובעל האתר אישר שהאפליקציה תביא אותן דרך השרת.
// רק תמונות מהתיקיות האלה באתר הזה, בלי הפניות לכתובות אחרות.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OK = /^\/(uploads|products|sims)\/[^\s"'<>()\\?#]+$/;
const TYPES = /^image\/(webp|png|jpe?g|gif|avif)\b/i;
const MAX = 4 * 1024 * 1024;

export async function GET(req) {
  const p = new URL(req.url).searchParams.get('p') || '';
  const fail = (s) => new Response(null, { status: s, headers: { 'Cache-Control': 'no-store' } });
  let u;
  try { u = new URL(p, 'https://kosher-phone.com'); } catch { return fail(400); }
  if (u.origin !== 'https://kosher-phone.com' || !OK.test(u.pathname) || /%2e|%2f|%5c/i.test(u.pathname)) return fail(400);
  try {
    const r = await fetch(u.origin + u.pathname, { signal: AbortSignal.timeout(9000), redirect: 'error', cache: 'no-store' });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !TYPES.test(type) || Number(r.headers.get('content-length') || 0) > MAX) return fail(404);
    const buf = await r.arrayBuffer();
    if (buf.byteLength > MAX) return fail(404);
    return new Response(buf, { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=2592000, s-maxage=31536000, immutable' } });
  } catch { return fail(502); }
}
