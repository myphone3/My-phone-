'use client';
import { placeholder } from '@/lib/game/data';

const PH = 'M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 013 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z';

export function Pic({ src, k = 0, alt = '' }) {
  if (src) return <img src={src} alt={alt} />;
  return <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: placeholder(k) }} />;
}

// מסך "שיחה נכנסת" כמו באייפון. onAccept — רק בטלפון שעונה.
export default function Call({ name, date, photo, onAccept, phone }) {
  return (
    <div className={'g-call' + (phone ? ' ph' : '')}>
      {photo && <div className="bg"><img src={photo} alt="" /></div>}
      <div className="sub">{date}</div>
      <div className="ava"><Pic src={photo} k={4} /></div>
      <div className="nm">{name}</div>
      <div className="sub">נייד</div>
      <div className="sp" />
      <div className="opt"><span>תזכורת</span><span>הודעה</span></div>
      <div className="btns">
        <div className="g-cb">
          {onAccept
            ? <button className="c acc" onClick={onAccept} aria-label="קבלה"><svg viewBox="0 0 24 24" fill="#fff"><path d={PH} /></svg></button>
            : <span className="c acc"><svg viewBox="0 0 24 24" fill="#fff"><path d={PH} /></svg></span>}
          קבלה
        </div>
        <div className="g-cb"><span className="c dec"><svg viewBox="0 0 24 24" fill="#fff" style={{ transform: 'rotate(135deg)' }}><path d={PH} /></svg></span>דחייה</div>
      </div>
    </div>
  );
}
