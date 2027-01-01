-- ============================================================
--  연말 봉투 일괄 제작: 이름이 같은 분 확인 → 교적 번호 46 으로 잇기 (2027-01-01 담임목사 확인)
--
--  [무엇] app_settings 'fin_env_bulk' 의 '2027|tithe' · '2027|mission' 에서 번호가 비어 있고 이름이 교적 46번과 같은 줄에만 번호를 넣는다
--         (봉투에 QR 이 나온다). 다른 줄 · 다른 명단 · 순서는 그대로. 저장소가 공개라 이름은 적지 않는다.
--  [안전] 명단마다 그런 줄이 꼭 하나가 아니면 아무것도 고치지 않는다(두 번 실행해도 두 번째는 멈춘다).
--
--  [되돌리는 방법] 재정관리 ▸ 연말 봉투 일괄 제작에서 그 줄을 빼고 다시 저장하거나, 아래처럼 번호를 다시 비운다
--    update public.app_settings s set value = (s.value::jsonb || (
--      select jsonb_object_agg(k, (select jsonb_agg(case when e->>'id' = '46' then e || '{"id":""}' else e end order by o) from jsonb_array_elements(s.value::jsonb -> k) with ordinality x(e, o)))
--        from unnest(array['2027|tithe', '2027|mission']) k))::text, updated_at = now() where s.key = 'fin_env_bulk';
-- ============================================================
begin;

do $$
declare
  doc jsonb; nm text; k text; n int;
begin
  select value::jsonb into doc from public.app_settings where key = 'fin_env_bulk' for update;
  select replace(name, ' ', '') into nm from public.gyojeok where id = 46;
  if doc is null or coalesce(nm, '') = '' then raise exception '명단이나 교적 번호가 없습니다. 고치지 않았습니다.'; end if;
  foreach k in array array['2027|tithe', '2027|mission'] loop
    select count(*) into n from jsonb_array_elements(doc -> k) e where coalesce(e ->> 'id', '') = '' and e ->> 'n1' = nm;
    if n <> 1 then raise exception '번호가 빈 줄이 하나가 아닙니다(%). 고치지 않았습니다.', n; end if;
    doc := jsonb_set(doc, array[k], (select jsonb_agg(case when coalesce(e ->> 'id', '') = '' and e ->> 'n1' = nm then e || '{"id":"46"}'::jsonb else e end order by o)
      from jsonb_array_elements(doc -> k) with ordinality x(e, o)));
  end loop;
  update public.app_settings set value = doc::text, updated_at = now() where key = 'fin_env_bulk';
end $$;

insert into public.schema_log(file) values ('20270101_1640_env_bulk_qr.sql') on conflict (file) do update set applied_at = now();
commit;
