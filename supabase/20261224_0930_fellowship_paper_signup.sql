-- ============================================================
--  식탁교제: 종이에 적은 신청을 관리자가 대신 넣기 (2026-12-24 담임목사 지시)
--
--  · fellowship_apply('signup', {person: 이름, …}) — 관리자만. 이름이 정회원 한 분과 맞으면 그분의 신청으로 남아
--    그분 대시보드의 「내가 했던 반찬」에도 나온다. 계정이 없거나 같은 이름이 있으면 이름만 적는다(user_id 비움).
--  · fellowship_signups: user_id 를 비울 수 있게 하고, entered_by(대신 넣은 관리자) 칼럼을 더한다. 있는 자료는 그대로다.
--  · 먼저 있어야 하는 파일: 20261224_0830_fellowship_meals.sql · 여러 번 실행해도 된다.
--
--  되돌리기: 20261224_0830_fellowship_meals.sql 의 두 함수(fellowship_board · fellowship_apply)를 다시 실행한다.
--    칼럼은 그대로 두어도 예전 함수에 지장이 없다.
-- ============================================================
alter table public.fellowship_signups alter column user_id drop not null;
alter table public.fellowship_signups add column if not exists entered_by uuid;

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
  if p_input ? 'person' then   -- 종이에 적은 분 대신 넣기: 이름이 정회원 한 분과 맞으면 그분의 신청으로, 아니면 이름만
    if not adm then raise exception '관리자만 할 수 있습니다'; end if;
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

insert into public.schema_log(file) values ('20261224_0930_fellowship_paper_signup.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
