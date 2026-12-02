# ביקורת עמיתים על חיבורים — תוכנית מימוש

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** חבר משתף חיבור עם קבוצת לימוד, חברי הקבוצה מבקרים אותו לפי רשימת הבדיקה הרשמית + "דבר אחד טוב / לשפר", וכל הקבוצה רואה את הביקורות.

**Architecture:** שתי טבלאות חדשות ב-Supabase בלי גישה ישירה מהלקוח — כל קריאה וכתיבה דרך פונקציות `security definer` (כמו דו-קרב ואתגר יומי), שבודקות חברות בקבוצה ומחזירות כינויים. בלקוח: מנוע טהור (`peerReview.ts`) לאימות וסיכום, עטיפות API (`essays.ts`), ודיאלוג שיתוף, עמוד ביקורת ורשימות בעמוד החיבור ובעמוד הקבוצה.

**Tech Stack:** Postgres/RLS (Supabase), React 19, TypeScript strict, Zustand, Vitest, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-11-30-phase3b-peer-review-design.md`

## Global Constraints
- המיגרציה **לא מוחלת** על השרת בלי אישור מפורש של בעל המוצר על ה-SQL.
- אין טקסט נושא רשמי בשרת — רק `prompt_id`. נושא רשמי שאינו במכשיר מוצג "נושא רשמי N מתוך החוברת".
- אין ציון מספרי לחיבור. ביקורת = `checks` (yes/no/unsure לכל `essayBank.selfCheck[].id`) + `good` + `improve` (≤ 600 תווים כל אחד, לפחות אחד לא ריק).
- גוף חיבור: 1–20000 תווים. `prompt_id` ≤ 80 תווים.
- ביקורת אחת לכל חבר לכל חיבור (עדכון מחליף). לא מבקרים את עצמך.
- כל חברי הקבוצה רואים את כל הביקורות (החלטת בעל המוצר).
- פיד: אירוע `essay` עם `payload {words, share_id}` בלבד. ביקורת לא נכנסת לפיד.
- פנייה מגדרית דרך `useG()`; אחרים — ניסוח נייטרלי. RTL, מספרים ב-`<bdi>`, יעד מגע ≥ 44px, סטטוס לא רק בצבע.
- לשלב רק את הקבצים שלי (`git add <paths>`), לעולם לא `-A`.

## Review Focus
1. שיתוף מחדש של אותו נושא לאותה קבוצה — מחליף את הקודם (והביקורות עליו נמחקות); הממשק אומר את זה לפני האישור.
2. חיבור שנמחק אחרי שאירוע הפיד שלו נשלח — האירוע נמחק יחד איתו; קישור ישן מציג "החיבור הזה כבר לא משותף".
3. חבר שעזב את הקבוצה — לא רואה יותר את החיבורים שלה (בדיקת עשן).
4. סעיף ב-`checks` שאינו ברשימה הנוכחית / ערך לא חוקי — השרת דוחה ערך לא חוקי; הסיכום בלקוח מתעלם ממזהים לא מוכרים.
5. ביקורת עם הערות ריקות (רווחים בלבד) — נדחית בלקוח ובשרת.

---

### Task 1: מיגרציה 0008 + בדיקות עשן

**Files:**
- Create: `supabase/migrations/20261130000008_essay_reviews.sql`
- Create: `scripts/essay-smoke.ts`

**Interfaces — Produces (פונקציות RPC, כולן `security definer`, `search_path = public`):**
- `share_essay(p_group uuid, p_prompt text, p_body text) returns uuid` — חבר בקבוצה; אימות אורכים; מוחק שיתוף קודם של אותו כותב+נושא+קבוצה (וביקורות + אירוע פיד שלו); `words` מחושב בשרת; מוסיף אירוע `essay`.
- `delete_essay_share(p_share uuid) returns void` — כותב בלבד; מוחק גם את אירוע הפיד (`kind='essay' and payload->>'share_id' = id`).
- `group_essays(p_group uuid) returns table (id uuid, author_id uuid, nickname text, prompt_id text, words int, created_at timestamptz, reviews int, reviewed_by_me boolean, is_mine boolean)` — בלי גוף; חדשים קודם.
- `get_essay(p_share uuid) returns jsonb` — `{id, group_id, prompt_id, body, words, created_at, nickname, is_mine, reviews: [{nickname, is_me, checks, good, improve, updated_at}]}`; לא חבר / לא קיים ⇒ `raise 'not found'`.
- `review_essay(p_share uuid, p_checks jsonb, p_good text, p_improve text) returns void` — חבר, לא הכותב (`'self review'`), `checks` אובייקט שערכיו ב-`yes|no|unsure` ו-`pg_column_size < 4000` (`'bad checks'`), לפחות הערה אחת לא ריקה (`'empty review'`), ≤ 600 (`'too long'`); upsert על `(share_id, reviewer)`.
- `my_essay_shares() returns table (id uuid, group_id uuid, group_name text, prompt_id text, words int, created_at timestamptz, reviews jsonb)` — השיתופים שלי עם הביקורות (כמו ב-`get_essay`).
- טבלאות: `essay_shares`, `essay_reviews` (כמו במסמך העיצוב) — `enable row level security`, בלי מדיניות, `revoke all ... from anon, authenticated`.
- `group_events.kind` check מורחב ב-`'essay'`.
- הרשאות: `revoke execute ... from public, anon` ו-`grant execute ... to authenticated` לכל פונקציה חדשה.

- [ ] **Step 1:** לכתוב את המיגרציה לפי ה-Interfaces.
- [ ] **Step 2:** לכתוב `scripts/essay-smoke.ts` (באותו סגנון כמו `engagement-smoke.ts`): משתמשים A, B בקבוצה, C זר. בדיקות:
  - A משתף ⇒ מזהה; `group_essays` של B מחזיר שורה עם `nickname='אלה'`, `words` נכון, `reviews=0`, בלי שדה `body`.
  - C: `group_essays` ו-`get_essay` נכשלים; `from('essay_shares').select()` ו-`from('essay_reviews').select()` מחזירים שגיאה או 0 שורות (גם ל-A).
  - A: `review_essay` על החיבור שלו ⇒ שגיאה. B: הערות ריקות ⇒ שגיאה; `checks {x:'maybe'}` ⇒ שגיאה; 601 תווים ⇒ שגיאה.
  - B מבקר ⇒ `get_essay` של A מחזיר ביקורת אחת עם `nickname='בני'`; B מבקר שוב ⇒ עדיין אחת (עודכנה).
  - פיד: אירוע `essay` עם `payload.words` ו-`share_id`, בלי `body`.
  - A משתף שוב את אותו נושא ⇒ השיתוף הקודם לא קיים (`get_essay` ⇒ שגיאה) ו-`group_essays` מחזיר שורה אחת.
  - B לא יכול למחוק את השיתוף של A (השיתוף עדיין קיים אחרי הניסיון); A מוחק ⇒ `get_essay` נכשל, אין אירוע `essay` בפיד.
  - B עוזב את הקבוצה ⇒ לא רואה חיבור חדש של A.
  - `emit_event` / `anon` (לקוח בלי כניסה) קוראים ל-`group_essays` ⇒ שגיאה.
  - ניקוי: מחיקת כל השיתופים ועזיבת הקבוצה בסוף.
- [ ] **Step 3:** **לא להריץ מול השרת** עד אישור. (ההרצה ב-Task 5.)

### Task 2: מנוע — `peerReview.ts`

**Files:**
- Create: `src/engine/peerReview.ts`
- Test: `src/engine/peerReview.test.ts`

**Interfaces — Produces:**
- `type CheckMark = 'yes' | 'no' | 'unsure'`
- `const REVIEW_MAX = 600`
- `validateReview(r: { good: string; improve: string }): string | null` — `null` כשתקין; אחרת הודעה בעברית.
- `summarizeChecks(reviews: { checks: Record<string, CheckMark> }[], ids: string[]): Record<string, Record<CheckMark, number>>` — לכל מזהה ב-`ids` (גם אם אין סימונים: אפסים); מתעלם ממזהים לא מוכרים ומערכים לא חוקיים.
- `promptLabel(promptId: string, known: { id: string; text: string }[]): string` — טקסט אם ידוע; `essay.official.<year>.p<N>` ⇒ `נושא רשמי N מתוך החוברת`; אחרת `נושא שאינו זמין במכשיר הזה`.
- `countWords(text: string): number` — מילים מופרדות ברווח (0 לטקסט ריק).

- [ ] **Step 1: בדיקות שנכשלות**
  - `validateReview({good:'',improve:'  '})` ⇒ לא `null`; `{good:'x',improve:''}` ⇒ `null`; `good` באורך 601 ⇒ לא `null`; 600 ⇒ `null`.
  - `summarizeChecks([{checks:{a:'yes',b:'no'}},{checks:{a:'yes',z:'yes',b:'maybe' as never}}], ['a','b','c'])` ⇒ `{a:{yes:2,no:0,unsure:0}, b:{yes:0,no:1,unsure:0}, c:{yes:0,no:0,unsure:0}}`.
  - `promptLabel('essay.official.2026.p3', [])` ⇒ `'נושא רשמי 3 מתוך החוברת'`; ידוע ⇒ הטקסט; `'essay.x'` לא ידוע ⇒ `'נושא שאינו זמין במכשיר הזה'`.
  - `countWords('  שלום  עולם\n\nטוב ')` ⇒ 3; `countWords('   ')` ⇒ 0.
- [ ] **Step 2:** `npx vitest run src/engine/peerReview.test.ts` ⇒ FAIL (מודול לא קיים).
- [ ] **Step 3:** מימוש.
- [ ] **Step 4:** אותה פקודה ⇒ PASS.

### Task 3: API — `src/social/essays.ts` + הודעות שגיאה

**Files:**
- Create: `src/social/essays.ts`
- Modify: `src/social/api.ts` (`friendlyError`, `EventKind`)

**Interfaces:**
- Consumes: `CheckMark` (Task 2), פונקציות ה-RPC (Task 1).
- Produces: `shareEssay(groupId, promptId, body): Promise<string>` · `deleteEssayShare(id): Promise<void>` · `groupEssays(groupId): Promise<GroupEssayRow[]>` · `getEssay(id): Promise<SharedEssay>` · `reviewEssay(id, checks, good, improve): Promise<void>` · `myEssayShares(): Promise<MyShare[]>`; טיפוסים `GroupEssayRow`, `EssayReview {nickname; is_me; checks: Record<string, CheckMark>; good: string|null; improve: string|null; updated_at}`, `SharedEssay`, `MyShare` — לפי עמודות ה-RPC.
- `EventKind` += `'essay'`. `friendlyError`: `not found` ⇒ "החיבור הזה כבר לא משותף."; `self review` ⇒ "אי אפשר לבקר חיבור שלך."; `empty review` ⇒ "צריך לכתוב לפחות הערה אחת."; `too long` ⇒ "ההערה ארוכה מדי — עד 600 תווים."; `bad checks` ⇒ "סימון לא תקין ברשימת הבדיקה."; `not a member` (אם אין) ⇒ "רק חברי הקבוצה יכולים לראות את זה."
- [ ] **Step 1:** מימוש; `npm run typecheck` ⇒ עובר.

### Task 4: ממשק

**Files:**
- Create: `src/features/essay/ShareEssayDialog.tsx` — props `{ promptId: string; body: string; onClose(): void }`. טוען `myGroups()`; בחירת קבוצה (רדיו, ≥ 44px); טקסט: "חברי הקבוצה יראו את החיבור ואת הכינוי שלך, ויוכלו לכתוב עליו ביקורת. אם כבר שיתפת את הנושא הזה בקבוצה — הגרסה החדשה מחליפה את הקודמת, והביקורות עליה נמחקות."; אישור ⇒ `shareEssay` ⇒ הודעת הצלחה. בלי חשבון / Supabase ⇒ הסבר וקישור ל-`/friends`. מתחת ל-20 מילים ⇒ כפתור מושבת.
- Create: `src/features/essay/MyEssayReviews.tsx` — "הביקורות שקיבלתי": לכל שיתוף — נושא (`promptLabel`), קבוצה, מספר ביקורות, סיכום לכל סעיף (`summarizeChecks` + ✓/✗/? עם מספרים, לא רק צבע), ההערות עם כינוי, כפתור "הפסקת שיתוף" עם אישור. מוצג רק כשמחוברים.
- Create: `src/features/social/EssayReviewPage.tsx` — נתיב `/essay-review/:id`: נושא, החיבור (`whitespace-pre-wrap`), הביקורות הקיימות, וטופס (אם `!is_mine`): לכל סעיף שלושה כפתורי `aria-pressed` "כן / לא / לא בטוח", שתי תיבות עם מונה תווים, שמירה (`validateReview` לפני שליחה). ביקורת קיימת שלי ממלאת את הטופס.
- Modify: `src/app/App.tsx` — נתיב `/essay-review/:id` בתוך `Gate`.
- Modify: `src/features/essay/WritingPad.tsx` — בכרטיס "בדיקה עצמית": כפתור "שיתוף לביקורת בקבוצה" (רק כשיש `userId` ו-`socialEnabled`) ⇒ `ShareEssayDialog`.
- Modify: `src/features/essay/EssayHub.tsx` — `<MyEssayReviews />` + כפתור שיתוף ליד כל טיוטה.
- Modify: `src/features/social/GroupPage.tsx` — בלשונית "היום": "חיבורים לביקורת" (`groupEssays` ב-`load`), שורה: כינוי, נושא, מילים, מספר ביקורות, "ביקרת ✓" / "שלך"; קישור לעמוד הביקורת.
- Modify: `src/features/social/GroupFeed.tsx` — מקרה `essay`: "{כינוי} שיתף/ה חיבור לביקורת (N מילים)" עם קישור לעמוד הביקורת.

- [ ] **Step 1:** מימוש. `npm run typecheck`, `npm test`, `npm run content:validate` ⇒ עוברים.
- [ ] **Step 2:** בדפדפן (מקומי, לפני המיגרציה): העמודים נטענים בלי קריסה; כפתור השיתוף מופיע/מוסתר נכון; הודעת שגיאה ידידותית כשה-RPC עוד לא קיים.

### Task 5: החלה ובדיקה מול השרת (אחרי אישור)
- [ ] **Step 1:** להציג לבעל המוצר את ה-SQL ⇒ אישור ⇒ הרצה ב-SQL Editor (פרויקט `lashonplay`).
- [ ] **Step 2:** `npx tsx scripts/essay-smoke.ts` ⇒ כל הבדיקות ✔; וגם `engagement-smoke.ts` ⇒ ✔ (רגרסיה על הפיד).
- [ ] **Step 3:** בדפדפן: שיתוף, ביקורת, תצוגת הכותב, פיד — 375/1280, בהיר/כהה, זכר/נקבה.
- [ ] **Step 4:** סקירה עצמאית (opus) ⇒ תיקונים עם בדיקות.
- [ ] **Step 5:** ADR ב-`ARCHITECTURE.md` §13 + `ROADMAP.md`. Commit (קבצים שלי בלבד) ⇒ push/פריסה רק באישור.

## עדכונים אחרי סקירה עצמאית (30.11)
- `summarizeChecks` — רק מפתחות של האובייקט עצמו (`Object.hasOwn`): מפתח `__proto__` מחבר בקבוצה זיהם את `Object.prototype` אצל כל מי שפתח את החיבור. בדיקה אדומה⇐ירוקה.
- שרת: מפתחות `checks` רק בתבנית `^[a-z0-9._-]{1,60}$` (בלי `__proto__`/`constructor`/`prototype`); `prompt_id` רק `^essay\.[a-z0-9._-]{1,74}$`; תקרה של 20 שיתופים לכותב בקבוצה (`share limit`); אורך גולמי נבדק לפני חיתוך רווחים; `trim_ws` עם `search_path = ''` וסגורה ללקוח; השגיאה `'essay not found'` (במקום `'not found'` כללי, כדי לא לשנות הודעות של דו-קרב / תזכורת).
- לקוח: "הביקורות שקיבלתי" — בלי הודעת שגיאה כשהשרת לא זמין, הגנה מלחיצה כפולה במחיקה; עמוד הקבוצה — לא מעלים רשימה טובה בכשל רגעי, ומתעלם מתשובה של קבוצה קודמת; עמוד הביקורת — טופס נקי במעבר בין חיבורים; "לא בטוח/ה" לפי `useG`; בחירה מסומנת ברקע מלא ו-✓ (לא רק צבע); קישורים בתוך טקסט ≥ 44px; מספרים ותאריך ב-`<bdi>`.
- בדיקות עשן: יצירת הקבוצה בתוך ה-`try`; נוספו: זר לא מוחק, מי שעזב לא מבקר, `__proto__`/`constructor` נדחים, נושא כטקסט חופשי נדחה, `trim_ws` לא חשופה.
