/**
 * upload-official — מעלה את השאלון הרשמי מ-content/private/official-sample-2026.json לטבלה official_items (§6א).
 * הרצה: npx tsx scripts/upload-official.ts --dry-run   (בודק ומדפיס בלבד; לא צריך מפתח ולא פונה לשרת)
 *        npx tsx scripts/upload-official.ts            (דורש SUPABASE_SERVICE_ROLE_KEY ב-.env.local — רק באישור המשתמש!)
 * שאלה  → { id, kind:'question',     payload: השאלה; explanation רק אם אין לו explanationBatch או שהוא אושר }
 * נושא  → { id, kind:'essay_prompt', payload: הנושא }
 *        npx tsx scripts/upload-official.ts --grant-group <קוד הזמנה או מזהה קבוצה>   (מעלה, ואז מסמן לקבוצה official_access=true)
 *        npx tsx scripts/upload-official.ts [--grant-group <קוד>] --sql <קובץ מחוץ לריפו>   (בלי מפתח: SQL להרצה ב-supabase db query --linked -f)
 * מפתח service_role נקרא רק כאן (צד שרת) ולעולם לא נכנס לקוד הלקוח.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { EssayPrompt, Question } from '../src/content/schema';

const REPO = join(import.meta.dirname, '..');
const DRY = process.argv.includes('--dry-run');
const gi = process.argv.indexOf('--grant-group');
const GRANT = gi > 0 ? process.argv[gi + 1]?.trim() : undefined;
if (gi > 0 && (!GRANT || GRANT.startsWith('--'))) {
  console.error('✖ --grant-group דורש קוד הזמנה או מזהה קבוצה');
  process.exit(1);
}
const PACK = join(REPO, 'content', 'private', 'official-sample-2026.json');

const envPath = join(REPO, '.env.local');
const fileEnv: Record<string, string> = existsSync(envPath)
  ? Object.fromEntries(
      readFileSync(envPath, 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.includes('=') && !l.trimStart().startsWith('#'))
        .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^"(.*)"$/, '$1')]),
    )
  : {};
const env = (k: string) => process.env[k] ?? fileEnv[k];

if (!existsSync(PACK)) {
  console.error(`✖ הקובץ הפרטי חסר: ${PACK}`);
  process.exit(1);
}
type O = Record<string, unknown>;
const pack = JSON.parse(readFileSync(PACK, 'utf8').replace(/^﻿/, '')) as { questions?: O[]; essayPrompts?: O[] };

interface Row {
  id: string;
  kind: 'question' | 'essay_prompt';
  payload: O;
  updated_at: string;
}
const now = new Date().toISOString();
const rows: Row[] = [];
const problems: string[] = [];
let withExplanation = 0;
let heldExplanation = 0;

for (const raw of pack.questions ?? []) {
  const { explanationBatch, explanationVerification, ...q } = raw;
  const approved = !explanationBatch || (explanationVerification as O | undefined)?.status === 'verified';
  if (q.explanation && !approved) {
    delete q.explanation;
    heldExplanation++;
  }
  if (q.explanation) withExplanation++;
  // אותה העשרה שהלקוח עושה בטעינה — כדי לוודא שהשאלה תעבור שם
  const check = Question.safeParse({ ...q, origin: 'official', source: { tier: 'official', name: 'official' }, verification: { status: 'verified' } });
  if (!check.success) {
    problems.push(`שאלה ${String(q.id)} לא עוברת סכמה — דילוג`);
    continue;
  }
  rows.push({ id: String(q.id), kind: 'question', payload: q, updated_at: now });
}
for (const p of pack.essayPrompts ?? []) {
  const check = EssayPrompt.safeParse({ ...p, source: { tier: 'official', name: 'official' }, verification: { status: 'verified' } });
  if (!check.success) {
    problems.push(`נושא ${String(p.id)} לא עובר סכמה — דילוג`);
    continue;
  }
  rows.push({ id: String(p.id), kind: 'essay_prompt', payload: p, updated_at: now });
}

const nQ = rows.filter((r) => r.kind === 'question').length;
const nE = rows.filter((r) => r.kind === 'essay_prompt').length;
for (const r of rows) console.log(`  ${r.kind === 'question' ? 'שאלה' : 'נושא'}  ${r.id}${r.payload.explanation ? '  (+הסבר)' : ''}`);
console.log(`\n${nQ} שאלות + ${nE} נושאי חיבור · הסברים: ${withExplanation} נכללים, ${heldExplanation} מוחזקים (טרם אושרו)`);
for (const p of problems) console.log('⚠ ' + p);

if (DRY) {
  if (GRANT) console.log(`(dry-run) הייתה מאושרת הקבוצה: ${GRANT}`);
  console.log('✔ dry-run — לא נשלח דבר לשרת');
  process.exit(problems.length ? 1 : 0);
}

// --sql <קובץ>: כותב את ההעלאה (ואת אישור הקבוצה) כ-SQL, להרצה ב-`supabase db query --linked -f` —
// בלי מפתח service_role על המחשב. הקובץ מכיל טקסט רשמי: לכתוב אותו מחוץ לריפו ולמחוק אחרי ההרצה.
const si = process.argv.indexOf('--sql');
if (si > 0) {
  const out = process.argv[si + 1];
  if (!out || out.startsWith('--')) {
    console.error('✖ --sql דורש נתיב לקובץ');
    process.exit(1);
  }
  if (problems.length) process.exit(1);
  const tag = '$lp_official$';
  const lit = (s: string) => {
    if (s.includes(tag)) throw new Error('payload contains the dollar-quote tag');
    return `${tag}${s}${tag}`;
  };
  const values = rows.map((r) => `  (${lit(r.id)}, ${lit(r.kind)}, ${lit(JSON.stringify(r.payload))}::jsonb, now())`).join(',\n');
  let sql = `begin;\ninsert into public.official_items (id, kind, payload, updated_at) values\n${values}\non conflict (id) do update set kind = excluded.kind, payload = excluded.payload, updated_at = excluded.updated_at;\n`;
  if (GRANT) {
    const col = /^[0-9a-f-]{36}$/i.test(GRANT) ? 'id::text' : 'invite_code';
    const val = col === 'id::text' ? GRANT : GRANT.toUpperCase();
    sql += `do $g$ begin\n  if (select count(*) from public.study_groups where ${col} = ${lit(val)}) <> 1 then raise exception 'group not found: ${val.replace(/'/g, '')}'; end if;\nend $g$;\nupdate public.study_groups set official_access = true where ${col} = ${lit(val)};\n`;
  }
  sql += 'commit;\n';
  writeFileSync(out, sql, 'utf8');
  console.log(`✔ נכתב ${out} (${rows.length} פריטים${GRANT ? ` + אישור קבוצה ${GRANT}` : ''}) — להריץ ואז למחוק`);
  process.exit(0);
}

const url = env('SUPABASE_URL') ?? env('VITE_SUPABASE_URL');
const key = env('SUPABASE_SERVICE_ROLE_KEY');
if (!url || !key) {
  console.error('✖ חסרים SUPABASE_SERVICE_ROLE_KEY ו/או כתובת Supabase ב-.env.local');
  process.exit(1);
}
const admin = createClient(url, key, { auth: { persistSession: false } });
const { error } = await admin.from('official_items').upsert(rows, { onConflict: 'id' });
if (error) {
  console.error(`✖ ההעלאה נכשלה: ${error.message}`);
  process.exit(1);
}
console.log(`✔ הועלו ${rows.length} פריטים ל-official_items`);

// --grant-group <קוד הזמנה או מזהה קבוצה>: מאשר לקבוצה לקרוא את השאלון (official_access)
if (GRANT) {
  const col = /^[0-9a-f-]{36}$/i.test(GRANT) ? 'id' : 'invite_code';
  const val = col === 'id' ? GRANT : GRANT.toUpperCase();
  const { data, error: gErr } = await admin.from('study_groups').update({ official_access: true }).eq(col, val).select('id, name');
  if (gErr || !data?.length) {
    console.error(`✖ אישור הקבוצה נכשל: ${gErr?.message ?? 'לא נמצאה קבוצה'}`);
    process.exit(1);
  }
  console.log(`✔ הקבוצה "${String(data[0]!.name)}" אושרה לשאלון הרשמי`);
}
