-- ============================================================
--  식탁교제 담당 권한 (2026-12-24 담임목사 지시)
--
--  · 교적부 ▸ 권한 관리 「+ 권한 추가」에 「식탁교제 담당」 — member_links.can_fellowship
--  · 담당은 대시보드 「나의 봉사」에서 관리자와 똑같이 식탁교제 날짜를 정하고, 신청서 PDF 를 뽑고, 종이 신청을 넣고, 잘못된 신청을 취소한다.
--    그 밖의 관리자 권한은 없다. 권한을 주고 빼는 일은 관리자만 한다.
--  · 바뀌는 함수: list_access() · set_worship_role() (20261213_1300 판에 더함) · fellowship_board() · fellowship_apply() (20261224_0930 판에 더함)
--  · 비파괴: ADD COLUMN(기본값 false) · CREATE OR REPLACE FUNCTION 만. 여러 번 실행해도 된다.
--
--  되돌리기: 20261213_1300 의 4) · 5) 와 20261224_0930 의 두 함수를 다시 실행한다. 칸은 두어도 지장이 없다
--    (치우려면 alter table public.member_links rename column can_fellowship to can_fellowship_archived;)
-- ============================================================
alter table public.member_links add column if not exists can_fellowship boolean not null default false;

-- ── 1) 권한 관리 목록 · 지명 ──
create or replace function public.list_access()
returns json language sql security definer set search_path = public as $$
  select coalesce(json_agg(row), '[]'::json) from (
    select json_build_object(
      'uid', p.id, 'name', coalesce(l.member_name, p.name, ''), 'email', coalesce(p.email,''),
      'status', coalesce(l.member_status,'준회원'), 'canFinance', coalesce(l.can_finance,false),
      'canBroadcast', coalesce(l.can_broadcast,false),
      'canAccompany', coalesce(l.can_accompany,false),
      'canPastor', coalesce(l.can_pastor,false),
      'canSession', coalesce(l.can_session,false),
      'canPetition', coalesce(l.can_petition,false),
      'canTeach', coalesce(l.can_teach,false),
      'canTreasurer', coalesce(l.can_treasurer,false),
      'canFellowship', coalesce(l.can_fellowship,false),
      'ssRole', coalesce((select g.ss_role from public.gyojeok g
                           where coalesce(l.member_key, '') <> '' and g.member_key = l.member_key
                             and coalesce(g.ss_role, '') <> '' limit 1), ''),
      'isAdmin', exists(select 1 from public.admins a where a.uid = p.id)
    ) as row
    from public.profiles p left join public.member_links l on l.user_id = p.id
    where exists(select 1 from public.admins where uid = auth.uid())
    order by exists(select 1 from public.admins a where a.uid = p.id) desc, coalesce(l.member_name, p.name)
  ) t;
$$;

-- ── 5) 지명/해제(관리자만) — 'fellowship' 추가 (나머지는 20261213_1300 과 같다) ──
create or replace function public.set_worship_role(p_uid uuid, p_role text, p_on boolean)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from public.admins where uid = auth.uid()) then
    return json_build_object('ok', false, 'error', '관리자만 지명할 수 있습니다.');
  end if;
  if p_role = 'accompany' then
    insert into public.member_links(user_id, can_accompany, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_accompany = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'pastor' then
    insert into public.member_links(user_id, can_pastor, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_pastor = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'session' then
    insert into public.member_links(user_id, can_session, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_session = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'petition' then
    insert into public.member_links(user_id, can_petition, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_petition = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'teacher' then
    insert into public.member_links(user_id, can_teach, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_teach = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'treasurer' then
    insert into public.member_links(user_id, can_treasurer, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_treasurer = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'fellowship' then
    insert into public.member_links(user_id, can_fellowship, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_fellowship = coalesce(p_on,false), updated_at = now();
  else
    return json_build_object('ok', false, 'error', '알 수 없는 권한입니다.');
  end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.set_worship_role(uuid, text, boolean) from public, anon;
grant execute on function public.set_worship_role(uuid, text, boolean) to authenticated;

-- ── 2) 식탁교제 함수 — 담당도 관리자처럼 ──
create or replace function public.fellowship_board()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  t date := (now() at time zone 'Asia/Seoul')::date;
  adm boolean; mem boolean;
begin
  adm := exists(select 1 from public.admins a where a.uid = u)
      or exists(select 1 from public.member_links l where l.user_id = u and l.can_fellowship);   -- 관리자 또는 식탁교제 담당
  mem := exists(select 1 from public.member_links l where l.user_id = u and l.member_status = '정회원' and nullif(btrim(l.member_name), '') is not null);
  if u is null or not (adm or mem) then return jsonb_build_object('linked', false, 'admin', false); end if;
  return jsonb_build_object(
    'linked', mem, 'admin', adm, 'today', t,
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'note', d.note, 'signups', coalesce((
          select jsonb_agg(jsonb_build_object('id', s.id, 'dish', s.dish, 'category', s.category, 'memo', s.memo, 'name', s.person, 'mine', coalesce(s.user_id = u, false), 'paper', s.entered_by is not null)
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
  v_who uuid := u; v_by uuid; v_n int;
begin
  adm := exists(select 1 from public.admins a where a.uid = u)
      or exists(select 1 from public.member_links l where l.user_id = u and l.can_fellowship);   -- 관리자 또는 식탁교제 담당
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
    if not adm then raise exception '식탁교제 담당만 할 수 있습니다'; end if;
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
  if p_input ? 'person' then   -- 종이에 적은 분 대신 넣기: 이름이 정회원 한 분과 맞으면 그분의 신청으로, 아니면 이름만
    if not adm then raise exception '식탁교제 담당만 할 수 있습니다'; end if;
    v_name := regexp_replace(btrim(coalesce(p_input->>'person', '')), '\s+', ' ', 'g');
    if length(v_name) not between 1 and 20 then raise exception '이름을 적어 주세요'; end if;
    select count(*), (array_agg(l.user_id))[1] into v_n, v_who from public.member_links l
     where l.member_status = '정회원' and public.rep_person_name(l.member_name) = public.rep_person_name(v_name)
       and (select count(*) from public.gyojeok g where public.rep_person_name(g.name) = public.rep_person_name(v_name)) <= 1;
    if v_n = 1 then v_name := (select btrim(l.member_name) from public.member_links l where l.user_id = v_who); else v_who := null; end if;
    v_by := u;
  end if;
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
    update public.fellowship_signups s set memo = v_memo
     where s.day = v_day and s.dish = v_dish and s.cancelled_at is null
       and (s.user_id = v_who or (v_who is null and s.user_id is null and s.person = v_name));
    if not found then
      insert into public.fellowship_signups(day, user_id, person, category, dish, memo, entered_by)
        values (v_day, v_who, v_name, v_cat, v_dish, v_memo, v_by);
    end if;
  end loop;
  if (select count(*) from public.fellowship_signups s where s.day = v_day and s.cancelled_at is null
        and (s.user_id = v_who or (v_who is null and s.user_id is null and s.person = v_name))) > 10 then
    raise exception '한 분이 하루 10가지까지 신청할 수 있습니다';
  end if;
  return 'saved';
end $$;

revoke all on function public.fellowship_board(), public.fellowship_apply(text, jsonb) from public, anon;
grant execute on function public.fellowship_board(), public.fellowship_apply(text, jsonb) to authenticated;

insert into public.schema_log(file) values ('20261224_1000_fellowship_manager_role.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
