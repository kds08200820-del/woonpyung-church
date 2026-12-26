-- ============================================================
--  성가곡: 담당자가 바꾸거나 비우면 저장된 예배 순서에도 바로 (2026-12-26 담임목사 지시)
--
--  · 지금까지는 「나의 봉사」에서 성가곡을 바꾸거나 비워도, 그 주일 순서가 이미 저장되어 있으면
--    목사님이 설교 준비를 다시 열어 저장할 때까지 옛 곡이 남았다.
--  · worship_anthem_push(날짜): 그 주일 낮 예배 순서의 「성가대 찬양」 칸 하나만 새 기록에 맞춘다.
--      - 칸이 비어 있거나, 담당자가 앞서 정한 곡 그대로일 때만. 목사님이 직접 적은 곡은 건드리지 않는다.
--      - 칸이 없으면 만들지 않는다(설교 매니저가 열 때 넣는다). 다른 칸 · 원고는 건드리지 않는다.
--  · worship_music_set: 성가곡을 적거나 비운 뒤 위 함수를 부르는 두 줄만 더함(나머지는 20261224_1200 과 같다).
--  · 비파괴 · 여러 번 실행해도 된다. 먼저 있어야 하는 파일: 20261224_1100 · 20261224_1200
--
--  되돌리기: 20261224_1200_choir_members.sql 의 worship_music_set 을 다시 실행한다.
--    (worship_anthem_push 는 부르는 곳이 없어지므로 그대로 두어도 된다)
-- ============================================================
create or replace function public.worship_anthem_push(p_day date)
returns void language plpgsql set search_path = '' as $$
declare
  r record; o jsonb; k jsonb; n int; m public.worship_music; was public.worship_music;
begin
  select s.id, s.worship_order as src into r from public.sermons s
   where s.service = '주일 낮 예배' and s.sermon_date = p_day and s.worship_order like '%"aud"%'
   order by s.created_at limit 1 for update;
  if not found then return; end if;
  begin o := r.src::jsonb; exception when others then return; end;
  if jsonb_typeof(o) <> 'array' then return; end if;
  select z.e, z.i into k, n from jsonb_array_elements(o) with ordinality as z(e, i)
   where jsonb_typeof(z.e) = 'object' and coalesce(nullif(z.e->>'aud', ''), 'all') = 'all'
     and replace(z.e->>'label', ' ', '') ~ '^성가(대찬양|곡|대)?$' order by z.i limit 1;
  if k is null then return; end if;
  select w.* into m from public.worship_music w where w.kind = 'anthem' and w.day = p_day order by w.id desc limit 1;
  if m.id is null then return; end if;
  if not (coalesce(k->>'detail', '') = '' and coalesce(k->>'url', '') = '' and k->>'hno' is null
          and coalesce(k->'items', '[]') = '[]' and coalesce(k->'jnos', '[]') = '[]' and coalesce(k->'images', '[]') = '[]') then
    select w.* into was from public.worship_music w where w.kind = 'anthem' and w.day = p_day and w.id::text = k->>'mus';
    if was.id is null or coalesce(k->'items', '[]') <> was.items or coalesce(k->'images', '[]') <> was.images then return; end if;
  end if;
  k := (k - 'items' - 'jnos' - 'hno' - 'images' - 'mus') || jsonb_build_object('url', '', 'detail', case when m.cleared then '' else m.names end);
  if not m.cleared then
    k := k || jsonb_build_object('mus', m.id);
    if m.items <> '[]' then k := k || jsonb_build_object('items', m.items); end if;
    if m.images <> '[]' then k := k || jsonb_build_object('images', m.images); end if;
  end if;
  update public.sermons s set worship_order = jsonb_set(o, array[(n - 1)::text], k)::text where s.id = r.id;
end $$;
revoke all on function public.worship_anthem_push(date) from public, anon, authenticated;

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
    perform public.worship_anthem_push(v_day);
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
  if p_kind = 'anthem' then perform public.worship_anthem_push(v_day); end if;
  return 'saved';
end $$;
revoke all on function public.worship_music_set(text, jsonb) from public, anon;
grant execute on function public.worship_music_set(text, jsonb) to authenticated;

insert into public.schema_log(file) values ('20261226_2330_anthem_push.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
