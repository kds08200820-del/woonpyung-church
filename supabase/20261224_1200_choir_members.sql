-- ============================================================
--  나의 봉사 — 성가대원: 그 주 성가곡 악보 · 듣기 링크 · 이전 곡 보기 (2026-12-24 담임목사 지시)
--
--  · 권한: 「성가대원」 = member_links.can_choir(새 칸). 교적 ▸ 권한 관리에서 준다.
--  · worship_music.listen: 성가곡을 정할 때 넣는 듣기 링크(선택).
--  · worship_choir_board(): 성가대원 · 성가곡 선정 담당 · 관리자만. 이번 주일부터 정해진 곡 + 지난 1년의 곡.
--      담당자가 정한 곡(worship_music)이 있으면 그것, 이미 예배 순서에 들어간 뒤 목사님이 고쳤으면 예배 순서의 곡을 보인다.
--      예배 순서에서는 「성가대 찬양」 칸만 내보낸다(다른 칸 · 원고는 나가지 않는다).
--  · 비파괴 · 여러 번 실행해도 된다. 먼저 있어야 하는 파일: 20261224_1100_worship_music.sql
--
--  되돌리기: 20261224_1100 의 list_access · set_worship_role · worship_music_block · worship_music_set 을 다시 실행하고,
--    revoke execute on function public.worship_choir_board() from authenticated;
--    alter table public.worship_music rename column listen to listen_archived;
--    alter table public.member_links rename column can_choir to can_choir_archived;
-- ============================================================
alter table public.member_links add column if not exists can_choir boolean not null default false;
alter table public.worship_music add column if not exists listen text not null default '';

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
      'canChoir', coalesce(l.can_choir,false),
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

-- 지명/해제(관리자만) — 'choir' 추가 (나머지는 20261224_1100 과 같다)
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
  elsif p_role = 'choir' then
    insert into public.member_links(user_id, can_choir, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_choir = coalesce(p_on,false), updated_at = now();
  else
    return json_build_object('ok', false, 'error', '알 수 없는 권한입니다.');
  end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.set_worship_role(uuid, text, boolean) from public, anon;
grant execute on function public.set_worship_role(uuid, text, boolean) to authenticated;

-- ── 2) 듣기 링크를 더한 곡 기록 (나머지는 20261224_1100 과 같다) ──
create or replace function public.worship_music_block(m public.worship_music)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('label', m.label, 'aud', case when m.kind = 'accomp' then 'accomp' else 'all' end,
    'items', m.items, 'images', m.images, 'fixed', m.kind = 'accomp', 'mus', m.id, 'slot', m.slot,
    'title', m.title, 'names', m.names, 'memo', m.memo, 'listen', m.listen, 'day', m.day,
    'detail', case when m.kind = 'accomp' then concat_ws(' · ', nullif(m.title, ''), nullif(m.memo, '')) else m.names end)
$$;
create or replace function public.worship_music_set(p_kind text, p_input jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  c record; t date := (now() at time zone 'Asia/Seoul')::date; v_day date; v_label text; v_slot int := 1; v_items jsonb := '[]'; v_img jsonb := '[]'; v_title text; v_names text; v_memo text; v_listen text;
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
  v_listen := btrim(coalesce(p_input->>'listen', ''));
  if v_listen <> '' and (length(v_listen) > 500 or v_listen !~ '^https?://[^[:space:]"''<>]+$') then raise exception '듣기 링크는 https:// 로 시작하는 주소를 넣어 주세요'; end if;
  insert into public.worship_music(kind, day, label, slot, items, images, title, names, memo, listen, set_by)
    values (p_kind, v_day, v_label, v_slot, (select coalesce(jsonb_agg(jsonb_build_object('b', e->>'b', 'n', (e->>'n')::int) order by n), '[]') from jsonb_array_elements(v_items) with ordinality as z(e, n)),
            v_img, v_title, v_names, v_memo, v_listen, auth.uid());
  return 'saved';
end $$;

-- ── 3) 성가대원이 보는 곡 ──
create or replace function public.worship_choir_board()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_adm boolean; v_ok boolean; t date := (now() at time zone 'Asia/Seoul')::date; s0 date; r record; m public.worship_music; o jsonb; k jsonb; x jsonb; v jsonb := '[]';
begin
  v_adm := exists(select 1 from public.admins a where a.uid = auth.uid());
  v_ok := v_adm or exists(select 1 from public.member_links l where l.user_id = auth.uid() and (l.can_choir or l.can_anthem));
  if auth.uid() is null or not v_ok then return jsonb_build_object('choir', false); end if;
  s0 := t + ((7 - extract(dow from t)::int) % 7);
  for r in
    select q.day, (select s.worship_order from public.sermons s where s.service = '주일 낮 예배' and s.sermon_date = q.day and s.worship_order like '%성가%'
                    order by s.created_at limit 1) as src
      from (select s.sermon_date as day from public.sermons s where s.service = '주일 낮 예배' and s.worship_order like '%성가%'
            union select w.day from public.worship_music w where w.kind = 'anthem') q
     where q.day between t - 366 and s0 + 77 order by q.day
  loop
    m := null; k := null; x := null;
    select w.* into m from public.worship_music w where w.kind = 'anthem' and w.day = r.day order by w.id desc limit 1;
    begin o := r.src::jsonb; exception when others then o := null; end;
    if o is not null and jsonb_typeof(o) = 'array' then
      k := (select e from jsonb_array_elements(o) e where jsonb_typeof(e) = 'object' and coalesce(nullif(e->>'aud', ''), 'all') = 'all'
              and replace(e->>'label', ' ', '') ~ '^성가(대찬양|곡|대)?$' limit 1);
    end if;
    if m.id is not null and not m.cleared and (k is null or coalesce(k->>'mus', '') <> m.id::text) then
      x := jsonb_build_object('items', m.items, 'images', m.images, 'title', m.title, 'detail', m.names, 'listen', m.listen);
    elsif k is not null then
      x := jsonb_build_object('items', coalesce(k->'items', '[]'), 'images', coalesce(k->'images', '[]'), 'jnos', k->'jnos', 'hno', k->'hno', 'url', k->>'url', 'detail', coalesce(k->>'detail', ''),
        -- 순서의 곡이 정한 곡 그대로일 때만 그 곡의 이름 · 듣기 링크를 붙인다
        'title', case when k->>'mus' = m.id::text and coalesce(k->'images', '[]') = m.images then m.title else '' end,
        'listen', case when k->>'mus' = m.id::text and coalesce(k->'images', '[]') = m.images and coalesce(k->'items', '[]') = m.items then m.listen else '' end);
      if x->>'detail' = '' and coalesce(x->>'url', '') = '' and x->>'hno' is null and x->'items' = '[]' and x->'images' = '[]'
         and coalesce(x->'jnos', 'null') in ('null', '[]') then x := null; end if;
    end if;
    if x is not null then v := v || jsonb_build_array(jsonb_strip_nulls(x) || jsonb_build_object('day', r.day)); end if;
  end loop;
  return jsonb_build_object('choir', true, 'admin', v_adm, 'sunday', s0, 'songs', v);
end $$;
revoke all on function public.worship_choir_board() from public, anon;
grant execute on function public.worship_choir_board() to authenticated;
revoke all on function public.worship_music_block(public.worship_music) from public, anon, authenticated;
revoke all on function public.worship_music_set(text, jsonb) from public, anon;
grant execute on function public.worship_music_set(text, jsonb) to authenticated;

insert into public.schema_log(file) values ('20261224_1200_choir_members.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
