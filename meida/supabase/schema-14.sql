-- שדרוג 14: תמונה למוצר במלאי (kb_stock.photo) — כתובת מלאה ב-kb-photos או /stock/<שם>.jpg מתוך האפליקציה
alter table public.kb_stock add column if not exists photo text;
