-- ============================================================
--  연말 봉투 일괄 제작: 2027년 권사회 회비 명단 (2027-01-01 담임목사 지시 "교적부에 있는 권사님들 가지고 명단 만들어 봐")
--
--  [무엇] app_settings 'fin_env_bulk' 에 '2027|h1'(권사회 회비) 21줄을 더한다: 시무 15 · 명예 2 · 은퇴 4
--         (교적의 직분 칸이 거의 비어 있어 church_settings 'servants' 의 직분자 명단과 2027년 요람의 21명을 교적과 맞춤)
--         다른 명단은 그대로. 저장소가 공개라 이름은 적지 않고 교적 번호만 적는다.
--  [안전] 교적에 없는 번호가 있거나 권사회 명단이 이미 있으면 아무것도 고치지 않는다.
--
--  [되돌리는 방법] 재정관리 ▸ 연말 봉투 일괄 제작 ▸ 권사회 회비에서 줄을 모두 골라 빼고 저장하거나
--    update public.app_settings set value = (value::jsonb || '{"2027|h1":[]}')::text, updated_at = now() where key = 'fin_env_bulk';
-- ============================================================
begin;

do $$
declare
  ids bigint[] := array[79,41,61,67,39,54,3,63,1,47,60,68,9,19,26, 59,73, 82,34,44,81];
  doc jsonb; rows jsonb; n int;
begin
  select value::jsonb into doc from public.app_settings where key = 'fin_env_bulk' for update;
  if doc is null then raise exception '저장된 봉투 명단이 없습니다. 고치지 않았습니다.'; end if;
  if jsonb_array_length(coalesce(doc -> '2027|h1', '[]'::jsonb)) > 0 then raise exception '권사회 명단이 이미 있습니다. 고치지 않았습니다.'; end if;
  select count(*), jsonb_agg(jsonb_build_object('id', g.id::text, 'n1', replace(g.name, ' ', ''), 'n2', '', 'q', 1) order by t.o)
    into n, rows from unnest(ids) with ordinality t(id, o) join public.gyojeok g on g.id = t.id and coalesce(g.name, '') <> '';
  if n <> 21 then raise exception '교적에서 찾은 사람 수가 예상과 다릅니다(%). 고치지 않았습니다.', n; end if;
  update public.app_settings set value = (doc || jsonb_build_object('2027|h1', rows))::text, updated_at = now() where key = 'fin_env_bulk';
end $$;

insert into public.schema_log(file) values ('20270101_1720_env_bulk_gwonsa.sql') on conflict (file) do update set applied_at = now();
commit;
