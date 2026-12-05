# ARCHITECTURE — LashonPlay

> עודכן 30.11.2026 · אושר · **ראו §0 — המימוש בפועל ב-P0** (גובר על סעיפים שמתארים את P1)

---

## 0. המימוש בפועל — P0 (30.11.2026)

**P0 הוא local-first, בלי שרת.** Supabase נכנס ב-P1 (התחברות, סנכרון, חברתי). כך המערכת שמישה מיד ובלי חשבונות.

| נושא | P0 בפועל |
|---|---|
| מיקום | `C:\dev\lashonplay` (מחוץ ל-Google Drive) |
| גרסאות | React 19.3 · TypeScript 7.0 · Vite 8.4 · Tailwind 4.3 (`@tailwindcss/vite`) · React Router 8.5 · Motion 14 · Zustand 5 · Zod 4 · Vitest 5 · lucide-react · גופנים מקומיים (`@fontsource-variable`: Rubik, Assistant, Noto Serif Hebrew) |
| תוכן | `content/research/*.json` (תוצרי מחקר) + `idioms.base.json` (149 רשמיים) → `scripts/content-build.ts` → `generated/bundle.json` → מיובא לבנדל |
| תוכן רשמי מילולי | `content/private/*.json` (**gitignored**) — נטען דרך `import.meta.glob` רק אם קיים מקומית. בגרסה שתיפרס מ-Git הוא לא יופיע |
| מצב משתמש | Zustand + `persist` ל-localStorage (`lashonplay-progress`): פרופיל, הגדרות, XP, רצפים, מצב SRS לכל מושג, היסטוריית ניסיונות (עד 3,000), טיוטות חיבור |
| מנוע | `src/engine/`: `srs.ts` (SRS מבוסס ביטחון + דחיסה לפי תאריך המבחן), `session.ts` (בניית סשנים: מותאם/נושא/טעויות/מיפוי/רשמי/ספרינט/מילות קישור), `idioms.ts` (מחוללי שאלות ניבים), `scoring.ts`, `progress.ts` |
| בדיקות | `src/engine/engine.test.ts` (20 בדיקות) · `scripts/content-validate.ts` |
| גודל | ~1.2MB JS (~300KB gzip) — התוכן בבנדל. פיצול קוד מתוכנן |

**מעבר ל-P1:** ה-store המקומי ממופה לטבלאות §5 (`item_states`, `attempts`, `profiles`, `essays`); בהתחברות ראשונה — העלאת ההתקדמות המקומית. תוכן: אם האפליקציה המשותפת תהיה פרטית (מוזמנים בלבד), אפשר להשאיר אותו בבנדל; אחרת — מעבר לטבלה מוגנת (§4).

## 1. סקירה

```
┌─────────────────────────── דפדפן (PWA, RTL) ────────────────────────────┐
│  React + TS + Vite + Tailwind                                            │
│  ┌──────────┐ ┌───────────────┐ ┌──────────────┐ ┌───────────────────┐   │
│  │ UI/Router│ │ Game engines  │ │ Adaptive     │ │ Offline store     │   │
│  │          │ │ (question     │ │ scheduler    │ │ IndexedDB: content│   │
│  │          │ │  types)       │ │ (SRS+weights)│ │ bundle + outbox   │   │
│  └────┬─────┘ └──────┬────────┘ └──────┬───────┘ └─────────┬─────────┘   │
│       └──────── TanStack Query ─────────┴──── supabase-js ──┘             │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ HTTPS / WebSocket
┌───────────────────────────────▼──────────── Supabase ────────────────────┐
│ Auth (magic link / Google)   Postgres + RLS   Realtime (Broadcast +      │
│                              RPC functions     Presence, rooms)           │
│ Storage (פרטי: חבילת תוכן)    Edge Functions (P2: משוב AI לחיבור)          │
└───────────────────────────────▲──────────────────────────────────────────┘
                                │ seed/publish (CI, service key בסוד)
┌───────────────────────────────┴───── GitHub (ריפו פרטי) ────────────────┐
│ content/*.json ─ Zod validate ─ build bundle ─ publish   │  Vercel deploy │
└──────────────────────────────────────────────────────────────────────────┘
```

**החלטה מרכזית:** **תוכן כקוד** (ריפו, סקירה ב-PR) + **נתוני משתמש ב-Supabase**. התוכן מפורסם לטבלה מוגנת ונשמר במטמון מקומי — תרגול מהיר ואופליין, בלי CMS.

---

## 2. טכנולוגיות

| שכבה | בחירה | למה |
|---|---|---|
| Build | **Vite** + React 18 + **TypeScript strict** | לפי הדרישה |
| עיצוב | **Tailwind CSS** + CSS variables לטוקנים | בהיר/כהה דרך משתנים; מאפיינים לוגיים ל-RTL |
| רכיבי בסיס נגישים | **Radix UI primitives** (Dialog, Tabs, RadioGroup, Toast) | נגישות מובנית, ללא עיצוב כפוי, תומך `dir` |
| אנימציה | **Motion** (framer-motion) | springs, layout animations, `useReducedMotion` |
| ניתוב | **React Router** | סטנדרטי, lazy routes |
| נתוני שרת | **TanStack Query** | מטמון, ניסיונות חוזרים, אופטימיות |
| מצב מקומי | **Zustand** | מצב סשן/משחק פשוט |
| סכמות | **Zod** | תוכן + טפסים + תשובות RPC; טיפוסים נגזרים |
| אופליין | **vite-plugin-pwa** (Workbox) + **idb-keyval / Dexie** | התקנה, מטמון, תור סנכרון |
| Backend | **Supabase**: Postgres, Auth, Realtime, Storage, Edge Functions | לפי הדרישה |
| בדיקות | **Vitest**, **Testing Library**, **Playwright** (מובייל, RTL) | |
| איכות | ESLint, Prettier, `tsc --noEmit` ב-CI | |
| CI/CD | **GitHub Actions** + **Vercel** (Preview לכל PR) | |
| עורך חיבור | `<textarea>` מעוצב (MVP) → TipTap (P2, אם צריך עיצוב) | פשטות ו-RTL אמין |

---

## 3. מבנה הריפו

```
lashonplay/
├─ CLAUDE.md, PRD.md, ROADMAP.md, CONTENT_MAP.md, ARCHITECTURE.md, DESIGN_SYSTEM.md
├─ .gitignore  .env.example
├─ materials/                 ⛔ gitignored — PDF מקוריים
├─ content/                   תוכן כקוד (ראו CONTENT_MAP §8.6)
│  ├─ schema/                 Zod schemas (משותף לאפליקציה ולסקריפטים)
│  ├─ exams/biu-hebrew-l1/…
│  └─ private/                ⛔ gitignored
├─ scripts/
│  ├─ content-validate.ts     ולידציה + בדיקות שלמות (מזהים, מקורות, מסיחים)
│  ├─ content-build.ts        מאחד לחבילה אחת עם content_version (hash)
│  └─ content-publish.ts      מעלה ל-Supabase (service key — רק ב-CI/מקומי)
├─ supabase/
│  ├─ migrations/             SQL
│  ├─ functions/              Edge Functions (P2)
│  └─ seed.sql
├─ src/
│  ├─ app/                    providers, router, layout
│  ├─ features/
│  │  ├─ practice/            סשן, "המשך"
│  │  ├─ idioms/              כרטיסיות, מפה
│  │  ├─ simulation/
│  │  ├─ essay/
│  │  ├─ rooms/               לובי, משחק חי, פודיום
│  │  ├─ social/              קבוצות, דירוג
│  │  ├─ profile/
│  │  └─ gamification/        XP, רמות, רצפים, הישגים
│  ├─ engine/
│  │  ├─ question-types/      רשומה: type → {Renderer, grade(), schema}
│  │  ├─ scheduler/           SRS + בחירה אדפטיבית
│  │  └─ scoring/             XP, ציון סימולציה
│  ├─ content/                טעינה, מטמון, שאילתות על החבילה
│  ├─ components/ui/          רכיבי מערכת העיצוב
│  ├─ copy/he.ts              כל מחרוזות ה-UI
│  ├─ lib/                    supabase client, utils
│  └─ styles/tokens.css
└─ tests/e2e/
```

---

## 4. צנרת תוכן

```
עריכה ב-content/*.json ─► PR ─► CI: content:validate ─► merge ─► content:build ─► content:publish
                                                                                       │
                     Supabase: content_bundles (version, json, published_at) ◄────────┘
                                         │ RLS: authenticated read
                     לקוח: מוריד את הגרסה האחרונה ─► IndexedDB ─► תרגול אופליין
```

**בדיקות `content:validate`:**
- כל פריט עובר את סכמת Zod; מזהים ייחודיים ויציבים (מזהה שנמחק → שגיאה; יש לסמן `retired`).
- לכל פריט `source` תקין שקיים ב-`sources.json`.
- `correct` מצביע על אפשרות קיימת; לשאלה רשמית — יש `officialAnswerText` שתואם לטקסט האפשרות.
- 149 ניבים בדיוק עם `officialNo` 1–149.
- מסיחי כתיב נבדקים מול רשימת "צמדים תקינים" (ראיה/ראייה וכו').
- פריט `verified` ששונה — חייב לחזור ל-`needs_review` (השוואה ל-hash קודם).

**למה טבלה ולא חבילה בתוך ה-JS:** כדי שהתוכן לא יהיה ציבורי לכל מי שיש לו את ה-URL (שאלת הזכויות). אם יאושר שהתוכן פומבי — אפשר לפשט ולשים בבנדל.

---

## 5. מודל נתונים (Postgres)

> תוכן = `content_bundles` בלבד. כל השאר = נתוני משתמש. מפתחות זרים לתוכן הם מחרוזות (`item_id`).

```sql
-- פרופיל
profiles(id uuid pk → auth.users, display_name text, avatar text,
         address_form text check in ('f','m','plural'),
         xp int default 0, level int default 1,
         streak_current int, streak_best int, streak_last_day date, streak_freezes int,
         daily_goal int default 1, settings jsonb, created_at)

-- תוכן
content_bundles(version text pk, exam_id text, payload jsonb, published_at timestamptz)

-- תרגול
practice_sessions(id uuid pk, user_id, mode text  -- 'practice'|'diagnostic'|'simulation_a'|'simulation_full'|'official'|'review'|'room'
                  , topic text, started_at, ended_at, content_version text, summary jsonb)
attempts(id bigserial pk, user_id, session_id, item_id text, answer jsonb,
         is_correct bool, confidence smallint check (confidence in (1,2,3)),
         response_ms int, content_version text, created_at)
item_states(user_id, item_id text, -- SRS (FSRS-lite)
            stability real, difficulty real, due_at timestamptz,
            reps int, lapses int, last_confidence smallint, mastery smallint,
            primary key (user_id, item_id))
skill_states(user_id, skill_id text, mastery real, attempts int, updated_at,
             primary key (user_id, skill_id))   -- skill = topic/subtopic
simulations(id uuid pk, user_id, session_id, blueprint_version text,
            score_part_a real, section_scores jsonb, essay_self_score real, created_at)

-- חיבור
essays(id uuid pk, user_id, prompt_id text, body text, word_count int,
       time_spent_s int, task_words jsonb, outline jsonb, self_check jsonb,
       ai_feedback jsonb null, status text, updated_at)

-- גיימיפיקציה
xp_events(id bigserial, user_id, amount int, reason text, ref_id text, created_at)
achievements(id text pk, title text, description text, rule jsonb)   -- מוגדר בקוד, משוכפל לטבלה
user_achievements(user_id, achievement_id, earned_at, primary key(user_id, achievement_id))

-- חברתי
study_groups(id uuid pk, name text, invite_code text unique, owner_id, created_at)
group_members(group_id, user_id, role text, joined_at, primary key(group_id,user_id))
-- דירוג: VIEW על xp_events בשבוע הנוכחי, מסונן לחברי קבוצה

-- חדרים בזמן אמת
rooms(id uuid pk, code char(6) unique, host_id, status text -- 'lobby'|'question'|'reveal'|'finished'
      , config jsonb, item_ids text[], current_index int,
      question_started_at timestamptz, created_at, expires_at)
room_players(room_id, user_id, nickname text, score int default 0, joined_at,
             primary key(room_id,user_id))
room_answers(room_id, user_id, item_index int, answer jsonb, is_correct bool,
             points int, answered_at timestamptz default now(),
             primary key(room_id,user_id,item_index))

-- איכות תוכן
content_reports(id uuid pk, user_id, item_id text, content_version text,
                reason text, note text, status text, created_at)
```

### RLS (עיקרון)
- `profiles`, `attempts`, `item_states`, `essays`… — משתמש רואה וכותב **רק את שלו** (`user_id = auth.uid()`).
- `profiles` של חברי קבוצה — קריאה של שדות ציבוריים בלבד (דרך VIEW).
- `content_bundles` — קריאה ל-`authenticated` בלבד; כתיבה רק `service_role`.
- `rooms`/`room_players` — קריאה לחברי החדר; **אין INSERT ישיר ל-`room_answers`** — רק דרך RPC.
- `xp_events` — כתיבה רק דרך RPC/trigger (למנוע זיוף XP בדירוג).

---

## 6. חדרים ותחרות בזמן אמת

**ערוץ:** `room:{code}` ב-Supabase Realtime.
- **Presence** — מי בלובי/מחובר.
- **Broadcast** — אירועי משחק מהמארח: `question_start {index, server_ts}`, `reveal`, `leaderboard`, `finished`.
- **Postgres** — מקור האמת לניקוד.

```
מארח            שרת (RPC)                     משתתפים
 │ create_room() ─► rooms(code)                  │
 │◄───── code ───┘                               │
 │                       join_room(code) ◄───────┤
 │ start_question(i) ─► question_started_at=now()│
 │ broadcast question_start ────────────────────►│ מציגים שאלה + טיימר
 │                       submit_answer(code,i,a) ◄┤
 │                       ├ בודק: בזמן? פעם אחת?   │
 │                       ├ נכון? (מול חבילת התוכן בשרת)
 │                       └ points = נכון ? 500 + 500·(1 − t/T) : 0
 │ reveal(i) ─► broadcast reveal + leaderboard ──►│
 │ …                                              │
 │ finish() ─► podium, xp_events                  │
```

- **זמן נמדד בשרת** (`now() - question_started_at`), לא בלקוח.
- התשובות הנכונות לא נשלחות ללקוחות לפני `reveal`.
- התנתקות: המשתתף חוזר עם אותו `user_id` → מצבו נטען מהטבלאות.
- אורח בלי חשבון (P2) — Anonymous Sign-in של Supabase.
- תפוגה: חדר נמחק אחרי 24 שעות (cron / pg_cron).

---

## 7. מנוע התאמה ותזמון

### 7.1 SRS לפריטים (ניבים, כללי כתיב)
גרסה מפושטת של FSRS/SM-2 שמשלבת **ביטחון**:

| תוצאה | השפעה |
|---|---|
| נכון + בטוח | מרווח × 2.5 |
| נכון + חושב | מרווח × 1.8 |
| נכון + מנחש | מרווח × 1.0 (לא נחשב לשליטה) |
| שגוי + מנחש | מרווח → 10 דק' |
| **שגוי + בטוח** | מרווח → 10 דק', `lapses++`, **סימון "תפיסה שגויה"** |

**מרווחים דחוסים לפני המבחן:** המרווח המקסימלי מוגבל ל-`(יום המבחן − היום) / 2` — כדי שכל פריט יחזור לפחות פעמיים לפני 13.12.
**"נשלט"** = 3 תשובות נכונות ברצף, אחרונה בביטחון "בטוח", במרווח ≥ 1 יום.

### 7.2 בחירת "המשך"
```
priority(item) = due_boost + misconception_boost
               + exam_weight(topic) × (1 − mastery(skill))
               + novelty (אם יש מקום בסשן)
```
`exam_weight` מ-`blueprint.json` (ניבים 15, שיבושים 15, כתיב 10, פיסוק 10, חיבור 50 — חיבור מנותב לתרגול חיבור נפרד).
סשן: 60% פריטים שהגיע זמנם/טעויות · 30% נושא חלש · 10% חדש.

### 7.3 ציון סימולציה
`score_A = Σ_section weight_section × (correct_section / total_section)` → מנורמל ל-50.
ציון מלא = `score_A + essay_self_score (0–50)` — מוצג תמיד עם הערה "הערכה, לא ציון רשמי".

---

## 8. אופליין וסנכרון

- חבילת התוכן ב-IndexedDB, גרסה נבדקת בפתיחה.
- ניסיונות נכתבים קודם ל-**outbox** מקומי ומסונכרנים ב-batch (`upsert` עם מזהה לקוח — אידמפוטנטי).
- SRS מחושב בלקוח ונשמר בשרת; קונפליקט → האחרון לפי `updated_at`.
- חדרים וחברתי — דורשים רשת (מוצג מצב "לא מחובר").

---

## 9. סביבות ופריסה

| סביבה | Supabase | Vercel | ענף |
|---|---|---|---|
| local | `supabase start` (Docker) או פרויקט dev | `vite dev` | — |
| preview | פרויקט dev | Preview לכל PR | feature/* |
| prod | פרויקט prod | Production | main |

- משתני סביבה: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (לקוח, ציבורי בכוונה, מוגן ע"י RLS). `SUPABASE_SERVICE_ROLE_KEY` — **רק** ב-GitHub Secrets לסקריפט הפרסום.
- מיגרציות: `supabase db push` מ-CI ל-prod אחרי merge.
- `.env.example` בריפו; `.env.local` מחוץ לריפו.

> ⚠️ **מיקום הריפו:** התיקייה הנוכחית נמצאת בתוך Google Drive ("מחשבים אחרים") ובנתיב עברי. `node_modules` (עשרות אלפי קבצים) ייצור סנכרון כבד ועלול לשבש כלים. **המלצה:** ריפו ב-`C:\dev\lashonplay`, וחומרי המקור נשארים כאן או מועתקים ל-`materials/` (מוחרג).

---

## 10. אבטחה ופרטיות

- RLS בכל טבלה; בדיקות אוטומטיות למדיניות (pgTAP או בדיקות אינטגרציה).
- ניקוד, XP ודירוג — רק דרך RPC (`security definer` עם בדיקות).
- אין טקסט חומרי לימוד בבנדל הציבורי (ראו §4).
- מינימום מידע אישי; אפשרות מחיקת חשבון מלאה.
- Rate limit על `join_room` ו-`submit_answer` (ברמת פונקציה).
- Content-Security-Policy ב-Vercel.

---

## 11. בדיקות

| סוג | מה | כלי |
|---|---|---|
| יחידה | SRS, ניקוד, בחירה אדפטיבית, grade() לכל סוג שאלה | Vitest |
| תוכן | סכמה, שלמות, 149 ניבים, תשובון | `content:validate` |
| רכיבים | מנוע שאלה, משוב, ביטחון, RTL | Testing Library |
| E2E | סשן מלא, סימולציה, חדר עם 2 דפדפנים | Playwright (375px, `he-IL`) |
| נגישות | axe בכל מסך | @axe-core/playwright |
| RLS | משתמש A לא רואה נתוני B | בדיקות SQL |

---

## 12. הרחבה עתידית

- **מבחנים נוספים:** כל פריט נושא `examId`; `blueprint.json` למבחן; מסך בחירת מבחן. אין קוד ספציפי ל-בר־אילן מחוץ ל-`content/exams/biu-hebrew-l1/`.
- **סוגי שאלות:** רשומה `questionTypes[type] = { schema, Renderer, grade }` — הוספת סוג = קובץ אחד.
- **שפות:** מחרוזות UI מרוכזות ב-`copy/` — מוכן ל-i18n אם יידרש.
- **ממשק Admin:** קורא וכותב את אותה סכמת Zod; יכול להחליף בעתיד את "תוכן כקוד" בטבלאות.
- **AI:** Edge Function מבודדת עם חוזה Zod; ניתנת להחלפה/כיבוי.

---

## 13. רישום החלטות (ADR)

| # | החלטה | חלופות שנשקלו | נימוק | סטטוס |
|---|---|---|---|---|
| 1 | תוכן כקוד (JSON בריפו + build + validate) | CMS בטבלאות | סקירה ב-PR, אפס CMS | **מומש** (ב-P0 בבנדל; טבלה מוגנת — ב-P1 לפי החלטת פרטיות) |
| 2 | Realtime Broadcast+Presence, ניקוד ב-RPC | Postgres Changes בלבד · שרת WebSocket ייעודי | השהיה נמוכה + מניעת רמאות בלי שרת נוסף | מוצע |
| 3 | SRS מבוסס ביטחון עם מרווחים דחוסים למבחן | SM-2 קלאסי · FSRS מלא | תואם דרישת הביטחון ולו"ז של 13 יום | מוצע |
| 4 | PWA ולא אפליקציה נייטיב | React Native | לו"ז; דרישה ל-WEB | מוצע |
| 5 | קבוצות לימוד בקוד הזמנה במקום מערכת חברים | בקשות חברות | פשוט, מתאים לקבוצת לימוד | מוצע |
| 6 | Radix + Tailwind ולא ספריית רכיבים מעוצבת | MUI · Chakra | שליטה מלאה בשפה העיצובית, נגישות, RTL | מוצע |
| 7 | **P0 local-first** (localStorage), Supabase רק ב-P1 | Supabase מהיום הראשון | שמיש מיד בלי חשבונות; התחברות הוגדרה P1 ע"י בעל המוצר | **מאושר ומומש** |
| 8 | תוכן רשמי מילולי ב-`content/private` (gitignored) + `import.meta.glob` | העתקה לבנדל | עמידה בהנחיה "לא לפרסם חומר מוגן ללא אישור" | **מומש** |
| 9 | ריפו ב-`C:\dev\lashonplay` | פיתוח בתוך Google Drive | `node_modules` ונתיב עברי שוברים סנכרון וכלים | **מומש** (העברת קובצי המקור — ממתינה לאישור) |
| 10 | P0 בלי Radix — רכיבים נגישים ידניים (role/aria, מקלדת) | Radix | מעט רכיבים מורכבים ב-P0; Radix ייכנס עם דיאלוגים מורכבים | **מומש** |
| 11 | **התחברות בכינוי בלבד** (Supabase Anonymous Sign-in) | מייל+סיסמה · קישור קסם | החלטת בעל המוצר (30.11): הכי מהיר להצטרפות. מחיר: ההתקדמות קשורה למכשיר/דפדפן אחד; ניקוי דפדפן = משתמש חדש | **מאושר** |
| 12 | דירוג מבוסס `report_progress` (XP מדווח מהמכשיר, תקרה 2,000 לקריאה) | XP מחושב כולו בשרת | התאמה ל-local-first; קבוצת חברים — סיכון רמאות נמוך | **מומש** |
| 13 | חדרים: שאלות נבנות מהמאגר בלקוח, **מפתחות התשובה בטבלה `room_keys` בלי גישת קריאה**; ניקוד ב-RPC לפי זמן שרת; Realtime (postgres_changes) + ריענון גיבוי כל 3 שנ' | שרת WebSocket ייעודי | בלי שרת נוסף; עמיד לניתוקים | **מומש** |
| 14 | במשחק המשותף — רק שאלות `verified`/`source_verified`, בלי השאלון הרשמי | כל המאגר | מדיניות תוכן וזכויות | **מומש** |
| 15 | **חשבון = שם משתמש + סיסמה** (מייל סינתטי `u<hex>@users.lashonplay.invalid`, אישור מייל כבוי); משתמש בכינוי ממיר את עצמו לחשבון באותו מזהה | מייל אמיתי · קוד שחזור | החלטת בעל המוצר. מחיר: אין שחזור סיסמה במייל | **מומש** |
| 16 | **סנכרון התקדמות**: `user_progress` (jsonb, RLS — כל אחד רק את שלו). בהתחברות — השרת גובר; בחשבון חדש — המקומי עולה; ביציאה — שמירה וניקוי המכשיר | סנכרון ברמת רשומה | פשוט ואמין לקבוצת חברים; "סנכרון מורכב" נשאר P2 | **מומש** |
| 17 | עמוד קבוצה: `group_leaderboard` מורחב (התקדמות לפי נושא, מוכנות, פעיל לאחרונה, בעלים); משחקי קבוצה גלויים לכל החברים | — | — | **מומש** |
| 18 | **הקשחה (סקירת אבטחה 30.11)**: `set_username` מאמת שהשם תואם למייל הסינתטי של החשבון המחובר ושאינו אנונימי; עמודת `username` חסומה לקריאה (הרשאת עמודות) — חברי קבוצה רואים רק כינוי וסטטיסטיקות; סנכרון לא מעביר התקדמות מקומית של חשבון אחר לחשבון חדש | — | מניעת תפיסת שמות, חשיפת חצי מפרטי ההתחברות, ודליפה בין חשבונות במכשיר משותף | **מומש ונבדק** |
| 19 | **חבילת מעורבות (30.11, מיגרציות 0004–0006)**: פיד פעילות + תגובות אימוג'י + "יאללה, נתרגל" (פעם ביום לחבר); **אתגר יומי** — אותן 5 שאלות לכל הקבוצה (הראשון שנכנס קובע; מפתחות בטבלה חסומה, בדיקה בשרת, ניסיון אחד ליום, יום לפי שעון ישראל); **דו־קרב לא בזמן אמת** — 10 שאלות זהות, 3 ימים לשחק, תוצאת היריב נחשפת רק אחרי ששיחקת; **משחק חי משודרג** — מצב הישרדות, בונוס רצף (עד +250), גרף תשובות אחרי חשיפה, צלילים (WebAudio, ניתן לכיבוי). `emit_event` פנימי בלבד (ללא הרשאת הרצה ללקוח); "ניצחון במשחק החי" נרשם רק למקום ראשון יחיד עם ניקוד > 0 | משחק חי בלבד | עניין יומיומי גם כשלא כולם מחוברים יחד; המפתחות לא נחשפים לפני משחק | **מומש ונבדק** (26 בדיקות שרת) |
| 20 | **ניסוח שאלות ניטרלי**: שאלות משותפות לכולם (חדרים, אתגר, דו־קרב), לכן ניסוח סתמי ("איזה משפט תקין?") במקום פנייה ברבים; מנורמל ב-`content-build` (ומתריע על פנייה ברבים שנשארה). נושאי החיבור שומרים על לשון המבחן ("מה דעתכם") — כי זה מה שמתרגלים לפענח | פנייה מגדרית לפי משתמש | השאלות נבנות פעם אחת ומשותפות; ההחלטה להסיר פנייה ברבים | **מומש** |
| 21 | **סקירת אבטחה לחבילת המעורבות (30.11)**: (א) תוקן — `daily_results` חסומה לקריאה ישירה (מיגרציה 0007), גישה רק דרך `daily_board` (בלי תשובות); (ב) **סיכון מקובל** — שאלות ומפתחות לאתגר/דו־קרב נבנים בלקוח (כמו בחדרים, ADR 13): המאגר עם התשובות ממילא בבנדל הציבורי, כך שסודיות בשרת מונעת רק רמאות מזדמנת; (ג) **סיכון מקובל** — זמן המענה (שובר שוויון) מדווח מהלקוח. בקבוצת חברים ללא פרסים — לא מצדיק בנק שאלות בשרת. לשקול מחדש אם יהיו פרסים או משתמשים זרים | בנק שאלות ומדידת זמן בשרת | עלות מול סיכון נמוך | **מתועד** |
| 22 | **השאלון הרשמי מהשרת (5.12)**: הטקסט המילולי בטבלה `official_items` (RLS: רק חשבון קבוע, לא אנונימי, שחבר בקבוצה עם `official_access` — דגל שרק service_role מדליק). הלקוח: `src/content/official.ts` (store `lashonplay-official`, נשמר רק כשהמקור הוא השרת) + `useOfficialPackSync` — טוען אחרי התחברות לחשבון קבוע, מוחק ביציאה/מעבר חשבון/ביטול הרשאה, וכל כישלון שקט. קובץ מקומי (`content/private`, דרך `import.meta.glob`) גובר בהרצה מקומית. **הבנדל הציבורי נקי רק כשבונים בלי `content/private`**: בבנייה מקומית הגלוב מכניס את הקובץ ל-`dist`; ב-Vercel הבנייה רצה בענן על מקור שלא כולל את התיקייה (`.vercelignore`) — נבדק: בנייה בעותק בלי התיקייה עוברת (tsc + vite) ואין ב-`dist` טקסט מהשאלון. לכן לא מעלים `dist` שנבנה מקומית | שאלון בבנדל · קובץ מקומי בלבד (ADR 8) | חברי הקבוצה מתרגלים את השאלון בלי לפרסם אותו | **מומש בלקוח** (המיגרציה וההעלאה ממתינות לאישור) |
