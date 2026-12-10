-- ============================================================
--  필사 달란트는 과마다 지급 (2026-12-07 담임목사: "과마다 지급")
--   · 창세기 52과: 새 과를 올릴 때마다 한 번. 같은 과를 다시 올리면 안 줌(최대 52번).
--   · 과를 적지 않은 필사(예전 화면)는 한 주에 한 번 그대로.
--   · 지우면: 같은 과가 남아 있으면 달란트를 옮기고, 없으면 거둔다.
--   함수 두 개만 바꾼다. 여러 번 실행해도 안전. 되돌리기: 20261207_1500 · 20260830_1615 의 해당 함수.
-- ============================================================

create or replace function public.ss_submission_auto_talent()
returns trigger language plpgsql security definer
set search_path = public as $$
declare v_amount integer; v_name text; v_daily integer; v_title text; v_cnt integer;
begin
  if new.stype = '미션' then
    select coalesce(m.daily_days, 0), coalesce(nullif(m.amount, 0), 1), m.title
      into v_daily, v_amount, v_title
      from public.ss_missions m where m.id = new.mission_id;

    if coalesce(v_daily, 0) > 0 then
      -- 연속미션: 이번 인증까지 몇 건인지 — 정확히 daily_days건이 되는 순간에만 지급
      -- (초과 등록은 위 트리거가 막으므로 등호 비교면 지급도 정확히 한 번)
      select count(*) into v_cnt from public.ss_submissions s
       where s.member_key = new.member_key and s.mission_id = new.mission_id;
      if v_cnt <> v_daily then
        return new;                       -- 아직 진행 중 — 지급 없음
      end if;
      v_name := '연속미션 ' || v_daily || '일 성공: ' || coalesce(v_title, '이번주 미션');
      if v_amount is null then v_amount := 1; end if;
    else
      -- 일반 미션: 같은 미션 지급이 이미 있으면 중복 지급하지 않음(주 1회)
      if exists (select 1 from public.ss_submissions s
                 where s.member_key = new.member_key
                   and s.mission_id = new.mission_id and s.id <> new.id) then
        return new;
      end if;
      v_name := '이번주 미션: ' || coalesce(v_title, '');
      if v_amount is null then v_amount := 1; v_name := '이번주 미션'; end if;
    end if;
  else
    -- 필사: 과마다 한 번(그 과로 받은 달란트가 이미 있으면 안 줌). 과를 적지 않은 것은 한 주에 한 번
    if new.stype = '필사' and new.lesson is not null and exists (select 1 from public.ss_talents t
               join public.ss_submissions s on s.id = t.submission_id
               where s.member_key = new.member_key and s.stype = '필사' and s.lesson = new.lesson and s.id <> new.id) then
      return new;
    end if;
    if new.stype = '필사' and new.lesson is null and exists (select 1 from public.ss_submissions s
               where s.member_key = new.member_key and s.stype = '필사' and s.lesson is null and s.id <> new.id
                 and s.sub_date >= public.ss_week_start(new.sub_date) and s.sub_date < public.ss_week_start(new.sub_date) + 7) then
      return new;
    end if;
    -- QT: 같은 날 한 번
    if new.stype <> '필사' and exists (select 1 from public.ss_submissions s
               where s.member_key = new.member_key and s.stype = new.stype
                 and s.sub_date = new.sub_date and s.id <> new.id) then
      return new;
    end if;
    v_name := new.stype || ' 인증';
    select i.amount into v_amount from public.ss_talent_items i where i.name = v_name limit 1;
    if v_amount is null or v_amount = 0 then v_amount := 1; end if;
  end if;

  insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by, submission_id)
  values (new.member_key, new.child_name, v_amount, v_name, new.sub_date, '자동 지급', new.id);
  return new;
end $$;

create or replace function public.ss_submission_revoke_talent()
returns trigger language plpgsql security definer
set search_path = public as $$
declare v_keep bigint; v_ws date;
begin
  if old.stype = '필사' and old.lesson is not null then
    -- 같은 과를 올린 것이 남아 있으면 달란트를 그쪽으로
    select s.id into v_keep from public.ss_submissions s
     where s.member_key = old.member_key and s.stype = '필사' and s.lesson = old.lesson and s.id <> old.id
     order by s.id limit 1;
  elsif old.stype = '필사' then
    v_ws := public.ss_week_start(old.sub_date);
    select s.id into v_keep from public.ss_submissions s
     where s.member_key = old.member_key and s.stype = '필사' and s.lesson is null
       and s.sub_date >= v_ws and s.sub_date < v_ws + 7 and s.id <> old.id
     order by s.id limit 1;
  else
    select s.id into v_keep from public.ss_submissions s
     where s.member_key = old.member_key and s.stype = old.stype and s.sub_date = old.sub_date and s.id <> old.id
     order by s.id limit 1;
  end if;

  if v_keep is not null then
    update public.ss_talents set submission_id = v_keep where submission_id = old.id;
  else
    delete from public.ss_talents where submission_id = old.id;
  end if;
  return old;
end $$;
