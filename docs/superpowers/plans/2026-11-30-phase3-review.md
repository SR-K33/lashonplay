# שלב 3א — דף חזרה, "למה טעיתי?", "אחזור לזה" · תוכנית יישום

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans.

**Spec:** `docs/superpowers/specs/2026-11-30-phase3-review-design.md`
**Global constraints:** כמו בשלבים 1–2. אין תוכן חדש. אין שינוי ב-`src/social/*` (סשן מקביל עובד שם על סנכרון) ⇒ `mistakeWhy` מקומי בלבד בשלב זה.

## Review Focus
1. כלל ששאלה מפנה אליו ואינו קיים (`ruleId` יתום) — לא קורס, נכנס ל"בלי כלל משויך".
2. מזהה טעות שאינו שאלה/ניב (למשל מילת קישור `conn.*`) — מדולג, לא קורס.
3. "אחזור לזה" על השאלה האחרונה בתור — נשארת אחרונה, הסשן לא נגמר.
4. הדפסה ארוכה (עשרות פריטים) — בלי רכיבים חתוכים באמצע (`break-inside: avoid`).
5. מיגרציה v4→v5 — התקדמות נשמרת.

### Task 1 — `src/engine/review.ts` (+ test)
`buildReviewSheet(items, why): { confident: ReviewEntry[]; rules: RuleGroup[]; noRule: ReviewEntry[]; idioms: IdiomEntry[]; whyCounts: Record<MistakeWhy, number> }` מתוך `mistakeIds`.

### Task 2 — store
`mistakeWhy`, `setMistakeWhy(id, why | null)`; ב-`recordAnswer`: נכון + ביטחון 3 ⇒ מחיקת `mistakeWhy[id]`; persist v5.

### Task 3 — `deferItem(queue, idx)` ב-`src/engine/session.ts` (+ test); כפתור ב-`SessionPage` (לא sprint/diagnostic/official).

### Task 4 — מסכים
`ReviewPage` (`/review`, כולל CSS הדפסה) · צ'יפים ב-`FeedbackPanel` · תג + כפתור ב-`MistakesPage` · כרטיס בדף הבית (בולט כש-`daysLeft ≤ 3`).

### Task 5 — אימות + סקירה.
