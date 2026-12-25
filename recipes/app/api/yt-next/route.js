// השירים הבאים אחרי שיר — לפי הרדיו של יוטיוב
import { radioTracks } from '@/lib/ytradio';

export const runtime = 'nodejs';

const cache = new Map();

export async function GET(req) {
  const v = new URL(req.url).searchParams.get('v') || '';
  if (!/^[\w-]{11}$/.test(v)) return Response.json({ results: [] });
  const hit = cache.get(v);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return Response.json({ results: hit.results });
  try {
    const results = await radioTracks(v);
    if (cache.size > 300) cache.clear();
    if (results.length) cache.set(v, { at: Date.now(), results });
    return Response.json({ results });
  } catch (e) {
    console.error('yt-next', e?.message);
    return Response.json({ results: [], error: 'ההמלצות לא זמינות כרגע' }, { status: 502 });
  }
}
