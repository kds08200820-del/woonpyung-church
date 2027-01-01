-- ============================================================
--  연말 봉투 일괄 제작: 2027년 권사회 회비 명단에서 네 줄 빼기 (2027-01-01 담임목사 지시 "빼")
--
--  [무엇] app_settings 'fin_env_bulk' 의 '2027|h1'(권사회 회비)에서 교적 번호 41 · 34 · 44 · 82 줄만 뺀다(21줄 → 17줄).
--         교적과 직분자 명단, 다른 봉투 명단은 그대로. 저장소가 공개라 이름은 적지 않는다.
--  [안전] 네 줄이 모두 있지 않으면 아무것도 고치지 않는다. 나머지 줄의 순서와 장수는 그대로.
--
--  [되돌리는 방법] 재정관리 ▸ 연말 봉투 일괄 제작 ▸ 권사회 회비에서 이름을 찾아 「+ 추가」하고 「명단 저장」
-- ============================================================
begin;

do $$
declare
  doc jsonb; old jsonb; rows jsonb;
begin
  select value::jsonb into doc from public.app_settings where key = 'fin_env_bulk' for update;
  old := coalesce(doc -> '2027|h1', '[]'::jsonb);
  select coalesce(jsonb_agg(r order by o), '[]'::jsonb) into rows
    from jsonb_array_elements(old) with ordinality t(r, o) where coalesce(r ->> 'id', '') not in ('41', '34', '44', '82');
  if jsonb_array_length(old) - jsonb_array_length(rows) <> 4 then raise exception '뺄 네 줄을 찾지 못했습니다. 고치지 않았습니다.'; end if;
  update public.app_settings set value = (doc || jsonb_build_object('2027|h1', rows))::text, updated_at = now() where key = 'fin_env_bulk';
end $$;

insert into public.schema_log(file) values ('20270101_1815_env_bulk_gwonsa_minus4.sql') on conflict (file) do update set applied_at = now();
commit;
