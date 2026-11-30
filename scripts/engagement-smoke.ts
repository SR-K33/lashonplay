/**
 * engagement-smoke — פיד ותגובות, אתגר יומי, דו-קרב, משחק חי משודרג (הישרדות, בונוס רצף, גרף תשובות).
 * הרצה: npx tsx scripts/engagement-smoke.ts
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
async function user(nick: string): Promise<[SupabaseClient, string]> {
  const c = mk();
  const { data } = await c.auth.signInAnonymously();
  await c.rpc('upsert_profile', { p_nickname: nick });
  return [c, data.user!.id];
}

const [A, aId] = await user('אלה');
const [B, bId] = await user('בני');
const [C] = await user('זר');

/* ---------- פיד ---------- */
const g = await must(A.rpc('create_group', { p_name: 'קבוצת מעורבות' }), 'group') as { id: string; invite_code: string };
await must(B.rpc('join_group', { p_code: g.invite_code }), 'join');
await must(B.rpc('report_progress', { p_xp_delta: 100, p_total_xp: 100, p_streak: 3, p_idioms_mastered: 12, p_accuracy: 0.8, p_topics: { idioms: 0.1 }, p_readiness: 0.3 }), 'report');
type Ev = { id: number; kind: string; nickname: string; payload: Record<string, unknown>; reactions: Record<string, number>; mine: string[] };
let feed = await must(A.rpc('group_feed', { p_group: g.id }), 'feed') as Ev[];
const kinds = feed.map((e) => e.kind);
ok(['joined', 'idioms', 'streak', 'readiness'].every((k) => kinds.includes(k)), `פיד: ${kinds.join(', ')}`);
ok(feed.find((e) => e.kind === 'idioms')?.payload.count === 10 && feed.find((e) => e.kind === 'idioms')?.nickname === 'בני', 'אירוע "שלט/ה ב-10 ניבים" עם הכינוי');
const ev = feed.find((e) => e.kind === 'idioms')!;
await must(A.rpc('react', { p_event: ev.id, p_emoji: '👏' }), 'react');
feed = await must(A.rpc('group_feed', { p_group: g.id }), 'feed2') as Ev[];
const ev2 = feed.find((e) => e.id === ev.id)!;
ok(ev2.reactions['👏'] === 1 && ev2.mine.includes('👏'), 'תגובה 👏 נוספה');
await must(A.rpc('react', { p_event: ev.id, p_emoji: '👏' }), 'unreact');
feed = await must(A.rpc('group_feed', { p_group: g.id }), 'feed3') as Ev[];
ok(!feed.find((e) => e.id === ev.id)!.reactions['👏'], 'לחיצה שנייה מבטלת את התגובה');
ok(!(await A.rpc('nudge', { p_group: g.id, p_to: bId })).error, '"בוא נתרגל" נשלח');
ok(!!(await A.rpc('nudge', { p_group: g.id, p_to: bId })).error, '"בוא נתרגל" — פעם ביום לאותו חבר');
ok(!!(await C.rpc('group_feed', { p_group: g.id })).error, 'מי שלא בקבוצה לא רואה את הפיד');
ok(!!(await A.rpc('emit_event', { p_user: aId, p_kind: 'daily', p_payload: {} })).error, 'אי אפשר לזייף אירועים ישירות');

/* ---------- אתגר יומי ---------- */
const qs = [0, 1, 2].map((i) => ({ topic: 'idioms', prompt: `ש${i}`, options: [{ id: 'a', text: 'א' }, { id: 'b', text: 'ב' }] }));
const keys = [{ correct: 'a' }, { correct: 'b' }, { correct: 'a' }];
const dA = await must(A.rpc('ensure_daily', { p_group: g.id, p_questions: qs, p_keys: keys }), 'daily A') as { questions: unknown[]; keys: unknown; result: unknown };
ok(dA.questions.length === 3 && dA.keys === null && dA.result === null, 'אתגר יומי נוצר — בלי תשובות לפני משחק');
const other = [{ topic: 'x', prompt: 'אחר', options: [{ id: 'a', text: '1' }, { id: 'b', text: '2' }] }];
const dB = await must(B.rpc('ensure_daily', { p_group: g.id, p_questions: other, p_keys: [{ correct: 'b' }] }), 'daily B') as { questions: { prompt: string }[] };
ok(dB.questions.length === 3 && dB.questions[0]!.prompt === 'ש0', 'כולם מקבלים את אותן שאלות (הראשון קובע)');
const sA = await must(A.rpc('submit_daily', { p_group: g.id, p_answers: ['a', 'a', 'a'], p_ms: 12000 }), 'submit A') as { correct: number; keys: unknown[] };
ok(sA.correct === 2 && sA.keys.length === 3, 'ניקוד בשרת (2/3) והתשובות נחשפות אחרי הגשה');
ok(!!(await A.rpc('submit_daily', { p_group: g.id, p_answers: ['a', 'b', 'a'], p_ms: 1 })).error, 'ניסיון אחד ביום');
let st = await must(A.rpc('group_status', { p_group: g.id }), 'status') as { members: number; today_done: number; group_streak: number; week_xp: number; weekly_goal: number };
ok(st.members === 2 && st.today_done === 1 && st.group_streak === 0, `מצב הקבוצה: ${st.today_done}/${st.members} עשו היום`);
await must(B.rpc('submit_daily', { p_group: g.id, p_answers: ['a', 'b', 'a'], p_ms: 20000 }), 'submit B');
st = await must(A.rpc('group_status', { p_group: g.id }), 'status2') as typeof st;
ok(st.today_done === 2 && st.group_streak === 1, 'כולם עשו — רצף קבוצתי 1');
ok(st.weekly_goal === 600 && st.week_xp >= 100, `יעד שבועי משותף ${st.week_xp}/${st.weekly_goal}`);
const board = await must(A.rpc('daily_board', { p_group: g.id }), 'board') as { nickname: string; correct: number }[];
ok(board[0]!.nickname === 'בני' && board[0]!.correct === 3, 'טבלת האתגר היומי: המנצח בראש');
const direct = await A.from('daily_results').select('answers');
ok(!!direct.error || (direct.data ?? []).length === 0, 'אי אפשר לקרוא ישירות תשובות של חברים באתגר היומי');

/* ---------- דו-קרב ---------- */
const dq = [0, 1, 2, 3].map((i) => ({ topic: 'spelling', prompt: `ד${i}`, options: [{ id: 'a', text: 'א' }, { id: 'b', text: 'ב' }] }));
const dk = [{ correct: 'a' }, { correct: 'a' }, { correct: 'b' }, { correct: 'b' }];
ok(!!(await A.rpc('create_duel', { p_opponent: (await C.auth.getUser()).data.user!.id, p_group: null, p_topic: 'x', p_questions: dq, p_keys: dk })).error, 'אי אפשר לאתגר מישהו שלא בקבוצה משותפת');
const duelId = await must(A.rpc('create_duel', { p_opponent: bId, p_group: g.id, p_topic: 'spelling', p_questions: dq, p_keys: dk }), 'duel') as string;
const gb = await must(B.rpc('get_duel', { p_duel: duelId }), 'get duel B') as { played: boolean; keys: unknown };
ok(!gb.played && gb.keys === null, 'היריב רואה את השאלות בלי התשובות');
await must(A.rpc('submit_duel', { p_duel: duelId, p_answers: ['a', 'a', 'b', 'a'], p_ms: 30000 }), 'duel A');
let bd = (await must(B.rpc('my_duels'), 'my duels B') as { id: string; other_correct: number | null; my_correct: number | null; other_nickname: string }[]).find((d) => d.id === duelId)!;
ok(bd.other_correct === null && bd.other_nickname === 'אלה', 'תוצאת המאתגר מוסתרת עד שהיריב משחק');
await must(B.rpc('submit_duel', { p_duel: duelId, p_answers: ['a', 'a', 'b', 'b'], p_ms: 40000 }), 'duel B');
bd = (await must(B.rpc('my_duels'), 'my duels B2') as typeof bd[]).find((d) => d.id === duelId)!;
ok(bd.my_correct === 4 && bd.other_correct === 3, 'אחרי ששניהם שיחקו — התוצאות גלויות (4:3)');
feed = await must(A.rpc('group_feed', { p_group: g.id }), 'feed4') as Ev[];
const duelEv = feed.find((e) => e.kind === 'duel');
ok(duelEv?.nickname === 'בני' && duelEv?.payload.score === '4:3', 'אירוע ניצחון בדו-קרב בפיד');

/* ---------- משחק חי משודרג ---------- */
const rq = [0, 1, 2].map((i) => ({ topic: 'idioms', prompt: `ח${i}`, options: [{ id: 'a', text: 'א' }, { id: 'b', text: 'ב' }] }));
const rk = [{ correct: 'a' }, { correct: 'a' }, { correct: 'a' }];
const room = (await must(A.rpc('create_room', { p_topic: 'idioms', p_seconds: 20, p_questions: rq, p_keys: rk, p_nickname: 'אלה', p_group: g.id, p_mode: 'survival' }), 'room') as { id: string; code: string }[])[0]!;
await must(B.rpc('join_room', { p_code: room.code, p_nickname: 'בני' }), 'join room');
await must(A.rpc('host_control', { p_room: room.id, p_action: 'start', p_idx: 0 }), 's0');
const a0 = (await must(A.rpc('submit_answer', { p_room: room.id, p_idx: 0, p_choice: 'a' }), 'a0') as { points: number }[])[0]!;
await must(B.rpc('submit_answer', { p_room: room.id, p_idx: 0, p_choice: 'b' }), 'b0');
await must(A.rpc('host_control', { p_room: room.id, p_action: 'reveal' }), 'r0');
const stats = await must(B.rpc('room_answer_stats', { p_room: room.id, p_idx: 0 }), 'stats') as { choice: string; n: number }[];
ok(stats.length === 2 && stats.every((s) => s.n === 1), 'גרף תשובות אחרי חשיפה: 1 בחר א׳, 1 בחר ב׳');
await must(A.rpc('host_control', { p_room: room.id, p_action: 'start', p_idx: 1 }), 's1');
ok(!!(await B.rpc('submit_answer', { p_room: room.id, p_idx: 1, p_choice: 'a' })).error, 'הישרדות: מי שטעה — בחוץ');
const a1 = (await must(A.rpc('submit_answer', { p_room: room.id, p_idx: 1, p_choice: 'a' }), 'a1') as { points: number }[])[0]!;
ok(a1.points >= 1000 && a1.points - a0.points >= 30, `בונוס רצף: ${a0.points} ← ${a1.points}`);
await must(A.rpc('host_control', { p_room: room.id, p_action: 'finish' }), 'finish');
feed = await must(B.rpc('group_feed', { p_group: g.id }), 'feed5') as Ev[];
ok(feed.some((e) => e.kind === 'room_win' && e.nickname === 'אלה'), 'אירוע "ניצחה במשחק החי" בפיד');
const wins = feed.filter((e) => e.kind === 'room_win').length;
const room2 = (await must(A.rpc('create_room', { p_topic: 'idioms', p_seconds: 20, p_questions: rq, p_keys: rk, p_nickname: 'אלה', p_group: g.id, p_mode: 'classic' }), 'room2') as { id: string; code: string }[])[0]!;
await must(B.rpc('join_room', { p_code: room2.code, p_nickname: 'בני' }), 'join room2');
await must(A.rpc('host_control', { p_room: room2.id, p_action: 'start', p_idx: 0 }), 'r2 s0');
await must(A.rpc('host_control', { p_room: room2.id, p_action: 'finish' }), 'r2 finish');
feed = await must(B.rpc('group_feed', { p_group: g.id }), 'feed6') as Ev[];
ok(feed.filter((e) => e.kind === 'room_win').length === wins, 'משחק בלי נקודות (0:0) — אין "ניצחון" בפיד');

console.log(fails ? `\n✖ ${fails} נכשלו` : '\n✔ כל בדיקות המעורבות עברו');
process.exit(fails ? 1 : 0);
