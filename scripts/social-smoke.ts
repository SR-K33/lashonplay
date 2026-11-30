/**
 * social-smoke — בדיקת קצה-לקצה מול Supabase אמיתי: שני משתמשים אנונימיים,
 * קבוצה + דירוג, ומשחק חי מלא. בודק גם שמפתחות התשובה ושאלות עתידיות מוסתרים.
 * הרצה: npx tsx scripts/social-smoke.ts   (קורא את .env.local)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  readFileSync(join(import.meta.dirname, '..', '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const mk = () => createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const A = mk();
const B = mk();
let fails = 0;
const ok = (cond: unknown, msg: string) => {
  console.log(`${cond ? '✔' : '✖'} ${msg}`);
  if (!cond) fails++;
};
const must = <T>(r: { data: T; error: unknown }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${JSON.stringify(r.error)}`);
  return r.data;
};

const sa = await A.auth.signInAnonymously();
const sbb = await B.auth.signInAnonymously();
ok(!sa.error && !sbb.error, 'שני משתמשים נכנסו בכינוי');
must(await A.rpc('upsert_profile', { p_nickname: 'בודק א' }), 'profile A');
must(await B.rpc('upsert_profile', { p_nickname: 'בודק ב' }), 'profile B');

// קבוצה
const g = must(await A.rpc('create_group', { p_name: 'קבוצת בדיקה' }), 'create_group') as { id: string; invite_code: string };
ok(/^[A-Z0-9]{6}$/.test(g.invite_code), `נוצרה קבוצה עם קוד ${g.invite_code}`);
const gb = must(await B.rpc('join_group', { p_code: g.invite_code.toLowerCase() }), 'join_group') as { id: string };
ok(gb.id === g.id, 'משתמש ב הצטרף עם הקוד (גם באותיות קטנות)');
must(await A.rpc('report_progress', { p_xp_delta: 120, p_total_xp: 120, p_streak: 2, p_idioms_mastered: 5, p_accuracy: 0.8 }), 'report A');
must(await B.rpc('report_progress', { p_xp_delta: 90, p_total_xp: 90, p_streak: 1, p_idioms_mastered: 3, p_accuracy: 0.7 }), 'report B');
const lb = must(await B.rpc('group_leaderboard', { p_group: g.id }), 'leaderboard') as { nickname: string; week_xp: number; is_me: boolean }[];
ok(lb.length === 2 && lb[0]!.nickname === 'בודק א' && lb[0]!.week_xp === 120, `דירוג: ${lb.map((r) => `${r.nickname}=${r.week_xp}`).join(', ')}`);
ok(lb.find((r) => r.nickname === 'בודק ב')?.is_me === true, 'הדירוג מסמן את "אני"');
const xpRead = await B.from('xp_events').select('*');
ok(!!xpRead.error || (xpRead.data ?? []).length === 0, 'אין קריאה ישירה של xp_events');

// חדר
const questions = [0, 1, 2].map((i) => ({ topic: 'idioms', prompt: `שאלה ${i + 1}`, stem: null, options: [{ id: 'a', text: 'א' }, { id: 'b', text: 'ב' }] }));
const keys = [{ correct: 'a', explanation: { text: 'הסבר 1' } }, { correct: 'b', explanation: null }, { correct: 'a', explanation: null }];
const room = (must(await A.rpc('create_room', { p_topic: 'idioms', p_seconds: 20, p_questions: questions, p_keys: keys, p_nickname: 'בודק א', p_group: g.id }), 'create_room') as { id: string; code: string }[])[0]!;
ok(/^[A-Z0-9]{6}$/.test(room.code), `נוצר חדר ${room.code}`);
const rid = must(await B.rpc('join_room', { p_code: room.code, p_nickname: 'בודק ב' }), 'join_room');
ok(rid === room.id, 'משתמש ב הצטרף לחדר');
const keysRead = await B.from('room_keys').select('*').eq('room_id', room.id);
ok(!!keysRead.error || (keysRead.data ?? []).length === 0, 'מפתחות התשובה לא נגישים לשחקנים');
const qEarly = await B.from('room_questions').select('idx').eq('room_id', room.id);
ok((qEarly.data ?? []).length === 0, 'בלובי אי אפשר לקרוא שאלות מראש');
const notHost = await B.rpc('host_control', { p_room: room.id, p_action: 'start', p_idx: 0 });
ok(!!notHost.error, 'רק המארח יכול להתחיל');

must(await A.rpc('host_control', { p_room: room.id, p_action: 'start', p_idx: 0 }), 'start 0');
const q0 = await B.from('room_questions').select('idx').eq('room_id', room.id);
ok((q0.data ?? []).length === 1, 'אחרי התחלה — רק השאלה הנוכחית גלויה');
const earlyKey = await B.rpc('get_key', { p_room: room.id, p_idx: 0 });
ok(!!earlyKey.error, 'אי אפשר לקבל תשובה לפני חשיפה');
const ansB = (must(await B.rpc('submit_answer', { p_room: room.id, p_idx: 0, p_choice: 'a' }), 'answer B') as { is_correct: boolean; points: number }[])[0]!;
const ansA = (must(await A.rpc('submit_answer', { p_room: room.id, p_idx: 0, p_choice: 'b' }), 'answer A') as { is_correct: boolean; points: number }[])[0]!;
ok(ansB.is_correct && ansB.points > 500 && ansB.points <= 1000, `תשובה נכונה מהירה: ${ansB.points} נק'`);
ok(!ansA.is_correct && ansA.points === 0, 'תשובה שגויה: 0 נק\'');
const again = (must(await B.rpc('submit_answer', { p_room: room.id, p_idx: 0, p_choice: 'b' }), 'answer again') as { points: number }[])[0]!;
ok(again.points === ansB.points, 'אי אפשר לשנות תשובה אחרי שליחה');
must(await A.rpc('host_control', { p_room: room.id, p_action: 'reveal' }), 'reveal');
const key0 = (must(await B.rpc('get_key', { p_room: room.id, p_idx: 0 }), 'get_key') as { correct_id: string }[])[0]!;
ok(key0.correct_id === 'a', 'אחרי חשיפה — התשובה הנכונה זמינה');
must(await A.rpc('host_control', { p_room: room.id, p_action: 'finish' }), 'finish');
const players = must(await A.from('room_players').select('nickname,score,correct_count').eq('room_id', room.id).order('score', { ascending: false }), 'players') as { nickname: string; score: number }[];
ok(players[0]!.nickname === 'בודק ב', `מנצח: ${players.map((p) => `${p.nickname}=${p.score}`).join(', ')}`);

console.log(fails ? `\n✖ ${fails} בדיקות נכשלו` : '\n✔ כל הבדיקות החברתיות עברו');
process.exit(fails ? 1 : 0);
