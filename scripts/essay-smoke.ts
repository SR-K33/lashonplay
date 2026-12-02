/**
 * essay-smoke — ביקורת עמיתים על חיבורים (מיגרציה 0008): פרטיות, הרשאות, ביקורת אחת לחבר, פיד, מחיקה.
 * הרצה: npx tsx scripts/essay-smoke.ts   (רק אחרי שהמיגרציה הוחלה)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  readFileSync(join(import.meta.dirname, '..', '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const mk = () => createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
let fails = 0;
const ok = (c: unknown, m: string) => {
  console.log(`${c ? '✔' : '✖'} ${m}`);
  if (!c) fails++;
};
const must = async <T>(p: PromiseLike<{ data: T; error: unknown }>, what: string): Promise<T> => {
  const r = await p;
  if (r.error) throw new Error(`${what}: ${JSON.stringify(r.error)}`);
  return r.data;
};
const fails_ = async (p: PromiseLike<{ error: unknown }>) => !!(await p).error;
async function user(nick: string): Promise<[SupabaseClient, string]> {
  const c = mk();
  const { data } = await c.auth.signInAnonymously();
  await c.rpc('upsert_profile', { p_nickname: nick });
  return [c, data.user!.id];
}

type Row = { id: string; nickname: string; words: number; reviews: number; reviewed_by_me: boolean; is_mine: boolean } & Record<string, unknown>;
type Essay = { id: string; body: string; nickname: string; is_mine: boolean; reviews: { nickname: string; is_me: boolean; checks: Record<string, string>; good: string | null; improve: string | null }[] };
type Ev = { kind: string; payload: Record<string, unknown> };

const [A] = await user('אלה');
const [B] = await user('בני');
const [C] = await user('זר');
let groupId: string | null = null;

try {
  const g = (await must(A.rpc('create_group', { p_name: 'קבוצת חיבורים' }), 'group')) as { id: string; invite_code: string };
  groupId = g.id;
  await must(B.rpc('join_group', { p_code: g.invite_code }), 'join');

  /* ---------- שיתוף ---------- */
  const body = 'פתיחה קצרה.\n\nפסקת גוף ראשונה עם טיעון.\n\nסיום.';
  const sid = (await must(A.rpc('share_essay', { p_group: g.id, p_prompt: 'essay.official.2026.p1', p_body: `  ${body}\n ` }), 'share')) as string;
  ok(typeof sid === 'string', 'שיתוף חיבור מחזיר מזהה');
  let list = (await must(B.rpc('group_essays', { p_group: g.id }), 'list B')) as Row[];
  ok(list.length === 1 && list[0]!.nickname === 'אלה' && list[0]!.words === 8 && list[0]!.reviews === 0 && !list[0]!.is_mine, `רשימת החיבורים בקבוצה (${list[0]?.words} מילים)`);
  ok(!('body' in list[0]!), 'הרשימה בלי גוף החיבור');
  ok(await fails_(B.rpc('share_essay', { p_group: g.id, p_prompt: 'essay.p9', p_body: ' \n ' })), 'חיבור ריק נדחה');
  ok(await fails_(B.rpc('share_essay', { p_group: g.id, p_prompt: 'טקסט חופשי של נושא', p_body: 'טקסט' })), 'מזהה נושא חייב להיות מזהה, לא טקסט');

  /* ---------- פרטיות ---------- */
  ok(await fails_(C.rpc('group_essays', { p_group: g.id })), 'מי שלא בקבוצה לא רואה את רשימת החיבורים');
  ok(await fails_(C.rpc('get_essay', { p_share: sid })), 'מי שלא בקבוצה לא פותח את החיבור');
  ok(await fails_(C.rpc('share_essay', { p_group: g.id, p_prompt: 'x', p_body: 'טקסט' })), 'מי שלא בקבוצה לא משתף אליה');
  for (const [cl, who] of [[A, 'A'], [C, 'C']] as const) {
    const s = await cl.from('essay_shares').select('*');
    const r = await cl.from('essay_reviews').select('*');
    ok((!!s.error || !s.data?.length) && (!!r.error || !r.data?.length), `אין קריאה ישירה של הטבלאות (${who})`);
  }
  ok(await fails_(mk().rpc('group_essays', { p_group: g.id })), 'anon נחסם');
  ok(await fails_(A.rpc('essay_reviews_json', { p_share: sid })), 'הפונקציה הפנימית לא חשופה');
  ok(await fails_(mk().rpc('trim_ws', { t: 'x' })) && (await fails_(A.rpc('trim_ws', { t: 'x' }))), 'פונקציית העזר trim_ws לא חשופה');

  /* ---------- ביקורת ---------- */
  ok(await fails_(A.rpc('review_essay', { p_share: sid, p_checks: {}, p_good: 'יופי', p_improve: null })), 'אי אפשר לבקר את החיבור שלך');
  ok(await fails_(B.rpc('review_essay', { p_share: sid, p_checks: {}, p_good: '  ', p_improve: '\n' })), 'ביקורת בלי הערות נדחית');
  ok(await fails_(B.rpc('review_essay', { p_share: sid, p_checks: { x: 'maybe' }, p_good: 'טוב', p_improve: null })), 'סימון לא חוקי נדחה');
  ok(await fails_(B.rpc('review_essay', { p_share: sid, p_checks: JSON.parse('{"__proto__":"yes"}'), p_good: 'טוב', p_improve: null })), 'מפתח __proto__ נדחה');
  ok(await fails_(B.rpc('review_essay', { p_share: sid, p_checks: { constructor: 'yes' }, p_good: 'טוב', p_improve: null })), 'מפתח constructor נדחה');
  ok(await fails_(B.rpc('review_essay', { p_share: sid, p_checks: {}, p_good: 'א'.repeat(601), p_improve: null })), 'הערה מעל 600 תווים נדחית');
  ok(await fails_(C.rpc('review_essay', { p_share: sid, p_checks: {}, p_good: 'טוב', p_improve: null })), 'מי שלא בקבוצה לא מבקר');
  await must(B.rpc('review_essay', { p_share: sid, p_checks: { a: 'yes', b: 'no' }, p_good: 'פתיחה ברורה', p_improve: 'עוד דוגמה' }), 'review');
  await must(B.rpc('review_essay', { p_share: sid, p_checks: { a: 'yes', b: 'unsure' }, p_good: 'פתיחה ברורה', p_improve: 'עוד דוגמה אחת' }), 'review again');
  const e = (await must(A.rpc('get_essay', { p_share: sid }), 'get A')) as Essay;
  ok(e.body === body && e.is_mine, 'הגוף נשמר בלי רווחים בקצוות');
  ok(e.reviews.length === 1 && e.reviews[0]!.nickname === 'בני' && e.reviews[0]!.checks.b === 'unsure' && e.reviews[0]!.improve === 'עוד דוגמה אחת', 'ביקורת אחת לחבר — עדכון מחליף');
  const eB = (await must(B.rpc('get_essay', { p_share: sid }), 'get B')) as Essay;
  ok(eB.reviews[0]!.is_me && !eB.is_mine, 'המבקר רואה את הביקורת שלו מסומנת');
  list = (await must(B.rpc('group_essays', { p_group: g.id }), 'list B2')) as Row[];
  ok(list[0]!.reviews === 1 && list[0]!.reviewed_by_me, 'הרשימה: ביקורת אחת, "ביקרת"');
  const mine = (await must(A.rpc('my_essay_shares'), 'mine')) as { id: string; group_name: string; reviews: unknown[] }[];
  ok(mine.length === 1 && mine[0]!.group_name === 'קבוצת חיבורים' && mine[0]!.reviews.length === 1, 'הכותב רואה את הביקורות שקיבל');

  /* ---------- פיד ---------- */
  let feed = (await must(B.rpc('group_feed', { p_group: g.id }), 'feed')) as Ev[];
  const ev = feed.find((x) => x.kind === 'essay');
  ok(ev?.payload.words === 8 && ev?.payload.share_id === sid && Object.keys(ev.payload).length === 2, 'אירוע "שיתף/ה חיבור" בפיד — בלי טקסט');
  ok(feed.filter((x) => x.kind === 'essay').length === 1, 'ביקורת לא מוסיפה אירוע לפיד');

  /* ---------- שיתוף מחדש ---------- */
  const sid2 = (await must(A.rpc('share_essay', { p_group: g.id, p_prompt: 'essay.official.2026.p1', p_body: 'גרסה שנייה' }), 'reshare')) as string;
  ok(await fails_(A.rpc('get_essay', { p_share: sid })), 'שיתוף מחדש מחליף את הקודם');
  list = (await must(B.rpc('group_essays', { p_group: g.id }), 'list B3')) as Row[];
  ok(list.length === 1 && list[0]!.id === sid2 && list[0]!.reviews === 0, 'הרשימה: רק הגרסה החדשה, בלי הביקורות הישנות');
  feed = (await must(B.rpc('group_feed', { p_group: g.id }), 'feed2')) as Ev[];
  ok(feed.filter((x) => x.kind === 'essay').length === 1 && feed.find((x) => x.kind === 'essay')!.payload.share_id === sid2, 'הפיד: אירוע אחד, של הגרסה החדשה');

  /* ---------- מחיקה ---------- */
  await B.rpc('delete_essay_share', { p_share: sid2 });
  await C.rpc('delete_essay_share', { p_share: sid2 });
  ok(!(await A.rpc('get_essay', { p_share: sid2 })).error, 'חבר אחר / זר לא יכולים למחוק את השיתוף');
  await must(B.rpc('review_essay', { p_share: sid2, p_checks: {}, p_good: 'טוב', p_improve: null }), 'review 2');
  await must(A.rpc('delete_essay_share', { p_share: sid2 }), 'delete');
  ok(await fails_(B.rpc('get_essay', { p_share: sid2 })), 'אחרי מחיקה — החיבור לא נגיש');
  feed = (await must(B.rpc('group_feed', { p_group: g.id }), 'feed3')) as Ev[];
  ok(!feed.some((x) => x.kind === 'essay'), 'אחרי מחיקה — גם האירוע בפיד נמחק');
  ok(((await must(A.rpc('my_essay_shares'), 'mine2')) as unknown[]).length === 0, 'אחרי מחיקה — אין שיתופים');

  /* ---------- עזיבת קבוצה ---------- */
  await must(B.rpc('leave_group', { p_group: g.id }), 'leave B');
  const sid3 = (await must(A.rpc('share_essay', { p_group: g.id, p_prompt: 'essay.p2', p_body: 'עוד חיבור' }), 'share3')) as string;
  ok(await fails_(B.rpc('get_essay', { p_share: sid3 })), 'מי שעזב את הקבוצה לא רואה חיבורים שלה');
  ok(await fails_(B.rpc('review_essay', { p_share: sid3, p_checks: {}, p_good: 'טוב', p_improve: null })), 'מי שעזב את הקבוצה לא מבקר');
  await must(A.rpc('delete_essay_share', { p_share: sid3 }), 'delete3');
} catch (e) {
  fails++;
  console.log(`✖ שגיאה: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  // ניקוי נתוני הבדיקה (קבוצה ריקה ומשתמשים אנונימיים נשארים — אין להם מחיקה מהלקוח)
  for (const s of ((await A.rpc('my_essay_shares')).data ?? []) as { id: string }[]) await A.rpc('delete_essay_share', { p_share: s.id });
  if (groupId) {
    await B.rpc('leave_group', { p_group: groupId });
    await A.rpc('leave_group', { p_group: groupId });
  }
}

console.log(fails ? `\n✖ ${fails} נכשלו` : '\n✔ כל בדיקות ביקורת החיבורים עברו');
process.exit(fails ? 1 : 0);
