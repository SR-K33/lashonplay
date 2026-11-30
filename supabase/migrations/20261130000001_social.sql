-- LashonPlay P1 — חברתי: פרופילים, קבוצות לימוד, דירוג שבועי, חדרי משחק בזמן אמת
-- התחברות: Anonymous Sign-in (כינוי בלבד). למשתמש אנונימי יש role "authenticated".
-- עקרונות: RLS בכל טבלה; ניקוד בחדרים מחושב בשרת; מפתחות תשובה לא נגישים ללקוח לפני חשיפה.

------------------------------------------------------------
-- פרופילים
------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 2 and 24),
  total_xp int not null default 0 check (total_xp >= 0),
  streak int not null default 0 check (streak >= 0),
  idioms_mastered int not null default 0 check (idioms_mastered between 0 and 150),
  accuracy real check (accuracy is null or accuracy between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles: read own" on public.profiles for select using (id = auth.uid());

create table public.xp_events (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  amount int not null check (amount between 1 and 2000),
  created_at timestamptz not null default now()
);
create index xp_events_user_time on public.xp_events (user_id, created_at);
alter table public.xp_events enable row level security;
-- אין מדיניות — גישה רק דרך פונקציות

------------------------------------------------------------
-- קבוצות לימוד
------------------------------------------------------------
create table public.study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  invite_code text not null unique,
  owner_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create table public.group_members (
  group_id uuid not null references public.study_groups on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table public.study_groups enable row level security;
alter table public.group_members enable row level security;

create or replace function public.is_group_member(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid());
$$;

create policy "groups: members read" on public.study_groups for select using (public.is_group_member(id));
create policy "members: members read" on public.group_members for select using (public.is_group_member(group_id));
-- פרופילים של חברי קבוצה — קריאה (כינוי וסטטיסטיקות בלבד; אין שם מידע אישי)
create policy "profiles: groupmates read" on public.profiles for select using (
  exists (
    select 1 from group_members a join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = profiles.id
  )
);

------------------------------------------------------------
-- חדרי משחק
------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null references auth.users on delete cascade,
  group_id uuid references public.study_groups on delete set null,
  topic text not null,
  status text not null default 'lobby' check (status in ('lobby', 'question', 'reveal', 'finished')),
  question_seconds int not null default 20 check (question_seconds between 5 and 90),
  question_count int not null check (question_count between 1 and 30),
  current_index int not null default -1,
  question_started_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.room_questions (
  room_id uuid not null references public.rooms on delete cascade,
  idx int not null,
  payload jsonb not null, -- {topic, prompt, stem, options:[{id,text}]} — בלי התשובה
  primary key (room_id, idx)
);
create table public.room_keys (
  room_id uuid not null references public.rooms on delete cascade,
  idx int not null,
  correct_id text not null,
  explanation jsonb,
  primary key (room_id, idx)
);
create table public.room_players (
  room_id uuid not null references public.rooms on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  nickname text not null,
  score int not null default 0,
  correct_count int not null default 0,
  last_answered_idx int not null default -1,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create table public.room_answers (
  room_id uuid not null references public.rooms on delete cascade,
  idx int not null,
  user_id uuid not null references auth.users on delete cascade,
  choice text not null,
  is_correct boolean not null,
  points int not null,
  answered_at timestamptz not null default now(),
  primary key (room_id, idx, user_id)
);
alter table public.rooms enable row level security;
alter table public.room_questions enable row level security;
alter table public.room_keys enable row level security; -- ללא מדיניות: לא נגיש ללקוח
alter table public.room_players enable row level security;
alter table public.room_answers enable row level security;

create or replace function public.is_room_player(r uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from room_players where room_id = r and user_id = auth.uid());
$$;

create policy "rooms: players or group read" on public.rooms for select
  using (public.is_room_player(id) or (group_id is not null and public.is_group_member(group_id)));
create policy "room_players: players or group read" on public.room_players for select
  using (public.is_room_player(room_id) or exists (
    select 1 from rooms r where r.id = room_id and r.group_id is not null and public.is_group_member(r.group_id)));
-- שאלה נחשפת רק כשהגיע תורה
create policy "room_questions: current or past" on public.room_questions for select
  using (public.is_room_player(room_id) and idx <= (select current_index from rooms r where r.id = room_id));
-- תשובות של אחרים — רק אחרי חשיפה
create policy "room_answers: own or revealed" on public.room_answers for select
  using (public.is_room_player(room_id) and (
    user_id = auth.uid() or exists (
      select 1 from rooms r where r.id = room_id and (r.status in ('reveal', 'finished') or r.current_index > idx))));

------------------------------------------------------------
-- פונקציות (RPC)
------------------------------------------------------------
create or replace function public.gen_code(len int default 6)
returns text language plpgsql as $$
declare
  alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- בלי 0/O/1/I/L
  res text := '';
begin
  for i in 1..len loop
    res := res || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return res;
end $$;

create or replace function public.server_now() returns timestamptz language sql stable as $$ select now() $$;

-- יצירה/עדכון פרופיל
create or replace function public.upsert_profile(p_nickname text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into profiles (id, nickname) values (auth.uid(), btrim(p_nickname))
  on conflict (id) do update set nickname = excluded.nickname, updated_at = now();
end $$;

-- דיווח התקדמות מהמכשיר (local-first). XP מוגבל לכל קריאה.
create or replace function public.report_progress(p_xp_delta int, p_total_xp int, p_streak int, p_idioms_mastered int, p_accuracy real)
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
    updated_at = now()
  where id = auth.uid();
end $$;

-- קבוצות
create or replace function public.create_group(p_name text)
returns public.study_groups language plpgsql security definer set search_path = public as $$
declare g study_groups;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  loop
    begin
      insert into study_groups (name, invite_code, owner_id) values (btrim(p_name), gen_code(6), auth.uid()) returning * into g;
      exit;
    exception when unique_violation then null; -- קוד תפוס — ננסה שוב
    end;
  end loop;
  insert into group_members (group_id, user_id) values (g.id, auth.uid());
  return g;
end $$;

create or replace function public.join_group(p_code text)
returns public.study_groups language plpgsql security definer set search_path = public as $$
declare g study_groups;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into g from study_groups where invite_code = upper(btrim(p_code));
  if not found then raise exception 'group not found'; end if;
  insert into group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  return g;
end $$;

create or replace function public.leave_group(p_group uuid)
returns void language sql security definer set search_path = public as $$
  delete from group_members where group_id = p_group and user_id = auth.uid();
$$;

-- דירוג שבועי (שבוע מתחיל ביום ראשון, שעון ישראל)
create or replace function public.group_leaderboard(p_group uuid)
returns table (user_id uuid, nickname text, week_xp int, total_xp int, streak int, idioms_mastered int, accuracy real, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare week_start timestamptz;
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  week_start := ((now() at time zone 'Asia/Jerusalem')::date
                 - extract(dow from (now() at time zone 'Asia/Jerusalem'))::int)::timestamp at time zone 'Asia/Jerusalem';
  return query
    select p.id, p.nickname,
      coalesce((select sum(e.amount) from xp_events e where e.user_id = p.id and e.created_at >= week_start), 0)::int,
      p.total_xp, p.streak, p.idioms_mastered, p.accuracy, p.id = auth.uid()
    from group_members m join profiles p on p.id = m.user_id
    where m.group_id = p_group
    order by 3 desc, p.total_xp desc;
end $$;

-- חדרים
create or replace function public.create_room(p_topic text, p_seconds int, p_questions jsonb, p_keys jsonb, p_nickname text, p_group uuid default null)
returns table (id uuid, code text) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare r rooms; n int := jsonb_array_length(p_questions);
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if n <> jsonb_array_length(p_keys) or n = 0 then raise exception 'bad questions'; end if;
  if p_group is not null and not is_group_member(p_group) then raise exception 'not a member'; end if;
  loop
    begin
      insert into rooms (code, host_id, group_id, topic, question_seconds, question_count)
      values (gen_code(6), auth.uid(), p_group, p_topic, p_seconds, n) returning * into r;
      exit;
    exception when unique_violation then null;
    end;
  end loop;
  insert into room_questions (room_id, idx, payload)
    select r.id, (t.ord - 1)::int, t.q from jsonb_array_elements(p_questions) with ordinality as t(q, ord);
  insert into room_keys (room_id, idx, correct_id, explanation)
    select r.id, (t.ord - 1)::int, t.k->>'correct', t.k->'explanation' from jsonb_array_elements(p_keys) with ordinality as t(k, ord);
  insert into room_players (room_id, user_id, nickname) values (r.id, auth.uid(), btrim(p_nickname));
  return query select r.id, r.code;
end $$;

create or replace function public.join_room(p_code text, p_nickname text)
returns uuid language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into r from rooms where code = upper(btrim(p_code)) and created_at > now() - interval '1 day';
  if not found then raise exception 'room not found'; end if;
  if r.status = 'finished' and not exists (select 1 from room_players where room_id = r.id and user_id = auth.uid()) then
    raise exception 'room finished';
  end if;
  insert into room_players (room_id, user_id, nickname) values (r.id, auth.uid(), btrim(p_nickname))
  on conflict (room_id, user_id) do update set nickname = excluded.nickname;
  return r.id;
end $$;

create or replace function public.host_control(p_room uuid, p_action text, p_idx int default null)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = p_room for update;
  if not found or r.host_id <> auth.uid() then raise exception 'not host'; end if;
  if p_action = 'start' then
    if p_idx is null or p_idx < 0 or p_idx >= r.question_count then raise exception 'bad index'; end if;
    update rooms set status = 'question', current_index = p_idx, question_started_at = now() where id = p_room;
  elsif p_action = 'reveal' then
    update rooms set status = 'reveal' where id = p_room and status = 'question';
  elsif p_action = 'finish' then
    update rooms set status = 'finished' where id = p_room;
  else
    raise exception 'bad action';
  end if;
end $$;

create or replace function public.submit_answer(p_room uuid, p_idx int, p_choice text)
returns table (is_correct boolean, points int) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare r rooms; k room_keys; elapsed real; ok boolean; pts int; existing room_answers;
begin
  if not is_room_player(p_room) then raise exception 'not a player'; end if;
  select * into existing from room_answers a where a.room_id = p_room and a.idx = p_idx and a.user_id = auth.uid();
  if found then return query select existing.is_correct, existing.points; return; end if;
  select * into r from rooms where id = p_room;
  if r.status <> 'question' or r.current_index <> p_idx then raise exception 'question closed'; end if;
  elapsed := extract(epoch from (now() - r.question_started_at));
  if elapsed > r.question_seconds + 2 then raise exception 'time is up'; end if;
  select * into k from room_keys where room_id = p_room and idx = p_idx;
  ok := (k.correct_id = p_choice);
  pts := case when ok then 500 + greatest(0, round(500 * (1 - least(elapsed, r.question_seconds) / r.question_seconds)))::int else 0 end;
  insert into room_answers (room_id, idx, user_id, choice, is_correct, points) values (p_room, p_idx, auth.uid(), p_choice, ok, pts);
  update room_players set score = score + pts, correct_count = correct_count + ok::int, last_answered_idx = p_idx
    where room_id = p_room and user_id = auth.uid();
  return query select ok, pts;
end $$;

-- חשיפת התשובה — רק אחרי שהשאלה נסגרה
create or replace function public.get_key(p_room uuid, p_idx int)
returns table (correct_id text, explanation jsonb) language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare r rooms;
begin
  if not is_room_player(p_room) then raise exception 'not a player'; end if;
  select * into r from rooms where id = p_room;
  if not (r.status in ('reveal', 'finished') or r.current_index > p_idx) then raise exception 'not revealed'; end if;
  return query select k.correct_id, k.explanation from room_keys k where k.room_id = p_room and k.idx = p_idx;
end $$;

------------------------------------------------------------
-- הרשאות ו-Realtime
------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select on public.profiles, public.study_groups, public.group_members, public.rooms,
  public.room_questions, public.room_players, public.room_answers to authenticated;
revoke all on public.room_keys, public.xp_events from authenticated;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema public from anon;

alter publication supabase_realtime add table public.rooms, public.room_players;
