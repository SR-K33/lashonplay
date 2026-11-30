-- 0006 — "ניצחון במשחק החי" בפיד רק כשיש מנצח אמיתי:
-- ניקוד גבוה מ-0 ומקום ראשון יחיד (לא תיקו בראש הטבלה).
create or replace function public.host_control(p_room uuid, p_action text, p_idx int default null)
returns void language plpgsql security definer set search_path = public as $$
declare r rooms; w room_players; runner_up int;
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
        select coalesce(max(score), 0) into runner_up from room_players where room_id = p_room and user_id <> w.user_id;
        if w.user_id is not null and w.score > 0 and w.score > runner_up
           and (select count(*) from room_players where room_id = p_room) > 1 then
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

revoke execute on function public.host_control(uuid, text, int) from public, anon;
grant execute on function public.host_control(uuid, text, int) to authenticated;
