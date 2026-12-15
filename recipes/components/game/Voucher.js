'use client';
// שובר מתנה למספרה — שחור וזהב, עם הלוגו (אם הועלה) או מונוגרמה
export default function Voucher({ g, names, big }) {
  const mono = (g.salon || 'S').trim().charAt(0);
  return (
    <div className={'g-vch' + (big ? ' big' : '')}>
      <div className="frame" />
      <div className="side">
        {g.logo
          ? <div className="logo card"><img src={g.logo} alt={g.salon} /></div>
          : <><div className="logo"><span>{mono}</span></div><div className="salon">{g.salon}</div></>}
      </div>
      <div className="main">
        <div className="kicker">באהבה, ל{names?.[0] || 'אודיה'}</div>
        <div className="ttl">{g.title || 'שובר מתנה'}</div>
        {g.service && <div className="svc">{g.service}</div>}
        {g.note && <div className="note">״{g.note}״</div>}
        <div className="meta">
          {g.details && <span>{g.details}</span>}
          {g.valid && <span>בתוקף עד {g.valid}</span>}
          <span>מדניאל · 17.12.2026</span>
        </div>
      </div>
    </div>
  );
}
