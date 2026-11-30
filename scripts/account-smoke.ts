/**
 * account-smoke — בדיקת חשבונות מול Supabase:
 *  1. משתמש בכינוי (אנונימי) שומר חשבון (שם משתמש + סיסמה) — המזהה נשמר
 *  2. התחברות מחדש "ממכשיר אחר" — אותו משתמש, וההתקדמות המסונכרנת חוזרת
 *  3. הרשמה ישירה, שם משתמש תפוס, סיסמה שגויה
 *  4. התקדמות חברי קבוצה (דירוג מורחב)
 * הרצה: npx tsx scripts/account-smoke.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { usernameToEmail } from '../src/social/username';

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
const tag = Date.now().toString(36).slice(-5);
const uname = `בדיקה${tag}`.slice(0, 15);
const pass = `pw-${tag}-x9`;

// 1. כינוי → חשבון
const A = mk();
const anon = await A.auth.signInAnonymously();
const uid = anon.data.user!.id;
await A.rpc('upsert_profile', { p_nickname: 'בודק חשבון' });
ok((await A.rpc('username_available', { p_username: uname })).data === true, `שם המשתמש "${uname}" פנוי`);
const conv = await A.auth.updateUser({ email: usernameToEmail(uname), password: pass });
ok(!conv.error && conv.data.user?.id === uid && !conv.data.user?.is_anonymous, `המרת משתמש בכינוי לחשבון (אותו מזהה) ${conv.error?.message ?? ''}`);
const setU = await A.rpc('set_username', { p_username: uname, p_nickname: 'בודק חשבון' });
ok(!setU.error, `שם המשתמש נשמר ${setU.error?.message ?? ''}`);
const up = await A.from('user_progress').upsert({ user_id: uid, data: { xp: 77, marker: tag }, xp: 77, updated_at: new Date().toISOString() });
ok(!up.error, `גיבוי התקדמות לשרת ${up.error?.message ?? ''}`);
await A.rpc('report_progress', { p_xp_delta: 77, p_total_xp: 77, p_streak: 1, p_idioms_mastered: 2, p_accuracy: 0.5, p_topics: { idioms: 0.2, shibbushim: 0.1, spelling: 0, punctuation: 0.3, essay: 0 }, p_readiness: 0.15 });

// 2. "מכשיר אחר"
const B = mk();
const login = await B.auth.signInWithPassword({ email: usernameToEmail(uname), password: pass });
ok(login.data.user?.id === uid, 'התחברות מחדש עם שם משתמש וסיסמה — אותו משתמש');
const back = await B.from('user_progress').select('data').eq('user_id', uid).single();
ok((back.data?.data as { marker?: string })?.marker === tag, 'ההתקדמות חזרה מהשרת');
const otherRead = await mk().from('user_progress').select('*');
ok((otherRead.data ?? []).length === 0, 'אורח לא רואה התקדמות של אחרים');

// 3. מקרים שגויים
const wrong = await mk().auth.signInWithPassword({ email: usernameToEmail(uname), password: 'wrong-pass' });
ok(!!wrong.error, 'סיסמה שגויה נדחית');
ok((await B.rpc('username_available', { p_username: uname.toUpperCase() })).data === false, 'שם משתמש תפוס (בלי תלות באותיות גדולות/קטנות)');
const C = mk();
const su = await C.auth.signUp({ email: usernameToEmail(`u2${tag}`), password: pass });
ok(!su.error && !!su.data.session, `הרשמה ישירה בלי אישור מייל ${su.error?.message ?? ''}`);
const dup = await C.rpc('set_username', { p_username: uname, p_nickname: 'מתחזה' });
ok(!!dup.error, 'אי אפשר לקחת שם משתמש תפוס');
await C.rpc('set_username', { p_username: `u2${tag}`, p_nickname: 'בודק שני' });

// 4. קבוצה — רואים התקדמות של כל חבר
const g = (await B.rpc('create_group', { p_name: 'קבוצת חשבונות' })).data as { id: string; invite_code: string };
await C.rpc('join_group', { p_code: g.invite_code });
const lb = (await C.rpc('group_leaderboard', { p_group: g.id })).data as { nickname: string; topic_progress: Record<string, number> | null; readiness: number | null; is_owner: boolean; last_active_at: string | null }[];
const me = lb?.find((r) => r.nickname === 'בודק חשבון');
ok(!!me && me.topic_progress?.idioms === 0.2 && me.readiness === 0.15 && me.is_owner && !!me.last_active_at, 'חברי הקבוצה רואים התקדמות לפי נושא, מוכנות, "פעיל לאחרונה" ומי פתח את הקבוצה');

// 5. הקשחה (סקירת אבטחה): שם משתמש קשור לזהות; לא נחשף לחברי קבוצה
const squat = await C.rpc('set_username', { p_username: `squat${tag}`, p_nickname: 'x' });
ok(!!squat.error, 'אי אפשר לתפוס שם משתמש שלא תואם לחשבון שאיתו נכנסת');
const An = mk();
await An.auth.signInAnonymously();
const anonSet = await An.rpc('set_username', { p_username: `anon${tag}`, p_nickname: 'x' });
ok(!!anonSet.error, 'משתמש בכינוי (אנונימי) לא יכול לתפוס שם משתמש');
const leakU = await C.from('profiles').select('username').eq('id', uid);
ok(!!leakU.error, 'חבר קבוצה לא יכול לקרוא את שם המשתמש של חבר אחר');
const nickOk = await C.from('profiles').select('nickname').eq('id', uid).single();
ok(nickOk.data?.nickname === 'בודק חשבון', 'אבל כן רואה את הכינוי');
ok((await mk().rpc('username_available', { p_username: `u2${tag}` })).data === false, 'שם תפוס מזוהה גם לפי חשבון ההתחברות');

console.log(fails ? `\n✖ ${fails} נכשלו` : '\n✔ כל בדיקות החשבונות עברו');
process.exit(fails ? 1 : 0);
