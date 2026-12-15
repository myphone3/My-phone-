'use client';
// "סרטון" הפתיחה: סרטון שהועלה (אם יש) ואחריו רצף מונפש עם התמונות של התחנות
import { useEffect, useState } from 'react';
import { Pic } from './Call';
import * as sfx from '@/lib/game/sfx';

const LINES = [
  { t: 0, big: '17.12.2023' },
  { t: 2600, txt: 'טלפון אחד צלצל…' },
  { t: 5200, txt: 'ומאז —', photos: true },
  { t: 12800, big: '3 שנים.', grad: true },
  { t: 15600, txt: 'בואי נשחק 🎲' },
];
const END = 18500;

export default function Intro({ c, onDone }) {
  const [video, setVideo] = useState(!!c.introVideo);
  const [ms, setMs] = useState(0);

  useEffect(() => {
    if (video) return;
    const t0 = Date.now();
    const iv = setInterval(() => setMs(Date.now() - t0), 100);
    const done = setTimeout(onDone, END);
    return () => { clearInterval(iv); clearTimeout(done); };
  }, [video]); // eslint-disable-line react-hooks/exhaustive-deps

  const pics = c.stops.map((s, i) => ({ src: s.photo, i })).concat(c.photos.map((p, i) => ({ src: p, i: 6 + i }))).filter((p) => p.src);
  const shown = pics.length ? pics : [0, 1, 2, 3, 4, 5].map((i) => ({ src: '', i }));
  const line = [...LINES].reverse().find((l) => ms >= l.t) || LINES[0];
  const nPics = line.photos ? Math.min(shown.length, Math.floor((ms - 5200) / 900) + 1) : 0;
  useEffect(() => { if (line.photos && nPics > 0) sfx.card(); }, [nPics]); // eslint-disable-line react-hooks/exhaustive-deps

  if (video) return (
    <div className="g-film">
      <video src={c.introVideo} autoPlay playsInline onEnded={() => setVideo(false)} onError={() => setVideo(false)} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />
    </div>
  );

  return (
    <div className="g-film">
      {line.photos && shown.slice(0, nPics).map((p, k) => (
        <div key={k} className="g-pol fly" style={{ '--r': `${(k % 2 ? 1 : -1) * (3 + (k * 7) % 9)}deg`, left: `${8 + (k * 37) % 70}%`, top: `${10 + (k * 23) % 50}%` }}>
          <div className="im"><Pic src={p.src} k={p.i} /></div>
        </div>
      ))}
      <div key={line.t} className={'cap' + (line.big ? ' big' : '') + (line.grad ? ' grad' : '') + (line.photos ? ' low' : '')}>{line.big || line.txt}</div>
    </div>
  );
}
