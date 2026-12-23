-- ============================================================
--  주일 식탁교제 봉사 신청 (2026-12-24 담임목사 지시)
--
--  · 대시보드 「나의 봉사」 안에서 식탁교제 날마다 해 올 반찬을 고르고, 지금까지 누가 무엇을 신청했는지 본다.
--  · fellowship_days    식탁교제 날(관리자가 넣는다) · fellowship_dishes 반찬 종류(목록에 없는 것을 적으면 다음부터 목록에 남는다)
--    fellowship_signups 신청 — 취소는 지우지 않고 cancelled_at 만 적는다. 내가 했던 반찬은 이 기록에서 나온다.
--  · 표는 모두 잠가 두고 함수로만 읽고 쓴다: fellowship_board() · fellowship_apply(동작, 내용) — 정회원만, 날짜 관리는 관리자만
--  · 비파괴: 새 표 · 새 함수만. 여러 번 실행해도 된다.
--
--  되돌리기:
--    revoke execute on function public.fellowship_board(), public.fellowship_apply(text,jsonb) from authenticated;
--    (화면에서 식탁교제 칸이 사라진다. 표를 치우려면 삭제 정책대로 이름 뒤에 _archived 를 붙여 RENAME)
-- ============================================================

create table if not exists public.fellowship_days (
  day date primary key,
  note text not null default '',
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.fellowship_dishes (
  name text primary key check (length(name) between 1 and 30),
  category text not null,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.fellowship_signups (
  id uuid primary key default gen_random_uuid(),
  day date not null references public.fellowship_days(day),
  user_id uuid not null,
  person text not null,
  category text not null,
  dish text not null check (length(dish) between 1 and 30),
  memo text not null default '' check (length(memo) <= 100),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create unique index if not exists fellowship_signups_once on public.fellowship_signups(day, user_id, dish) where cancelled_at is null;
create index if not exists fellowship_signups_user on public.fellowship_signups(user_id);

alter table public.fellowship_days enable row level security;
alter table public.fellowship_dishes enable row level security;
alter table public.fellowship_signups enable row level security;
revoke all on public.fellowship_days, public.fellowship_dishes, public.fellowship_signups from anon, authenticated;

insert into public.fellowship_dishes(name, category)
select btrim(n), c from (values
  ('김치·절임', '배추김치,깍두기,열무김치,오이소박이,백김치,겉절이,장아찌'),
  ('나물·무침', '시금치나물,콩나물무침,고사리나물,도라지무침,무생채,오이무침,미역줄기볶음'),
  ('볶음·조림', '멸치볶음,어묵볶음,감자채볶음,진미채볶음,버섯볶음,두부조림,감자조림,장조림,콩자반'),
  ('고기·생선', '제육볶음,불고기,닭볶음탕,닭강정,돼지갈비찜,생선구이,생선조림'),
  ('전·부침', '김치전,부추전,동그랑땡,두부부침,호박전,계란말이'),
  ('국·찌개', '미역국,된장국,소고기뭇국,육개장,김치찌개,된장찌개'),
  ('밥·면', '흰쌀밥,잡곡밥,비빔밥,잔치국수,잡채,떡국'),
  ('과일·떡·간식', '과일,떡,샐러드,식혜,음료,빵'),
  ('주방 봉사', '밥 짓기,상차림,배식,설거지,뒷정리')
) v(c, names) cross join lateral regexp_split_to_table(names, ',') n
on conflict (name) do nothing;

create or replace function public.fellowship_board()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  t date := (now() at time zone 'Asia/Seoul')::date;
  adm boolean; mem boolean;
begin
  adm := exists(select 1 from public.admins a where a.uid = u);
  mem := exists(select 1 from public.member_links l where l.user_id = u and l.member_status = '정회원' and nullif(btrim(l.member_name), '') is not null);
  if u is null or not (adm or mem) then return jsonb_build_object('linked', false, 'admin', false); end if;
  return jsonb_build_object(
    'linked', mem, 'admin', adm, 'today', t,
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'note', d.note, 'signups', coalesce((
          select jsonb_agg(jsonb_build_object('id', s.id, 'dish', s.dish, 'category', s.category, 'memo', s.memo, 'name', s.person, 'mine', s.user_id = u)
                           order by s.category = '주방 봉사', s.category, s.created_at)
            from public.fellowship_signups s where s.day = d.day and s.cancelled_at is null), '[]')) order by d.day)
        from public.fellowship_days d where d.day >= t and d.closed_at is null), '[]'),
    'dishes', coalesce((select jsonb_agg(jsonb_build_object('name', f.name, 'category', f.category) order by f.created_at, f.name)
        from public.fellowship_dishes f where f.hidden_at is null), '[]'),
    'mine', coalesce((select jsonb_agg(to_jsonb(q) order by q.last desc, q.dish) from (
        select s.dish, (array_agg(s.category order by s.day desc))[1] as category, max(s.day) as last, count(distinct s.day) as times
          from public.fellowship_signups s where s.user_id = u and s.cancelled_at is null group by s.dish) q), '[]'));
end $$;

create or replace function public.fellowship_apply(p_action text, p_input jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  t date := (now() at time zone 'Asia/Seoul')::date;
  adm boolean; v_name text; v_day date; v_dish text; v_cat text; v_memo text; e jsonb;
begin
  adm := exists(select 1 from public.admins a where a.uid = u);
  select btrim(l.member_name) into v_name from public.member_links l
   where l.user_id = u and l.member_status = '정회원' and nullif(btrim(l.member_name), '') is not null;
  if u is null or (v_name is null and not adm) then raise exception '정회원 연결을 확인하세요'; end if;

  if p_action = 'cancel' then
    update public.fellowship_signups s set cancelled_at = now()
     where s.id = (p_input->>'id')::uuid and s.cancelled_at is null and s.day >= t and (s.user_id = u or adm);
    if not found then raise exception '취소할 신청을 찾지 못했습니다'; end if;
    return 'cancelled';
  end if;

  v_day := (p_input->>'day')::date;
  if p_action in ('day_add', 'day_close') then
    if not adm then raise exception '관리자만 할 수 있습니다'; end if;
    if p_action = 'day_close' then
      update public.fellowship_days d set closed_at = now() where d.day = v_day;
      return 'closed';
    end if;
    if v_day is null or v_day < t or extract(dow from v_day) <> 0 then raise exception '오늘 이후의 주일을 골라 주세요'; end if;
    insert into public.fellowship_days(day, note) values (v_day, left(btrim(coalesce(p_input->>'note', '')), 100))
      on conflict (day) do update set note = excluded.note, closed_at = null;
    return 'added';
  end if;

  if p_action <> 'signup' then raise exception '알 수 없는 동작입니다'; end if;
  if v_name is null then raise exception '정회원 연결을 확인하세요'; end if;
  perform 1 from public.fellowship_days d where d.day = v_day and d.day >= t and d.closed_at is null for update;
  if not found then raise exception '신청할 수 없는 날입니다'; end if;
  if jsonb_typeof(p_input->'dishes') is distinct from 'array' or jsonb_array_length(p_input->'dishes') not between 1 and 10 then
    raise exception '반찬을 1~10가지 골라 주세요';
  end if;
  v_memo := left(btrim(coalesce(p_input->>'memo', '')), 100);
  for e in select * from jsonb_array_elements(p_input->'dishes') loop
    v_dish := regexp_replace(btrim(coalesce(e->>'dish', '')), '\s+', ' ', 'g');
    if length(v_dish) not between 1 and 30 then raise exception '반찬 이름은 30자 안으로 적어 주세요'; end if;
    v_cat := (select f.category from public.fellowship_dishes f where f.name = v_dish);
    if v_cat is null then
      v_cat := coalesce((select f.category from public.fellowship_dishes f where f.category = e->>'category' limit 1), '기타');
      insert into public.fellowship_dishes(name, category) values (v_dish, v_cat) on conflict (name) do nothing;
    end if;
    insert into public.fellowship_signups(day, user_id, person, category, dish, memo)
      values (v_day, u, v_name, v_cat, v_dish, v_memo)
      on conflict (day, user_id, dish) where cancelled_at is null do update set memo = excluded.memo;
  end loop;
  if (select count(*) from public.fellowship_signups s where s.day = v_day and s.user_id = u and s.cancelled_at is null) > 10 then
    raise exception '한 분이 하루 10가지까지 신청할 수 있습니다';
  end if;
  return 'saved';
end $$;

revoke all on function public.fellowship_board(), public.fellowship_apply(text, jsonb) from public, anon;
grant execute on function public.fellowship_board(), public.fellowship_apply(text, jsonb) to authenticated;

insert into public.schema_log(file) values ('20261224_0830_fellowship_meals.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';

-- ── 확인(이름 · 건수만) ──
-- select (select count(*) from public.fellowship_dishes) as dishes,
--        (select count(*) from pg_class where relname in ('fellowship_days','fellowship_dishes','fellowship_signups') and relrowsecurity) as rls,  -- 3
--        has_function_privilege('anon','public.fellowship_apply(text,jsonb)','execute') as anon_can;                                           -- false
