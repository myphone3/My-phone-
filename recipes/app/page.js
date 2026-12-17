'use client';
import { useEffect, useState } from 'react';
import PhoneApp from '@/components/phone/PhoneApp';
import AccountGate from '@/components/AccountGate';
import { getKitchenId, setKitchenId } from '@/lib/local';

const mine = () => (getKitchenId() ? [{ id: getKitchenId(), name: '' }] : []);

// טלוויזיה שנכנסת לכתובת הראשית עוברת אוטומטית למסך הטלוויזיה
const TV_UA = /SmartTV|SMART-TV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|AFT[A-Z]|CrKey|GoogleTV|Android TV|AndroidTV|Roku|VIDAA|Opera TV|; TV[;)]/i;

export default function Page() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (TV_UA.test(navigator.userAgent)) location.replace('/tv' + location.search);
    else setOk(true);
  }, []);
  return ok ? (
    <AccountGate app="recipes" title="מתכונים בגדול" icon="/icon-192.png" text="נכנסים עם חשבון Google. לכל אחד ספר מתכונים משלו, והוא מחכה לכם בכל טלפון."
      getLocal={mine} addLocal={(l) => { if (!getKitchenId()) setKitchenId(l[0].id); }} dropLocal={() => setKitchenId(null)} single pick={setKitchenId}>
      <PhoneApp />
    </AccountGate>
  ) : null;
}
