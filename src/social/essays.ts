/** ביקורת עמיתים על חיבורים — עטיפות ל-RPC של מיגרציה 0008 (אין גישה ישירה לטבלאות) */
import type { CheckMark } from '@/engine/peerReview';
import { supabase } from './api';

function sb() {
  if (!supabase) throw new Error('התכונות החברתיות לא מוגדרות');
  return supabase;
}

export interface GroupEssayRow {
  id: string;
  author_id: string;
  nickname: string;
  prompt_id: string;
  words: number;
  created_at: string;
  reviews: number;
  reviewed_by_me: boolean;
  is_mine: boolean;
}
export interface EssayReview {
  nickname: string;
  is_me: boolean;
  checks: Record<string, CheckMark>;
  good: string | null;
  improve: string | null;
  updated_at: string;
}
export interface SharedEssay {
  id: string;
  group_id: string;
  prompt_id: string;
  body: string;
  words: number;
  created_at: string;
  nickname: string;
  is_mine: boolean;
  reviews: EssayReview[];
}
export interface MyShare {
  id: string;
  group_id: string;
  group_name: string;
  prompt_id: string;
  words: number;
  created_at: string;
  reviews: EssayReview[];
}

export async function shareEssay(groupId: string, promptId: string, body: string): Promise<string> {
  const { data, error } = await sb().rpc('share_essay', { p_group: groupId, p_prompt: promptId, p_body: body });
  if (error) throw error;
  return data as string;
}
export async function deleteEssayShare(id: string): Promise<void> {
  const { error } = await sb().rpc('delete_essay_share', { p_share: id });
  if (error) throw error;
}
export async function groupEssays(groupId: string): Promise<GroupEssayRow[]> {
  const { data, error } = await sb().rpc('group_essays', { p_group: groupId });
  if (error) throw error;
  return data as GroupEssayRow[];
}
export async function getEssay(id: string): Promise<SharedEssay> {
  const { data, error } = await sb().rpc('get_essay', { p_share: id });
  if (error) throw error;
  return data as SharedEssay;
}
export async function reviewEssay(id: string, checks: Record<string, CheckMark>, good: string, improve: string): Promise<void> {
  const { error } = await sb().rpc('review_essay', { p_share: id, p_checks: checks, p_good: good, p_improve: improve });
  if (error) throw error;
}
export async function myEssayShares(): Promise<MyShare[]> {
  const { data, error } = await sb().rpc('my_essay_shares');
  if (error) throw error;
  return data as MyShare[];
}
