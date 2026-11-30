<div dir="rtl">

# LashonPlay 🖊️

**משחק לימוד חברתי בעברית להכנה למבחן הפטור בהבעה (אוניברסיטת בר־אילן).**
תרגול יומי קצר בסגנון Duolingo, משחקים חיים בסגנון Kahoot, וקבוצת לימוד קבועה עם חברים.

🔗 **באוויר:** https://lashonplay.vercel.app

## מה יש בפנים

- **תרגול אישי מותאם** — חזרה מרווחת (SRS) שמשקללת גם את רמת הביטחון בתשובה ונדחסת עד יום המבחן; מחברת טעויות; מבחן מיפוי.
- **כל חלקי המבחן** — 149 ניבים, שיבושי לשון, כתיב חסר ניקוד, פיסוק, וכלי חיבור (פענוח מילות משימה, שלד, מילות קישור, כתיבה עם טיימר).
- **קבוצת לימוד** — התקדמות כל חבר לפי נושא, דירוג, יעד שבועי משותף ורצף קבוצתי, פיד פעילות עם תגובות.
- **אתגר יומי** — אותן 5 שאלות לכל הקבוצה, ניסיון אחד ביום.
- **דו־קרב** — אותן שאלות לשני חברים, כל אחד משחק מתי שנוח לו.
- **משחק חי** — חדר עם קוד, טיימר, ניקוד לפי מהירות, בונוס רצף, מצב הישרדות וגרף תשובות.
- **חשבון בלי מייל** — שם משתמש וסיסמה, וההתקדמות מסונכרנת בין מכשירים.

## עקרונות

- **אמינות תוכן:** לכל פריט יש מקור מתועד וסטטוס אימות (`verified` / `source_verified` / `needs_review`). תוכן שלא אומת מסומן כך בממשק, ולעולם לא מוצג כוודאי.
- **זכויות:** הטקסט המילולי של החוברת הרשמית **אינו** בריפו — הוא נטען רק בהרצה מקומית מתיקייה פרטית. ההסברים, הדוגמאות והשאלות נכתבו במיוחד לאפליקציה.
- **עברית אמיתית:** RTL מלא, פנייה לפי בחירת המשתמש (זכר/נקבה), נגישות WCAG 2.2 AA (מקלדת, ניגודיות, `prefers-reduced-motion`), מצב בהיר/כהה, מובייל קודם.

## טכנולוגיות

| שכבה | כלים |
|---|---|
| לקוח | React 19 · TypeScript (strict) · Vite · Tailwind CSS 4 · React Router · Motion · Zustand · Zod |
| שרת | Supabase — Postgres עם RLS בכל טבלה, פונקציות `SECURITY DEFINER` לניקוד ולבדיקת תשובות, Realtime, Auth |
| תוכן | "תוכן כקוד": קובצי מחקר JSON ← סקריפט בנייה ← bundle מאומת בסכמות Zod |
| בדיקות | Vitest (יחידה) · בדיקות עשן מול השרת (חברתי, חשבונות, מעורבות) |
| פריסה | Vercel |

### כמה החלטות מעניינות

- **מפתחות תשובה לא נחשפים לפני משחק** — נשמרים בטבלאות בלי הרשאת קריאה, והבדיקה והניקוד נעשים בשרת לפי זמן השרת.
- **סנכרון התקדמות** — local-first; בהתחברות השרת גובר, ובמכשיר משותף לא עוברת התקדמות בין חשבונות.
- **הקשחה אחרי סקירות אבטחה** — קשירת שם משתמש לזהות, הסתרת עמודות, חסימת פונקציות פנימיות מהלקוח.

כל ההחלטות מתועדות כ-ADR ב-[`ARCHITECTURE.md`](ARCHITECTURE.md).

## הרצה מקומית

```bash
npm install
cp .env.example .env.local   # כתובת ומפתח anon של פרויקט Supabase
npm run content:build        # בניית bundle התוכן
npm run dev                  # http://localhost:5173
```

| פקודה | מה עושה |
|---|---|
| `npm test` | בדיקות יחידה |
| `npm run typecheck` | בדיקת טיפוסים |
| `npm run content:validate` | בדיקות שלמות תוכן |
| `npm run build` | בנייה לפרודקשן |

מיגרציות מסד הנתונים נמצאות ב-[`supabase/migrations`](supabase/migrations).

## מסמכי הפרויקט

[`PRD.md`](PRD.md) — אפיון · [`ROADMAP.md`](ROADMAP.md) — מפת דרכים · [`CONTENT_MAP.md`](CONTENT_MAP.md) — מיפוי תוכן ומקורות · [`ARCHITECTURE.md`](ARCHITECTURE.md) — ארכיטקטורה · [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) — מערכת עיצוב

</div>

---

**English summary:** LashonPlay is a Hebrew (RTL), mobile-first social learning game for the Bar-Ilan University Hebrew writing exemption exam. It has spaced-repetition practice, Kahoot-style live rooms, daily group challenges, async duels and study groups. Built with React 19, TypeScript, Tailwind 4 and Supabase (Postgres RLS, security-definer RPCs, Realtime), and deployed on Vercel. Every content item carries a documented source and a verification status, and the official exam booklet text is kept out of the repository.
