'use client';
// שובר מתנה בסגנון המספרה — נייר שנהב בצבעי הלוגו (זהב ורוז), הלוגו "נטמע" ברקע
// כרטיס מתנה לרוחב, בלי שמות. big = טלוויזיה
const Corner = ({ c }) => (
  <svg className={'cn ' + c} viewBox="0 0 60 60" aria-hidden="true">
    <path d="M4 56 V14 Q4 4 14 4 H56" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M10 56 V20 Q10 10 20 10 H56" fill="none" stroke="currentColor" strokeWidth=".7" opacity=".7" />
    <path d="M14 4 Q22 16 10 22 Q18 26 22 18" fill="none" stroke="currentColor" strokeWidth="1" />
    <circle cx="22" cy="22" r="2.2" fill="currentColor" />
  </svg>
);

export default function Voucher({ g, names, big }) {
  return (
    <div className={'g-vch' + (big ? ' big' : '')}>
      <div className="paper" />
      <div className="frame" />
      <Corner c="tr" /><Corner c="tl" /><Corner c="br" /><Corner c="bl" />
      <div className="shine" />

      <div className="brand">
        {g.logo
          ? <img className="logo" src={g.logo} alt={g.salon} />
          : <div className="mono">{(g.salon || g.title || 'מ').trim().charAt(0)}</div>}
        {!g.logo && <div className="salon">{g.salon}</div>}
      </div>

      <div className="sep"><i /><b>◆</b><i /></div>

      <div className="body">
        <div className="eyebrow">GIFT VOUCHER</div>
        <div className="ttl">{g.title || 'שובר מתנה'}</div>
        {g.service && <div className="svc">{g.service}</div>}
        {g.note && <div className="note">״{g.note}״</div>}
        <div className="foot">
          {g.addr && <span>{g.addr}</span>}
          {g.details && <span>{g.details}</span>}
          {g.valid && <span>{'בתוקף עד ' + g.valid}</span>}
          {g.no && <span className="no"><bdi dir="ltr">№ {g.no}</bdi></span>}
        </div>
      </div>
    </div>
  );
}
