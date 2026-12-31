// כל המוצרים מהאתר של כשר פון, כדי שדיווח חוסר ייקח משם שם, חברה ותמונה. קריאה בלבד: שום דבר לא נשלח לאתר.
// מחזיר [{ id, name, brand, logo, img, dev }] (dev = מכשיר, לא אביזר). נשמר במטמון לשעה.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SITE = 'https://kosher-phone.com';
const abs = (u) => { try { return u ? new URL(u, SITE).href : ''; } catch { return ''; } };

async function page(n) {
  const r = await fetch(`${SITE}/api/products?limit=100&page=${n}`, { signal: AbortSignal.timeout(9000), next: { revalidate: 3600 } });
  if (!r.ok) throw new Error('site ' + r.status);
  return r.json();
}

export async function GET() {
  try {
    const first = await page(1);
    const n = Math.min(30, Number(first.pages) || 1);
    const rest = await Promise.all(Array.from({ length: n - 1 }, (_, i) => page(i + 2)));
    const seen = new Set();
    const out = [];
    for (const p of [first, ...rest].flatMap((j) => j.products || [])) {
      if (!p?.id || !p.name || seen.has(p.id)) continue;
      seen.add(p.id);
      const brand = String(p.brandRef?.name || (typeof p.brand === 'string' ? p.brand : '') || '').trim();
      out.push({
        id: p.id, name: String(p.name).replace(/\s+/g, ' ').trim().slice(0, 200), brand: brand === 'ללא מותג' ? '' : brand,
        logo: abs(p.brandRef?.logoUrl), img: abs(p.images?.[0]?.url),
        dev: (p.categories || []).some((c) => /^(מכשירי|סמארטפונים)/.test(c.category?.name || '')) ? 1 : 0,
      });
    }
    return Response.json(out, { headers: { 'Cache-Control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400' } });
  } catch {
    return Response.json([], { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
