# שלב 2 — סימולציות · תוכנית יישום

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** סימולציית חלק א' + מלאה עם טיימר מדורג, מסך תוצאות כנה, כרטיס "איפה אני עומד" ומונה חיבורים.
**Architecture:** מנוע טהור `src/engine/sim.ts` (בנייה, ציון, טיימר); `sims` ב-store (persist v4); מסך `src/features/sim/SimPage.tsx` (route `/sim?kind=a|full`) עם טיוטה ב-localStorage לשחזור אחרי רענון; כרטיס `StandingCard` בדף הבית.
**Spec:** `docs/superpowers/specs/2026-11-30-phase2-simulations-design.md`

## Global Constraints
- כמו שלב 1 (עברית, `useG()`, RTL, ≥44px, לא רק צבע). אין שינוי תוכן. אין commit/push בלי בקשה.
- "50 דק'" ו"70 דק'" — תמיד עם "המלצה שלנו". אין ציון לחיבור.

## Review Focus
1. רענון/סגירת טאב באמצע סימולציה — חוזרים לאותה נקודה; טיוטה ישנה (מעל 3 שעות) נזרקת.
2. הזמן נגמר בזמן שהטאב ברקע — ההגשה קורית בחזרה (טיימר לפי `deadline`, לא לפי ספירת שניות).
3. הגשה בלי תשובות בכלל — ציון 0, אין קריסה, החיבור "צריך" 66 ⇒ מוצג שאי אפשר מחלק א' בלבד.
4. ציון חלק א' שמעל 66 (בלתי אפשרי, מקס' 50) — "החיבור צריך" לא שלילי.
5. מאגר קטן מהנדרש (אם יוסרו שאלות) — הסימולציה קצרה יותר, לא קורסת.

### Task 1: `src/engine/sim.ts` + `sim.test.ts`
- `SIM_SECTIONS: { topic: Topic; count: number }[]` מתוך `blueprint.sections` (בלי essay).
- `buildSimulation(ctx: { items: Record<string, ItemState>; seenInSims: Set<string>; rng: Rng }): PracticeItem[]` — שאלות מקוריות מאומתות בלבד (`origin !== 'official'`, `verified|source_verified`), ניבים דרך `idiomItem(..., showUnverified=false)`; עדיפות: לא ב-`seenInSims`, אחר כך `updatedAt` הישן ביותר.
- `scoreSimulation(items, answers: Record<string, string>): { scores; partA; answered; correct: Record<string, boolean> }` — לא־נענתה = שגויה; `partA = weightedPartA(scores)`.
- `essayNeeded(partA): number` = `max(0, blueprint.passScore − partA)`.
- `type SimTimer = 'off' | 'double' | 'exam'`; `SIM_TIMER_MINUTES = { off: null, double: 100, exam: 50 }`; `suggestedTimer(pastCount)`; `FULL_MINUTES = blueprint.durationMinutes`.
- בדיקות: 32 פריטים בחלוקה 16/5/6/5 ובסדר הסעיפים; אין רשמיות/לא מאומתות; עדיפות ל-unseen; ציון מלא = 50, ריק = 0; `essayNeeded(50) === 16`, `essayNeeded(0) === 66`; `suggestedTimer(0|1|2) = off|double|exam`.

### Task 2: store
- `sims: SimRecord[]`, `addSim(r)`, persist v4 (`sims ??= []`), snapshot + `migrateProgress`. `addSim` מוסיף `sim:<kind>` ל-`day.done`.
- בדיקות ב-`useProgress.test.ts`.

### Task 3: `SimPage`
- שלבים: setup → partA → (full: essay) → result. `ChoiceView` במצב `answering`, קדימה/אחורה, רשת מספרי שאלות, "ענית על X מתוך N" לפני הגשה.
- שעון: `deadline` מוחלט; `off` סופר קדימה. סוף זמן ⇒ הגשה אוטומטית עם הודעה.
- הגשה: `recordAnswer` לכל פריט (ביטחון 2), `addSim`, מעבר לתוצאות.
- חיבור (full): בחירת נושא, textarea, מונה מילים, שמירה כ-`saveEssay`; ≥200 מילים ⇒ `bumpEssayStat('written')`; קישור לבדיקה המלאה ב-`/essay/write?prompt=`.
- טיוטה: `localStorage['lashonplay-sim-draft']` (try/catch), שחזור עד 3 שעות.

### Task 4: דף הבית + חיבור
- `StandingCard`: בלי סימולציות / עם; שני כפתורים לסימולציות; מונה `k/4` חיבורים.
- טבעת "מוכנות" ⇒ "כיסוי חומר". מונה חיבורים גם ב-`EssayHub`.

### Task 5: אימות — typecheck, test, content:validate, דפדפן 375/1280 בהיר/כהה, סוקר נפרד.
