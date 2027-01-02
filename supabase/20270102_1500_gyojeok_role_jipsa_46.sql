-- ============================================================
--  교적의 직분을 '집사'로 — 요람 서리집사 명단의 남은 한 명 (2027-01-02 담임목사가 두 동명이인 중 골라 줌)
--
--  [무엇] 교적 번호 46 의 gyojeok.role 을 '집사'로 바꾼다. 이어진 계정은 없다. 이름은 적지 않는다(공개 저장소).
--  [안전] 직분이 비어 있지 않으면 아무것도 고치지 않는다.
--  [되돌리는 방법] update public.gyojeok set role = null, updated_at = now() where id = 46;
-- ============================================================
begin;

do $$
declare n int;
begin
  update public.gyojeok set role = '집사', updated_at = now() where id = 46 and coalesce(role, '') = '';
  get diagnostics n = row_count;
  if n <> 1 then raise exception '바꿀 교적이 예상과 다릅니다(%줄). 고치지 않았습니다.', n; end if;
end $$;

insert into public.schema_log(file) values ('20270102_1500_gyojeok_role_jipsa_46.sql') on conflict (file) do update set applied_at = now();
commit;
