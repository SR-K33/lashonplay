# עיצוב "דף בחינה" — תוכנית מימוש

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** להחליף את העיצוב הנוכחי ("דיו וטוש": רקע קרם, אינדיגו, Rubik, כרטיסים עם צל, צבע לכל נושא) בעיצוב "דף בחינה" שאושר ב-1–2.12.2026: נייר לבן, טיפוגרפיה עברית חדה, קווים דקים במקום כרטיסים, טוש צהוב = נכון, ופסיפס שליטה בבית ובהתקדמות.

**Architecture:** השינוי נבנה מלמטה למעלה: טוקנים וגופנים ב-`src/styles/index.css` → ערכת הרכיבים ב-`src/components/` → מסגרת האפליקציה → מסכים, מסך אחד בכל משימה. שתי פונקציות טהורות חדשות (`topicCells`, `homeHeadline`) מזינות את הפסיפס ואת כותרת הבית ונבדקות ב-Vitest. שום לוגיקה עסקית, נתון או סכמה לא משתנים.

**Tech Stack:** React 19 · TypeScript 7 strict · Tailwind CSS 4 (`@theme`) · Motion 14 · Vitest 5 + Testing Library · Fontsource.

**Spec:** הקנבס הפרטי "LashonPlay – כיווני עיצוב" (מסכים: `Main` + `A-question` = שפת העיצוב; `AC-home-compact` = הבית; `Friends`, `Group`, `Group-feed` = חברתי). משימה 1 מעגנת אותו ב-`DESIGN_SYSTEM.md`, וזה המקור הקובע מכאן והלאה.

## Global Constraints

- כל הגדרת "סיום" מ-`CLAUDE.md`: typecheck · `npm test` · `content:validate` · נבדק ב-375px וב-1280px, בהיר וכהה · אין טקסט UI באנגלית · פנייה מגדרית רק דרך `useG()`.
- RTL: רק מאפיינים לוגיים (`ms/me/ps/pe/start/end`); מספרים ואנגלית ב-`<bdi>`.
- WCAG 2.2 AA: ניגודיות טקסט ≥ 4.5:1 בשני המצבים, יעד מגע ≥ 44px, משוב לא רק בצבע (תמיד גם אייקון או מילה), `prefers-reduced-motion`.
- צבע = מצב בלבד. צבעי הנושאים (`--t-*`) לא משמשים יותר לקישוט; נשאר צבע הדגשה אחד (הטוש `#FFE24A`) ושלושה צבעי שליטה.
- לשוניות הניווט לא משנות גודל או פריסה כשהן פעילות. רק הצבע והקו משתנים.
- אסור לשנות תוכן לימודי, תשובות, `source` או `verification`.
- עבודה מקבילה: סשן אחר עורך עכשיו את `GroupFeed.tsx`, `GroupPage.tsx`, `App.tsx` ו-`social/api.ts` (שלב 3ב). לא לגעת בהם לפני שהשינויים שלו נכנסים ל-`main` (משימה 9). לבצע `git add` רק לקבצים של המשימה, לעולם לא `git add -A`.
- push, פריסה ושינויי Supabase רק באישור מפורש, לכל פעולה בנפרד. הפריסה מתבצעת מ-worktree נקי (ראו משימה 11).

## Review Focus

1. **מצב כהה:** כל טוקן חדש מוגדר גם ב-`[data-theme='dark']`. הטוש הצהוב נשאר עם טקסט כהה (`--marker-ink`) גם במצב כהה. → הבדיקה `contrast.test.ts` במשימה 2.
2. **משתמש חדש בלי נתונים:** פסיפס כולו אפור, תוכנית בלי צעד שבוצע, ואין סימולציה. הבית צריך להציג מצב ריק מכוון ("עוד אין סימולציה…"), לא `NaN` ולא שורות חסרות. → הבדיקות `topicCells … new user` ו-`homeHeadline … nothing done` במשימה 5.
3. **אחרי המבחן ובשלושת הימים שלפניו:** `daysLeft < 0` מסתיר את התוכנית ואת הכותרת הראשית. כש-`daysLeft ≤ 3`, דף החזרה עולה לראש המסך בצהוב. → בדיקה ידנית עם זמן מדומה במשימה 11, שלב 2.
4. **גודל טקסט lg/xl** (`html[data-text-size]`): הבית "מסך אחד" עלול לגלוש. מותר לו לגלול, אבל שום דבר לא נחתך ולא חופף. → בדיקה ידנית ב-375px עם xl במשימה 11.
5. **שם קבוצה ארוך או כינוי ארוך** בשורות החברתיות: השורה נחתכת עם `…` ולא דוחפת את החץ החוצה. → `min-w-0 truncate` על כל `Row`, והבדיקה `Row truncates` במשימה 3.

---

### Task 1: לעגן את העיצוב ב-DESIGN_SYSTEM ולפתוח ענף

**Files:**
- Modify: `DESIGN_SYSTEM.md` (§0, §1, §3, §4; §7 לתנועה)
- Modify: `ARCHITECTURE.md` §13 (ADR חדש)

- [ ] **Step 1: ענף ונקודת חזרה.** מ-`main` נקי: `git tag design-v1-ink-marker` (תג מקומי בלבד, לא דוחפים) ואז `git worktree add ../lashonplay-redesign -b design/exam-sheet main`. כל העבודה בהמשך נעשית בתיקייה `C:\dev\lashonplay-redesign`.
- [ ] **Step 2: לכתוב את הקונספט ב-§1** ("דף בחינה"): נייר לבן; דיו כחול כהה `#15172B`; טוש צהוב `#FFE24A` = נכון/מילת משימה/הישג (כמו התשובון); עט אדום = קו גלי מתחת לטעות; קווים דקים במקום כרטיסים; צבע רק למצב. "מה זה לא": בלי רקע קרם, בלי צללים, בלי צבע לכל נושא.
- [ ] **Step 3: §3 טוקנים** (בהיר / כהה):

| טוקן | בהיר | כהה |
|---|---|---|
| `--bg` | `#FFFFFF` | `#14151F` |
| `--surface` | `#FFFFFF` | `#1A1C28` |
| `--surface-2` | `#FAFAF7` | `#222433` |
| `--border` | `#E6E6EA` | `#2E3042` |
| `--ink` | `#15172B` | `#ECEBF4` |
| `--ink-muted` | `#5B5E70` | `#A3A5B8` |
| `--primary` | `#15172B` | `#ECEBF4` |
| `--primary-ink` | `#FFFFFF` | `#14151F` |
| `--marker` / `--marker-ink` | `#FFE24A` / `#15172B` | זהה |
| `--correct` | `#1E7A45` | `#4CC983` |
| `--wrong` | `#B0261F` | `#FF7A72` |
| `--warning` | `#8A5A00` | `#F2C14E` |
| `--m-mastered` / `--m-review` / `--m-learning` / `--m-new` | `#2E9E5B` / `#F2C400` / `#D64541` / `#ECECF0` | `#3DBA72` / `#F2C400` / `#E5605B` / `#2E3042` |

- [ ] **Step 4: §4 טיפוגרפיה:** כותרות ומשפטי שאלה ב-**Frank Ruhl Libre** (500); ממשק וגוף ב-**IBM Plex Sans Hebrew** (400/500/600); טקסט מנוקד נשאר Noto Serif Hebrew. סולם: כותרת מסך 32, כותרת ראשית בבית 28–34, כותרת מקטע 20, גוף 15–16, משני 12–13.
- [ ] **Step 5: ADR ב-ARCHITECTURE §13:** "2.12.2026 — מעבר לעיצוב 'דף בחינה'". הסיבה: המשתמש הגדיר את העיצוב הקודם כגנרי. חלופות שנבחנו: "קו למבחן", "פסיפס". לחזרה: `git checkout design-v1-ink-marker -- src/styles src/components`.
- [ ] **Step 6: Commit** `docs: עיצוב דף בחינה — מערכת העיצוב ו-ADR` (רק שני הקבצים).

### Task 2: טוקנים, גופנים ובדיקת ניגודיות

**Files:**
- Modify: `src/styles/index.css` (בלוקי הטוקנים; `@theme` — הגופנים ו-`--color-m-*`; `.card`; `.marker`)
- Modify: `src/main.tsx` (ייבוא הגופנים), `package.json`, `index.html` (`theme-color`)
- Create: `src/lib/contrast.ts`, `src/styles/contrast.test.ts`

**Interfaces:**
- Produces: `contrastRatio(a: string, b: string): number` (hex → יחס WCAG). Tailwind: `bg-m-mastered|review|learning|new`, `font-display` = Frank Ruhl Libre, `font-sans` = IBM Plex Sans Hebrew.

- [ ] **Step 1: בדיקה שנכשלת** ב-`src/styles/contrast.test.ts`. היא קוראת את `index.css` עם `fs`, מחלצת את בלוק הבהיר (`:root`) ואת בלוק הכהה (`[data-theme='dark']`), ובודקת לכל מצב:
  - `test('light: ink, muted on bg and surface-2 ≥ 4.5')`
  - `test('dark: ink, muted on bg and surface-2 ≥ 4.5')`
  - `test('marker-ink on marker ≥ 4.5 in both')`
  - `test('correct/wrong/warning on bg ≥ 4.5 in both')`
  - `test('contrastRatio("#000000","#FFFFFF") === 21')`
- [ ] **Step 2:** `npx vitest run src/styles/contrast.test.ts`. אמורה להיכשל: `contrastRatio` לא קיים, או `--correct` בכהה לא עובר.
- [ ] **Step 3: גופנים.** קודם לוודא שהחבילות קיימות: `npm view @fontsource-variable/frank-ruhl-libre version` ו-`npm view @fontsource/ibm-plex-sans-hebrew version`. אם אחת חסרה, לעצור ולשאול. אחר כך `npm i` לשתיהן. ב-`main.tsx` להחליף את ייבואי Rubik ו-Assistant ב-`@fontsource-variable/frank-ruhl-libre` ובמשקלים 400/500/600 של Plex (`@fontsource/ibm-plex-sans-hebrew/400.css` וכן הלאה). להסיר את חבילות Rubik ו-Assistant מ-`package.json`.
- [ ] **Step 4: טוקנים ב-`index.css`** לפי הטבלה במשימה 1. `--shadow: none` בשני המצבים. `.card` הופך ל-`border:1px solid var(--border); border-radius: var(--radius-md); background: var(--surface)`, בלי צל. ל-`.marker` מוסיפים את מראה הטוש מהקנבס (`linear-gradient(100deg, …)` בגובה 62% מלמטה). צבעי `--t-*` נשארים מוגדרים, אבל כולם מצביעים על `var(--ink-muted)`, כדי שקוד ישן לא יישבר עד שמשימה 10 תנקה אותו. ב-`index.html` לעדכן את `theme-color` ל-`#FFFFFF` ול-`#14151F`.
- [ ] **Step 5: לממש `contrastRatio`** ב-`src/lib/contrast.ts` (נוסחת ה-relative luminance של WCAG).
- [ ] **Step 6:** `npx vitest run src/styles/contrast.test.ts` → PASS. אחר כך `npm run typecheck && npm test` → PASS.
- [ ] **Step 7: Commit** `feat(design): טוקנים וגופנים של דף בחינה` (רק הקבצים של המשימה, כולל `package-lock.json`).

### Task 3: ערכת הרכיבים

**Files:**
- Modify: `src/components/ui.tsx`, `src/components/Mastery.tsx`
- Create: `src/components/Row.tsx`, `src/components/Mosaic.tsx`, `src/components/ui.test.tsx`

**Interfaces:**
- Consumes: הטוקנים ממשימה 2.
- Produces:
  - `Button` — אותה חתימה. `primary` = רקע דיו וטקסט לבן, בלי צל תלת־ממדי. `marker` = טוש. `secondary` = מסגרת 1.5px בצבע הדיו.
  - `Row({ to?, onClick?, lead?, title, sub?, trail?, done? }: …)` — שורת רשימה עם קו עליון, `min-h-11`, כותרת עם `truncate` וחץ בסוף. מחזירה `<Link>` אם יש `to`, `<button>` אם יש `onClick`, ו-`<div>` בלי שניהם.
  - `Mosaic({ cells, label, size?: 'sm' | 'md' }: { cells: Mastery[]; label: string; … })` — ריבוע לכל פריט (`sm` = 6px, `md` = 9px), צבע מ-`bg-m-*`, ו-`role="img"` עם `aria-label` שמונה כל רמה.
  - `MasteryLegend` — אותה חתימה, אבל עם ריבוע צבע ותווית במקום גלולה צבועה.
  - `SectionTitle` ו-`PageHeader` — אותה חתימה, בגופן Frank Ruhl. `Pill` — מסגרת דקה בלי רקע צבוע. `TopicIcon` — אייקון בצבע הדיו בלי ריבוע צבעוני.

- [ ] **Step 1: בדיקות שנכשלות** ב-`ui.test.tsx`:
  - `test('Mosaic renders one cell per item and an aria-label with counts')`: עבור `['mastered','mastered','review','new']` מצפים ל-4 ריבועים, ול-`aria-label` שמכיל `שולט 2`, `בדרך 1` ו-`חדש 1` (מתוך `MASTERY_LABEL`).
  - `test('Row truncates long titles')`: הכותרת עטופה באלמנט עם `truncate`, וה-`trail` עדיין קיים.
  - `test('Row renders a link when to is given')`: מתקבל `role="link"` עם ה-`href` הנכון.
- [ ] **Step 2:** `npx vitest run src/components/ui.test.tsx` → FAIL (הרכיבים לא קיימים).
- [ ] **Step 3: לממש** את `Row`, את `Mosaic` ואת השינויים ב-`ui.tsx` וב-`Mastery.tsx` (ב-`BAR_COLOR` להשתמש ב-`var(--m-*)`).
- [ ] **Step 4:** `npx vitest run src/components/ui.test.tsx` → PASS. אחר כך `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(design): רכיבי בסיס — Row, Mosaic, כפתורים בלי צל`.

### Task 4: מסגרת האפליקציה

**Files:**
- Modify: `src/app/AppLayout.tsx`

- [ ] **Step 1: הסרגל התחתון בנייד:** אותן 6 לשוניות, אותו אייקון, אבל בלי "גלולה" צבעונית מאחוריו. הלשונית הפעילה מקבלת קו עליון של 2px בצבע הדיו, וגם הקו של הלשוניות הלא פעילות קיים (שקוף), כדי ששום דבר לא יזוז.
- [ ] **Step 2: `StatsBar`:** במקום שלוש גלולות צבעוניות, טקסט שקט: אייקון `Flame` בקו עם מספר הרצף, ו-`XP` כמספר. כתום יופיע רק כשהרצף חי.
- [ ] **Step 3: הסרגל הצדי במחשב:** בלי רקע צבוע לפריט פעיל, רק טקסט בצבע הדיו וקו בצד ההתחלה. (שאלה פתוחה למשתמש, ראו בסוף.) ב-`Logo`: המילה "Play" עם `.marker` החדש.
- [ ] **Step 4:** `npm run dev`, ובדיקה ב-375px וב-1280px, בהיר וכהה: הלשוניות לא קופצות כשעוברים ביניהן.
- [ ] **Step 5: Commit** `feat(design): מסגרת וניווט`.

### Task 5: מסך הבית הקצר

**Files:**
- Modify: `src/engine/progress.ts`, `src/engine/dailyPlan.ts`
- Test: `src/engine/progress.test.ts` (חדש), `src/engine/dailyPlan.test.ts`
- Modify: `src/features/home/HomePage.tsx`, `TodayPlan.tsx`, `StandingCard.tsx`
- Create: `src/features/home/HomeSocialLine.tsx`

**Interfaces:**
- Produces:
  - `topicCells(topic: Topic, items: Record<string, ItemState>): Mastery[]` — רמת שליטה לכל פריט, לפי סדר התוכן. לחיבור מחזירה `[]`.
  - `homeHeadline(plan: DailyPlan): { state: 'todo' | 'minimumDone' | 'allDone'; stepsLeft: number }` — `stepsLeft` = כמה צעדי מינימום (שני הראשונים) עוד לא בוצעו.
  - `HomeSocialLine(): JSX.Element | null` — שורה אחת, רק לדבר הכי דחוף: חדר פעיל, אחריו דו־קרב בתורי, אחריו אתגר יומי שלא שיחקתי. אם אין כלום, מחזיר `null`. משתמש באותם hooks שבהם משתמשים `ActiveRoomBanner` ו-`HomeSocialBanner`.

- [ ] **Step 1: בדיקות שנכשלות:**
  - `progress.test.ts`: `test('topicCells: new user is all new and length equals topicProgress total')`; `test('topicCells counts match topicProgress counts')` (ליצור `items` עם פריט אחד בכל רמה); `test('topicCells: essay is empty')`.
  - `dailyPlan.test.ts`: `test('homeHeadline: nothing done → todo, stepsLeft 2')`; `test('homeHeadline: both minimum steps done, extended left → minimumDone')`; `test('homeHeadline: all done → allDone, stepsLeft 0')`.
- [ ] **Step 2:** `npx vitest run src/engine` → FAIL.
- [ ] **Step 3: לממש** את `topicCells` ואת `homeHeadline`. את רשימת ה-`ids` מוציאים ל-helper משותף עם `topicProgress`, כדי ששתיהן יספרו בדיוק את אותם פריטים.
- [ ] **Step 4:** `npx vitest run src/engine` → PASS.
- [ ] **Step 5: לבנות את הבית** לפי `AC-home-compact`, מלמעלה למטה:
  - **שורת פתיחה:** ברכה, ומשמאל "N ימים למבחן".
  - **כותרת ראשית** (Frank Ruhl, 28px) לפי `homeHeadline`:
    - `todo`: "עוד {stepsLeft} צעדים ות{סיים|סיימי} את המינימום של היום", כשהמספר מודגש בטוש. כשנשאר צעד אחד: "עוד צעד אחד…".
    - `minimumDone`: "המינימום הושלם. מה שנשאר הוא בונוס."
    - `allDone`: "כל התוכנית של היום הושלמה."
  - **כפתור "המשך לתרגל"** (`/session?mode=continue`) ו-`<HomeSocialLine />`.
  - **`TodayPlan`:** הצעדים כשורות `Row` עם עיגול ממוספר. צעד שבוצע מקבל עיגול טוש עם ✓. צעדי היעד המורחב מסומנים בעיגול מקווקו ובמילה "מורחב". בחירת הדקות היא `<select>` קטן ליד הכותרת, עם ה-`aria-label` "זמן לימוד היום", במקום שלושה כפתורים.
  - **"איפה אני עומד":** שורה אחת מהסימולציה האחרונה ("31/50 בחלק א׳ (+4). החיבור צריך 35/50", מבוססת על `essayNeeded`), או המשפט הקיים כשאין סימולציה. מתחת `Mosaic size="sm"` לכל נושא בחלק א׳. בכותרת יש קישור ל-`/progress` עם "X/Y ירוקים".
  - **דף חזרה:** שורה אחת (`Row`). כש-`daysLeft ≤ 3`, היא עולה מעל הכותרת עם רקע טוש. הבאנר "מבחן מיפוי" נשאר כ-`Row` רק למי שלא עשה אותו.
  - **מה יוצא מהבית:** "מה בא לך היום?" (עובר למשימה 7), שני כפתורי הסימולציה ו-`EssayCounter` (עוברים למשימה 7), והטבעת "כיסוי חומר" וגוש הספירה לאחור הכהה (נמחקים).
- [ ] **Step 6:** `npm run typecheck && npm test`. בדיקה ב-375px: בלי `data-text-size` הכול נכנס במסך אחד, וב-xl אפשר לגלול ושום דבר לא נחתך.
- [ ] **Step 7: Commit** `feat(design): בית קצר עם פסיפס`.

### Task 6: שאלה ומשוב

**Files:**
- Modify: `src/features/session/QuestionViews.tsx`, `FeedbackPanel.tsx`, `src/components/SourceBadge.tsx`

- [ ] **Step 1: אפשרויות:**
  - כל אפשרות היא שורה עם קו עליון, ולפניה אות עברית ("א.", "ב.", "ג.", "ד.", לפי האינדקס) בגופן Frank Ruhl. בגלל זה מבטלים את הפריסה של 2 עמודות.
  - הטקסט של האפשרות בגופן Frank Ruhl, 19px.
  - אפשרות נכונה מסומנת בטוש מלא על הטקסט, ומתחתיה "✓ התשובה הנכונה".
  - הבחירה השגויה מקבלת קו גלי אדום (`decoration-wavy decoration-wrong`) ומתחתיה "✕ הבחירה שלך". הטקסטים ל-sr-only שכבר קיימים נשארים.
  - קיצורי המקלדת 1–4 לא משתנים.
- [ ] **Step 2: `FeedbackPanel`:**
  - גיליון עם קו עליון ורקע `surface-2`, בלי צל.
  - הכותרת היא "נכון" או "לא הפעם" בגופן Frank Ruhl, עם אייקון ✓ או ✕. ה-XP מופיע כטקסט קטן, לא כגלולת טוש.
  - "למה?" נשאר מתקפל בדיוק כמו היום.
  - ה-`Button` "המשך" ממשיך לקבל `autoFocus`.
- [ ] **Step 3: `SourceBadge`:** גלולת מסגרת דקה. "נבדק מול מקור" עם ✓. "טרם אומת" בצבע `--warning` עם אייקון, ולא רק בצבע.
- [ ] **Step 4:** בדיקה ידנית ב-`/session?mode=continue` ב-375px וב-1280px, בהיר וכהה: תשובה נכונה, תשובה שגויה, שאלת ניקוד, ושאלת "מצא את השיבוש" (`QuestionViews.tsx:112`). אחר כך `npm test`.
- [ ] **Step 5: Commit** `feat(design): שאלה ומשוב — טוש לנכון, קו גלי לשגוי`.

### Task 7: תרגול והתקדמות מקבלים את מה שיצא מהבית

**Files:**
- Modify: `src/features/practice/PracticeHub.tsx`, `src/features/progress/ProgressPage.tsx`
- Move: `QuickAction`, `ReviewLink` מ-`HomePage.tsx` אל `src/features/practice/QuickActions.tsx`

- [ ] **Step 1: `PracticeHub`:** בראש המסך "מה בא לך היום?", ארבע האפשרויות ברשת 2×2 עם קווים דקים, ואייקון בצבע הדיו בלי ריבוע צבוע. מתחת, הנושאים כשורות `Row` עם `MasteryBar compact`.
- [ ] **Step 2: `ProgressPage`:**
  - בראש המסך המשפט "N פריטים בחלק א׳. M כבר ירוקים." (M מודגש בטוש), ואחריו `Mosaic size="md"` לכל נושא עם המשקל שלו ו-`MasteryLegend`.
  - אחר כך המקטע "סימולציות" עם שני כפתורי הסימולציה (מ-`StandingCard`) ו-`EssayCounter` כארבעה ריבועים.
  - שאר תוכן המסך נשאר, רק עם `Row` במקום כרטיסים.
- [ ] **Step 3:** `npm run typecheck && npm test`, ובדיקה ב-375px וב-1280px, בהיר וכהה.
- [ ] **Step 4: Commit** `feat(design): תרגול והתקדמות`.

### Task 8: ניבים, חיבור, חזרה, טעויות, סימולציה ופתיחה

**Files:** `src/features/idioms/*`, `src/features/essay/*`, `src/features/review/ReviewPage.tsx`, `src/features/mistakes/MistakesPage.tsx`, `src/features/sim/*`, `src/features/session/SessionSummary.tsx`, `src/features/practice/TopicPage.tsx`, `src/features/onboarding/Onboarding.tsx`, `src/features/about/*`

- [ ] **Step 1: איתור.** `grep -rnE "var\(--t-|colorVar|shadow-\[|bg-\[color-mix" src/features` (בלי `features/social`). כל תוצאה מקבלת אחד משלושה טיפולים: צבע הדיו, `--m-*` אם הצבע מבטא מצב, או מחיקה אם הוא רק קישוט. `EssayHub.tsx` ו-`WritingPad.tsx` נערכים עכשיו בסשן אחר, אז עליהם מדלגים עד משימה 9.
- [ ] **Step 2: כרטיסים.** רשימות של כרטיסים (`card` + `space-y`) הופכות ל-`Row`. כרטיס בודד שבאמת צריך להיות אובייקט נפרד (כרטיסיית ניב, משטח הכתיבה) נשאר `.card`.
- [ ] **Step 3: הדפסה.** `ReviewPage`: לוודא שמצב ההדפסה (`.review-print`) עדיין מדפיס שחור על לבן.
- [ ] **Step 4: בדיקה.** `npm run typecheck && npm test && npm run content:validate`, ומעבר על כל מסך ב-375px, בבהיר ובכהה.
- [ ] **Step 5: Commit** בנפרד לכל תיקייה: `feat(design): ניבים`, `feat(design): חיבור` וכו'.

### Task 9: חברים, קבוצה ופיד (רק אחרי ששלב 3ב נכנס ל-main)

**Files:** `src/features/social/FriendsPage.tsx`, `GroupPage.tsx`, `GroupFeed.tsx`, `MyRooms.tsx`, `HomeSocialBanner.tsx`, `DailyPage.tsx`, `DuelPage.tsx`, `RoomPage.tsx`, `CreateRoomPage.tsx`, `QuizRunner.tsx`, `EssayReviewPage.tsx`, `src/features/essay/EssayHub.tsx`, `WritingPad.tsx`
- Test: `src/features/social/GroupFeed.test.tsx`

**Interfaces:**
- Consumes: `REACTIONS` ו-`react(eventId, r)` מ-`@/social/api` (כמו היום). `Row` ממשימה 3.

- [ ] **Step 1: לפני שמתחילים.** `git -C C:\dev\lashonplay log main --oneline -5` ו-`git -C C:\dev\lashonplay status`. אם השינויים של שלב 3ב עדיין לא ב-`main`, לעצור ולשאול את המשתמש. אם הם שם, לבצע `git rebase main` בענף `design/exam-sheet`.
- [ ] **Step 2: בדיקות שנכשלות** ב-`GroupFeed.test.tsx` (עם `react` ממוקה):
  - `test('my reaction is pressed and highlighted')`: `aria-pressed="true"` על תגובה ש-`mine` מכיל.
  - `test('add-reaction button opens a tray with all REACTIONS')`.
  - `test('tapping a tray reaction calls react and closes the tray')`.
- [ ] **Step 3:** `npx vitest run src/features/social/GroupFeed.test.tsx` → FAIL.
- [ ] **Step 4: `GroupFeed` לפי `Group-feed`:**
  - **סידור:** האירועים מקובצים לפי יום ("היום", "אתמול", ואחר כך תאריך). לכל אירוע עיגול עם האות הראשונה של הכינוי. העיגול שלי מלא בדיוק.
  - **הטקסט:** המספר החשוב באירוע מודגש בטוש. אירועי `streak` ו-`readiness` מוצגים כ"רגע" בגופן Frank Ruhl בגודל 28px.
  - **תגובות:** מוצגות רק תגובות שיש להן ספירה, כגלולות. התגובה שלי מקבלת רקע טוש בהיר. כפתור "הוספת תגובה" פותח מגש עם כל `REACTIONS`.
  - **אנימציה:** בלחיצה, הגלולה קופצת (spring של Motion, scale עד 1.28) והאימוג'י עף 40px למעלה ונעלם תוך 750ms. עם `useReducedMotion()` אין אנימציה בכלל.
  - **שפה:** הניסוחים של אחרים נשארים ניטרליים מגדרית, כמו היום.
- [ ] **Step 5:** `npx vitest run src/features/social` → PASS.
- [ ] **Step 6: `FriendsPage` ו-`GroupPage` לפי `Friends` ו-`Group`:**
  - **שורות ומקטעים:** כל השורות `Row`. "משחק חי" הוא מקטע עם כפתור "יצירת חדר" ושדה קוד.
  - **הלשונית "היום" בקבוצה:** פותחת במשפט "X מתוך N כבר עשו היום את האתגר. רצף קבוצתי: K ימים." עם X מודגש בטוש. אחרי זה היעד השבועי כפס טוש, האתגר היומי כשורה עם "שחק", ו"עוד לא שיחקו היום".
  - **ניווט בקבוצה:** הלשוניות של הקבוצה מקבלות קו תחתון, בלי שינוי גודל.
- [ ] **Step 7: יתר מסכי social ו-`EssayHub`/`WritingPad`:** אותו טיפול כמו במשימה 8.
- [ ] **Step 8: בדיקה מקצה לקצה.** `npm run typecheck && npm test`, ואחר כך `npx tsx scripts/social-smoke.ts`. חדר אמיתי: יוצרים חדר, מכניסים שחקן וירטואלי עם `npx tsx scripts/room-bot.ts <קוד>`, ובודקים את התצוגה ב-375px.
- [ ] **Step 9: Commit** בנפרד: `feat(design): פיד קבוצה עם תגובות`, `feat(design): חברים וקבוצה`.

### Task 10: ניקוי שאריות

**Files:** `src/styles/index.css`, `src/content/topics.ts`

- [ ] **Step 1:** `grep -rn "var(--t-\|colorVar" src --include=*.tsx`, כולל `features/social`. מצפים לאפס תוצאות. אם יש, לחזור למשימה 8 או 9.
- [ ] **Step 2:** להסיר את `--t-*` ואת `--color-t-*` מ-`index.css` ואת השדה `colorVar` מ-`TopicMeta`. אחרי משימה 9 כבר אין להם משתמשים גם ב-social.
- [ ] **Step 3:** `npm run typecheck && npm test` → PASS.
- [ ] **Step 4: Commit** `refactor(design): הסרת צבעי נושא`.

### Task 11: בדיקה סופית ובקשת אישור

- [ ] **Step 1: בדיקות אוטומטיות.** `npm run typecheck && npm test && npm run content:validate && npm run build` → הכול עובר.
- [ ] **Step 2: בדיקה חזותית.** בתצוגה המקדימה (`lashonplay-alt`, פורט 5180, מה-worktree), מעבר על: בית, שאלה (נכון ושגוי), משוב, תרגול, התקדמות, ניבים, כרטיסייה, חיבור, דף חזרה (כולל הדפסה), חברים, קבוצה, פיד. כל מסך נבדק ב-375 ו-1280, בבהיר ובכהה, ובית גם בגודל טקסט xl. מצבים מיוחדים: משתמש חדש, וזמן מדומה של 2 ימים לפני המבחן. מצלמים את המסכים.
- [ ] **Step 3: ניקיון שפה.** `grep -rnE "\b(Submit|Next|Loading|Error)\b" src --include=*.tsx` → אפס טקסט UI באנגלית.
- [ ] **Step 4: עדכון מסמכים.** לעדכן את `DESIGN_SYSTEM.md` לפי מה שהשתנה תוך כדי. לעדכן ב-`docs/screenshots/` רק בצילומים שאינם מכילים טקסט מהחוברת (הריפו ציבורי).
- [ ] **Step 5: עצירה לאישור.** להציג למשתמש את הצילומים ולבקש אישור, בנפרד, ל-(א) merge ו-push ל-`main` מחשבון SR-K33 ול-(ב) פריסה. הפריסה נעשית רק מ-worktree נקי של הקומיט המאושר, עם `--global-config C:\dev\lashonplay\.vercel-cli`.

---

## שאלות פתוחות למשתמש (לא חוסמות את משימות 1–3)

1. **במחשב:** להשאיר סרגל צד (כפי שאושר ב-DESIGN_SYSTEM) או לעבור לסרגל עליון עם לשוניות מסומנות בקו? ברירת המחדל בתוכנית: סרגל צד שקט.
2. **XP ורמה בכותרת העליונה:** להשאיר כטקסט שקט (ברירת המחדל) או להסתיר מהבית לגמרי?
