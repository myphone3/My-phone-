import './globals.css';
import './game.css';

export const metadata = {
  title: 'סולמות וחבלים',
  description: 'משחק לוח על הטלוויזיה, עם התמונות והזיכרונות שלכם',
  manifest: '/manifest.json',
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'סולמות וחבלים', statusBarStyle: 'default' },
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0d6a88' };

export default function RootLayout({ children }) {
  return <html lang="he" dir="rtl"><body>{children}</body></html>;
}
