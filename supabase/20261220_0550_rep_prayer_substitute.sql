-- ============================================================
--  대표기도: 기도자를 바꿔도 기도문은 그대로, 바뀐 분은 교적부로 맞추고 그 주간에 대시보드에서 본다 (2026-12-20 담임목사 지시)
--
--  · 지금까지는 예배 순서 '기도' 칸의 이름을 바꾸면 그 주일 기도문이 새 이름으로 다시 만들어졌다(자동 기도문은 이름에 따라
--    글이 달라지고, 고친 기도문도 새 이름의 자동 글로 덮였다). 이제 기도문은 '그 주일의 기도문'으로 남고 기도자만 바뀐다.
--      gen_person  — 자동 기도문을 만든 이름. 기도자가 바뀌어도 이 이름으로 같은 글을 다시 만든다(비어 있으면 person).
--      person_key  — 기도자를 교적부에서 골랐을 때 그분의 교적 매칭키(gyojeok.member_key = member_links.member_key).
--  · my_rep_prayers(): 내 기도문을 교적 매칭키로 먼저 맞춘다(같은 이름의 다른 분에게 가지 않게). 키가 없으면 예전처럼 이름으로.
--    명단(봉사위원 '이주의 기도')의 차례가 아닌데 대신 맡은 주일은 그 주일 한 주 전(지난 주일)부터 그 주일까지만 '앞으로의 기도'에 보인다.
--    지난 기도문은 예전처럼 '지난 기도문'에 남는다.
--  · 비파괴 변경만 있다: ADD COLUMN(nullable) 두 개 · 함수 본문 바꾸기(create or replace). 표·자료는 그대로.
--
--  되돌리기:
--    1) supabase/20261128_1500_rep_prayer_person_override.sql 의 my_rep_prayers() 를 다시 실행
--    2) 칼럼은 그대로 두어도 예전 화면에 지장이 없다. 꼭 치우려면 삭제 정책대로 RENAME:
--       alter table public.worship_prayers rename column gen_person to gen_person_archived;
--       alter table public.worship_prayers rename column person_key to person_key_archived;
-- ============================================================

alter table public.worship_prayers add column if not exists gen_person text;   -- 자동 기도문을 만든 이름(없으면 person)
alter table public.worship_prayers add column if not exists person_key text;   -- 교적부에서 고른 기도자의 매칭키

comment on column public.worship_prayers.gen_person is '자동 기도문을 만든 이름 — 기도자가 바뀌어도 같은 글을 다시 만들 때 쓴다(비어 있으면 person)';
comment on column public.worship_prayers.person_key is '기도자의 교적 매칭키(gyojeok.member_key) — 대시보드에서 같은 이름의 다른 분과 가른다';

create or replace function public.my_rep_prayers()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text;
  v_key   text;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_items json;
begin
  if v_uid is null then
    return json_build_object('ok', false, 'why', 'login');
  end if;
  select public.rep_person_name(ml.member_name), nullif(btrim(coalesce(ml.member_key, '')), '')
    into v_name, v_key
    from public.member_links ml where ml.user_id = v_uid;
  if coalesce(v_name, '') = '' then
    return json_build_object('ok', true, 'name', null, 'today', v_today, 'items', '[]'::json);
  end if;

  with roster as (   -- 봉사위원 '이주의 기도'의 (주일, 기도자) — 주보 제작과 같은 셈(1~7일 = 첫째 주)
    select (mm.first + d)::date as sdate, btrim(p->>'person') as person
      from public.church_settings cs
      cross join lateral jsonb_array_elements(case when jsonb_typeof(cs.data->'months') = 'array' then cs.data->'months' else '[]'::jsonb end) m
      cross join lateral (select case when coalesce(m->>'month', '') ~ '^\d{4}-(0[1-9]|1[0-2])$'
                                      then to_date(m->>'month', 'YYYY-MM') end as first) mm
      cross join lateral jsonb_array_elements(case when jsonb_typeof(m->'prayer') = 'array' then m->'prayer' else '[]'::jsonb end) p
      cross join lateral generate_series(0, 30) d
     where cs.key = 'committees'
       and mm.first is not null
       and btrim(coalesce(p->>'person', '')) <> ''
       and extract(dow from mm.first + d) = 0
       and extract(month from mm.first + d) = extract(month from mm.first)
       and substring(coalesce(p->>'week', '') from '(\d+)\s*주')::int = d / 7 + 1
  ), plan as (   -- 앞으로 9주 안의 명단 차례
    select r.sdate, r.person from roster r where r.sdate between v_today and v_today + 62
  ), wr as (   -- 저장된 기도문 줄 + 그 줄의 기도자가 나인가(교적 매칭키가 먼저, 없으면 이름)
    select wp.sdate, wp.person, wp.body, wp.source,
           coalesce(
             (v_key is not null and nullif(btrim(coalesce(wp.person_key, '')), '') = v_key)
             or ( public.rep_person_name(wp.person) = v_name
                  and ( nullif(btrim(coalesce(wp.person_key, '')), '') is null
                        or v_key is null
                        or not exists (select 1 from public.member_links m2 where m2.member_key = wp.person_key) ) ),
             false) as me
      from public.worship_prayers wp
     where wp.service = '주일 낮 예배'
  ), mine as (
    select w.sdate, w.person, w.body, w.source
      from wr w
     where w.me
       and btrim(w.body) <> ''
       and ( w.sdate < v_today                       -- 지난 기도문
             or w.sdate <= v_today + 7               -- 다가오는 한 주(지난 주일부터 그 주일까지)
             or not exists (select 1 from roster r where r.sdate = w.sdate)                                   -- 명단이 없는 주일
             or exists (select 1 from roster r where r.sdate = w.sdate and public.rep_person_name(r.person) = v_name) )   -- 명단의 내 차례
    union all
    select pl.sdate, pl.person, null::text, null::text
      from plan pl
     where public.rep_person_name(pl.person) = v_name
       and not exists (select 1 from wr w
                        where w.sdate = pl.sdate
                          and (btrim(w.body) <> '' or not w.me))
  )
  select coalesce(json_agg(json_build_object(
           'sdate', x.sdate, 'person', x.person, 'body', x.body, 'source', x.source,
           'title', sm.title, 'scripture', sm.scripture) order by x.sdate desc), '[]'::json)
    into v_items
    from (select distinct on (sdate) * from mine order by sdate, body nulls last) x
    left join lateral (
      select s2.title, s2.scripture from public.sermons s2
       where s2.service = '주일 낮 예배' and s2.sermon_date = x.sdate
       order by s2.created_at limit 1) sm on true;

  return json_build_object('ok', true, 'name', v_name, 'today', v_today, 'items', v_items);
end $$;

revoke all on function public.my_rep_prayers() from public, anon;
grant execute on function public.my_rep_prayers() to authenticated;

insert into public.schema_log(file) values ('20261220_0550_rep_prayer_substitute.sql') on conflict (file) do update set applied_at = now();

-- ── 확인(메타데이터 · 건수만) ──
-- select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'worship_prayers'
--           and column_name in ('gen_person', 'person_key') and is_nullable = 'YES') as cols,                                  -- 2
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'my_rep_prayers'
--           and prosrc like '%person_key%' and prosrc like '%roster%') as fn,                                                    -- 1
--        (select count(*) from public.schema_log where file = '20261220_0550_rep_prayer_substitute.sql') as logged;             -- 1
