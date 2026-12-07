-- ============================================================
--  필사 인증은 제한 없이 (2026-12-07 담임목사: "이제 제한 없이 올릴 수 있도록")
--   · 올리기: 필사는 몇 번이든. QT 하루 1회 · 미션 규칙은 그대로.
--   · 달란트: 필사는 한 주(일요일 시작)에 한 번만 지급(지금까지 화면에서 주 1회였던 것과 같은 양).
--   · 삭제 시 달란트 이관(ss_submission_revoke_talent)은 이미 주 기준이라 그대로.
--   함수 두 개만 바꾼다(트리거 · 자료는 그대로). 여러 번 실행해도 안전.
--   되돌리기: 20260906_1420_ss_mission_daily.sql 의 두 함수를 다시 실행.
-- ============================================================

create or replace function public.ss_submission_one_per_day()
returns trigger language plpgsql security definer
set search_path = public as $$
declare v_daily integer;
begin
  -- 어린이·보호자가 올리면 날짜는 항상 오늘(한국 시간). 교사단은 지난 날짜 대리 등록 허용.
  if not public.is_ss_teacher() then
    new.sub_date := public.kst_today();
  elsif new.sub_date is null then
    new.sub_date := public.kst_today();
  end if;

  if new.stype = '미션' then
    -- 미션 인증: 이번 주 미션에 자동 연결
    if new.mission_id is null then
      select m.id into new.mission_id
        from public.ss_missions m
       where m.week_start = public.ss_week_start(new.sub_date);
      if new.mission_id is null then
        raise exception '이번 주 미션이 아직 등록되지 않았어요. 선생님께 문의해 주세요.';
      end if;
    end if;

    select coalesce(m.daily_days, 0) into v_daily
      from public.ss_missions m where m.id = new.mission_id;

    if coalesce(v_daily, 0) > 0 then
      -- 연속미션: 하루에 1장만
      if exists (select 1 from public.ss_submissions s
                 where s.member_key = new.member_key
                   and s.mission_id = new.mission_id
                   and s.sub_date   = new.sub_date) then
        raise exception '오늘 미션 인증은 이미 올렸어요. 연속미션은 하루에 1장만 올릴 수 있어요. 내일 또 올려 주세요!';
      end if;
      -- 연속미션: 정한 일수를 다 채웠으면 더 못 올림
      if (select count(*) from public.ss_submissions s
           where s.member_key = new.member_key
             and s.mission_id = new.mission_id) >= v_daily then
        raise exception '연속미션 %일을 모두 인증했어요. 이번 주 미션은 이미 성공! 🎉', v_daily;
      end if;
      return new;
    end if;

    -- 일반 미션: 같은 미션은 한 번만(주 1회)
    if exists (select 1 from public.ss_submissions s
               where s.member_key = new.member_key
                 and s.mission_id = new.mission_id) then
      raise exception '이번 주 미션 인증은 이미 올렸어요. 미션은 한 주에 한 번만 올릴 수 있어요.';
    end if;
    return new;
  end if;

  -- 필사: 제한 없이
  if new.stype = '필사' then
    return new;
  end if;

  -- QT: 하루 한 건만 (기존 규칙 그대로)
  if exists (select 1 from public.ss_submissions s
             where s.member_key = new.member_key
               and s.stype      = new.stype
               and s.sub_date   = new.sub_date) then
    raise exception '%(%) 인증은 이미 올렸습니다. 하루에 한 번만 올릴 수 있어요.',
      new.stype, to_char(new.sub_date, 'MM월 DD일');
  end if;

  return new;
end $$;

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
    -- 필사: 같은 주에 · QT: 같은 날에 인증이 이미 있으면 중복 지급하지 않음
    if new.stype = '필사' and exists (select 1 from public.ss_submissions s
               where s.member_key = new.member_key and s.stype = '필사' and s.id <> new.id
                 and s.sub_date >= public.ss_week_start(new.sub_date) and s.sub_date < public.ss_week_start(new.sub_date) + 7) then
      return new;
    end if;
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

-- 창세기 52과 필사(2026-12-07 담임목사: "총52개가 있습니다") — 올릴 때 몇 과인지 적는다
alter table public.ss_submissions add column if not exists lesson smallint check (lesson between 1 and 52);

notify pgrst, 'reload schema';
