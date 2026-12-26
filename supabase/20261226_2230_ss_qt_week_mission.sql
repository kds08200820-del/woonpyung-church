-- ============================================================
--  이번 주 미션 「QT 7일 연속」을 QT 인증으로 센다 (2026-12-26 담임목사 지시)
--   · 매일 QT 인증 = 주일학교 항목 'QT 인증' 값(지금 5달란트) 그대로.
--   · 주일~토요일 7일을 모두 올리면 미션 달란트를 추가로 한 번.
--  [까닭] 12/20 주 미션이 「연속미션 7일」로 등록되어 있었는데, 그 방식은 '미션' 사진을 따로 올려야 세고
--         QT 인증은 세지 않아 추가 달란트가 나가지 않았다.
--
--  [만드는 것]
--   1) ss_missions.by_qt            : 켜면 QT 인증으로 세는 미션 (기본 꺼짐 — 다른 미션은 그대로)
--   2) ss_qt_streaks.mission_id     : 그 미션이 만든 연속 QT 기간
--   3) ss_qt_streak_grant_all()     : 이미 다 채운 어린이에게 한 번 지급 (안에서만 씀)
--   4) ss_mission_qt_sync()         : 미션을 정하거나 고치면 연속 QT 기간을 맞춤 (트리거)
--   5) ss_submission_qt_mission()   : 이 미션에 '미션' 사진을 올리면 QT 인증으로 안내 (트리거)
--   6) ss_current_mission()         : QT 로 세는 미션은 뺌 — 화면에는 「연속 QT 미션」 칸이 나온다
--   지급 · 회수는 20261115_1800 의 ss_qt_streak_grant · ss_qt_streak_revoke 를 그대로 쓴다.
--
--  [되돌리기 — DROP 대신 끄기]
--   update public.ss_missions set by_qt = false where by_qt;   -- 이미 준 달란트는 남는다
--   ss_current_mission 은 20260906_1420 의 해당 함수를 다시 실행.
--  여러 번 실행해도 안전.
-- ============================================================
begin;

alter table public.ss_missions   add column if not exists by_qt boolean not null default false;
alter table public.ss_qt_streaks add column if not exists mission_id bigint;
create unique index if not exists ss_qt_streaks_mission_idx on public.ss_qt_streaks(mission_id) where mission_id is not null;

-- 이미 기간을 다 채운 어린이에게 한 번씩
create or replace function public.ss_qt_streak_grant_all(p_streak bigint)
returns integer language plpgsql security definer
set search_path = public as $$
declare v_n integer;
begin
  insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by, qt_streak_id)
  select u.member_key, max(u.child_name), q.amount, q.title || ' 성공', q.end_date, '자동 지급', q.id
    from public.ss_qt_streaks q
    join public.ss_submissions u on u.stype = 'QT' and u.sub_date between q.start_date and q.end_date
   where q.id = p_streak and q.amount > 0
     and not exists (select 1 from public.ss_talents t where t.member_key = u.member_key and t.qt_streak_id = q.id)
   group by u.member_key, q.id, q.amount, q.title, q.start_date, q.end_date
  having count(distinct u.sub_date) >= q.end_date - q.start_date + 1;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.ss_qt_streak_grant_all(bigint) from public, anon, authenticated;

-- 미션 → 연속 QT 기간 (그 주 주일~토요일)
create or replace function public.ss_mission_qt_sync()
returns trigger language plpgsql security definer
set search_path = public as $$
declare v_id bigint;
begin
  if tg_op = 'DELETE' then
    update public.ss_qt_streaks set amount = 0 where mission_id = old.id;
    return old;
  end if;
  if not new.by_qt then
    update public.ss_qt_streaks set amount = 0 where mission_id = new.id;
    return new;
  end if;
  insert into public.ss_qt_streaks (title, start_date, end_date, amount, created_by, mission_id)
  values ('연속 QT 미션(' || to_char(new.week_start, 'FMMM/FMDD') || '~' || to_char(new.week_start + 6, 'FMMM/FMDD') || ')',
          new.week_start, new.week_start + 6, greatest(new.amount, 1), new.created_by, new.id)
  on conflict (mission_id) where mission_id is not null
  do update set title = excluded.title, start_date = excluded.start_date, end_date = excluded.end_date, amount = excluded.amount
  returning id into v_id;
  perform public.ss_qt_streak_grant_all(v_id);
  return new;
end $$;
revoke all on function public.ss_mission_qt_sync() from public, anon, authenticated;

create or replace trigger ss_missions_qt_sync
after insert or update or delete on public.ss_missions
for each row execute function public.ss_mission_qt_sync();

-- 예전 화면이 열려 있어 '미션' 사진을 올리려 할 때 (이름순으로 ss_submissions_one_per_day 뒤에 돈다)
create or replace function public.ss_submission_qt_mission()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  if new.stype = '미션' and exists (select 1 from public.ss_missions m where m.id = new.mission_id and m.by_qt) then
    raise exception '이번 주 미션은 QT 인증으로 세요. 「QT 인증 올리기」로 올려 주세요.';
  end if;
  return new;
end $$;
revoke all on function public.ss_submission_qt_mission() from public, anon, authenticated;

create or replace trigger ss_submissions_qt_mission
before insert on public.ss_submissions
for each row execute function public.ss_submission_qt_mission();

create or replace function public.ss_current_mission()
returns json language sql security definer stable
set search_path = public as $$
  select json_build_object(
           'id', m.id, 'week_start', m.week_start, 'title', m.title,
           'description', m.description, 'amount', m.amount,
           'photo_count', coalesce(m.photo_count, 1),
           'daily_days', coalesce(m.daily_days, 0))
  from public.ss_missions m
  where m.week_start = public.ss_week_start() and not m.by_qt
  limit 1
$$;
grant execute on function public.ss_current_mission() to anon, authenticated;

-- 이번 주(12/20~12/26) 미션을 QT 로 세게 — 이미 7일을 채운 어린이에게는 이때 지급된다
update public.ss_missions set by_qt = true
 where week_start = date '2026-12-20' and daily_days = 7 and title like '%QT%' and not by_qt;

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20261226_2230_ss_qt_week_mission.sql')
  on conflict (file) do update set applied_at = now();

commit;
