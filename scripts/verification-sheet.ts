/**
 * verification-sheet — גיליון אימות למשתמש לסבב (batch) אחד.
 * הרצה: npx tsx scripts/verification-sheet.ts B1
 * פלט:  materials/books-2026-12-05/אימות-B1.md (פרטי — materials/ ב-.gitignore; כולל שאלות רשמיות)
 * קורא את קובצי המקור (content/research/*.json, content/private/*.json) ולא את הבאנדל — כי פריטים ממתינים מוחזקים מחוצה לו.
 * כל פריט נפתח ב-<!-- item: id --> ומסתיים בשורת החלטה; apply-approvals.ts קורא את הסימונים.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectHashes, DECISION_LINE, ITEM_MARK } from './lib/approvals';

const batch = process.argv[2];
if (!batch || !/^B\d+$/.test(batch)) {
  console.error('שימוש: npx tsx scripts/verification-sheet.ts B1');
  process.exit(1);
}

const REPO = join(import.meta.dirname, '..');
const OUT = join(REPO, 'materials', 'books-2026-12-05', `אימות-${batch}.md`);
type O = Record<string, unknown>;
const readJson = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, ''));
const s = (v: unknown) => (v == null ? '' : String(v));
const arr = <T = O>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const ver = (o: O) => (o.verification ?? {}) as O;

interface Src {
  name?: string;
  locator?: string | null;
  url?: string | null;
}
// גיליון קומפקטי: בשורה הראשית רק ספר + עמוד; הקישורים והיומן המלא בתוך <details>
const srcLine = (x: Src | undefined) => (x ? `${s(x.name)}${x.locator ? `, ${x.locator}` : ''}` : '');

interface Entry {
  group: string;
  id: string;
  title: string;
  body: string[];
}
const entries: Entry[] = [];
const inBatch = (o: O) => s(ver(o).batch) === batch;

function sourceLines(o: O): string[] {
  const out: string[] = [];
  if (o.source) out.push(`- **מקור:** ${srcLine(o.source as Src)}`);
  for (const x of arr<Src>(o.sources)) out.push(`- **מקור:** ${srcLine(x)}`);
  for (const x of arr<Src>(o.alsoSources)) out.push(`- **מקור נוסף:** ${srcLine(x)}`);
  const v = ver(o);
  out.push(`- **סטטוס:** ${s(v.status)}${v.reason ? ` · **למה לא סופי:** ${s(v.reason)}` : ''}`);
  const urls = [o.source as Src | undefined, ...arr<Src>(o.sources), ...arr<Src>(o.alsoSources)].flatMap((x) => (x?.url ? [x.url] : []));
  if (v.note || urls.length) {
    out.push('', '<details><summary>יומן בדיקה וקישורים</summary>', '');
    if (v.note) out.push(s(v.note), '');
    for (const u of urls) out.push(`- ${u}`);
    out.push('', '</details>');
  }
  return out;
}

function questionLines(q: O, ruleTitle: (id: string) => string): string[] {
  const out: string[] = [];
  if (q.ruleId) out.push(`- **כלל:** ${s(q.ruleId)} — ${ruleTitle(s(q.ruleId))}`);
  if (q.retired) out.push('- **הוצאה משימוש (retired)**');
  out.push(`- **שאלה:** ${s(q.prompt)}`);
  if (q.stem) out.push(`- **גזע:** ${s(q.stem)}`);
  if (q.type === 'spot_error') {
    out.push(`- **משפט:** ${s(q.sentence)}`);
    out.push(`- **השגיאה:** "${s(q.errorText)}" ← **התיקון:** "${s(q.fixText)}"`);
  } else {
    for (const o of arr(q.options)) {
      const ok = o.id === q.correct;
      out.push(`  - ${ok ? '✔ **' : ''}(${s(o.id)}) ${s(o.text)}${ok ? '** ← התשובה' : ''}`);
    }
  }
  if (q.explanation) out.push(`- **הסבר:** ${s(q.explanation)}`);
  return out;
}

/* ---- בנקי שאלות ---- */
const RESEARCH = join(REPO, 'content', 'research');
const BANKS: [string, string][] = [
  ['shibbushim.json', 'שיבושים'],
  ['punctuation.json', 'פיסוק'],
  ['spelling.json', 'כתיב'],
];
const allRules = new Map<string, O>();
for (const [f] of BANKS) {
  const p = join(RESEARCH, f);
  if (existsSync(p)) for (const r of arr((readJson(p) as O).rules)) allRules.set(s(r.id), r);
}
const ruleTitle = (id: string) => s(allRules.get(id)?.title) || '(כלל לא נמצא)';

for (const [f, label] of BANKS) {
  const p = join(RESEARCH, f);
  if (!existsSync(p)) continue;
  const raw = readJson(p) as O;
  for (const r of arr(raw.rules).filter(inBatch)) {
    const body = [`- **תת־נושא:** ${s(r.subtopic)}`, `- **הכלל:** ${s(r.body)}`];
    for (const x of arr<string>(r.correctExamples)) body.push(`  - ✓ ${x}`);
    for (const x of arr<string>(r.wrongExamples)) body.push(`  - ✗ ${x}`);
    if (r.note) body.push(`- **הערה ללומד (note):** ${s(r.note)}`);
    if (r.retired) body.push('- **הוצא משימוש (retired)**');
    entries.push({ group: `${label} — כללים`, id: s(r.id), title: s(r.title), body: [...body, ...sourceLines(r)] });
  }
  for (const q of arr(raw.questions).filter(inBatch)) {
    entries.push({ group: `${label} — שאלות`, id: s(q.id), title: s(q.subtopic), body: [...questionLines(q, ruleTitle), ...sourceLines(q)] });
  }
}

/* ---- חיבור ---- */
const essayPath = join(RESEARCH, 'essay.json');
if (existsSync(essayPath)) {
  const e = readJson(essayPath) as O;
  for (const c of arr(e.connectives).filter(inBatch))
    entries.push({ group: 'חיבור — מילות קישור', id: s(c.id), title: `${s(c.word)} (${s(c.relation)})`, body: [`- **דוגמה:** ${s(c.example)}`, ...(c.note ? [`- **הערה:** ${s(c.note)}`] : []), ...sourceLines(c)] });
  for (const p of arr(e.prompts).filter(inBatch))
    entries.push({ group: 'חיבור — נושאים', id: s(p.id), title: s(p.taskType), body: [`- **נושא:** ${s(p.text)}`, `- **מילות משימה:** ${arr<string>(p.taskWords).join(' · ')}`, ...(p.demand ? [`- **דרישה:** ${s(p.demand)}`] : []), ...sourceLines(p)] });
  for (const t of arr(e.paragraphTemplates).filter(inBatch))
    entries.push({ group: 'חיבור — תבניות פסקה', id: s(t.id), title: s(t.title), body: [...arr<string>(t.steps).map((x, i) => `  ${i + 1}. ${x}`), ...(t.exampleText ? [`- **דוגמה:** ${s(t.exampleText)}`] : []), ...sourceLines(t)] });
  for (const c of arr(e.selfCheck).filter(inBatch))
    entries.push({ group: 'חיבור — רשימת בדיקה', id: s(c.id), title: s(c.domain ?? c.category), body: [`- ${s(c.text)}`, ...sourceLines(c)] });
  for (const o of arr(e.outlineExercises).filter(inBatch)) {
    const cards = new Map(arr(o.cards).map((c) => [s(c.id), c]));
    entries.push({
      group: 'חיבור — תרגילי שלד', id: s(o.id), title: `לנושא ${s(o.promptId)}`,
      body: [...arr<string>(o.correctOrder).map((id, i) => `  ${i + 1}. [${s(cards.get(id)?.role)}] ${s(cards.get(id)?.text)}${cards.get(id)?.reason ? ` — _${s(cards.get(id)?.reason)}_` : ''}`), ...sourceLines(o)],
    });
  }
  for (const l of arr(e.lessons).filter(inBatch)) {
    const rc = (l.recall ?? {}) as O;
    entries.push({
      group: 'חיבור — שיעורים', id: s(l.id), title: s(l.title),
      body: [
        ...arr(l.sections).flatMap((x) => [`- **${s(x.heading)}:** ${s(x.body)}`]),
        ...arr(l.examples).map((x) => `  - ${x.good ? `✓ ${s(x.good)} ` : ''}${x.bad ? `✗ ${s(x.bad)} ` : ''}${x.note ? `(${s(x.note)})` : ''}`),
        `- **שאלת שליפה:** ${s(rc.prompt)}`,
        ...arr(rc.options).map((o) => `  - ${o.id === rc.correct ? '✔ **' : ''}(${s(o.id)}) ${s(o.text)}${o.id === rc.correct ? '** ← התשובה' : ''}`),
        `- **הסבר:** ${s(rc.explanation)}`,
        ...sourceLines(l),
      ],
    });
  }
  for (const m of arr(e.modelPairs).filter(inBatch)) {
    const flaws = new Set(arr<string>(m.weakFlaws));
    entries.push({
      group: 'חיבור — זוגות דגם', id: s(m.id), title: `${s(m.taskType)}: ${s(m.promptText)}`,
      body: [
        `- **חזק:** ${s(m.strongText)}`,
        `- **חלש:** ${s(m.weakText)}`,
        `- **אפשרויות פגם** (✔ = קיים בחלש):`,
        ...arr(m.flawOptions).map((f) => `  - ${flaws.has(s(f.id)) ? '✔' : '·'} ${s(f.label)}`),
        `- **הערות:**`,
        ...arr(m.annotations).map((a) => `  - [${s(a.target)}] "${s(a.excerpt)}" — ${s(a.comment)}${a.flawId ? ` (${s(a.flawId)})` : ''}`),
        ...sourceLines(m),
      ],
    });
  }
}

/* ---- ניבים (אם סומנו בסבב) ---- */
for (const f of existsSync(RESEARCH) ? readdirSync(RESEARCH).filter((n) => /^idioms-batch-\d+\.json$/.test(n)) : []) {
  for (const i of arr(readJson(join(RESEARCH, f))).filter(inBatch)) {
    const id = s(i.id) || `idiom.${s(i.officialNo)}`;
    entries.push({ group: 'ניבים', id, title: s(i.text), body: [`- **פירוש:** ${s(i.meaning)}`, `- **קצר:** ${s(i.meaningShort)}`, `- **דוגמה:** ${s(i.example)}`, ...sourceLines(i)] });
  }
}

/* ---- שאלות רשמיות (פרטי): הסברים בסבב ---- */
const PRIVATE = join(REPO, 'content', 'private');
for (const f of existsSync(PRIVATE) ? readdirSync(PRIVATE).filter((n) => n.endsWith('.json')) : []) {
  for (const q of arr((readJson(join(PRIVATE, f)) as O).questions).filter((x) => s(x.explanationBatch) === batch)) {
    const ev = (q.explanationVerification ?? {}) as O;
    entries.push({
      group: 'שאלות רשמיות — הסברים (פרטי)', id: s(q.id), title: s(q.subtopic),
      body: [...questionLines(q, ruleTitle), `- **מאשרים כאן את ההסבר בלבד** (התשובה לפי התשובון). סטטוס נוכחי: ${s(ev.status) || 'ממתין'}`],
    });
  }
}

/* ---- טביעות תוכן: אישור חל רק על הנוסח שהוצג כאן ---- */
const hashes = new Map<string, string>();
for (const dir of [RESEARCH, PRIVATE]) {
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) collectHashes(readJson(join(dir, f)), hashes);
}

/* ---- כתיבה ---- */
const groups = [...new Set(entries.map((e) => e.group))];
const lines: string[] = [
  `# גיליון אימות ${batch}`,
  '',
  `נוצר: ${new Date().toISOString().slice(0, 10)} · ${entries.length} פריטים. לכל פריט: לסמן [x] ב"אושר" או ב"נדחה" (ואפשר הערה), ואז:`,
  `\`npx tsx scripts/apply-approvals.ts materials/books-2026-12-05/אימות-${batch}.md\`. פריט שלא סומן — לא משתנה ולא נכנס לבאנדל.`,
  '',
  '## תוכן',
  '',
  '| נושא | פריטים |',
  '|---|---|',
  ...groups.map((g) => `| ${g} | ${entries.filter((e) => e.group === g).length} |`),
  '',
];
for (const g of groups) {
  lines.push(`## ${g}`, '');
  for (const e of entries.filter((x) => x.group === g)) {
    lines.push(ITEM_MARK(e.id, hashes.get(e.id)), `### \`${e.id}\` — ${e.title}`, '', ...e.body, '', DECISION_LINE, '');
  }
}
writeFileSync(OUT, lines.join('\n'));
console.log(`✔ ${OUT}\n  ${entries.length} פריטים בסבב ${batch}: ${groups.map((g) => `${g} ${entries.filter((e) => e.group === g).length}`).join(' · ') || '—'}`);
