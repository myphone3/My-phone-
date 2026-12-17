// מתי עודכן כל קובץ התקנה. החנות משווה לזמן ההתקנה בטלפון, וכך יודעת אם יש עדכון.
const REPO = 'myphone3/My-phone-';

export default async function handler(req, res) {
  const out = { files: {}, matkonim: 0 };
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=50`, { headers: { 'User-Agent': 'apps-store', Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('github ' + r.status);
    for (const rel of await r.json()) for (const a of rel.assets || []) out.files[rel.tag_name + '/' + a.name] = { t: Date.parse(a.updated_at), size: a.size };
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'updates' });
  }
  try {
    const v = await fetch('https://matkonim-myphone3.vercel.app/tv-version.json', { cache: 'no-store' });
    if (v.ok) out.matkonim = (await v.json()).versionCode || 0;
  } catch {}
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.status(200).json(out);
}
