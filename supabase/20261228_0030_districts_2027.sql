-- ============================================================
--  2027년 구역 편성: 아홉 구역 → 다섯 구역 (2026-12-28 담임목사 지시 "2027년 구역 편성표")
--
--  [무엇]
--    · 교적(gyojeok)의 구역을 새 편성으로 바꾼다. 값의 모양은 지금과 같다: '1구역 운평' '2구역 운평' '3구역 평밭' '4구역 조암' '5구역 시외'
--        그룹(groups)이 구역 · 비어 있음 · '운평교구'  → 새 구역으로 바꾼다
--        그룹이 '장년부' · '성도'                       → 새 구역으로 바꾸고, 원래 말은 소속그룹(belong_groups)에 남긴다
--        그룹이 다른 부서 · 직책(유초등부 · 청년부 …)   → 그룹은 그대로 두고 소속그룹에 새 구역을 더한다(주일학교 명단이 그룹을 본다)
--    · 편성에서 빠진 여덟 분은 그룹의 구역 값만 비운다. 교적의 다른 칸은 아무것도 바꾸지 않는다
--    · 편성표(구역장 · 인도자 · 가정)는 church_settings 'districts' 에 둔다(관리자만 읽는다) — 교적관리의 「구역」 탭이 보여 준다
--    · 바꾸기 전 값은 church_settings 'gyojeok_groups_before_20261228' 에 남긴다(관리자만 읽는다)
--  [안전] 저장소가 공개라 이름은 적지 않고 교적 행 번호(gyojeok.id)만 적는다. 지금 구역에 있는 분 가운데 이 표에 없는 분이 있거나, 없는 번호가 있으면
--         아무것도 고치지 않는다. 두 번 실행해도 한 번만 바뀐다.
--
--  [되돌리는 방법]
--    update public.gyojeok g set groups = b.v->>0, belong_groups = b.v->>1
--      from public.church_settings c, jsonb_each(c.data) b(k, v) where c.key = 'gyojeok_groups_before_20261228' and g.id = b.k::bigint;
--    update public.church_settings set key = 'districts_archived' where key = 'districts';
--    (다시 실행하려면 'gyojeok_groups_before_20261228' 의 key 이름도 바꾼다)
-- ============================================================
begin;

do $$
declare
  -- homes: 가정마다 [대표, 가족 …]
  doc jsonb := '{"year":2027,"title":"2027년 구역 편성표","list":[
    {"no":1,"name":"운평1","group":"1구역 운평","leader":61,"guide":19,"homes":[[1,84],[11],[61],[19,86,85],[73],[62],[30,63],[67,8],[9,28,29]]},
    {"no":2,"name":"운평2","group":"2구역 운평","leader":35,"guide":79,"homes":[[35],[79],[24,81],[3],[55,56],[57,74,77,80]]},
    {"no":3,"name":"평밭3","group":"3구역 평밭","leader":26,"guide":58,"homes":[[58,26],[60,76],[59],[46,71],[47],[70]]},
    {"no":4,"name":"조암4","group":"4구역 조암","leader":39,"guide":31,"homes":[[39],[10,36],[2],[31,21,22,23,25],[42,20,51,52,53],[48,54],[68,49]]},
    {"no":5,"name":"시외5","group":"5구역 시외","leader":75,"guide":7,"homes":[[75,6,69,72],[37,7,38,40],[5,32,4,12,17]]}]}';
  v_out bigint[] := array[27,33,34,41,44,50,66,82];      -- 편성에서 빠진 분
  v_zone text := '^\s*\d+\s*구역';
  v_n int; v_have int;
begin
  if exists (select 1 from public.church_settings where key = 'gyojeok_groups_before_20261228') then
    raise notice '이미 바꾼 구역입니다. 건너뜁니다.'; return;
  end if;
  create temp table d27 on commit drop as
    select p.v::bigint as id, z.v->>'group' as zone from jsonb_array_elements(doc->'list') z(v), jsonb_array_elements(z.v->'homes') h(v), jsonb_array_elements_text(h.v) p(v)
    union all select unnest(v_out), null;

  select count(*), count(distinct id) into v_n, v_have from d27;
  if v_n <> 75 or v_have <> 75 then raise exception '편성표의 사람 수가 예상과 다릅니다(% / %). 고치지 않았습니다.', v_n, v_have; end if;
  perform 1 from public.gyojeok g join d27 t on t.id = g.id for update of g;
  select count(*) into v_have from public.gyojeok g join d27 t on t.id = g.id;
  if v_have <> 75 then raise exception '교적에 없는 번호가 있습니다(% / 75). 고치지 않았습니다.', v_have; end if;
  if exists (select 1 from public.gyojeok g where g.groups ~ v_zone and not exists (select 1 from d27 t where t.id = g.id)) then
    raise exception '구역이 있는데 새 편성표에 없는 분이 있습니다. 고치지 않았습니다.';
  end if;
  if exists (select 1 from public.gyojeok g join d27 t on t.id = g.id where t.zone is null and coalesce(g.groups, '') !~ v_zone) then
    raise exception '편성에서 빠진 분의 지금 구역이 예상과 다릅니다. 고치지 않았습니다.';
  end if;

  insert into public.church_settings (key, data, updated_at)
  select 'gyojeok_groups_before_20261228', jsonb_object_agg(g.id::text, jsonb_build_array(g.groups, g.belong_groups)), clock_timestamp() from public.gyojeok g join d27 t on t.id = g.id;

  update public.gyojeok g set
      groups = case when t.zone is null then null
                    when btrim(coalesce(g.groups, '')) in ('', '운평교구', '장년부', '성도') or g.groups ~ v_zone then t.zone else g.groups end,
      belong_groups = case when t.zone is null or btrim(coalesce(g.groups, '')) in ('', '운평교구') or g.groups ~ v_zone then g.belong_groups
                    else concat_ws(', ', nullif(btrim(g.belong_groups), ''), case when btrim(g.groups) in ('장년부', '성도') then btrim(g.groups) else t.zone end) end
    from d27 t where t.id = g.id;

  insert into public.church_settings (key, data, updated_at) values ('districts', doc, clock_timestamp())
  on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at;
end $$;

insert into public.schema_log(file) values ('20261228_0030_districts_2027.sql') on conflict (file) do update set applied_at = now();

commit;

-- 확인(이름 없이 수만): 다섯 구역 16 · 11 · 9 · 18 · 13, 합 67. 옛 구역 이름은 0
-- select z.v->>'name' as zone, (select count(*) from public.gyojeok g where g.groups = z.v->>'group' or z.v->>'group' = any (regexp_split_to_array(coalesce(g.belong_groups, ''), '\s*,\s*'))) as n
--   from public.church_settings c, jsonb_array_elements(c.data->'list') z(v) where c.key = 'districts';
