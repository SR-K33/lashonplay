-- LashonPlay — הקשחת שם משתמש (בעקבות סקירת אבטחה)
-- 1. שם המשתמש נקשר לזהות ההתחברות בפועל: חייב להתאים למייל הסינתטי של החשבון המחובר,
--    ומשתמש אנונימי לא יכול לתפוס שם. מונע "תפיסת" שמות של אחרים.
-- 2. עמודת username לא נחשפת לחברי קבוצה (היא חצי מפרטי ההתחברות) — הרשאת עמודות.

create or replace function public.username_email(u text)
returns text language sql immutable as $$
  select 'u' || encode(convert_to(lower(btrim(u)), 'UTF8'), 'hex') || '@users.lashonplay.invalid';
$$;

create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select not exists (select 1 from public.profiles where username = lower(btrim(p_username)))
     and not exists (select 1 from auth.users where email = public.username_email(p_username));
$$;

create or replace function public.set_username(p_username text, p_nickname text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare u text := lower(btrim(p_username)); acct_email text; anon boolean;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if u !~ '^[a-z0-9_.א-ת-]{2,15}$' then raise exception 'bad username'; end if;
  select email, coalesce(is_anonymous, false) into acct_email, anon from auth.users where id = auth.uid();
  if anon or acct_email is null or acct_email <> public.username_email(u) then
    raise exception 'username does not match account';
  end if;
  if exists (select 1 from profiles where username = u and id <> auth.uid()) then raise exception 'username taken'; end if;
  insert into profiles (id, nickname, username) values (auth.uid(), btrim(p_nickname), u)
  on conflict (id) do update set username = excluded.username, nickname = excluded.nickname, updated_at = now();
end $$;

-- הרשאות עמודות: כל העמודות פרט ל-username
revoke select on public.profiles from authenticated;
grant select (id, nickname, total_xp, streak, idioms_mastered, accuracy, topic_progress, readiness, last_active_at, created_at, updated_at)
  on public.profiles to authenticated;

grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.set_username(text, text) to authenticated;
revoke execute on function public.username_email(text) from anon;
