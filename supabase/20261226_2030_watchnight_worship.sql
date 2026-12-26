-- 송구영신예배도 「오늘의 예배」로 (2026-12-26 담임목사 "송구영신예배도 1 시간 전에 오늘의 예배로 출력 되어야 합니다")
--  · worship_published 뷰: 설교 매니저의 '송구영신…' 분류도 그날부터 보인다. 칸 · 권한 · 날짜 조건은 그대로.
--  · worship_conti_of: 주보와 맞춘 순서(첫 블록에 spAt — 성탄 · 송구영신예배)는 칸의 내용(detail)도 함께. 주보에 그대로 인쇄되는 글이다.
--      반주자 · 목회자 블록과 기도문(body)은 예전처럼 나가지 않는다. 다른 예배는 예전과 같다(교독문 번호만).
--  · 출석: 12월 31일 오후 7:30~9:00 — 성탄 감사예배와 같은 방식(시작 10분 전 ~ 끝난 뒤 10분, 7:30 이 지나면 지각, 다른 날은 '없는 예배').
--      출석률(attendance_basis)에도 '모인 예배'로 넣는다(종류 yearend).
--  · 화면의 예배 이름 · 시각은 js/bulletins.js 의 SPECIAL_SERVICES 와 같아야 한다 — tools/sqltest/christmas_attendance.test.mjs 가 견준다.
--  · 비파괴: create or replace 만(표 · 자료 · 권한은 그대로). 여러 번 실행해도 결과가 같다.
--  · 화면을 먼저 올려도 「오늘의 예배」는 나온다(js/bulletins.js 의 순서로). 이 파일을 실행해야 설교 매니저에서 고친 순서와 출석이 이어진다.
-- 되돌리기: 20261225_0850_christmas_worship_published.sql, 20261011_1000_worship_song_images.sql 의 worship_conti_of, 20261220_0130_christmas_attendance.sql 을 다시 실행한다.
-- 실행 뒤 확인(교인 자료 없음):
--   select pg_get_viewdef('public.worship_published'::regclass) like '%송구영신%';                        → true
--   select * from public.att_window('송구영신예배');                                                     → 12월 31일에만 1170 | 1260 | 그날 요일
--   select proname, prosrc like '%spAt%' or prosrc like '%yearend%' from pg_proc where proname in ('worship_conti_of', 'attendance_basis');   → 둘 다 true

begin;

create or replace function public.worship_conti_of(p text)
returns jsonb language plpgsql immutable as $$
declare j jsonb;
begin
  if p is null or p !~ '^\s*\[' then return null; end if;
  begin j := p::jsonb; exception when others then return null; end;
  if jsonb_typeof(j) <> 'array' then return null; end if;
  return (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
            'label', e->>'label',
            'items', case when jsonb_typeof(e->'items') = 'array' then e->'items' end,
            'jnos',  case when jsonb_typeof(e->'jnos') = 'array' then e->'jnos' end,
            'hno',   e->>'hno',
            'images', case when jsonb_typeof(e->'images') = 'array' and jsonb_array_length(e->'images') > 0 then e->'images' end,
            'detail', case when coalesce(j->0->>'spAt', '') <> ''
                             or replace(coalesce(e->>'label', ''), ' ', '') ~ '^(교독|성시교독)' then e->>'detail' end
          )) order by n)
          from jsonb_array_elements(j) with ordinality as t(e, n)
          where jsonb_typeof(e) = 'object' and coalesce(e->>'label', '') <> '' and not coalesce((e->>'noexport')::boolean, false)
            and coalesce(e->>'aud', 'all') not in ('accomp', 'pastor'));
end $$;

create or replace view public.worship_published as
  select id, sermon_date, service, title, scripture, hymns, gyodok, preacher,
         public.worship_songs_of(worship_order) as songs,
         public.worship_conti_of(worship_order) as conti,
         summary
  from public.sermons
  where (service in ('매일 QT', '새벽기도', '수요기도회', '금요기도회', '주일 낮 예배', '주일 밤 예배', '특별집회')
         or service like '성탄%' or service like '송구영신%')
    and sermon_date is not null
    and sermon_date <= (now() at time zone 'Asia/Seoul')::date
  order by sermon_date desc;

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
  union all
  select 19*60+30, 21*60, extract(dow from k.d)::int
    from (select (now() at time zone 'Asia/Seoul')::date as d) k
   where p_service = '송구영신예배' and to_char(k.d, 'MM-DD') = '12-31'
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
                      when a.service = '성탄 감사예배' then 'christmas'
                      when a.service = '송구영신예배' then 'yearend' end as k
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

insert into public.schema_log(file) values ('20261226_2030_watchnight_worship.sql')
on conflict (file) do update set applied_at = now();

commit;
