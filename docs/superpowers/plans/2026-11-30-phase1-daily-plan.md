# שלב 1 — תוכנית יומית, שליפה ורמזור · תוכנית יישום

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** תוכנית יומית לפי זמן פנוי בדף הבית, כרטיסיות ניבים שמחייבות ניסיון לפני חשיפה (ומתקנות את באג ה"נשלט"), ורמזור שליטה אדום/צהוב/ירוק.

**Architecture:** מנוע טהור `src/engine/dailyPlan.ts` מחשב צעדים מתוך ההתקדמות והפעילות של היום; ה-store רושם "מה בוצע היום" (`day.done`) מכל מסך שמסתיים, כך שצעד מסומן גם אם הגיעו אליו לא דרך התוכנית. רכיב `Mastery.tsx` משותף לרמזור.

**Tech Stack:** React 19, TypeScript strict, Zustand 5 (persist), Vitest, Tailwind 4, Motion.

**Spec:** `docs/superpowers/specs/2026-11-30-phase1-daily-plan-design.md`

## Global Constraints
- שום פריט תוכן לא נוסף או משתנה; `content:validate` חייב לעבור.
- כל טקסט UI בעברית; פנייה מגדרית רק דרך `useG()` (זכר/נקבה).
- RTL: מאפיינים לוגיים בלבד; מספרים ב-`<bdi>`.
- סטטוס לא רק בצבע: תמיד טקסט/מספר; יעד מגע ≥ 44px.
- אין טיימר בתרגול רגיל; אין הודעות על יום שפוספס.
- **אין commit עד שבעל המוצר מבקש.** קבצי תוכן ששונו ע"י סשן מקביל — לא לגעת.

## Review Focus
1. יום המבחן ואחריו (`daysLeft ≤ 1`) — מכסת ניבים חדשים 0, אין קריסה, אין חלוקה באפס.
2. משתמש קיים עם store בגרסה 2 — מיגרציה ל-3 בלי לאבד התקדמות (`day.done` ו-`essayLastDay` ממולאים).
3. כל הניבים כבר נלמדו (`newLeft = 0`) — צעד הניבים נשאר (חזרות) עם 0 חדשים, ולא נעלם.
4. מעבר חצות — `day.done` מתאפס עם `day.key` חדש (דרך `touchDay`).
5. כרטיסייה: מקלדת/גרירה לפני היפוך לא רושמת תשובה.

---

### Task 1: מנוע התוכנית היומית

**Files:**
- Create: `src/engine/dailyPlan.ts`
- Test: `src/engine/dailyPlan.test.ts`

**Interfaces:**
- Consumes: `TopicProgress` (`src/engine/progress.ts`), `Topic`, `TOPICS`, `MCQ_TOPICS`, `daysBetween`.
- Produces:
  ```ts
  export type PlanMinutes = 10 | 20 | 40;
  export type PlanStepId = 'idioms' | 'mixed' | 'weak' | 'essay';
  export interface PlanStep { id: PlanStepId; to: string; done: boolean; newIdioms?: number; topic?: Topic; essayKind?: 'write' | 'outline' }
  export interface DailyPlan { steps: PlanStep[]; minimumDone: boolean; allDone: boolean }
  export function newIdiomQuota(newLeft: number, daysLeft: number): number;
  export function weakestTopic(progress: TopicProgress[]): Topic;
  export function isEssayDay(lastEssayDay: string | null, today: string): boolean;
  export function buildDailyPlan(i: { minutes: PlanMinutes; newLeft: number; daysLeft: number; progress: TopicProgress[]; lastEssayDay: string | null; today: string; doneToday: string[] }): DailyPlan;
  ```
  מזהי פעילות ב-`doneToday`: `'cards'`, `'session:continue'`, `'session:topic:<topic>'`, `'essay:written'`, `'essay:outlines'`.

- [ ] **Step 1: בדיקות נכשלות**
  - `newIdiomQuota(149, 13) === 13` (⌈149/12⌉); `newIdiomQuota(300, 3) === 15` (תקרה); `newIdiomQuota(10, 1) === 0`; `newIdiomQuota(10, 0) === 0`; `newIdiomQuota(0, 10) === 0`.
  - השלמה: `newIdiomQuota(140, 12) === 13` ו-`newIdiomQuota(140, 11) === 14` (יום שפוספס מתחלק הלאה).
  - `weakestTopic`: מתוך shibbushim(15, ratio 0.2), spelling(10, ratio 0), punctuation(10, ratio 0.9), idioms(15, ratio 0) ⇒ `'shibbushim'` (15×0.8=12 > 10×1=10; idioms מוחרג); essay ו-idioms לא נבחרים לעולם.
  - `isEssayDay(null, '2026-12-01') === true`; `isEssayDay('2026-11-29','2026-12-01') === false`; `isEssayDay('2026-11-28','2026-12-01') === true`.
  - `buildDailyPlan` 10 ⇒ ids `['idioms','mixed']`; 20 ⇒ `+ 'weak'`; 40 ⇒ `+ 'essay'`.
  - צעד ניבים: `to === '/idioms/cards?new=13'`; `newLeft=0` ⇒ הצעד קיים עם `newIdioms === 0`.
  - `doneToday=['cards','session:continue']` ⇒ `minimumDone === true`, `allDone === false` ב-20.
  - צעד weak מסומן done עבור כל `'session:topic:X'` עם X ≠ idioms.
  - essay: יום חיבור ⇒ `essayKind 'write'`, `to '/essay/write'`, done ב-`'essay:written'`; אחרת `'outline'`, `'/essay/outline'`, done ב-`'essay:outlines'`.
- [ ] **Step 2:** `npx vitest run src/engine/dailyPlan.test.ts` — נכשל (מודול חסר).
- [ ] **Step 3: מימוש.** quota: `daysLeft <= 1 || newLeft <= 0 ? 0 : Math.min(15, Math.ceil(newLeft / (daysLeft - 1)))`. weakest: מקסימום `TOPICS[t].weight * (1 - ratio)` על `MCQ_TOPICS` בלי idioms; שוויון ⇒ הראשון בסדר הקלט. essay day: `daysBetween(last, today) >= 3`. mixed `to = '/session?mode=continue'`; weak `to = '/session?mode=topic&topic=<t>'`.
- [ ] **Step 4:** הבדיקה עוברת.

### Task 2: רישום פעילות יומית ב-store

**Files:**
- Modify: `src/store/useProgress.ts`, `src/social/useSocial.ts` (`snapshot()`), `src/features/session/SessionPage.tsx:99-102`, `src/features/idioms/Flashcards.tsx` (קריאה ל-`complete`)
- Test: `src/store/useProgress.test.ts`

**Interfaces:**
- Produces: `day.done: string[]`; `essayLastDay: string | null`; `settings.planMinutes: PlanMinutes` (ברירת מחדל 20); `completeSession(kind?: string)` — מוסיף את `kind` ל-`day.done` (בלי כפילויות); `bumpEssayStat('written')` ⇒ `essayLastDay = dayKey()` ו-`'essay:written'`; `bumpEssayStat('outlines')` ⇒ `'essay:outlines'`.
- persist `version: 3`; migrate: `day.done ??= []`, `essayLastDay ??= null`, `settings.planMinutes ??= 20` (בנוסף ל-v2 הקיים).
- SessionPage: `completeSession(mode === 'topic' ? \`session:topic:${topic}\` : \`session:${mode}\`)`. Flashcards: `complete('cards')`.
- `snapshot()` כולל `essayLastDay`.

- [ ] **Step 1: בדיקות נכשלות** — `completeSession('cards')` פעמיים ⇒ `day.done` שווה `['cards']`; `bumpEssayStat('written')` ⇒ `essayLastDay === dayKey()` ו-done כולל `'essay:written'`; `day` מיום קודם ⇒ פעילות חדשה מאפסת את `done`; `migrate` על אובייקט v2 בלי השדות ⇒ ממולאים, `xp` נשמר (לייצא את `migrate` כ-`migrateProgress` לבדיקה).
- [ ] **Step 2:** `npx vitest run src/store/useProgress.test.ts` — נכשל.
- [ ] **Step 3:** מימוש ב-`touchDay` (אתחול `done: []` ביום חדש) ובפעולות.
- [ ] **Step 4:** הבדיקה עוברת; `npx vitest run src/social/sync.test.ts` עדיין עובר.

### Task 3: כרטיס "התוכנית של היום" + מכסת חדשים בכרטיסיות

**Files:**
- Create: `src/features/home/TodayPlan.tsx`
- Modify: `src/features/home/HomePage.tsx` (מחליף את קטע "יעד יומי" ו-`DAILY_GOAL_XP`), `src/features/idioms/Flashcards.tsx` (`buildDeck`)

**Interfaces:**
- Consumes: `buildDailyPlan`, `PlanMinutes` (Task 1); `day.done`, `essayLastDay`, `settings.planMinutes`, `setSettings` (Task 2).
- `buildDeck(items, showUnverified, newCount?: number)`: עם `newCount` ⇒ `[...due.slice(0, 12), ...fresh.slice(0, newCount)]`; בלי ⇒ ההתנהגות הקיימת. Flashcards קורא `?new=` מ-`useSearchParams`.

- [ ] **Step 1:** TodayPlan: כותרת "התוכנית של היום"; בורר **10 / 20 / 40 דק'** (radiogroup, ≥44px) ⇒ `setSettings({ planMinutes })`; רשימת צעדים עם וי/מספר וקישור; שמות: ניבים (`<bdi>N</bdi> חדשים + חזרות`), תרגול מעורב, `הנושא החלש: <label>`, חיבור (כתיבה על זמן / בונה שלד). מתחת לשני הצעדים הראשונים — "המינימום הושלם ✓" כשהם בוצעו; "כל התוכנית הושלמה" ב-`allDone`. אחרי המבחן (`daysLeft < 0`) הכרטיס לא מוצג.
- [ ] **Step 2:** חישוב `newLeft` = ניבים רשמיים ב-`masteryOf === 'new'` שעוברים `hasUsableMeaning`.
- [ ] **Step 3:** `npm run typecheck` עובר.

### Task 4: כרטיסיות — שליפה לפני חשיפה, שלושה דירוגים

**Files:**
- Create: `src/engine/cards.ts`, `src/engine/cards.test.ts`
- Modify: `src/features/idioms/Flashcards.tsx`

**Interfaces:**
- Produces: `export type CardGrade = 'knew' | 'partial' | 'no'; export function gradeToAnswer(g: CardGrade): { correct: boolean; confidence: Confidence }` — knew ⇒ `{true,3}`, partial ⇒ `{true,1}`, no ⇒ `{false,1}`.

- [ ] **Step 1: בדיקות נכשלות** — המיפוי לשלושת הערכים; שלוש הפעלות רצופות של `updateItem` עם `gradeToAnswer('knew')` ⇒ `masteryOf === 'mastered'`; שלוש עם `'partial'` ⇒ לא `mastered`; `'no'` ⇒ `misconception === false`.
- [ ] **Step 2:** `npx vitest run src/engine/cards.test.ts` — נכשל; מימוש; עובר.
- [ ] **Step 3: UI.** חזית: "מה הפירוש? נסה לנסח לפני שאתה הופך" (דרך `g`), `<textarea>` רשות "הניסוח שלי" (לא מעביר פוקוס להיפוך; רווח בתוך השדה לא הופך). גב: אם נכתב ניסוח — מוצג מעל הפירוש בתיבה "הניסוח שלך". שלושת הכפתורים (לא ידעתי · בערך · ידעתי) מוצגים רק כש-`flipped`; לפני כן — כפתור אחד "הפוך לבדיקה". גרירה: `drag={flipped ? 'x' : false}`; חיצים במקלדת פועלים רק כש-`flipped`; מקש `2` = בערך. `answer(grade)` רושם `gradeToAnswer(grade)`; partial נכנס לרשימת החזרה של הסבב יחד עם no. איפוס הניסוח בכל כרטיס.

### Task 5: רמזור שליטה

**Files:**
- Create: `src/components/Mastery.tsx`
- Modify: `src/engine/progress.ts` (`TopicProgress.counts`), `src/engine/engine.test.ts`, `src/features/idioms/IdiomsHub.tsx` (מחליף `M_LABEL`/`M_CLASS`), `src/features/practice/TopicPage.tsx`, `src/features/progress/ProgressPage.tsx`

**Interfaces:**
- `TopicProgress.counts: Record<Mastery, number>` (essay: כולם 0).
- `Mastery.tsx`: `MASTERY_LABEL = { new: 'חדש', learning: 'עוד לא', review: 'בדרך', mastered: 'שולט' }`; `MASTERY_CLASS` — new: `bg-surface-2 text-muted`, learning: `bg-wrong-soft text-wrong`, review: `bg-warning-soft text-warning`, mastered: `bg-correct-soft text-correct` (לוודא שהטוקנים `*-soft` חשופים כ-utility ב-Tailwind; אחרת `bg-[var(--wrong-soft)]`); `MasteryBar({ counts, total })` — פס מחולק לפי הסדר ירוק→צהוב→אדום→אפור ומקרא עם ספירות ב-`<bdi>`; `MasteryLegend`.

- [ ] **Step 1: בדיקה נכשלת** ב-`engine.test.ts`: `topicProgress('idioms', { [officialIdioms[0].id]: stateWith({correctStreak:3,lastConfidence:3,seen:3}) }, [], stats).counts.mastered === 1` ו-`counts.new === officialIdioms.length - 1`.
- [ ] **Step 2:** מימוש `counts`; הבדיקה עוברת.
- [ ] **Step 3:** IdiomsHub: תאי המפה לפי `MASTERY_CLASS` + `aria-label="ניב <n>: <label>"`; כרטיס הסיכום ⇒ `MasteryBar`. TopicPage: `MasteryBar` מתחת לפס הקיים. ProgressPage: `MasteryBar` קטן לכל נושא מלבד חיבור.

### Task 6: אימות סופי
- [ ] `npm run typecheck` — 0 שגיאות.
- [ ] `npm test` — הכול עובר.
- [ ] `npm run content:validate` — עובר.
- [ ] דפדפן (`npm run dev`): דף בית — בחירת 10/20/40 משנה צעדים; כרטיסיות מתוך התוכנית — `?new=` מכבד מכסה, אין דירוג לפני היפוך, אחרי סבב הצעד מסומן; סשן מעורב מסמן צעד; רמזור במפה/נושא/התקדמות. 375px ו-1280px, בהיר וכהה, פנייה זכר ונקבה. אין שגיאות בקונסול.
