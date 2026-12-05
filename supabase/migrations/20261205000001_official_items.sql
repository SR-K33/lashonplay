-- ============================================================
-- official_items — השאלון הרשמי (32 שאלות + 4 נושאי חיבור) לחברי קבוצות בלבד (§6א)
-- הטקסט המילולי מהחוברת לא נכנס לריפו ולא לבאנדל; הוא נטען מהשרת רק למשתמש
-- מחובר (לא אורח/אנונימי) שחבר לפחות בקבוצה אחת.
-- כתיבה: רק service_role (scripts/upload-official.ts). אין policy של insert/update/delete.
-- ============================================================

create table if not exists public.official_items (
  id text primary key,
  kind text not null check (kind in ('question', 'essay_prompt')),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.official_items enable row level security;

-- משתמש מחובר, לא אנונימי, וחבר בקבוצה כלשהי
create or replace function public.can_read_official()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    and exists (select 1 from group_members where user_id = auth.uid());
$$;

revoke execute on function public.can_read_official() from public, anon;
grant execute on function public.can_read_official() to authenticated;

drop policy if exists "official: group members read" on public.official_items;
create policy "official: group members read" on public.official_items
  for select using (public.can_read_official());

revoke all on public.official_items from anon, authenticated;
grant select on public.official_items to authenticated;
