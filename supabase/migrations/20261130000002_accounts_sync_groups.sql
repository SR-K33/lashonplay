-- LashonPlay — חשבונות (שם משתמש + סיסמה), סנכרון התקדמות, והתקדמות חברי קבוצה
-- שם המשתמש ממופה לכתובת מייל סינתטית בצד הלקוח (בלי מייל אמיתי); אישור מייל כבוי בפרויקט.

------------------------------------------------------------
-- פרופיל: שם משתמש + נתוני התקדמות לקבוצה
------------------------------------------------------------
alter table public.profiles
  add column if not exists username text unique
    check (username ~ '^[a-z0-9_.א-ת-]{2,15}$'),
  add column if not exists topic_progress jsonb,
  add column if not exists readiness real check (readiness is null or readiness between 0 and 1),
  add column if not exists last_active_at timestamptz;

------------------------------------------------------------
-- סנכרון התקדמות מלא (גיבוי של המצב המקומי)
------------------------------------------------------------
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null check (pg_column_size(data) < 3000000),
  xp int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.user_progress enable row level security;
drop policy if exists "progress: own" on public.user_progress;
create policy "progress: own" on public.user_progress for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.user_progress from anon;
grant select, insert, update on public.user_progress to authenticated;

------------------------------------------------------------
-- שם משתמש
------------------------------------------------------------
create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where username = lower(btrim(p_username)));
$$;

create or replace function public.set_username(p_username text, p_nickname text)
returns void language plpgsql security definer set search_path = public as $$
declare u text := lower(btrim(p_username));
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if u !~ '^[a-z0-9_.א-ת-]{2,15}$' then raise exception 'bad username'; end if;
  if exists (select 1 from profiles where username = u and id <> auth.uid()) then raise exception 'username taken'; end if;
  insert into profiles (id, nickname, username) values (auth.uid(), btrim(p_nickname), u)
  on conflict (id) do update set username = excluded.username, nickname = excluded.nickname, updated_at = now();
end $$;

------------------------------------------------------------
-- דיווח התקדמות — גרסה מורחבת (התקדמות לפי נושא + מוכנות)
------------------------------------------------------------
create or replace function public.report_progress(
  p_xp_delta int, p_total_xp int, p_streak int, p_idioms_mastered int, p_accuracy real,
  p_topics jsonb, p_readiness real)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_xp_delta > 0 then
    insert into xp_events (user_id, amount) values (auth.uid(), least(p_xp_delta, 2000));
  end if;
  update profiles set
    total_xp = greatest(total_xp, least(p_total_xp, total_xp + greatest(p_xp_delta, 0))),
    streak = greatest(0, least(p_streak, 3650)),
    idioms_mastered = greatest(0, least(p_idioms_mastered, 150)),
    accuracy = case when p_accuracy between 0 and 1 then p_accuracy else accuracy end,
    topic_progress = case when jsonb_typeof(p_topics) = 'object' and pg_column_size(p_topics) < 2000 then p_topics else topic_progress end,
    readiness = case when p_readiness between 0 and 1 then p_readiness else readiness end,
    last_active_at = now(),
    updated_at = now()
  where id = auth.uid();
end $$;

-- הגרסה הישנה (לקוחות שעוד לא התעדכנו) — מעדכנת גם "פעיל לאחרונה"
create or replace function public.report_progress(p_xp_delta int, p_total_xp int, p_streak int, p_idioms_mastered int, p_accuracy real)
returns void language sql security definer set search_path = public as $$
  select public.report_progress(p_xp_delta, p_total_xp, p_streak, p_idioms_mastered, p_accuracy, null, null);
$$;

------------------------------------------------------------
-- דירוג + התקדמות חברי הקבוצה
------------------------------------------------------------
drop function if exists public.group_leaderboard(uuid);
create function public.group_leaderboard(p_group uuid)
returns table (user_id uuid, nickname text, week_xp int, total_xp int, streak int, idioms_mastered int,
               accuracy real, topic_progress jsonb, readiness real, last_active_at timestamptz, is_owner boolean, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare week_start timestamptz; owner uuid;
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  select owner_id into owner from study_groups where id = p_group;
  week_start := ((now() at time zone 'Asia/Jerusalem')::date
                 - extract(dow from (now() at time zone 'Asia/Jerusalem'))::int)::timestamp at time zone 'Asia/Jerusalem';
  return query
    select p.id, p.nickname,
      coalesce((select sum(e.amount) from xp_events e where e.user_id = p.id and e.created_at >= week_start), 0)::int,
      p.total_xp, p.streak, p.idioms_mastered, p.accuracy, p.topic_progress, p.readiness, p.last_active_at,
      p.id = owner, p.id = auth.uid()
    from group_members m join profiles p on p.id = m.user_id
    where m.group_id = p_group
    order by 3 desc, p.total_xp desc;
end $$;

------------------------------------------------------------
-- הרשאות
------------------------------------------------------------
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema public from anon;
-- זמינות שם משתמש נבדקת לפני הרשמה — גם ללא התחברות
grant execute on function public.username_available(text) to anon;
