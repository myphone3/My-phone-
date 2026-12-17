'use client';
import AccountGate, { AccountRow } from './AccountGate';
import { addLists, dropLists, getMyLists } from '@/lib/local';

export const ShopGate = ({ children }) => (
  <AccountGate app="shop" title="רשימת קניות" icon="/icon-192.png?v=4" text="נכנסים עם חשבון Google. כל אחד רואה רק את הרשימות שלו, ואת אלה ששיתפו איתו."
    getLocal={getMyLists} addLocal={addLists} dropLocal={dropLists}>{children}</AccountGate>
);
export const ShopAccount = () => <AccountRow app="shop" getLocal={getMyLists} dropLocal={dropLists} />;
