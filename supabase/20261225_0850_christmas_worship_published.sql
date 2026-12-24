-- 오늘의 예배: 설교 매니저의 '성탄절예배' 기록도 보인다 (2026-12-25 담임목사 지시 "성탄절 예배는 주일 낮 예배와 동일한 폼으로")
--  · worship_published 뷰의 예배 종류 조건에 '성탄…' 으로 시작하는 분류를 더한다. 칸·권한·날짜 조건은 그대로.
--  · 비파괴: create or replace view (자료를 바꾸지 않는다)
-- 되돌리기: 20260930_1100_worship_summary.sql 의 create or replace view public.worship_published 부분을 다시 실행

create or replace view public.worship_published as
  select id, sermon_date, service, title, scripture, hymns, gyodok, preacher,
         public.worship_songs_of(worship_order) as songs,
         public.worship_conti_of(worship_order) as conti,
         summary
  from public.sermons
  where (service in ('매일 QT', '새벽기도', '수요기도회', '금요기도회', '주일 낮 예배', '주일 밤 예배', '특별집회')
         or service like '성탄%')
    and sermon_date is not null
    and sermon_date <= (now() at time zone 'Asia/Seoul')::date
  order by sermon_date desc;

insert into public.schema_log(file) values ('20261225_0850_christmas_worship_published.sql') on conflict (file) do update set applied_at = now();
