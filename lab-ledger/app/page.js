'use client';
import { useEffect, useRef } from 'react';
import AccountGate from '@/components/AccountGate';

const mine = () => { try { const id = localStorage.getItem('ll_book'); return id ? [{ id, name: 'קופת המעבדה' }] : []; } catch { return []; } };

const open = (id) => { try { localStorage.setItem('ll_book', id); localStorage.removeItem('ll_cache'); } catch {} };
const drop = () => { try { localStorage.removeItem('ll_book'); localStorage.removeItem('ll_cache'); } catch {} };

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
      getLocal={mine} addLocal={(l) => { if (!mine().length) open(l[0].id); }} dropLocal={drop} single pick={open}>
      <Ledger />
    </AccountGate>
  );
}
