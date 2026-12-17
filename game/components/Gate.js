'use client';
import AccountGate, { AccountRow } from './AccountGate';
import { getGames, addGames, dropGames } from '@/lib/local';

export const GameGate = ({ children }) => (
  <AccountGate app="game" title="סולמות וחבלים" icon="/icon-512.png" getLocal={getGames} addLocal={addGames} dropLocal={dropGames}
    text="משחק לוח על הטלוויזיה, עם התמונות והזיכרונות שלכם. נכנסים עם Google ויוצרים משחק משלכם. רק אתם רואים אותו.">{children}</AccountGate>
);
export const GameAccount = () => <AccountRow app="game" getLocal={getGames} dropLocal={dropGames} />;
