-- ============================================================
--  주일학교 이번 주 미션 — 연속 · 비연속 선택 + 필사 인증으로 세기 (2026-12-28 담임목사 지시)
--   "이번 주 미션에서 필사 3회를 하면 10달란트 … 연속과 비연속을 선택할 수 있도록 해주시고, 비연속 3회로 해주세요."
--
--  [세는 법]
--   · 비연속 : 그 주(주일~토요일) 안에 아무 날이나 정한 횟수를 채우면 성공.
--   · 연속   : 하루도 안 거르고 정한 날수를 이어서 채우면 성공(거르면 다음 날부터 다시 1일째).
--   · 필사로 세는 미션(by_pilsa): 어린이가 올리는 '필사 인증'을 그대로 센다. 같은 날 같은 과를 거듭 올린 것은 1회.
--     필사 인증마다 받는 달란트(새 과마다)는 그대로이고, 미션 달란트는 그 위에 추가로 한 번.
--   · 그 밖(미션 사진): 전처럼 하루 1장. 예전 '연속미션'은 실제로는 날을 걸러도 세었으므로 비연속(기본값)으로 이어진다.
--   · 주중에 미션을 정하거나 고치면, 이미 채운 어린이에게 그때 지급한다.
--   · 인증을 지워 횟수가 모자라면 미션 달란트를 0으로 돌리고(기록은 남김), 다시 채우면 되살린다.
--
--  [만드는 것]
--   1) ss_missions.consecutive · by_pilsa (기본 false), ss_talents.mission_id (비어 있어도 됨)
--   2) ss_mission_progress() · ss_mission_goal_sync()  : 안에서만 씀
--   3) 트리거 ss_submissions_mission_goal · ss_missions_goal_sync
--   4) 함수 교체: ss_submission_one_per_day · ss_submission_auto_talent · ss_submission_qt_mission · ss_current_mission · garden_ss_todo
--   5) 이번 주(12/27~1/2) 미션: 필사 3회 · 비연속 · 10달란트
--
--  [되돌리기 — DROP 대신 끄기]
--   alter table public.ss_submissions disable trigger ss_submissions_mission_goal;
--   alter table public.ss_missions disable trigger ss_missions_goal_sync;
--   그리고 20261207_1500(ss_submission_one_per_day) · 20261207_1600(ss_submission_auto_talent) ·
--   20261226_2230(ss_submission_qt_mission · ss_current_mission) · 20261023_1500(garden_ss_todo) 의 해당 함수를 다시 실행.
--   칼럼은 조회만 중단(기본값이 있어 그대로 두어도 됨).
--  여러 번 실행해도 안전. 20261226_2230 다음에 실행.
-- ============================================================
begin;

alter table public.ss_missions add column if not exists consecutive boolean not null default false;
alter table public.ss_missions add column if not exists by_pilsa    boolean not null default false;
alter table public.ss_talents  add column if not exists mission_id  bigint;
-- 한 어린이에게 미션 하나당 한 줄만
create unique index if not exists ss_talents_mission_idx on public.ss_talents(member_key, mission_id) where mission_id is not null;

-- ── 지금까지 몇 번(며칠째)인지 — 정한 횟수를 넘지 않게 돌려준다 ──
create or replace function public.ss_mission_progress(p_member text, p_mission bigint)
returns integer language plpgsql security definer stable
set search_path = public as $$
declare m record; v_best integer; v_now integer;
begin
  select * into m from public.ss_missions where id = p_mission;
  if not found or m.daily_days <= 0 then return 0; end if;

  if not m.consecutive then
    select count(distinct (s.sub_date, s.lesson)) into v_best
      from public.ss_submissions s
     where s.member_key = p_member
       and case when m.by_pilsa then s.stype = '필사' and s.sub_date between m.week_start and m.week_start + 6
                else s.stype = '미션' and s.mission_id = m.id end;
    return least(v_best, m.daily_days);
  end if;

  -- 연속: 이어진 날끼리 묶어 가장 긴 것 / 어제 · 오늘까지 이어지는 것
  with d as (
    select distinct s.sub_date as day from public.ss_submissions s
     where s.member_key = p_member
       and case when m.by_pilsa then s.stype = '필사' and s.sub_date between m.week_start and m.week_start + 6
                else s.stype = '미션' and s.mission_id = m.id end
  ), g as (select day, day - (row_number() over (order by day))::int as grp from d),
  r as (select count(*)::int as n, max(day) as last_day from g group by grp)
  select coalesce(max(n), 0), coalesce(max(n) filter (where last_day >= public.kst_today() - 1), 0) into v_best, v_now from r;
  return case when v_best >= m.daily_days then m.daily_days else v_now end;
end $$;
revoke all on function public.ss_mission_progress(text, bigint) from public, anon, authenticated;

-- ── 채웠으면 한 번 지급, (p_revoke) 모자라게 됐으면 0으로 ──
create or replace function public.ss_mission_goal_sync(p_member text, p_name text, p_mission bigint, p_date date, p_revoke boolean)
returns void language plpgsql security definer
set search_path = public as $$
declare m record;
begin
  select * into m from public.ss_missions where id = p_mission;
  if not found or m.by_qt or m.daily_days <= 0 then return; end if;

  if public.ss_mission_progress(p_member, p_mission) >= m.daily_days then
    -- 예전 방식(마지막 인증에 연결)으로 이미 받은 미션이면 또 주지 않음
    if exists (select 1 from public.ss_talents t join public.ss_submissions s on s.id = t.submission_id
                where t.member_key = p_member and s.stype = '미션' and s.mission_id = m.id) then
      return;
    end if;
    insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by, mission_id)
    values (p_member, p_name, greatest(m.amount, 1),
            '이번주 미션 성공(' || case when m.by_pilsa then '필사 ' else '' end
              || case when m.consecutive then '연속 ' || m.daily_days || '일' else m.daily_days || '회' end || '): ' || m.title,
            p_date, '자동 지급', m.id)
    on conflict (member_key, mission_id) where mission_id is not null
    do update set amount = excluded.amount, reason = excluded.reason, talent_date = excluded.talent_date
     where ss_talents.amount = 0;
  elsif p_revoke then
    update public.ss_talents t set amount = 0, reason = t.reason || ' — 인증 삭제로 취소'
     where t.member_key = p_member and t.mission_id = m.id and t.amount <> 0;
  end if;
end $$;
revoke all on function public.ss_mission_goal_sync(text, text, bigint, date, boolean) from public, anon, authenticated;

-- ── 인증을 올리거나 지울 때 ──
create or replace function public.ss_submission_mission_goal()
returns trigger language plpgsql security definer
set search_path = public as $$
declare r public.ss_submissions; v_id bigint;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.stype = '필사' then
    select m.id into v_id from public.ss_missions m where m.week_start = public.ss_week_start(r.sub_date) and m.by_pilsa;
  elsif r.stype = '미션' then
    v_id := r.mission_id;
  end if;
  if v_id is not null then
    perform public.ss_mission_goal_sync(r.member_key, r.child_name, v_id, r.sub_date, tg_op = 'DELETE');
  end if;
  return r;
end $$;
revoke all on function public.ss_submission_mission_goal() from public, anon, authenticated;

create or replace trigger ss_submissions_mission_goal
after insert or delete on public.ss_submissions
for each row execute function public.ss_submission_mission_goal();

-- ── 미션을 정하거나 고칠 때 — 이미 채운 어린이에게 지급(거두지는 않음) ──
create or replace function public.ss_mission_goal_sync_all()
returns trigger language plpgsql security definer
set search_path = public as $$
declare r record;
begin
  if new.by_qt or new.daily_days <= 0 then return new; end if;
  for r in select s.member_key, max(s.child_name) as child_name, max(s.sub_date) as d
             from public.ss_submissions s
            where case when new.by_pilsa then s.stype = '필사' and s.sub_date between new.week_start and new.week_start + 6
                       else s.stype = '미션' and s.mission_id = new.id end
            group by s.member_key
  loop
    perform public.ss_mission_goal_sync(r.member_key, r.child_name, new.id, r.d, false);
  end loop;
  return new;
end $$;
revoke all on function public.ss_mission_goal_sync_all() from public, anon, authenticated;

create or replace trigger ss_missions_goal_sync
after insert or update on public.ss_missions
for each row execute function public.ss_mission_goal_sync_all();

-- ── 올리기 규칙 (20261207_1500 판에서 여러 번 하는 미션 부분만 바꿈) ──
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
      -- 여러 번 하는 미션(연속 · 비연속): 하루에 1장만
      if exists (select 1 from public.ss_submissions s
                 where s.member_key = new.member_key
                   and s.mission_id = new.mission_id
                   and s.sub_date   = new.sub_date) then
        raise exception '오늘 미션 인증은 이미 올렸어요. 이 미션은 하루에 1장만 올릴 수 있어요. 내일 또 올려 주세요!';
      end if;
      -- 이미 채웠으면 더 못 올림
      if public.ss_mission_progress(new.member_key, new.mission_id) >= v_daily then
        raise exception '이번 주 미션 %번을 모두 인증했어요. 이미 성공! 🎉', v_daily;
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

-- ── 인증 한 건마다의 달란트 (20261207_1600 판에서 여러 번 하는 미션 지급만 위 함수로 옮김) ──
create or replace function public.ss_submission_auto_talent()
returns trigger language plpgsql security definer
set search_path = public as $$
declare v_amount integer; v_name text; v_daily integer; v_title text;
begin
  if new.stype = '미션' then
    select coalesce(m.daily_days, 0), coalesce(nullif(m.amount, 0), 1), m.title
      into v_daily, v_amount, v_title
      from public.ss_missions m where m.id = new.mission_id;

    if coalesce(v_daily, 0) > 0 then
      return new;   -- 여러 번 하는 미션은 ss_submission_mission_goal 이 채운 순간 한 번 지급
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

-- ── '미션' 사진이 아니라 다른 인증으로 세는 미션이면 안내 ──
create or replace function public.ss_submission_qt_mission()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  if new.stype = '미션' and exists (select 1 from public.ss_missions m where m.id = new.mission_id and m.by_qt) then
    raise exception '이번 주 미션은 QT 인증으로 세요. 「QT 인증 올리기」로 올려 주세요.';
  end if;
  if new.stype = '미션' and exists (select 1 from public.ss_missions m where m.id = new.mission_id and m.by_pilsa and m.daily_days > 0) then
    raise exception '이번 주 미션은 필사 인증으로 세요. 「필사 인증 올리기」로 올려 주세요.';
  end if;
  return new;
end $$;

create or replace function public.ss_current_mission()
returns json language sql security definer stable
set search_path = public as $$
  select json_build_object(
           'id', m.id, 'week_start', m.week_start, 'title', m.title,
           'description', m.description, 'amount', m.amount,
           'photo_count', coalesce(m.photo_count, 1),
           'daily_days', coalesce(m.daily_days, 0),
           'consecutive', m.consecutive,
           'by_pilsa', m.by_pilsa and m.daily_days > 0)
  from public.ss_missions m
  where m.week_start = public.ss_week_start() and not m.by_qt
  limit 1
$$;
grant execute on function public.ss_current_mission() to anon, authenticated;

-- ── 나의 신앙정원 '오늘의 할 일' (20261023_1500 판에서 미션 세는 부분만 바꿈) ──
create or replace function public.garden_ss_todo(p_church uuid, p_uid uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare v_tz text; v_day date; v_week date; v_m json; v_qt int; v_pil int; v_out json;
begin
  if to_regclass('public.ss_submissions') is null then return null; end if;
  select coalesce(c.timezone, 'Asia/Seoul') into v_tz from public.garden_churches c where c.id = p_church;
  v_day := (now() at time zone coalesce(v_tz, 'Asia/Seoul'))::date;
  v_week := v_day - extract(dow from v_day)::int;
  if to_regprocedure('public.ss_current_mission()') is not null then execute 'select public.ss_current_mission()' into v_m; end if;
  if to_regclass('public.ss_talent_items') is not null then
    execute 'select (select amount from public.ss_talent_items where name = ''QT 인증'' order by id limit 1),
                    (select amount from public.ss_talent_items where name = ''필사 인증'' order by id limit 1)' into v_qt, v_pil;
  end if;
  execute $q$
    select coalesce(json_agg(json_build_object('key', k.member_key, 'name', k.name, 'self', k.self,
             'qt', exists (select 1 from public.ss_submissions s where s.member_key = k.member_key and s.stype = 'QT' and s.sub_date = $1),
             'pilsa', exists (select 1 from public.ss_submissions s where s.member_key = k.member_key and s.stype = '필사' and s.sub_date >= $2),
             'mission_n', case when $3 is null then 0
                             when coalesce(($3->>'daily_days')::int, 0) > 0 then public.ss_mission_progress(k.member_key, ($3->>'id')::bigint)
                             else (select count(*) from public.ss_submissions s where s.member_key = k.member_key and s.stype = '미션' and s.mission_id = ($3->>'id')::bigint) end,
             -- 오늘 몫을 했는지(비연속 필사는 하루에 여러 번 올려도 되므로 늘 false)
             'mission_today', $3 is not null and case when coalesce(($3->>'by_pilsa')::boolean, false)
                             then coalesce(($3->>'consecutive')::boolean, false) and exists (select 1 from public.ss_submissions s where s.member_key = k.member_key and s.stype = '필사' and s.sub_date = $1)
                             else exists (select 1 from public.ss_submissions s where s.member_key = k.member_key and s.stype = '미션' and s.mission_id = ($3->>'id')::bigint and s.sub_date = $1) end)
             order by k.self desc, k.name), '[]'::json)
      from public.garden_ss_kids($4) k$q$
    into v_out using v_day, v_week, v_m, p_uid;
  if json_array_length(v_out) = 0 then return null; end if;
  return json_build_object('kids', v_out, 'qt_talent', v_qt, 'pilsa_talent', v_pil,
    'mission', case when v_m is null then null else json_build_object('id', v_m->>'id', 'title', v_m->>'title',
                 'talent', (v_m->>'amount')::numeric, 'daily_days', coalesce((v_m->>'daily_days')::int, 0),
                 'by_pilsa', coalesce((v_m->>'by_pilsa')::boolean, false), 'consecutive', coalesce((v_m->>'consecutive')::boolean, false)) end);
end $$;
revoke all on function public.garden_ss_todo(uuid, uuid) from public, anon, authenticated;

-- ── 이번 주(12/27 주일 ~ 1/2 토) 미션: 필사 3회 · 비연속 · 10달란트 (이미 정해져 있으면 넣지 않음) ──
insert into public.ss_missions (week_start, title, description, amount, daily_days, by_pilsa, consecutive, created_by)
values (date '2026-12-27', '말씀 필사 3회 하기!',
        '이번 주 토요일까지 필사 인증을 3회 올려 주세요. 날마다 이어서 하지 않아도 됩니다.', 10, 3, true, false, '담임목사')
on conflict (week_start) do nothing;

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20261228_1800_ss_mission_consecutive.sql')
  on conflict (file) do update set applied_at = now();

commit;
