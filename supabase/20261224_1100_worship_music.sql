-- ============================================================
--  나의 봉사 — 성가곡 선정 · 반주곡 변경 (2026-12-24 담임목사 지시)
--
--  · 권한: 「성가곡 선정」 = member_links.can_anthem(새 칸) · 반주곡 = 이미 있는 「반주자」(can_accompany). 관리자는 둘 다.
--  · worship_music: 정한 곡의 기록. 고칠 때마다 한 줄씩 쌓이고(지우지 않음) 가장 새 줄을 쓴다.
--      anthem  그 주일(day) 하루의 성가곡 · cleared = 정한 것을 비움
--      accomp  day 주일부터 계속 쓰는 반주곡(기도송 · 헌금송 · 폐회송 · 반주 악보, 같은 이름이 여럿이면 slot 번호)
--  · 설교 매니저(주일 낮 예배)가 worship_music_for(날짜) 로 읽어 순서 블록에 넣고, 넣은 줄 번호를 블록의 mus 에 적는다.
--      mus 가 같으면 다시 넣지 않는다 → 목사님이 그 뒤에 고친 곡은 그대로 남는다.
--  · worship_role_order(오늘의 예배 반주자 화면)도 같은 규칙으로 바꾼 반주곡을 바로 보여 준다(설교를 다시 저장하지 않아도).
--  · 표는 잠그고(RLS, 정책 없음) 함수로만 읽고 쓴다. 비파괴 · 여러 번 실행해도 된다.
--  · 먼저 있어야 하는 파일: 20261009_1900_worship_roles.sql · 20261224_1000_fellowship_manager_role.sql
--
--  되돌리기: 20261224_1000 의 list_access · set_worship_role 과 20261009_1900 의 worship_role_order 를 다시 실행하고,
--    alter table public.worship_music rename to worship_music_archived;
--    alter table public.member_links rename column can_anthem to can_anthem_archived;
-- ============================================================
alter table public.member_links add column if not exists can_anthem boolean not null default false;

create table if not exists public.worship_music (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('anthem', 'accomp')),
  day        date not null,
  label      text not null,
  slot       int  not null default 1,
  items      jsonb not null default '[]',   -- [{b:'c' 모두의 찬양 | 'h' 새찬송가, n:번호}]
  images     jsonb not null default '[]',   -- 올린 악보 주소
  title      text not null default '',      -- 올린 악보의 곡명
  names      text not null default '',      -- 화면 · 주보에 보일 곡명(«…», «…»)
  memo       text not null default '',
  cleared    boolean not null default false,
  set_by     uuid,
  created_at timestamptz not null default now()
);
create index if not exists worship_music_day on public.worship_music (kind, day);
alter table public.worship_music enable row level security;
revoke all on public.worship_music from public, anon, authenticated;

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
      'canAnthem', coalesce(l.can_anthem,false),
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

-- 지명/해제(관리자만) — 'anthem' 추가 (나머지는 20261224_1000 과 같다)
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
  elsif p_role = 'anthem' then
    insert into public.member_links(user_id, can_anthem, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_anthem = coalesce(p_on,false), updated_at = now();
  else
    return json_build_object('ok', false, 'error', '알 수 없는 권한입니다.');
  end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.set_worship_role(uuid, text, boolean) from public, anon;
grant execute on function public.set_worship_role(uuid, text, boolean) to authenticated;

-- ── 2) 안에서만 쓰는 함수 ──
-- 기록 한 줄 → 순서 블록
create or replace function public.worship_music_block(m public.worship_music)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('label', m.label, 'aud', case when m.kind = 'accomp' then 'accomp' else 'all' end,
    'items', m.items, 'images', m.images, 'fixed', m.kind = 'accomp', 'mus', m.id, 'slot', m.slot,
    'title', m.title, 'names', m.names, 'memo', m.memo, 'day', m.day,
    'detail', case when m.kind = 'accomp' then concat_ws(' · ', nullif(m.title, ''), nullif(m.memo, '')) else m.names end)
$$;
-- 그 주일에 쓰는 반주곡 줄들(자리마다 가장 새 것)
create or replace function public.worship_music_accomp(p_day date)
returns setof public.worship_music language sql stable set search_path = '' as $$
  select distinct on (w.label, w.slot) w.* from public.worship_music w
   where w.kind = 'accomp' and w.day <= p_day order by w.label, w.slot, w.day desc, w.id desc
$$;
-- 순서(블록 배열)에 바뀐 반주곡을 덮는다 — 이미 넣은 줄(mus 같음)은 그대로, 없던 자리는 끝에
create or replace function public.worship_music_overlay(p jsonb, p_day date)
returns jsonb language sql stable set search_path = '' as $$
  with b as (
    select t.e, t.n, case when t.e->>'aud' = 'accomp' then row_number() over (partition by t.e->>'aud', t.e->>'label' order by t.n) end as s
      from jsonb_array_elements(p) with ordinality as t(e, n)),
  r as (select m.id, m.label, m.slot, public.worship_music_block(m) as x from public.worship_music_accomp(p_day) m)
  select coalesce((select jsonb_agg(case when r.id is not null and coalesce(b.e->>'mus', '') <> r.id::text then r.x else b.e end order by b.n)
                     from b left join r on r.label = b.e->>'label' and r.slot = b.s), '[]')
      || coalesce((select jsonb_agg(r.x order by r.id) from r where not exists (select 1 from b where b.s = r.slot and b.e->>'label' = r.label)), '[]')
$$;
-- 주일 낮 예배의 저장된 순서 (exact: 그날 것만 / 아니면 그날 또는 그 앞에서 가장 가까운, 보는 사람을 단 순서)
create or replace function public.worship_music_order(p_day date, p_exact boolean, out o jsonb, out d date)
language plpgsql stable set search_path = '' as $$
declare t text;
begin
  select s.worship_order, s.sermon_date into t, d from public.sermons s
   where s.service = '주일 낮 예배' and s.worship_order like '%"aud"%' and s.sermon_date <= p_day and (not p_exact or s.sermon_date = p_day)
   order by s.sermon_date desc, s.created_at limit 1;
  begin o := t::jsonb; exception when others then o := null; end;
  if o is not null and jsonb_typeof(o) <> 'array' then o := null; end if;
end $$;
create or replace function public.worship_music_can(out adm boolean, out anthem boolean, out accomp boolean, out reader boolean)
language sql stable set search_path = '' as $$
  select a, a or coalesce(l.can_anthem, false), a or coalesce(l.can_accompany, false), a or coalesce(l.can_pastor, false)
    from (select exists(select 1 from public.admins x where x.uid = auth.uid()) as a) q
    left join public.member_links l on l.user_id = auth.uid()
$$;
revoke all on function public.worship_music_block(public.worship_music), public.worship_music_accomp(date), public.worship_music_overlay(jsonb, date),
  public.worship_music_order(date, boolean), public.worship_music_can() from public, anon, authenticated;

-- ── 3) 대시보드 「나의 봉사」 ──
create or replace function public.worship_music_board()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c record; t date := (now() at time zone 'Asia/Seoul')::date; s0 date; v_days jsonb := '[]'; d date; m public.worship_music; w record; k jsonb; v_now jsonb := '[]'; i int;
begin
  select * into c from public.worship_music_can();
  if auth.uid() is null or not (c.anthem or c.accomp) then return jsonb_build_object('anthem', false, 'accomp', false); end if;
  s0 := t + ((7 - extract(dow from t)::int) % 7);
  if c.anthem then
    for i in 0..11 loop
      d := s0 + i * 7;
      m := null;
      select x.* into m from public.worship_music x where x.kind = 'anthem' and x.day = d order by x.id desc limit 1;
      select * into w from public.worship_music_order(d, true);
      k := (select e from jsonb_array_elements(coalesce(w.o, '[]')) e
             where coalesce(e->>'aud', 'all') = 'all' and replace(e->>'label', ' ', '') ~ '^성가(대찬양|곡|대)?$' limit 1);
      v_days := v_days || jsonb_build_object('day', d,
        'song', case when m.id is not null and not m.cleared then public.worship_music_block(m) end,
        'saved', w.o is not null,                                       -- 그 주일 순서가 이미 저장되어 있는가
        'applied', m.id is not null and k->>'mus' = m.id::text,         -- 정한 곡이 그 순서에 들어갔는가
        'order', case when k is not null then nullif(k->>'detail', '') end);   -- 저장된 순서의 성가곡
    end loop;
  end if;
  if c.accomp then
    select * into w from public.worship_music_order(s0, false);
    v_now := public.worship_music_overlay(coalesce((select jsonb_agg(e order by n) from jsonb_array_elements(coalesce(w.o, '[]')) with ordinality as z(e, n)
               where e->>'aud' = 'accomp' and (w.d = s0 or coalesce(e->>'fixed', '') = 'true')), '[]'), s0);
    v_now := coalesce((select jsonb_agg(jsonb_build_object('label', e->>'label', 'slot', q.s, 'items', coalesce(e->'items', '[]'), 'images', coalesce(e->'images', '[]'),
               'detail', coalesce(e->>'detail', ''), 'title', e->>'title', 'memo', e->>'memo') order by q.n)
               from (select z.e, z.n, row_number() over (partition by z.e->>'label' order by z.n) as s from jsonb_array_elements(v_now) with ordinality as z(e, n)) q), '[]');
  end if;
  return jsonb_build_object('admin', c.adm, 'anthem', c.anthem, 'accomp', c.accomp, 'today', t, 'sunday', s0, 'days', v_days, 'now', v_now,
    'later', case when c.accomp then coalesce((select jsonb_agg(public.worship_music_block(x) order by x.day, x.id) from (
       select distinct on (y.label, y.slot, y.day) y.* from public.worship_music y where y.kind = 'accomp' and y.day > s0
        order by y.label, y.slot, y.day, y.id desc) x), '[]') else '[]' end);
end $$;

create or replace function public.worship_music_set(p_kind text, p_input jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  c record; t date := (now() at time zone 'Asia/Seoul')::date; v_day date; v_label text; v_slot int := 1; v_items jsonb := '[]'; v_img jsonb := '[]'; v_title text; v_names text; v_memo text;
begin
  select * into c from public.worship_music_can();
  if auth.uid() is null or not coalesce(case p_kind when 'anthem' then c.anthem when 'accomp' then c.accomp end, false) then raise exception '이 곡을 정할 권한이 없습니다'; end if;
  v_day := (p_input->>'day')::date;
  if v_day is null or v_day < t or extract(dow from v_day) <> 0 or v_day > t + 366 then raise exception '오늘 이후의 주일을 골라 주세요'; end if;
  if p_kind = 'anthem' then v_label := '성가대 찬양';
  else
    v_label := p_input->>'label'; v_slot := coalesce((p_input->>'slot')::int, 1);
    if v_label is null or length(btrim(v_label)) not between 1 and 30 or v_slot not between 1 and 9 then raise exception '반주 자리를 골라 주세요'; end if;
  end if;
  if p_kind = 'anthem' and coalesce((p_input->>'clear')::boolean, false) then
    insert into public.worship_music(kind, day, label, cleared, set_by) values ('anthem', v_day, v_label, true, auth.uid());
    return 'cleared';
  end if;
  if jsonb_typeof(p_input->'items') = 'array' then v_items := p_input->'items'; end if;
  if jsonb_typeof(p_input->'images') = 'array' then v_img := p_input->'images'; end if;
  if jsonb_array_length(v_items) > (case p_kind when 'anthem' then 2 else 4 end) then raise exception '곡을 너무 많이 골랐습니다'; end if;
  if jsonb_array_length(v_img) > 20 then raise exception '악보는 20장까지 올릴 수 있습니다'; end if;
  if exists(select 1 from jsonb_array_elements(v_items) e where coalesce(e->>'b', '') not in ('c', 'h') or coalesce(e->>'n', '') !~ '^[1-9][0-9]{0,3}$') then raise exception '곡 번호가 맞지 않습니다'; end if;
  if exists(select 1 from jsonb_array_elements(v_img) e where jsonb_typeof(e) <> 'string' or length(e#>>'{}') > 500 or e#>>'{}' !~ '^https://[^[:space:]"''<>]+$') then raise exception '악보 주소가 맞지 않습니다'; end if;
  if jsonb_array_length(v_items) + jsonb_array_length(v_img) = 0 then raise exception '곡을 고르거나 악보를 올려 주세요'; end if;
  v_title := left(regexp_replace(btrim(coalesce(p_input->>'title', '')), '\s+', ' ', 'g'), 80);
  if jsonb_array_length(v_img) = 0 then v_title := ''; elsif v_title = '' then raise exception '올린 악보의 곡명을 적어 주세요'; end if;
  v_names := left(btrim(coalesce(p_input->>'names', '')), 200);
  v_memo := left(btrim(coalesce(p_input->>'memo', '')), 100);
  insert into public.worship_music(kind, day, label, slot, items, images, title, names, memo, set_by)
    values (p_kind, v_day, v_label, v_slot, (select coalesce(jsonb_agg(jsonb_build_object('b', e->>'b', 'n', (e->>'n')::int) order by n), '[]') from jsonb_array_elements(v_items) with ordinality as z(e, n)),
            v_img, v_title, v_names, v_memo, auth.uid());
  return 'saved';
end $$;

-- ── 4) 설교 매니저 · 주보 자동생성이 읽는 그 주일 곡 ──
create or replace function public.worship_music_for(p_day date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c record; m public.worship_music;
begin
  select * into c from public.worship_music_can();
  if auth.uid() is null or not c.reader then return null; end if;
  select x.* into m from public.worship_music x where x.kind = 'anthem' and x.day = p_day order by x.id desc limit 1;
  return jsonb_build_object('day', p_day, 'anthem', case when m.id is not null and not m.cleared then public.worship_music_block(m) end,
    'accomp', coalesce((select jsonb_agg(public.worship_music_block(x) order by x.id) from public.worship_music_accomp(p_day) x), '[]'));
end $$;
revoke all on function public.worship_music_board(), public.worship_music_set(text, jsonb), public.worship_music_for(date) from public, anon;
grant execute on function public.worship_music_board(), public.worship_music_set(text, jsonb), public.worship_music_for(date) to authenticated;

-- ── 5) 오늘의 예배 권한별 순서 — 반주곡 덮기 한 줄만 더함 (나머지는 20261009_1900 과 같다) ──
create or replace function public.worship_role_order(p_date date, p_service text default '주일 낮 예배')
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_admin boolean; v_acc boolean := false; v_pas boolean := false;
  v_src text; v_date date; v_carried boolean := false; j jsonb; outj jsonb;
begin
  if auth.uid() is null then return null; end if;
  v_admin := exists(select 1 from public.admins where uid = auth.uid());
  select coalesce(l.can_accompany, false), coalesce(l.can_pastor, false) into v_acc, v_pas
    from public.member_links l where l.user_id = auth.uid();
  v_acc := coalesce(v_acc, false);
  v_pas := coalesce(v_pas, false) or v_admin;
  if not (v_admin or v_acc or v_pas) then
    return json_build_object('isAdmin', false, 'pastor', false, 'accomp', false);
  end if;

  -- 그날 기록 — 설교 매니저에서 보는 사람(aud)을 단 순서가 있을 때만 그것을 쓴다
  select s.worship_order, s.sermon_date into v_src, v_date
    from public.sermons s
   where s.service = p_service and s.sermon_date = p_date and s.worship_order like '%"aud"%'
   order by s.created_at limit 1;
  if v_src is null then
    -- 아직 짜지 않은 주: 가장 최근에 짠 같은 예배의 📌 고정 블록
    select s.worship_order, s.sermon_date into v_src, v_date
      from public.sermons s
     where s.service = p_service and s.sermon_date < p_date and s.worship_order like '%"aud"%'
     order by s.sermon_date desc, s.created_at limit 1;
    v_carried := v_src is not null;
  end if;
  if v_src is null or v_src !~ '^\s*\[' then
    return json_build_object('isAdmin', v_admin, 'pastor', v_pas, 'accomp', v_acc, 'date', null, 'carried', false, 'order', '[]'::json);
  end if;
  begin j := v_src::jsonb; exception when others then j := '[]'::jsonb; end;
  if jsonb_typeof(j) <> 'array' then j := '[]'::jsonb; end if;
  if p_service = '주일 낮 예배' then j := public.worship_music_overlay(j, p_date); end if;   -- 반주자가 바꾼 반주곡(2026-12-24)

  select coalesce(jsonb_agg(case
           when x.aud = 'all' then jsonb_strip_nulls(jsonb_build_object(
             'label', x.e->>'label', 'aud', 'all',
             'body', case when v_pas and (not v_carried or x.fx) then nullif(x.e->>'body', '') end))
           else jsonb_strip_nulls(jsonb_build_object(
             'label', x.e->>'label', 'aud', x.aud,
             'detail', nullif(x.e->>'detail', ''),
             'items', case when jsonb_typeof(x.e->'items') = 'array' then x.e->'items' end,
             'hno', x.e->>'hno',
             'url', nullif(x.e->>'url', ''),
             'images', case when jsonb_typeof(x.e->'images') = 'array' then x.e->'images' end,
             'body', nullif(x.e->>'body', ''),
             'fixed', x.fx))
         end order by x.n), '[]'::jsonb)
    into outj
    from (select t.e, t.n, coalesce(nullif(t.e->>'aud', ''), 'all') as aud,
                 coalesce(t.e->>'fixed', '') = 'true' as fx
            from jsonb_array_elements(j) with ordinality as t(e, n)
           where jsonb_typeof(t.e) = 'object' and coalesce(t.e->>'label', '') <> '') x
   where x.aud = 'all'
      or (x.aud = 'accomp' and (v_acc or v_admin) and (not v_carried or x.fx))
      or (x.aud = 'pastor' and v_pas and (not v_carried or x.fx));

  return json_build_object('isAdmin', v_admin, 'pastor', v_pas, 'accomp', v_acc, 'date', v_date, 'carried', v_carried, 'order', outj);
end $$;
revoke all on function public.worship_role_order(date, text) from public, anon;
grant execute on function public.worship_role_order(date, text) to authenticated;

insert into public.schema_log(file) values ('20261224_1100_worship_music.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
