import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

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
  return 'משהו השתבש. נסו שוב.';
}

/* ===== התחברות בכינוי ===== */
export async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

export async function signInWithNickname(nickname: string): Promise<string> {
  const c = sb();
  let uid = await currentUserId();
  if (!uid) {
    const { data, error } = await c.auth.signInAnonymously();
    if (error) throw error;
    uid = data.user!.id;
  }
  const { error } = await c.rpc('upsert_profile', { p_nickname: nickname });
  if (error) throw error;
  return uid;
}

export async function reportProgress(p: { delta: number; total: number; streak: number; idioms: number; accuracy: number | null }) {
  const { error } = await sb().rpc('report_progress', {
    p_xp_delta: Math.max(0, Math.round(p.delta)),
    p_total_xp: Math.round(p.total),
    p_streak: p.streak,
    p_idioms_mastered: p.idioms,
    p_accuracy: p.accuracy,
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
  is_me: boolean;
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
}
export interface RoomPlayer {
  room_id: string;
  user_id: string;
  nickname: string;
  score: number;
  correct_count: number;
  last_answered_idx: number;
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

export async function createRoom(args: { topic: string; seconds: number; questions: RoomQuestion[]; keys: RoomKey[]; nickname: string; groupId: string | null }) {
  const { data, error } = await sb().rpc('create_room', {
    p_topic: args.topic,
    p_seconds: args.seconds,
    p_questions: args.questions,
    p_keys: args.keys,
    p_nickname: args.nickname,
    p_group: args.groupId,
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
