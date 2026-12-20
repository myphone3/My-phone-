import './globals.css';
import { FRESH_GUARD } from '@/lib/boot';
import SwipeClose from '@/components/SwipeClose';

export const metadata = {
  title: 'מידע לחנות',
  description: 'כל המידע של החנות במקום אחד — קודים, IMEI, נקודות שירות, טלפונים והוראות',
  manifest: '/manifest.json',
  icons: { icon: [{ url: '/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'מידע', statusBarStyle: 'default' },
};

export const viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, themeColor: '#0e7490' };

export default function RootLayout({ children }) {
  return (
    <html lang="he" dir="rtl">
      <head>
        <script dangerouslySetInnerHTML={{ __html: FRESH_GUARD }} />
        <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: "try{if(location.pathname==='/'&&!/[?&]all/.test(location.search)){var s=localStorage.getItem('kb_last_shop');if(s&&/^[0-9a-f-]{36}$/.test(s))location.replace('/s/'+s+location.search)}}catch(e){}" }} />
      </head>
      <body>
        {children}
        <SwipeClose />
        <script dangerouslySetInnerHTML={{ __html: "if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js').catch(()=>{})}" }} />
        {/* אפליקציה שנשארת פתוחה ברקע לא רואה עדכונים. כשחוזרים אליה ויש גרסה חדשה — טוענים אותה (רק אם לא באמצע כתיבה) */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){var B=${JSON.stringify(process.env.NEXT_PUBLIC_BUILD || '')};try{var u=new URL(location.href);if(u.searchParams.has('__fresh')){u.searchParams.delete('__fresh');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}}catch(e){}
function chk(){if(document.hidden||!B)return;fetch('/api/version',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){if(!j.v||j.v===B)return;try{if(sessionStorage.getItem('kb-fresh')===j.v)return;sessionStorage.setItem('kb-fresh',j.v)}catch(e){}var a=document.activeElement;if(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))return;var u=new URL(location.href);u.searchParams.set('__fresh','1');location.replace(u.toString())}).catch(function(){})}
document.addEventListener('visibilitychange',chk);setTimeout(chk,3000);setInterval(chk,30*60000)})()` }} />
      </body>
    </html>
  );
}
