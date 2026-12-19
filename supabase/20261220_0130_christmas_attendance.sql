-- 성탄 감사예배도 출석으로 (2026-12-20 담임목사 "출석으로 기록")
--  · 12월 25일 오전 11:00~12:30 성탄 감사예배 — 첫 화면 「오늘의 예배」 단추(attend_hero)와 「설교하기」(attend_preach)로 출석이 남는다.
--      출석 창은 다른 예배와 같다: 시작 10분 전(10:50) ~ 끝난 뒤 10분(12:40), 11시가 지나면 지각으로.
--      해마다 12월 25일에만 열린다(요일은 그날 요일). 다른 날은 예전처럼 '없는 예배'로 답한다.
--  · 화면의 예배 이름 · 시각은 js/bulletins.js 의 SPECIAL_SERVICES 와 같아야 한다 — tools/sqltest/christmas_attendance.test.mjs 가 견준다.
--  · 출석률(attendance_basis): 성탄 감사예배도 '모인 예배'에 넣는다(종류 christmas). 누구든 한 사람이라도 출석한 해만 센다.
--      분모 = 누구든 출석한 예배, 담임목사 100% 라는 기준(20261111_2330)은 그대로다.
--  · 함수 두 개만 다시 정의한다(create or replace). 표 · 자료 · 권한은 건드리지 않고, 여러 번 실행해도 결과가 같다.
--  · 먼저 실행해도 예전 화면은 그대로 돈다(모르는 종류는 건너뛴다). 화면을 먼저 올려도 출석만 남지 않을 뿐이다.
-- 되돌리기: supabase/20261111_1555_dawn_attendance_5am.sql 의 att_window 와 supabase/20261111_2330_attendance_pastor_basis.sql 의 attendance_basis 를 다시 실행한다.
-- 실행 뒤 확인(교인 자료 없음):
--   select * from public.att_window('새벽기도회');       → 300 | 360 | -1
--   select * from public.att_window('성탄 감사예배');    → 12월 25일에만 660 | 750 | 그날 요일, 다른 날은 빈 줄
--   select prosrc like '%christmas%' from pg_proc where proname = 'attendance_basis';   → true

begin;

-- 예배 시간표 (한국 시각, 분) — 홈페이지 js/worship.js 의 SCHED 와 같게. 출석 창: 시작 10분 전 ~ 끝난 뒤 10분
--  오늘 날짜를 보므로 immutable 이 아니라 stable
create or replace function public.att_window(p_service text, out start_min int, out end_min int, out dow int)
language sql stable as $$
  select s.a, s.b, s.d from (values
    ('주일 1부', 9*60+20, 10*60+40, 0),
    ('주일 2부', 11*60,   12*60+30, 0),
    ('주일 예배', 11*60,  12*60+30, 0),
    ('수요기도회', 11*60, 12*60,    3),
    ('새벽기도회', 5*60,  6*60,    -1)
  ) as s(n, a, b, d) where s.n = p_service
  union all
  select 11*60, 12*60+30, extract(dow from k.d)::int
    from (select (now() at time zone 'Asia/Seoul')::date as d) k
   where p_service = '성탄 감사예배' and to_char(k.d, 'MM-DD') = '12-25'
$$;

-- 대시보드 출석률의 분모: 모인 예배(날짜·종류) + 내 열쇠 가운데 담임목사 열쇠
create or replace function public.attendance_basis()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_today  date := (now() at time zone 'Asia/Seoul')::date;
  v_held   json;
  v_pastor json;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  select coalesce(json_agg(json_build_object('d', u.d, 'k', u.k) order by u.d, u.k), '[]'::json) into v_held
    from (select distinct a.att_date as d,
                 case when a.service like '주일%' then 'sunday'
                      when a.service = '수요기도회' then 'wed'
                      when a.service = '새벽기도회' then 'dawn'
                      when a.service = '성탄 감사예배' then 'christmas' end as k
            from public.attendance a
           where a.service <> '주일학교'
             and a.att_date between date '2026-09-27' and v_today) u
   where u.k is not null;
  select coalesce(json_agg(distinct x.k), '[]'::json) into v_pastor
    from (select mk.k from public.my_member_keys() as mk(k)
           where mk.k in (select pk.k from public.att_pastor_keys() as pk(k))) x;
  return json_build_object('ok', true, 'from', date '2026-09-27', 'today', v_today, 'held', v_held, 'pastor', v_pastor);
end $$;
revoke all on function public.attendance_basis() from public, anon;
grant execute on function public.attendance_basis() to authenticated;

insert into public.schema_log(file) values ('20261220_0130_christmas_attendance.sql')
on conflict (file) do update set applied_at = now();

commit;
