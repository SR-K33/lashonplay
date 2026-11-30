/**
 * room-bot — "חבר וירטואלי" לבדיקת משחק חי: מצטרף לחדר לפי קוד ועונה על כל שאלה.
 * הרצה: npx tsx scripts/room-bot.ts <CODE> [nickname]
 * עונה אחרי 2–5 שניות, בוחר אפשרות אקראית. מסתיים כשהמשחק נגמר (או אחרי 5 דקות).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const [code, nick = 'חבר וירטואלי'] = process.argv.slice(2);
if (!code) throw new Error('usage: room-bot <CODE> [nickname]');
const env = Object.fromEntries(
  readFileSync(join(import.meta.dirname, '..', '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const c = createClient(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
await c.auth.signInAnonymously();
await c.rpc('upsert_profile', { p_nickname: nick });
const { data: roomId, error } = await c.rpc('join_room', { p_code: code, p_nickname: nick });
if (error) throw error;
console.log(`joined ${code} as ${nick}`);

const answered = new Set<number>();
const deadline = Date.now() + 5 * 60_000;
while (Date.now() < deadline) {
  const { data: room } = await c.from('rooms').select('status,current_index').eq('id', roomId).single();
  if (room?.status === 'finished') break;
  if (room?.status === 'question' && !answered.has(room.current_index)) {
    answered.add(room.current_index);
    const { data: q } = await c.from('room_questions').select('payload').eq('room_id', roomId).eq('idx', room.current_index).single();
    const opts = (q?.payload as { options: { id: string }[] }).options;
    await new Promise((r) => setTimeout(r, 2000 + Math.random() * 3000));
    const pick = opts[Math.floor(Math.random() * opts.length)]!.id;
    const res = await c.rpc('submit_answer', { p_room: roomId, p_idx: room.current_index, p_choice: pick });
    console.log(`q${room.current_index + 1}:`, res.error?.message ?? res.data);
  }
  await new Promise((r) => setTimeout(r, 800));
}
console.log('done');
