# CLAUDE.md — LashonPlay

הנחיות קבועות לעבודה על הפרויקט. יש לקרוא לפני כל משימה.

## מה זה

**LashonPlay** — משחק WEB אינטראקטיבי וחברתי להכנה ל**מבחן הפטור בהבעה לדוברי עברית כשפה ראשונה** באוניברסיטת בר־אילן.
מועד המבחן: **13.12.2026** (נמסר על ידי המשתמש; לא מופיע בחומרים).
משתמשים: **המשתמש וקבוצת חברים מהלימודים** — מתחילים להשתמש כבר עכשיו, לא רק בסמוך למבחן.
השראה: Duolingo (מסלול + רצפים), Kahoot (חדרים בזמן אמת), Quizlet (כרטיסיות).

מסמכי הפרויקט (מקור האמת — לעדכן כשמשהו משתנה):
`PRD.md` · `ROADMAP.md` · `CONTENT_MAP.md` · `ARCHITECTURE.md` · `DESIGN_SYSTEM.md`

## מיקום

- **קוד:** `C:\dev\lashonplay` (מחוץ ל-Google Drive — בגלל `node_modules` ונתיב עברי).
- **חומרי מקור (PDF):** תיקיית הלימודים ב-Google Drive. לא מועברים ולא נמחקים ללא אישור.

## שלב נוכחי

**P0 + P1 באוויר (מ-30.11.2026):** https://lashonplay.vercel.app · הקוד ב-GitHub · Supabase פעיל (חשבונות, סנכרון, קבוצות, חדרים). בעבודה: למידה אפקטיבית ושלב 3ב, וסקירת תוכן. ראו `ROADMAP.md` ו"פריסה ושירותים" למטה.
**כל פריסה, push, שינוי סכמה ב-Supabase או פעולה בלתי הפיכה — רק באישור מפורש, לכל פעולה בנפרד.**

## תקשורת

- לענות **בעברית**, ולפנות למשתמש **בלשון זכר**.
- בממשק: פנייה לפי הגדרת המשתמש (זכר / נקבה — פנייה ברבים הוסרה) — דרך `useG()`; לא לכתוב פנייה מגדרית קשיחה.
- לפני פעולות בלתי הפיכות (מחיקה, פרסום, push, שינוי סכמה בפרודקשן, העברת קבצים) — להציג את הפעולה ולשאול.
- החלטות ארכיטקטורה נרשמות כ-ADR ב-`ARCHITECTURE.md` §13.

## כללי זהב — תוכן לימודי (לא ניתנים לעקיפה)

1. **לא ממציאים חומר לימודי, תשובות, פירושים או כללים.** כל עובדה — ממקור מתועד (URL / עמוד).
2. **מקורות מאושרים:** (א) דפי ההדרכה נובמבר 2026 — **המקור הקובע**; (ב) האקדמיה ללשון העברית; (ג) ניבונכון; (ד) מקורות מקצועיים אמינים נוספים (מילוג/אבן־שושן, ויקימילון, ספריא, מרכזי כתיבה אקדמיים). הקובץ הישן (170 ניבים) — ארכיון בלבד.
3. **ניסוח:** פירושים והסברים **בעברית פשוטה ובמילים שלנו** (לא העתקה ממילון). דוגמאות ואסוציאציות — **מקוריות**, ומסומנות ככאלה.
4. **כל פריט נושא `source` + `verification`** (סכמה: `src/content/schema.ts`):
   `verified` (אושר ע"י אדם) · `source_verified` (נבדק מול מקור) · `needs_review` · `draft` · `rejected`.
   תוכן שאינו מאומת **מוצג עם תג "טרם אומת"** — לעולם לא כאילו הוא ודאי. `draft` לא משמש כהסבר.
5. **שאלות רשמיות:** התשובה רק מהתשובון (הדגשה בצהוב, עמ' 14–19). שמירה לפי מזהה אפשרות, לא לפי אות.
6. **מסיחים** — לוודא שאינם תקינים גם הם (ראיה/ראייה, שֵׁנה/שָׁנה...).
7. בספק — `needs_review` ולשאול. לעולם לא "להשלים" מהזיכרון.

## כללי זהב — פרטיות וזכויות

- `materials/`, PDF/Word, `content/private/`, `content/research/_*.txt`, סודות — **ב-.gitignore, לא נכנסים ל-Git**.
- **טקסט מילולי מהחוברת (32 השאלות, 4 נושאי החיבור) נמצא רק ב-`content/private/`** ונטען רק בהרצה מקומית. לא נכנס לגרסה המשותפת בלי אישור.
- מפתחות רק ב-`.env.local` / משתני סביבה. `service_role` לעולם לא בלקוח.

## טכנולוגיות (בפועל)

React 19 · TypeScript 7 (strict) · Vite 8 · Tailwind CSS 4 · React Router 8 · Motion 14 · Zustand 5 · Zod 4 · Vitest 5.
שירותים (פעילים): Supabase (Auth כולל Anonymous, Postgres+RLS, Realtime) · GitHub · Vercel.

## פקודות (מתוך `C:\dev\lashonplay`)

| פקודה | מה עושה |
|---|---|
| `npm run dev` | שרת פיתוח — http://localhost:5173 |
| `npm run content:build` | מאחד בסיס רשמי + תוצרי מחקר → `content/exams/biu-hebrew-l1/generated/bundle.json` |
| `npm run content:validate` | בדיקות שלמות תוכן (149 ניבים, מזהים, תשובות, מילות משימה) |
| `npm test` | בדיקות יחידה (Vitest) |
| `npm run typecheck` | בדיקת טיפוסים |
| `npm run build` | בנייה לפרודקשן |

## קונבנציות קוד

- TypeScript strict, בלי `any` בקוד אפליקציה. סכמות ב-Zod ומהן הטיפוסים.
- רכיב לקובץ, שמות באנגלית. מחרוזות UI משותפות ב-`src/copy/he.ts`.
- **RTL:** `<html lang="he" dir="rtl">`; רק מאפיינים לוגיים (`ms/me/ps/pe/start/end`). מספרים/אנגלית — `<bdi>` או `dir="ltr"`.
- נגישות WCAG 2.2 AA: מקלדת (1–4 לבחירה, Enter להמשך), יעד מגע ≥ 44px, משוב לא רק בצבע, `prefers-reduced-motion`.
- אנימציות ב-Motion לפי `DESIGN_SYSTEM.md` §7.
- P1: כל שינוי סכמה — מיגרציה ב-`supabase/migrations/`; RLS בכל טבלה; ניקוד תחרותי בשרת.

## הגדרת "סיום"

typecheck עובר · `npm test` עובר · `content:validate` עובר · נבדק ב-375px וב-1280px, בהיר וכהה · אין טקסט UI באנגלית · פנייה מגדרית דרך `useG()`.

## פריסה ושירותים (עודכן 30.11.2026)

| שירות | חשבון / מזהה | הערה |
|---|---|---|
| אתר חי | **https://lashonplay.vercel.app** | ציבורי למי שיש לו את הקישור |
| Vercel | `finch20m-3043` (פרטי) | ה-CLI במחשב מחובר ל**חשבון העבודה** — לפרויקט הזה תמיד `--global-config C:\dev\lashonplay\.vercel-cli` |
| Supabase | פרויקט `lashonplay` (`vygjpdprljneggapzhjl`, פרנקפורט) | ארגון finch20m (מנוהל דרך Vercel Marketplace); הפרויקט "World Cup" מושהה כדי לפנות מקום |
| GitHub | `SR-K33/lashonplay` (`origin`, ענף `main`) | push רק באישור, מחשבון SR-K33 (האישי). הריפו **ציבורי**: כל מה שנכנס ל-Git גלוי לכולם |

פריסה: `vercel deploy --prod --yes --global-config C:\dev\lashonplay\.vercel-cli`
בדיקת צד-שרת: `npx tsx scripts/social-smoke.ts` · שחקן וירטואלי לחדר: `npx tsx scripts/room-bot.ts <קוד>`
`.vercelignore` מרחיק `materials/`, `content/private/`, PDF ו-`.env.local` — **לא לשנות בלי אישור.**

## כמה משתמשים

אין אנליטיקה של צד ג' (PRD §10). הנתונים כבר נמצאים ב-Supabase:
- **לוח הבקרה:** Authentication ← Users (אורחים מסומנים anonymous).
- **SQL Editor:**
  ```sql
  -- סה"כ / עם חשבון / אורחים / נכנסו ב-7 ימים
  select count(*), count(*) filter (where not is_anonymous), count(*) filter (where is_anonymous),
         count(*) filter (where last_sign_in_at > now() - interval '7 days')
  from auth.users;
  -- כמה תרגלו בפועל בכל יום
  select date(created_at) as day, count(distinct user_id) from public.xp_events group by 1 order by 1 desc limit 14;
  ```
