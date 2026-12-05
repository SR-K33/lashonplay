-- ============================================================
-- official_items — השאלון הרשמי (32 שאלות + 4 נושאי חיבור) לחברי קבוצות מורשות בלבד (§6א)
-- הטקסט המילולי מהחוברת לא נכנס לריפו ולא לבאנדל; הוא נטען מהשרת רק למשתמש
-- מחובר (לא אורח/אנונימי) שחבר בקבוצה שסומנה official_access = true.
-- הסימון נעשה רק ב-service_role (scripts/upload-official.ts --grant-group <קוד>), לא מהלקוח:
-- כל אחד יכול להירשם ולפתוח קבוצה, ולכן חברות בקבוצה כלשהי אינה מספיקה.
-- כתיבה ל-official_items: רק service_role. אין policy של insert/update/delete.
-- ============================================================

------------------------------------------------------------
-- הרשאת קבוצה לשאלון הרשמי
------------------------------------------------------------
alter table public.study_groups add column if not exists official_access boolean not null default false;

-- הלקוח לא כותב ל-study_groups ישירות (רק דרך RPC כמו create_group/join_group); סוגרים כתיבה ישירה
revoke insert, update, delete on public.study_groups from anon, authenticated;

-- שמירה ברמת העמודה: גם RPC עתידי (security definer) שנקרא ע"י משתמש לא יכול להדליק את הדגל.
-- מותר רק בלי JWT (SQL Editor / מיגרציה) או עם תפקיד service_role.
create or replace function public.guard_official_access()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.official_access is distinct from (case when tg_op = 'INSERT' then false else old.official_access end)
     and auth.jwt() is not null
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'official_access can only be set by the service role';
  end if;
  return new;
end $$;

drop trigger if exists study_groups_guard_official_access on public.study_groups;
create trigger study_groups_guard_official_access
  before insert or update of official_access on public.study_groups
  for each row execute function public.guard_official_access();

revoke execute on function public.guard_official_access() from public, anon, authenticated;

------------------------------------------------------------
-- הטבלה
------------------------------------------------------------
create table if not exists public.official_items (
  id text primary key,
  kind text not null check (kind in ('question', 'essay_prompt')),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.official_items enable row level security;

-- משתמש מחובר, לא אנונימי, וחבר בקבוצה שיש לה official_access
create or replace function public.can_read_official()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    and exists (
      select 1 from group_members m join study_groups g on g.id = m.group_id
      where m.user_id = auth.uid() and g.official_access
    );
$$;

revoke execute on function public.can_read_official() from public, anon;
grant execute on function public.can_read_official() to authenticated;

drop policy if exists "official: group members read" on public.official_items;
create policy "official: group members read" on public.official_items
  for select using (public.can_read_official());

revoke all on public.official_items from anon, authenticated;
grant select on public.official_items to authenticated;
