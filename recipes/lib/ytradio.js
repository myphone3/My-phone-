// ה"רדיו" של יוטיוב: השירים שהאלגוריתם של יוטיוב מיוזיק בוחר אחרי שיר מסוים (זמרים שונים, אותו קו)
const clientVersion = () => `1.${new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10).replace(/-/g, '')}.01.00`;

function collect(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const n of node) collect(n, out); return; }
  const v = node.playlistPanelVideoRenderer;
  if (v?.videoId) {
    out.push({
      type: 'video',
      videoId: v.videoId,
      title: (v.title?.runs || []).map((r) => r.text).join(''),
      author: v.longBylineText?.runs?.[0]?.text || '',
      duration: v.lengthText?.runs?.[0]?.text || '',
    });
    return;
  }
  for (const k in node) if (k !== 'counterpart') collect(node[k], out);
}

export async function radioTracks(videoId) {
  const r = await fetch('https://music.youtube.com/youtubei/v1/next?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://music.youtube.com' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB_REMIX', clientVersion: clientVersion(), hl: 'iw', gl: 'IL' } },
      videoId, playlistId: 'RDAMVM' + videoId, isAudioOnly: true, enablePersistentPlaylistPanel: true,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('radio ' + r.status);
  const out = [];
  collect((await r.json()).contents, out);
  const seen = new Set([videoId]);
  return out.filter((x) => x.title && !seen.has(x.videoId) && seen.add(x.videoId));
}
