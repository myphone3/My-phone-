'use client';
import { useEffect, useRef } from 'react';
import AccountGate from '@/components/AccountGate';

const mine = () => { try { const id = localStorage.getItem('ll_book'); return id ? [{ id, name: 'קופת המעבדה' }] : []; } catch { return []; } };

function Ledger() {
  const root = useRef(null);
  useEffect(() => {
    let done = false;
    import('@/lib/ledger').then((m) => { if (!done && root.current) m.start(root.current); });
    return () => { done = true; };
  }, []);
  return <div ref={root} />;
}

export default function Page() {
  return (
    <AccountGate app="lab" title="קופת המעבדה" icon="/icon-192.png?v=2" text="נכנסים עם חשבון Google. כל אחד רואה רק את הקופה שלו."
      getLocal={mine} addLocal={(l) => { if (!mine().length) { try { localStorage.setItem('ll_book', l[0].id); } catch {} } }} bypass={() => /[?&]b=/.test(location.search)}>
      <Ledger />
    </AccountGate>
  );
}
