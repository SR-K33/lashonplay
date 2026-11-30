-- LashonPlay — מעורבות בקבוצה: פיד פעילות ותגובות, אתגר יומי, דו-קרב, שדרוג המשחק החי
-- עקרונות: ניקוד בשרת בלבד; מפתחות תשובה לא נקראים ישירות; RLS בכל טבלה.

------------------------------------------------------------
-- כלי עזר
------------------------------------------------------------
create or replace function public.israel_today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Jerusalem')::date;
$$;

------------------------------------------------------------
-- 1. פיד פעילות + תגובות
------------------------------------------------------------
create table public.group_events (
  id bigserial primary key,
  group_id uuid not null references public.study_groups on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('joined', 'idioms', 'streak', 'readiness', 'daily', 'duel', 'room_win', 'nudge')),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index group_events_group_time on public.group_events (group_id, created_at desc);
alter table public.group_events enable row level security;
create policy "events: members read" on public.group_events for select using (public.is_group_member(group_id));

create table public.event_reactions (
  event_id bigint not null references public.group_events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  emoji text not null check (emoji in ('👏', '🔥', '💪', '😮')),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id, emoji)
);
alter table public.event_reactions enable row level security;
create policy "reactions: members read" on public.event_reactions for select
  using (exists (select 1 from group_events e where e.id = event_id and public.is_group_member(e.group_id)));

-- אירוע לכל הקבוצות של המשתמש (פנימי — לא נחשף ללקוח)
create or replace function public.emit_event(p_user uuid, p_kind text, p_payload jsonb, p_group uuid default null)
returns void language sql security definer set search_path = public as $$
  insert into group_events (group_id, user_id, kind, payload)
  select m.group_id, p_user, p_kind, coalesce(p_payload, '{}'::jsonb)
  from group_members m
  where m.user_id = p_user and (p_group is null or m.group_id = p_group);
$$;

create or replace function public.group_feed(p_group uuid, p_limit int default 30)
returns table (id bigint, kind text, payload jsonb, created_at timestamptz, user_id uuid, nickname text, reactions jsonb, mine text[])
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  return query
    select e.id, e.kind, e.payload, e.created_at, e.user_id, p.nickname,
      coalesce((select jsonb_object_agg(x.emoji, x.n) from (select r.emoji, count(*)::int n from event_reactions r where r.event_id = e.id group by r.emoji) x), '{}'::jsonb),
      coalesce((select array_agg(r.emoji) from event_reactions r where r.event_id = e.id and r.user_id = auth.uid()), '{}')
    from group_events e join profiles p on p.id = e.user_id
    where e.group_id = p_group
    order by e.created_at desc
    limit least(greatest(p_limit, 1), 100);
end $$;

create or replace function public.react(p_event bigint, p_emoji text)
returns void language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  select group_id into g from group_events where id = p_event;
  if g is null or not is_group_member(g) then raise exception 'not a member'; end if;
  if exists (select 1 from event_reactions where event_id = p_event and user_id = auth.uid() and emoji = p_emoji) then
    delete from event_reactions where event_id = p_event and user_id = auth.uid() and emoji = p_emoji;
  else
    insert into event_reactions (event_id, user_id, emoji) values (p_event, auth.uid(), p_emoji);
  end if;
end $$;

-- "בוא נתרגל" — פעם ביום לכל זוג
create or replace function public.nudge(p_group uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  if not exists (select 1 from group_members where group_id = p_group and user_id = p_to) then raise exception 'not a member'; end if;
  if p_to = auth.uid() then raise exception 'self'; end if;
  if exists (select 1 from group_events where group_id = p_group and user_id = auth.uid() and kind = 'nudge'
             and payload->>'to' = p_to::text and created_at > now() - interval '20 hours') then
    raise exception 'already nudged';
  end if;
  insert into group_events (group_id, user_id, kind, payload)
  values (p_group, auth.uid(), 'nudge', jsonb_build_object('to', p_to, 'to_nickname', (select nickname from profiles where id = p_to)));
end $$;

-- הצטרפות לקבוצה — אירוע "הצטרף/ה"
create or replace function public.join_group(p_code text)
returns public.study_groups language plpgsql security definer set search_path = public as $$
declare g study_groups; is_new boolean;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into g from study_groups where invite_code = upper(btrim(p_code));
  if not found then raise exception 'group not found'; end if;
  is_new := not exists (select 1 from group_members where group_id = g.id and user_id = auth.uid());
  insert into group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  if is_new then
    insert into group_events (group_id, user_id, kind, payload) values (g.id, auth.uid(), 'joined', '{}');
  end if;
  return g;
end $$;

-- דיווח התקדמות — עם אירועי ציון דרך (ניבים, רצף, מוכנות)
create or replace function public.report_progress(
  p_xp_delta int, p_total_xp int, p_streak int, p_idioms_mastered int, p_accuracy real,
  p_topics jsonb, p_readiness real)
returns void language plpgsql security definer set search_path = public as $$
declare o profiles; n_idioms int; n_streak int; n_ready real;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into o from profiles where id = auth.uid();
  if p_xp_delta > 0 then
    insert into xp_events (user_id, amount) values (auth.uid(), least(p_xp_delta, 2000));
  end if;
  n_idioms := greatest(0, least(p_idioms_mastered, 150));
  n_streak := greatest(0, least(p_streak, 3650));
  n_ready := case when p_readiness between 0 and 1 then p_readiness else o.readiness end;
  update profiles set
    total_xp = greatest(total_xp, least(p_total_xp, total_xp + greatest(p_xp_delta, 0))),
    streak = n_streak,
    idioms_mastered = n_idioms,
    accuracy = case when p_accuracy between 0 and 1 then p_accuracy else accuracy end,
    topic_progress = case when jsonb_typeof(p_topics) = 'object' and pg_column_size(p_topics) < 2000 then p_topics else topic_progress end,
    readiness = n_ready,
    last_active_at = now(),
    updated_at = now()
  where id = auth.uid();
  if o.id is null then return; end if;
  if n_idioms >= 10 and n_idioms / 10 > coalesce(o.idioms_mastered, 0) / 10 then
    perform emit_event(auth.uid(), 'idioms', jsonb_build_object('count', (n_idioms / 10) * 10));
  end if;
  if n_streak <> coalesce(o.streak, 0) and n_streak in (3, 5, 7, 10, 14, 21, 30) then
    perform emit_event(auth.uid(), 'streak', jsonb_build_object('days', n_streak));
  end if;
  if n_ready is not null and floor(n_ready * 4) > floor(coalesce(o.readiness, 0) * 4) and n_ready >= 0.25 then
    perform emit_event(auth.uid(), 'readiness', jsonb_build_object('pct', (floor(n_ready * 4) * 25)::int));
  end if;
end $$;

------------------------------------------------------------
-- 2. אתגר יומי קבוצתי
------------------------------------------------------------
create table public.daily_challenges (
  group_id uuid not null references public.study_groups on delete cascade,
  day date not null,
  questions jsonb not null,
  keys jsonb not null,
  created_at timestamptz not null default now(),
  primary key (group_id, day)
);
alter table public.daily_challenges enable row level security; -- ללא מדיניות: גישה רק דרך פונקציות

create table public.daily_results (
  group_id uuid not null references public.study_groups on delete cascade,
  day date not null,
  user_id uuid not null references auth.users on delete cascade,
  correct int not null,
  total int not null,
  ms int not null,
  answers jsonb not null,
  created_at timestamptz not null default now(),
  primary key (group_id, day, user_id)
);
alter table public.daily_results enable row level security;
create policy "daily_results: members read" on public.daily_results for select using (public.is_group_member(group_id));

-- מחזיר את האתגר של היום (יוצר אותו אם הוא הראשון). התשובות — רק למי שכבר הגיש.
create or replace function public.ensure_daily(p_group uuid, p_questions jsonb, p_keys jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d date := israel_today(); c daily_challenges; r daily_results;
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  if jsonb_array_length(p_questions) between 1 and 10 and jsonb_array_length(p_questions) = jsonb_array_length(p_keys) then
    insert into daily_challenges (group_id, day, questions, keys) values (p_group, d, p_questions, p_keys) on conflict do nothing;
  end if;
  select * into c from daily_challenges where group_id = p_group and day = d;
  if not found then raise exception 'no challenge'; end if;
  select * into r from daily_results where group_id = p_group and day = d and user_id = auth.uid();
  return jsonb_build_object(
    'day', d,
    'questions', c.questions,
    'result', case when r.user_id is null then null else jsonb_build_object('correct', r.correct, 'total', r.total, 'ms', r.ms, 'answers', r.answers) end,
    'keys', case when r.user_id is null then null else c.keys end);
end $$;

create or replace function public.submit_daily(p_group uuid, p_answers jsonb, p_ms int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d date := israel_today(); c daily_challenges; n int; ok int := 0;
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  select * into c from daily_challenges where group_id = p_group and day = d;
  if not found then raise exception 'no challenge'; end if;
  if exists (select 1 from daily_results where group_id = p_group and day = d and user_id = auth.uid()) then raise exception 'already played'; end if;
  n := jsonb_array_length(c.keys);
  for i in 0 .. n - 1 loop
    if (c.keys -> i ->> 'correct') = (p_answers ->> i) then ok := ok + 1; end if;
  end loop;
  insert into daily_results (group_id, day, user_id, correct, total, ms, answers)
  values (p_group, d, auth.uid(), ok, n, greatest(0, least(p_ms, 3600000)), coalesce(p_answers, '[]'::jsonb));
  insert into group_events (group_id, user_id, kind, payload) values (p_group, auth.uid(), 'daily', jsonb_build_object('correct', ok, 'total', n));
  return jsonb_build_object('correct', ok, 'total', n, 'keys', c.keys);
end $$;

create or replace function public.daily_board(p_group uuid)
returns table (user_id uuid, nickname text, correct int, total int, ms int, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  return query
    select r.user_id, p.nickname, r.correct, r.total, r.ms, r.user_id = auth.uid()
    from daily_results r join profiles p on p.id = r.user_id
    where r.group_id = p_group and r.day = israel_today()
    order by r.correct desc, r.ms asc;
end $$;

-- מצב הקבוצה: חברים, כמה עשו את האתגר היום, רצף קבוצתי, יעד שבועי משותף
alter table public.study_groups add column if not exists weekly_goal int check (weekly_goal is null or weekly_goal between 100 and 100000);

create or replace function public.group_status(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare members int; today_done int; streak int := 0; d date; week_start timestamptz; week_xp int; goal int;
begin
  if not is_group_member(p_group) then raise exception 'not a member'; end if;
  select count(*) into members from group_members where group_id = p_group;
  select count(*) into today_done from daily_results where group_id = p_group and day = israel_today();
  -- רצף קבוצתי: ימים רצופים שבהם כל החברים עשו את האתגר (היום נספר אם הושלם)
  d := case when today_done >= members then israel_today() else israel_today() - 1 end;
  loop
    exit when (select count(*) from daily_results where group_id = p_group and day = d) < members or streak > 365;
    streak := streak + 1;
    d := d - 1;
  end loop;
  week_start := ((now() at time zone 'Asia/Jerusalem')::date
                 - extract(dow from (now() at time zone 'Asia/Jerusalem'))::int)::timestamp at time zone 'Asia/Jerusalem';
  select coalesce(sum(e.amount), 0)::int into week_xp
    from xp_events e join group_members m on m.user_id = e.user_id
    where m.group_id = p_group and e.created_at >= week_start;
  select coalesce(weekly_goal, greatest(members, 1) * 300) into goal from study_groups where id = p_group;
  return jsonb_build_object('members', members, 'today_done', today_done, 'group_streak', streak, 'week_xp', week_xp, 'weekly_goal', goal);
end $$;

------------------------------------------------------------
-- 3. דו-קרב לא בזמן אמת
------------------------------------------------------------
create table public.duels (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.study_groups on delete set null,
  challenger uuid not null references auth.users on delete cascade,
  opponent uuid not null references auth.users on delete cascade,
  topic text not null,
  questions jsonb not null,
  keys jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '3 days'
);
alter table public.duels enable row level security; -- ללא מדיניות: גישה רק דרך פונקציות

create table public.duel_results (
  duel_id uuid not null references public.duels on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  correct int not null,
  total int not null,
  ms int not null,
  answers jsonb not null,
  created_at timestamptz not null default now(),
  primary key (duel_id, user_id)
);
alter table public.duel_results enable row level security; -- גישה דרך פונקציות

create or replace function public.create_duel(p_opponent uuid, p_group uuid, p_topic text, p_questions jsonb, p_keys jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare did uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_opponent = auth.uid() then raise exception 'self'; end if;
  if not exists (select 1 from group_members a join group_members b on a.group_id = b.group_id
                 where a.user_id = auth.uid() and b.user_id = p_opponent and (p_group is null or a.group_id = p_group)) then
    raise exception 'not a member';
  end if;
  if jsonb_array_length(p_questions) not between 3 and 15 or jsonb_array_length(p_questions) <> jsonb_array_length(p_keys) then
    raise exception 'bad questions';
  end if;
  insert into duels (group_id, challenger, opponent, topic, questions, keys)
  values (p_group, auth.uid(), p_opponent, p_topic, p_questions, p_keys) returning id into did;
  return did;
end $$;

create or replace function public.submit_duel(p_duel uuid, p_answers jsonb, p_ms int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d duels; n int; ok int := 0; other duel_results; mine_ms int := greatest(0, least(p_ms, 3600000));
begin
  select * into d from duels where id = p_duel;
  if not found or auth.uid() not in (d.challenger, d.opponent) then raise exception 'not a player'; end if;
  if exists (select 1 from duel_results where duel_id = p_duel and user_id = auth.uid()) then raise exception 'already played'; end if;
  if d.expires_at < now() then raise exception 'expired'; end if;
  n := jsonb_array_length(d.keys);
  for i in 0 .. n - 1 loop
    if (d.keys -> i ->> 'correct') = (p_answers ->> i) then ok := ok + 1; end if;
  end loop;
  insert into duel_results (duel_id, user_id, correct, total, ms, answers) values (p_duel, auth.uid(), ok, n, mine_ms, coalesce(p_answers, '[]'::jsonb));
  select * into other from duel_results where duel_id = p_duel and user_id <> auth.uid();
  if other.user_id is not null and d.group_id is not null then
    insert into group_events (group_id, user_id, kind, payload)
    values (d.group_id, case when ok > other.correct or (ok = other.correct and mine_ms < other.ms) then auth.uid() else other.user_id end, 'duel',
      jsonb_build_object(
        'loser', (select nickname from profiles where id = case when ok > other.correct or (ok = other.correct and mine_ms < other.ms) then other.user_id else auth.uid() end),
        'score', greatest(ok, other.correct) || ':' || least(ok, other.correct)));
  end if;
  return jsonb_build_object('correct', ok, 'total', n, 'keys', d.keys);
end $$;

-- הדו-קרבות שלי (בלי מפתחות)
create or replace function public.my_duels()
returns table (id uuid, group_id uuid, topic text, created_at timestamptz, expires_at timestamptz, i_am_challenger boolean,
               other_nickname text, my_correct int, my_ms int, other_correct int, other_ms int, total int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query
    select d.id, d.group_id, d.topic, d.created_at, d.expires_at, d.challenger = auth.uid(),
      p.nickname, me.correct, me.ms,
      case when me.user_id is not null then ot.correct end,  -- תוצאת היריב נחשפת רק אחרי ששיחקת
      case when me.user_id is not null then ot.ms end,
      jsonb_array_length(d.keys)
    from duels d
    join profiles p on p.id = case when d.challenger = auth.uid() then d.opponent else d.challenger end
    left join duel_results me on me.duel_id = d.id and me.user_id = auth.uid()
    left join duel_results ot on ot.duel_id = d.id and ot.user_id <> auth.uid()
    where auth.uid() in (d.challenger, d.opponent) and d.created_at > now() - interval '14 days'
    order by d.created_at desc;
end $$;

create or replace function public.get_duel(p_duel uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d duels; me duel_results;
begin
  select * into d from duels where id = p_duel;
  if not found or auth.uid() not in (d.challenger, d.opponent) then raise exception 'not a player'; end if;
  select * into me from duel_results where duel_id = p_duel and user_id = auth.uid();
  return jsonb_build_object('id', d.id, 'topic', d.topic, 'questions', d.questions, 'expires_at', d.expires_at,
    'played', me.user_id is not null,
    'keys', case when me.user_id is not null then d.keys end,
    'my_answers', me.answers);
end $$;

------------------------------------------------------------
-- 4. שדרוג המשחק החי: רצף-בונוס, מצב "הישרדות", גרף תשובות, אירוע ניצחון
------------------------------------------------------------
alter table public.rooms add column if not exists mode text not null default 'classic' check (mode in ('classic', 'survival'));
alter table public.room_players add column if not exists streak int not null default 0;
alter table public.room_players add column if not exists eliminated boolean not null default false;

drop function if exists public.create_room(text, int, jsonb, jsonb, text, uuid);
create function public.create_room(p_topic text, p_seconds int, p_questions jsonb, p_keys jsonb, p_nickname text,
                                   p_group uuid default null, p_mode text default 'classic')
returns table (id uuid, code text) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare r rooms; n int := jsonb_array_length(p_questions);
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if n <> jsonb_array_length(p_keys) or n = 0 then raise exception 'bad questions'; end if;
  if p_group is not null and not is_group_member(p_group) then raise exception 'not a member'; end if;
  if p_mode not in ('classic', 'survival') then raise exception 'bad mode'; end if;
  loop
    begin
      insert into rooms (code, host_id, group_id, topic, question_seconds, question_count, mode)
      values (gen_code(6), auth.uid(), p_group, p_topic, p_seconds, n, p_mode) returning * into r;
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

create or replace function public.submit_answer(p_room uuid, p_idx int, p_choice text)
returns table (is_correct boolean, points int) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare r rooms; k room_keys; elapsed real; ok boolean; pts int; existing room_answers; pl room_players; new_streak int;
begin
  if not is_room_player(p_room) then raise exception 'not a player'; end if;
  select * into existing from room_answers a where a.room_id = p_room and a.idx = p_idx and a.user_id = auth.uid();
  if found then return query select existing.is_correct, existing.points; return; end if;
  select * into r from rooms where id = p_room;
  if r.status <> 'question' or r.current_index <> p_idx then raise exception 'question closed'; end if;
  select * into pl from room_players where room_id = p_room and user_id = auth.uid();
  if pl.eliminated then raise exception 'eliminated'; end if;
  elapsed := extract(epoch from (now() - r.question_started_at));
  if elapsed > r.question_seconds + 2 then raise exception 'time is up'; end if;
  select * into k from room_keys where room_id = p_room and idx = p_idx;
  ok := (k.correct_id = p_choice);
  new_streak := case when ok then pl.streak + 1 else 0 end;
  -- בסיס 500 + עד 500 על מהירות + בונוס רצף (50 לכל תשובה נכונה ברצף מהשנייה, עד 250)
  pts := case when ok then 500 + greatest(0, round(500 * (1 - least(elapsed, r.question_seconds) / r.question_seconds)))::int
                        + least(greatest(new_streak - 1, 0), 5) * 50
              else 0 end;
  insert into room_answers (room_id, idx, user_id, choice, is_correct, points) values (p_room, p_idx, auth.uid(), p_choice, ok, pts);
  update room_players set score = score + pts, correct_count = correct_count + ok::int, last_answered_idx = p_idx,
    streak = new_streak,
    eliminated = case when r.mode = 'survival' and not ok then true else eliminated end
    where room_id = p_room and user_id = auth.uid();
  return query select ok, pts;
end $$;

create or replace function public.host_control(p_room uuid, p_action text, p_idx int default null)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms; w room_players;
begin
  select * into r from rooms where id = p_room for update;
  if not found or r.host_id <> auth.uid() then raise exception 'not host'; end if;
  if p_action = 'start' then
    if p_idx is null or p_idx < 0 or p_idx >= r.question_count then raise exception 'bad index'; end if;
    update rooms set status = 'question', current_index = p_idx, question_started_at = now() where id = p_room;
  elsif p_action = 'reveal' then
    update rooms set status = 'reveal' where id = p_room and status = 'question';
    -- הישרדות: מי שלא ענה — בחוץ; מי שלא ענה מאבד גם את הרצף
    update room_players set streak = 0,
      eliminated = case when r.mode = 'survival' then true else eliminated end
      where room_id = p_room and not eliminated and last_answered_idx <> r.current_index;
  elsif p_action = 'finish' then
    if r.status <> 'finished' then
      update rooms set status = 'finished' where id = p_room;
      if r.group_id is not null then
        select * into w from room_players where room_id = p_room order by score desc limit 1;
        if w.user_id is not null and (select count(*) from room_players where room_id = p_room) > 1 then
          insert into group_events (group_id, user_id, kind, payload)
          values (r.group_id, w.user_id, 'room_win', jsonb_build_object('score', w.score, 'mode', r.mode,
            'players', (select count(*) from room_players where room_id = p_room)));
        end if;
      end if;
    end if;
  else
    raise exception 'bad action';
  end if;
end $$;

-- כמה בחרו כל תשובה — רק אחרי חשיפה
create or replace function public.room_answer_stats(p_room uuid, p_idx int)
returns table (choice text, n int) language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare r rooms;
begin
  if not is_room_player(p_room) then raise exception 'not a player'; end if;
  select * into r from rooms where id = p_room;
  if not (r.status in ('reveal', 'finished') or r.current_index > p_idx) then raise exception 'not revealed'; end if;
  return query select a.choice, count(*)::int from room_answers a where a.room_id = p_room and a.idx = p_idx group by a.choice;
end $$;

------------------------------------------------------------
-- הרשאות ו-Realtime
------------------------------------------------------------
revoke all on public.daily_challenges, public.duels, public.duel_results from anon, authenticated;
grant select on public.group_events, public.event_reactions, public.daily_results to authenticated;
revoke all on public.group_events, public.event_reactions, public.daily_results from anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema public from anon;
grant execute on function public.username_available(text) to anon;
revoke execute on function public.emit_event(uuid, text, jsonb, uuid) from authenticated;
alter publication supabase_realtime add table public.group_events;
