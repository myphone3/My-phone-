// אייקון בקו נקי לכל קטגוריה, לפי השם שלה (במקום אימוג'י)
import { Wrench, Tag, Wifi, FileText, Headphones, ShieldCheck, Truck, Smartphone, Phone, MapPin, Receipt, CreditCard, KeyRound, Music, Folder, Users, Lightbulb, Building2, Package, Laptop, Watch, Cable, BatteryCharging, Code, BookOpen } from 'lucide-react';

const RULES = [
  [/תיקונ|מעבדה|תקלה/, Wrench, 'amber'],
  [/מחיר|מחירון/, Tag, 'blue'],
  [/חבילה|חבילות|גלישה|סים|ספק סלולר/, Wifi, 'teal'],
  [/נוהל|נהלים|מדיניות/, FileText, 'slate'],
  [/אביזר|אוזני/, Headphones, 'violet'],
  [/אחריות|שירות/, ShieldCheck, 'green'],
  [/ספק|משלוח|הזמנ/, Truck, 'amber'],
  [/מקש|קוד|גרס/, KeyRound, 'green'],
  [/סמוויקס|נגן|מוזיק/, Music, 'violet'],
  [/טלפון|מכשיר|פלאפון|סמארט/, Smartphone, 'blue'],
  [/אנשי קשר|טלפונים|חיוג/, Phone, 'teal'],
  [/כתוב|סניף|מיקום|נקוד/, MapPin, 'rose'],
  [/חשבונ|קבל/, Receipt, 'slate'],
  [/תשלום|אשראי|הוראת קבע/, CreditCard, 'blue'],
  [/לקוח|עובד|צוות/, Users, 'teal'],
  [/טיפ|טריק|כללי/, Lightbulb, 'amber'],
  [/חבר/, Building2, 'blue'],
  [/מלאי|מוצר/, Package, 'teal'],
  [/מחשב|לפטופ/, Laptop, 'slate'],
  [/שעון/, Watch, 'violet'],
  [/כבל|מטען/, Cable, 'slate'],
  [/סוללה|טעינה/, BatteryCharging, 'green'],
  [/תוכנה|אפליקצי/, Code, 'blue'],
  [/מידע/, BookOpen, 'teal'],
];

export function catIcon(name) {
  const n = name || '';
  for (const [re, I, c] of RULES) if (re.test(n)) return [I, c];
  return [Folder, 'slate'];
}
