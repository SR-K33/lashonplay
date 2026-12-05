import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { usernameToEmail } from './username';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** null כשלא הוגדר Supabase — האפליקציה ממשיכה לעבוד במצב אישי בלבד */
export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { persistSession: true, storageKey: 'lashonplay-auth', autoRefreshToken: true } }) : null;
export const socialEnabled = supabase !== null;

function sb(): SupabaseClient {
  if (!supabase) throw new Error('התכונות החברתיות לא מוגדרות');
  return supabase;
}

/** הודעת שגיאה ידידותית בעברית */
export function friendlyError(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  if (/group not found/.test(m)) return 'לא נמצאה קבוצה עם הקוד הזה.';
  if (/room not found/.test(m)) return 'לא נמצא חדר פעיל עם הקוד הזה.';
  if (/room finished/.test(m)) return 'המשחק בחדר הזה כבר הסתיים.';
  if (/time is up|question closed/.test(m)) return 'הזמן לשאלה הזו נגמר.';
  if (/Anonymous sign-ins are disabled/i.test(m)) return 'כניסה עם כינוי עדיין לא הופעלה בשרת.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'אין חיבור לשרת. בדקו את האינטרנט.';
  if (/username taken/.test(m)) return 'שם המשתמש הזה כבר תפוס.';
  if (/bad username/.test(m)) return 'שם משתמש לא תקין.';
  if (/Invalid login credentials/i.test(m)) return 'שם משתמש או סיסמה שגויים.';
  if (/Password should be at least|weak password/i.test(m)) return 'הסיסמה קצרה מדי — לפחות 6 תווים.';
  if (/already nudged/.test(m)) return 'כבר נשלחה תזכורת היום.';
  if (/already played/.test(m)) return 'כבר שיחקת את זה.';
  if (/expired/.test(m)) return 'פג תוקף האתגר.';
  if (/eliminated/.test(m)) return 'יצאת מהמשחק — אפשר להמשיך לצפות.';
  if (/rate limit|too many/i.test(m)) return 'יותר מדי ניסיונות. כדאי לחכות כמה דקות ולנסות שוב.';
  if (/Could not find the function|PGRST202/i.test(m)) return 'התכונה הזו עוד לא הופעלה בשרת.';
  if (/self review/.test(m)) return 'אי אפשר לבקר חיבור שלך.';
  if (/empty review/.test(m)) return 'צריך לכתוב לפחות הערה אחת.';
  if (/too long/.test(m)) return 'ההערה ארוכה מדי — עד 600 תווים.';
  if (/bad checks/.test(m)) return 'סימון לא תקין ברשימת הבדיקה.';
  if (/bad body/.test(m)) return 'החיבור ריק או ארוך מדי.';
  if (/bad prompt/.test(m)) return 'נושא החיבור לא תקין.';
  if (/share limit/.test(m)) return 'הגעת לתקרה של 20 חיבורים משותפים בקבוצה. אפשר להפסיק שיתוף של חיבור ישן.';
  if (/essay not found/.test(m)) return 'החיבור הזה כבר לא משותף, או שאינך בקבוצה שלו.';
  return 'משהו השתבש. כדאי לנסות שוב.';
}

/* ===== התחברות בכינוי ===== */
export async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/* ===== חשבון: שם משתמש + סיסמה ===== */
export async function isAnonymousSession(): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  return !!data.session?.user.is_anonymous;
}

export async function usernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await sb().rpc('username_available', { p_username: username });
  if (error) throw error;
  return data as boolean;
}

/**
 * יצירת חשבון. אם יש כבר כניסה בכינוי (אנונימית) — ממירים אותה לחשבון ושומרים את כל מה שהיה.
 */
export async function createAccount(username: string, password: string, nickname: string): Promise<string> {
  const c = sb();
  if (!(await usernameAvailable(username))) throw new Error('username taken');
  const email = usernameToEmail(username);
  const { data: s } = await c.auth.getSession();
  let uid: string;
  if (s.session?.user.is_anonymous) {
    const { data, error } = await c.auth.updateUser({ email, password });
    if (error) throw error;
    uid = data.user.id;
  } else {
    if (s.session) await c.auth.signOut();
    const { data, error } = await c.auth.signUp({ email, password });
    if (error) throw error;
    if (!data.session) throw new Error('signup needs confirmation');
    uid = data.user!.id;
  }
  const { error } = await c.rpc('set_username', { p_username: username, p_nickname: nickname });
  if (error) throw error;
  return uid;
}

export async function signInAccount(username: string, password: string): Promise<{ uid: string; nickname: string }> {
  const c = sb();
  const { data: s } = await c.auth.getSession();
  if (s.session) await c.auth.signOut();
  const { data, error } = await c.auth.signInWithPassword({ email: usernameToEmail(username), password });
  if (error) throw error;
  const uid = data.user.id;
  const { data: p } = await c.from('profiles').select('nickname').eq('id', uid).single();
  return { uid, nickname: (p as { nickname: string } | null)?.nickname ?? username };
}

export async function signOutAccount() {
  await supabase?.auth.signOut();
}

/* ===== סנכרון התקדמות ===== */
export async function pullProgress(uid: string): Promise<{ data: unknown; xp: number; updated_at: string } | null> {
  const { data, error } = await sb().from('user_progress').select('data,xp,updated_at').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  return data as { data: unknown; xp: number; updated_at: string } | null;
}
export async function pushProgress(uid: string, data: unknown, xp: number) {
  const { error } = await sb()
    .from('user_progress')
    .upsert({ user_id: uid, data, xp, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function reportProgress(p: {
  delta: number;
  total: number;
  streak: number;
  idioms: number;
  accuracy: number | null;
  topics: Record<string, number>;
  readiness: number;
}) {
  const { error } = await sb().rpc('report_progress', {
    p_xp_delta: Math.max(0, Math.round(p.delta)),
    p_total_xp: Math.round(p.total),
    p_streak: p.streak,
    p_idioms_mastered: p.idioms,
    p_accuracy: p.accuracy,
    p_topics: p.topics,
    p_readiness: p.readiness,
  });
  if (error) throw error;
}

/* ===== קבוצות ===== */
export interface Group {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
}
export interface LeaderRow {
  user_id: string;
  nickname: string;
  week_xp: number;
  total_xp: number;
  streak: number;
  idioms_mastered: number;
  accuracy: number | null;
  topic_progress: Record<string, number> | null;
  readiness: number | null;
  last_active_at: string | null;
  is_owner: boolean;
  is_me: boolean;
}

/** חדרים פעילים בקבוצה (כל חבר רואה אותם) */
export async function groupActiveRooms(groupId: string): Promise<(Room & { players: number })[]> {
  const since = new Date(Date.now() - 6 * 3600_000).toISOString();
  const { data, error } = await sb()
    .from('rooms')
    .select('*, room_players(count)')
    .eq('group_id', groupId)
    .neq('status', 'finished')
    .gte('created_at', since)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as (Room & { room_players: { count: number }[] })[]).map((r) => ({ ...r, players: r.room_players[0]?.count ?? 0 }));
}

export async function myGroups(): Promise<Group[]> {
  const { data, error } = await sb().from('study_groups').select('id,name,invite_code,owner_id').order('created_at');
  if (error) throw error;
  return data as Group[];
}
export async function createGroup(name: string): Promise<Group> {
  const { data, error } = await sb().rpc('create_group', { p_name: name });
  if (error) throw error;
  return data as Group;
}
export async function joinGroup(code: string): Promise<Group> {
  const { data, error } = await sb().rpc('join_group', { p_code: code });
  if (error) throw error;
  return data as Group;
}
export async function leaderboard(groupId: string): Promise<LeaderRow[]> {
  const { data, error } = await sb().rpc('group_leaderboard', { p_group: groupId });
  if (error) throw error;
  return data as LeaderRow[];
}
export async function recentGroupRooms(groupId: string) {
  const { data, error } = await sb()
    .from('rooms')
    .select('id,code,topic,created_at,status,room_players(nickname,score,correct_count)')
    .eq('group_id', groupId)
    .eq('status', 'finished')
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) throw error;
  return data as { id: string; code: string; topic: string; created_at: string; room_players: { nickname: string; score: number; correct_count: number }[] }[];
}

/* ===== חדרים ===== */
export type RoomStatus = 'lobby' | 'question' | 'reveal' | 'finished';
export interface Room {
  id: string;
  code: string;
  host_id: string;
  group_id: string | null;
  topic: string;
  status: RoomStatus;
  question_seconds: number;
  question_count: number;
  current_index: number;
  question_started_at: string | null;
  created_at: string;
  mode: 'classic' | 'survival';
}
export interface RoomPlayer {
  room_id: string;
  user_id: string;
  nickname: string;
  score: number;
  correct_count: number;
  last_answered_idx: number;
  streak: number;
  eliminated: boolean;
}
export interface RoomQuestion {
  topic: string;
  prompt: string;
  stem?: string | null;
  options: { id: string; text: string }[];
}
export interface RoomKey {
  correct: string;
  explanation: { text?: string | null; idiom?: string | null } | null;
}

export async function createRoom(args: { topic: string; seconds: number; questions: RoomQuestion[]; keys: RoomKey[]; nickname: string; groupId: string | null; mode?: 'classic' | 'survival' }) {
  const { data, error } = await sb().rpc('create_room', {
    p_topic: args.topic,
    p_seconds: args.seconds,
    p_questions: args.questions,
    p_keys: args.keys,
    p_nickname: args.nickname,
    p_group: args.groupId,
    p_mode: args.mode ?? 'classic',
  });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { id: string; code: string };
  return row;
}
export async function joinRoom(code: string, nickname: string): Promise<string> {
  const { data, error } = await sb().rpc('join_room', { p_code: code, p_nickname: nickname });
  if (error) throw error;
  return data as string;
}
export async function fetchRoom(id: string): Promise<Room> {
  const { data, error } = await sb().from('rooms').select('*').eq('id', id).single();
  if (error) throw error;
  return data as Room;
}
export async function fetchPlayers(id: string): Promise<RoomPlayer[]> {
  const { data, error } = await sb().from('room_players').select('*').eq('room_id', id).order('score', { ascending: false });
  if (error) throw error;
  return data as RoomPlayer[];
}
export async function fetchQuestion(roomId: string, idx: number): Promise<RoomQuestion> {
  const { data, error } = await sb().from('room_questions').select('payload').eq('room_id', roomId).eq('idx', idx).single();
  if (error) throw error;
  return (data as { payload: RoomQuestion }).payload;
}
export async function hostControl(roomId: string, action: 'start' | 'reveal' | 'finish', idx?: number) {
  const { error } = await sb().rpc('host_control', { p_room: roomId, p_action: action, p_idx: idx ?? null });
  if (error) throw error;
}
export async function submitAnswer(roomId: string, idx: number, choice: string): Promise<{ is_correct: boolean; points: number }> {
  const { data, error } = await sb().rpc('submit_answer', { p_room: roomId, p_idx: idx, p_choice: choice });
  if (error) throw error;
  return (Array.isArray(data) ? data[0] : data) as { is_correct: boolean; points: number };
}
export async function getKey(roomId: string, idx: number): Promise<{ correct_id: string; explanation: RoomKey['explanation'] }> {
  const { data, error } = await sb().rpc('get_key', { p_room: roomId, p_idx: idx });
  if (error) throw error;
  return (Array.isArray(data) ? data[0] : data) as { correct_id: string; explanation: RoomKey['explanation'] };
}
export async function serverSkewMs(): Promise<number> {
  const t0 = Date.now();
  const { data, error } = await sb().rpc('server_now');
  const t1 = Date.now();
  if (error) return 0;
  return new Date(data as string).getTime() - (t0 + t1) / 2;
}

/** החדרים שלי — כל חדר שפתחתי או שהצטרפתי אליו ב-24 השעות האחרונות */
export interface MyRoom extends Room {
  players: number;
  isHost: boolean;
}
export async function myRooms(userId: string): Promise<MyRoom[]> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data, error } = await sb()
    .from('room_players')
    .select('room_id, rooms!inner(*)')
    .eq('user_id', userId)
    .gte('rooms.created_at', since);
  if (error) throw error;
  const rooms = (data as unknown as { rooms: Room }[]).map((r) => r.rooms);
  if (!rooms.length) return [];
  const { data: ps, error: e2 } = await sb()
    .from('room_players')
    .select('room_id')
    .in('room_id', rooms.map((r) => r.id));
  if (e2) throw e2;
  const counts = new Map<string, number>();
  for (const p of ps as { room_id: string }[]) counts.set(p.room_id, (counts.get(p.room_id) ?? 0) + 1);
  return rooms
    .map((r) => ({ ...r, players: counts.get(r.id) ?? 1, isHost: r.host_id === userId }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** האזנה לשינויים בחדר ובשחקנים */
export function subscribeRoom(roomId: string, onChange: () => void): RealtimeChannel {
  return sb()
    .channel(`room:${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_players', filter: `room_id=eq.${roomId}` }, onChange)
    .subscribe();
}
export function unsubscribe(ch: RealtimeChannel) {
  void supabase?.removeChannel(ch);
}

/* ===== פיד פעילות ===== */
export type EventKind = 'joined' | 'idioms' | 'streak' | 'readiness' | 'daily' | 'duel' | 'room_win' | 'nudge' | 'essay';
export interface FeedEvent {
  id: number;
  kind: EventKind;
  payload: Record<string, unknown>;
  created_at: string;
  user_id: string;
  nickname: string;
  reactions: Record<string, number>;
  mine: string[];
}
export const REACTIONS = ['👏', '🔥', '💪', '😮'] as const;

export async function groupFeed(groupId: string): Promise<FeedEvent[]> {
  const { data, error } = await sb().rpc('group_feed', { p_group: groupId, p_limit: 40 });
  if (error) throw error;
  return data as FeedEvent[];
}
export async function react(eventId: number, emoji: string) {
  const { error } = await sb().rpc('react', { p_event: eventId, p_emoji: emoji });
  if (error) throw error;
}
export async function nudge(groupId: string, to: string) {
  const { error } = await sb().rpc('nudge', { p_group: groupId, p_to: to });
  if (error) throw error;
}
export function subscribeGroup(groupId: string, onChange: () => void): RealtimeChannel {
  return sb()
    .channel(`group:${groupId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'group_events', filter: `group_id=eq.${groupId}` }, onChange)
    .subscribe();
}

/* ===== אתגר יומי ===== */
export interface SharedQuestion extends RoomQuestion {}
export interface DailyState {
  day: string;
  questions: SharedQuestion[];
  result: { correct: number; total: number; ms: number; answers: (string | null)[] } | null;
  keys: RoomKey[] | null;
}
export interface GroupStatus {
  members: number;
  today_done: number;
  group_streak: number;
  week_xp: number;
  weekly_goal: number;
}
export async function ensureDaily(groupId: string, questions: SharedQuestion[], keys: RoomKey[]): Promise<DailyState> {
  const { data, error } = await sb().rpc('ensure_daily', { p_group: groupId, p_questions: questions, p_keys: keys });
  if (error) throw error;
  return data as DailyState;
}
export async function submitDaily(groupId: string, answers: (string | null)[], ms: number): Promise<{ correct: number; total: number; keys: RoomKey[] }> {
  const { data, error } = await sb().rpc('submit_daily', { p_group: groupId, p_answers: answers, p_ms: Math.round(ms) });
  if (error) throw error;
  return data as { correct: number; total: number; keys: RoomKey[] };
}
export async function dailyBoard(groupId: string) {
  const { data, error } = await sb().rpc('daily_board', { p_group: groupId });
  if (error) throw error;
  return data as { user_id: string; nickname: string; correct: number; total: number; ms: number; is_me: boolean }[];
}
export async function groupStatus(groupId: string): Promise<GroupStatus> {
  const { data, error } = await sb().rpc('group_status', { p_group: groupId });
  if (error) throw error;
  return data as GroupStatus;
}

/* ===== דו-קרב ===== */
export interface DuelRow {
  id: string;
  group_id: string | null;
  topic: string;
  created_at: string;
  expires_at: string;
  i_am_challenger: boolean;
  other_nickname: string;
  my_correct: number | null;
  my_ms: number | null;
  other_correct: number | null;
  other_ms: number | null;
  total: number;
}
export async function createDuel(opponent: string, groupId: string | null, topic: string, questions: SharedQuestion[], keys: RoomKey[]): Promise<string> {
  const { data, error } = await sb().rpc('create_duel', { p_opponent: opponent, p_group: groupId, p_topic: topic, p_questions: questions, p_keys: keys });
  if (error) throw error;
  return data as string;
}
export async function submitDuel(duelId: string, answers: (string | null)[], ms: number): Promise<{ correct: number; total: number; keys: RoomKey[] }> {
  const { data, error } = await sb().rpc('submit_duel', { p_duel: duelId, p_answers: answers, p_ms: Math.round(ms) });
  if (error) throw error;
  return data as { correct: number; total: number; keys: RoomKey[] };
}
export async function myDuels(): Promise<DuelRow[]> {
  const { data, error } = await sb().rpc('my_duels');
  if (error) throw error;
  return data as DuelRow[];
}
export async function getDuel(duelId: string): Promise<{ id: string; topic: string; questions: SharedQuestion[]; expires_at: string; played: boolean; keys: RoomKey[] | null; my_answers: (string | null)[] | null }> {
  const { data, error } = await sb().rpc('get_duel', { p_duel: duelId });
  if (error) throw error;
  return data as { id: string; topic: string; questions: SharedQuestion[]; expires_at: string; played: boolean; keys: RoomKey[] | null; my_answers: (string | null)[] | null };
}

/* ===== משחק חי — גרף תשובות ===== */
export async function roomAnswerStats(roomId: string, idx: number): Promise<Record<string, number>> {
  const { data, error } = await sb().rpc('room_answer_stats', { p_room: roomId, p_idx: idx });
  if (error) throw error;
  return Object.fromEntries((data as { choice: string; n: number }[]).map((r) => [r.choice, r.n]));
}

/* ===== השאלון הרשמי (official_items, RLS: חברי קבוצה עם official_access) ===== */
/**
 * מחזיר את השורות שהמשתמש רשאי לקרוא; [] כשאין הרשאה או שהטבלה עוד לא קיימת;
 * null בשגיאה אחרת (רשת וכו') — אז שומרים את מה שכבר במכשיר. לעולם לא זורק.
 */
export async function fetchOfficialItems(): Promise<{ id: string; kind: string; payload: unknown }[] | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from('official_items').select('id,kind,payload');
    if (error) {
      // PGRST205 / 42P01 — הטבלה לא קיימת (המיגרציה לא הורצה); 42501 — אין הרשאה
      if (error.code === 'PGRST205' || error.code === '42P01' || error.code === '42501') return [];
      return null;
    }
    return (data ?? []) as { id: string; kind: string; payload: unknown }[];
  } catch {
    return null;
  }
}
