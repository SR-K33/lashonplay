-- LashonPlay — 0008: ביקורת עמיתים על חיבורים בקבוצת לימוד
-- עקרונות:
--  * שתי הטבלאות בלי גישה ישירה מהלקוח (RLS מופעל, בלי מדיניות, בלי הרשאות) — הכול דרך פונקציות security definer,
--    שבודקות חברות בקבוצה ומחזירות כינויים בלבד (כמו דו-קרב ואתגר יומי).
--  * רק מזהה הנושא נשמר — לעולם לא טקסט של נושא רשמי מהחוברת.
--  * כל חברי הקבוצה רואים את כל הביקורות (החלטת בעל המוצר, 30.11).

------------------------------------------------------------
-- טבלאות
------------------------------------------------------------
create table public.essay_shares (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups on delete cascade,
  author uuid not null references auth.users on delete cascade,
  prompt_id text not null check (char_length(prompt_id) between 1 and 80),
  body text not null check (char_length(body) between 1 and 20000),
  words int not null check (words >= 0),
  created_at timestamptz not null default now(),
  unique (group_id, author, prompt_id)
);
create index essay_shares_group_time on public.essay_shares (group_id, created_at desc);
alter table public.essay_shares enable row level security; -- ללא מדיניות: גישה רק דרך פונקציות

create table public.essay_reviews (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.essay_shares on delete cascade,
  reviewer uuid not null references auth.users on delete cascade,
  checks jsonb not null default '{}',
  good text check (good is null or char_length(good) <= 600),
  improve text check (improve is null or char_length(improve) <= 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (share_id, reviewer)
);
alter table public.essay_reviews enable row level security; -- ללא מדיניות: גישה רק דרך פונקציות

revoke all on public.essay_shares, public.essay_reviews from anon, authenticated;

------------------------------------------------------------
-- פיד: סוג אירוע חדש
------------------------------------------------------------
alter table public.group_events drop constraint if exists group_events_kind_check;
alter table public.group_events add constraint group_events_kind_check
  check (kind in ('joined', 'idioms', 'streak', 'readiness', 'daily', 'duel', 'room_win', 'nudge', 'essay'));

------------------------------------------------------------
-- פונקציות
------------------------------------------------------------
-- הסרת רווחים/שורות ריקות מהקצוות (btrim מסיר רק רווחים)
create or replace function public.trim_ws(t text) returns text language sql immutable set search_path = '' as $$
  select pg_catalog.regexp_replace(coalesce(t, ''), '^\s+|\s+$', '', 'g');
$$;

-- שיתוף חיבור עם קבוצה. שיתוף חוזר של אותו נושא באותה קבוצה מחליף את הקודם (כולל הביקורות והאירוע בפיד).
create or replace function public.share_essay(p_group uuid, p_prompt text, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare b text; w int; old uuid; sid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  -- מזהה נושא בלבד (essay.orig.001 / essay.official.2026.p1) — לא טקסט חופשי
  if p_prompt is null or p_prompt !~ '^essay\.[a-z0-9._-]{1,74}$' then raise exception 'bad prompt'; end if;
  if p_body is null or char_length(p_body) > 21000 then raise exception 'bad body'; end if;
  b := trim_ws(p_body);
  if char_length(b) not between 1 and 20000 then raise exception 'bad body'; end if;
  w := coalesce(array_length(regexp_split_to_array(b, '\s+'), 1), 0);
  select id into old from essay_shares where group_id = p_group and author = auth.uid() and prompt_id = p_prompt;
  -- תקרה: עד 20 חיבורים משותפים לכותב בקבוצה (מונע הצפה של הפיד והאחסון)
  if old is null and (select count(*) from essay_shares where group_id = p_group and author = auth.uid()) >= 20 then
    raise exception 'share limit';
  end if;
  if old is not null then
    delete from group_events where group_id = p_group and kind = 'essay' and payload->>'share_id' = old::text;
    delete from essay_shares where id = old;
  end if;
  insert into essay_shares (group_id, author, prompt_id, body, words) values (p_group, auth.uid(), p_prompt, b, w)
  returning id into sid;
  insert into group_events (group_id, user_id, kind, payload)
  values (p_group, auth.uid(), 'essay', jsonb_build_object('words', w, 'share_id', sid));
  return sid;
end $$;

-- הפסקת שיתוף — הכותב בלבד. נמחקות גם הביקורות (cascade) והאירוע בפיד.
create or replace function public.delete_essay_share(p_share uuid)
returns void language plpgsql security definer set search_path = public as $$
declare s essay_shares;
begin
  select * into s from essay_shares where id = p_share;
  if not found or s.author <> auth.uid() then raise exception 'essay not found'; end if;
  delete from group_events where group_id = s.group_id and kind = 'essay' and payload->>'share_id' = s.id::text;
  delete from essay_shares where id = s.id;
end $$;

-- רשימת החיבורים בקבוצה (בלי הגוף)
create or replace function public.group_essays(p_group uuid)
returns table (id uuid, author_id uuid, nickname text, prompt_id text, words int, created_at timestamptz,
               reviews int, reviewed_by_me boolean, is_mine boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  return query
    select s.id, s.author, p.nickname, s.prompt_id, s.words, s.created_at,
      (select count(*)::int from essay_reviews r where r.share_id = s.id),
      exists (select 1 from essay_reviews r where r.share_id = s.id and r.reviewer = auth.uid()),
      s.author = auth.uid()
    from essay_shares s join profiles p on p.id = s.author
    where s.group_id = p_group
    order by s.created_at desc
    limit 50;
end $$;

-- הביקורות על שיתוף (פנימי — לשימוש מתוך get_essay / my_essay_shares)
create or replace function public.essay_reviews_json(p_share uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'nickname', p.nickname, 'is_me', r.reviewer = auth.uid(), 'checks', r.checks,
      'good', r.good, 'improve', r.improve, 'updated_at', r.updated_at) order by r.updated_at), '[]'::jsonb)
  from essay_reviews r join profiles p on p.id = r.reviewer
  where r.share_id = p_share;
$$;

-- חיבור אחד + כל הביקורות עליו — לכל חבר בקבוצה
create or replace function public.get_essay(p_share uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s essay_shares;
begin
  select * into s from essay_shares where id = p_share;
  if not found or not is_group_member(s.group_id) then raise exception 'essay not found'; end if;
  return jsonb_build_object(
    'id', s.id, 'group_id', s.group_id, 'prompt_id', s.prompt_id, 'body', s.body, 'words', s.words,
    'created_at', s.created_at, 'nickname', (select nickname from profiles where id = s.author),
    'is_mine', s.author = auth.uid(), 'reviews', essay_reviews_json(s.id));
end $$;

-- כתיבה/עדכון ביקורת — חבר בקבוצה, לא הכותב
create or replace function public.review_essay(p_share uuid, p_checks jsonb, p_good text, p_improve text)
returns void language plpgsql security definer set search_path = public as $$
declare s essay_shares; c jsonb := coalesce(p_checks, '{}'::jsonb); gd text; im text;
begin
  select * into s from essay_shares where id = p_share;
  if not found or not is_group_member(s.group_id) then raise exception 'essay not found'; end if;
  if s.author = auth.uid() then raise exception 'self review'; end if;
  if char_length(coalesce(p_good, '')) > 2000 or char_length(coalesce(p_improve, '')) > 2000 then raise exception 'too long'; end if;
  gd := nullif(trim_ws(p_good), '');
  im := nullif(trim_ws(p_improve), '');
  if jsonb_typeof(c) <> 'object' or pg_column_size(c) >= 4000 then raise exception 'bad checks'; end if;
  -- מפתחות רק בתבנית של מזהי רשימת הבדיקה (check.01) — לא __proto__ וכדומה
  if exists (select 1 from jsonb_each(c) e
             where e.key !~ '^[a-z0-9._-]{1,60}$' or e.key in ('__proto__', 'constructor', 'prototype')
                or jsonb_typeof(e.value) <> 'string' or (e.value #>> '{}') not in ('yes', 'no', 'unsure')) then
    raise exception 'bad checks';
  end if;
  if gd is null and im is null then raise exception 'empty review'; end if;
  if char_length(coalesce(gd, '')) > 600 or char_length(coalesce(im, '')) > 600 then raise exception 'too long'; end if;
  insert into essay_reviews (share_id, reviewer, checks, good, improve) values (s.id, auth.uid(), c, gd, im)
  on conflict (share_id, reviewer) do update set checks = excluded.checks, good = excluded.good, improve = excluded.improve, updated_at = now();
end $$;

-- השיתופים שלי + הביקורות שקיבלתי
create or replace function public.my_essay_shares()
returns table (id uuid, group_id uuid, group_name text, prompt_id text, words int, created_at timestamptz, reviews jsonb)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  return query
    select s.id, s.group_id, g.name, s.prompt_id, s.words, s.created_at, essay_reviews_json(s.id)
    from essay_shares s join study_groups g on g.id = s.group_id
    where s.author = auth.uid()
    order by s.created_at desc;
end $$;

------------------------------------------------------------
-- הרשאות — פונקציה חדשה מקבלת EXECUTE ל-PUBLIC כברירת מחדל; שוללים ונותנים רק למחוברים
------------------------------------------------------------
revoke execute on function public.share_essay(uuid, text, text) from public, anon;
revoke execute on function public.delete_essay_share(uuid) from public, anon;
revoke execute on function public.group_essays(uuid) from public, anon;
revoke execute on function public.get_essay(uuid) from public, anon;
revoke execute on function public.review_essay(uuid, jsonb, text, text) from public, anon;
revoke execute on function public.my_essay_shares() from public, anon;
grant execute on function public.share_essay(uuid, text, text) to authenticated;
grant execute on function public.delete_essay_share(uuid) to authenticated;
grant execute on function public.group_essays(uuid) to authenticated;
grant execute on function public.get_essay(uuid) to authenticated;
grant execute on function public.review_essay(uuid, jsonb, text, text) to authenticated;
grant execute on function public.my_essay_shares() to authenticated;
-- essay_reviews_json פנימית: מחזירה ביקורות לפי מזהה בלי בדיקת חברות — אסור לחשוף אותה ללקוח
revoke execute on function public.essay_reviews_json(uuid) from public, anon, authenticated;
-- trim_ws: פונקציית עזר פנימית — לא נחשפת דרך /rpc
revoke execute on function public.trim_ws(text) from public, anon, authenticated;
