# כללים לעבודה בפרויקט

## שפה (חובה)
כל תשובה לבעל החנות — **רק בעברית**: הסברים, סיכומים, שאלות ותצוגות מקדימות. גם כשהוא כותב באנגלית או בתמלול קולי משובש.
(הקוד עצמו והודעות ה-commit יכולים להישאר באנגלית.)
תשובות **קצרות ותמציתיות**: כמה שורות — מה נעשה, מה צריך ממנו (אם בכלל). בלי מגילות.

## חיסכון בעדכונים של Vercel (חובה)
המנוי של Vercel מוגבל במספר העדכונים ביום. כשהמגבלה נגמרת — שום דבר לא עולה לאוויר עד למחרת.
לכן:
1. **קודם תצוגה מקדימה, אחר כך בנייה.** שינוי בעיצוב או רעיון חדש — מראים קודם תצוגה מקדימה (Artifact) ומשפרים אותה עד שבעל החנות מאשר. לא בונים ולא דוחפים קוד בשביל "לראות איך זה יוצא".
2. **עדכון אחד בסוף.** אוספים את כל השינויים, בודקים מקומית (`next build` + בדיקה בדפדפן עם נתוני דוגמה), ורק אז ממזגים ל-`main` — פעם אחת.
3. **לא דוחפים כל שינוי קטן.** עדיף commit אחד מסודר מכמה קטנים. כל מיזוג ל-`main` = עדכון.
4. **בלי עדכוני ניסיון (Preview).** הם כבויים בכל הפרויקטים ב-Vercel — אל תדליק אותם.
5. **כל פרויקט נבנה רק כשהתיקייה שלו השתנתה** ("Ignored Build Step" בהגדרות של כל פרויקט ב-Vercel). פרויקט חדש — להגדיר לו את זה מההתחלה.
6. **שינוי במשתני סביבה (סודות, מפתחות) נכנס לתוקף רק בעדכון הבא** של אותו פרויקט. לכן מוסיפים משתנים *לפני* העדכון שעומד לעלות, ולא אחריו.
7. לפני עדכון ידני (Redeploy) — לבדוק שאין דרך לחכות לעדכון שכבר מתוכנן.

## מפת הפרויקט (לעבודה עתידית)
כל האפליקציות ב-repo `myphone3/My-phone-` (ציבורי). Vercel team `team_lCaXrHkFHBL2FXEndgcmO2Ft`.

| אפליקציה | תיקייה / ענף | כתובת | בסיס נתונים |
|---|---|---|---|
| חנות האפליקציות (אתר + APK) | `store/`, `android-apps/` (main) | apps-store-silk.vercel.app | — |
| מידע לחנות | `meida/` (main) | meida-myphone3.vercel.app | myphone `iiaxizrezhczgutqijbe` |
| רשימת קניות | `shopping-list/` | shopping-list-myphone3.vercel.app | myphone |
| מתכונים (+ טלוויזיה) | `recipes/`, `android-tv/` | matkonim-myphone3.vercel.app | myphone |
| סולמות וחבלים | `game/` | sulamot-beta.vercel.app | myphone |
| שניים על הספה (3 משחקים לזוג) | `couch/`, `android-apps/couchtv` | hasapa.vercel.app (טלוויזיה: `/tv`) | Realtime של myphone, בלי טבלאות |
| האי שלנו (משחק אסטרטגיה, 2–4 שחקנים) | `island/`, `android-apps/islandtv` | haishelanu.vercel.app (טלוויזיה: `/tv`) | Realtime של myphone, בלי טבלאות |
| לילה באיילון, על הקו (משחקי פעולה קצרים לשניים) | `arcade/{ayalon,kav}` (`core/duo.js` משותף: כניסה, שלט, צליל, סנכרון), `android-apps/{ayalon,kav}tv` | leil-mischak.vercel.app/{ayalon,kav}/ (טלוויזיה: `/tv` אחרי הנתיב) | Realtime של myphone, בלי טבלאות |
| חמסין (עולם פתוח תלת-ממד לשניים, עלילה ודו-קרב) | `arcade/khamsin` (`game.js` הוא הקוד; `a/` משטחים; `ppl.*`+`p_*` אנשים ותנועות מוקלטות (Microsoft Rocketbox, רישיון MIT); `b_*`+`bld.*` בניינים, `v_*`+`veh.*`/`veh2.*` רכבים, `prop.*`+`pr_*` נשק, אופנוע, סירות וחוף, `cock.*` תא הנהג, `apt.*` הדירה, `prop2.*` סירות וחנות, `ani.*`+`an_*` חתול, כלב ושחף (CC BY 4.0, הקרדיט במסך "איך משחקים" חובה); `sk*` שמיים מצולמים; `a/s/` צלילים ומוזיקה (`hits3`/`loops3`: הקלטות מ-Freesound, קרדיט חובה); `a/v/` דיבור בעברית, `v1.json` לפי מספר השורה ב-`LN`. `a/t/` אותן תמונות בהקטנה לטלוויזיה ולטלפון (כל תמונה חדשה חייבת גם שם); מצב קל `LITE` 1–3 עולה לבד אחרי קריסה; `a/` נשמר במטמון 7 ימים, קובץ שהשתנה צריך שם חדש), `android-apps/khamsintv` | leil-mischak.vercel.app/khamsin/ (טלוויזיה: `/khamsin/tv`) | Realtime של myphone, ערוץ `khamsin-<קוד>`; ההתקדמות נשמרת בטלוויזיה |
| משחקים ישנים שירדו מהחנות: אין מה להצהיר, קו העננים, דממה במעמקים | `arcade/{mehes,ananim,omek}` (`core/core.js`) | הכתובות עוד עובדות, בלי אפליקציה | Realtime של myphone |
| קופת המעבדה | `lab-ledger/` | lab-ledger-myphone3.vercel.app | myphone |
| קבלות ואחריות | `warranty/` | kabalot-kappa.vercel.app | myphone |
| אתר החנות | שורש (main) | my-phone-iota.vercel.app | — |
| יומן בונוסים | ענף `bonus-app` | newphone-bonus.vercel.app | bonus-tracker `lgdtbdhzbfjtmkllktty` |
| שעון נוכחות | `attendance/` | shaon-nochechut.vercel.app | פרויקט Supabase נפרד `mkqjysfflavzfkckiuil` (ארגון אחר, בלי גישה) |
| שלט לטלוויזיה | ענף `tv-remote` | APK + myphone3.github.io/My-phone-/ | Realtime של myphone |
| בייביסיטר | ענף `baby-monitor` | APK | — |

- **כניסה:** כל האפליקציות עם Google דרך `public/meida-auth.html` (פרויקט myphone). רשימת הפריטים של כל משתמש: טבלת `user_apps` + `ua_*`. לכל אפליקציה יש כמה כתובות (`*.vercel.app`), והאייקון במסך הבית שייך לכתובת אחת. לכן הכניסה שולחת `o` = הכתובת שממנה התחילו, והגשר חוזר אליה. כתובת חדשה — להוסיף ל-`APPS` ב-`public/meida-auth.html` (קבלות: `kabalot-auth.html`). לא למחוק כתובות ישנות: יש אייקונים מותקנים מהן (למשל `shopping-list-henna-six`). הבונוסים: פונקציית Edge `google-login` שמחברת את Google לחשבון הבונוסים לפי מייל.
- **בונוסים לא עולה לבד ל-Vercel** אחרי push לענף `bonus-app` — צריך deployment ידני (create_deployment עם gitSource של הענף).
- **שלט וטלוויזיה:** push לענף `tv-remote` → GitHub Actions בונה APK ומעלה ל-Pages (`version.json`). הטלוויזיה מתעדכנת לבד (כל שעה / כשמכבים אותה) דרך ADB. אפשר גם לכפות מהשלט בטלפון: הגדרות ← עדכון.
- **cron בפרויקט myphone:** `kb-meida-reminders` (כל 5 דק'), `keep-other-apps-awake` (כל בוקר — "מעיר" את בונוסים ושעון נוכחות כדי שלא יירדמו במנוי החינמי).
- **פתוח:** לאחר שבעל החנות מאשר שהכניסה עם Google לבונוסים עובדת — להוריד את הכניסה עם סיסמה. לאחר שמתקין את החנות בטלוויזיה — להעביר את עדכוני השלט לחנות. קובץ בונוסים ישן נשאר בהיסטוריית ה-git (בלי שמות/טלפונים; הוחלט להשאיר).
