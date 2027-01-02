-- ============================================================
--  교적의 직분을 '집사'로 (2027-01-02 담임목사 지시)
--
--  [무엇] 교적 번호 8 · 20 두 분의 gyojeok.role 을 '집사'로 바꾸고, 교적에 이어진 계정의 profiles.role 도 같게 맞춘다.
--         저장소가 공개라 이름은 적지 않고 교적 번호만 적는다.
--  [안전] 두 줄의 지금 직분이 확인해 둔 값과 다르면 아무것도 고치지 않는다.
--
--  [되돌리는 방법]
--    update public.gyojeok set role = '성도', updated_at = now() where id = 8;
--    update public.gyojeok set role = null,   updated_at = now() where id = 20;
--    update public.profiles p set role = '성도' from public.member_links l join public.gyojeok g on g.member_key = l.member_key
--      where g.id = 8 and p.id = l.user_id;      -- 20번의 계정은 전부터 집사였다
-- ============================================================
begin;

do $$
declare n int;
begin
  update public.gyojeok set role = '집사', updated_at = now()
   where (id = 8 and role = '성도') or (id = 20 and coalesce(role, '') = '');
  get diagnostics n = row_count;
  if n <> 2 then raise exception '바꿀 교적이 예상과 다릅니다(%줄). 고치지 않았습니다.', n; end if;

  update public.profiles p set role = '집사'
    from public.member_links l join public.gyojeok g on g.member_key = l.member_key
   where g.id in (8, 20) and p.id = l.user_id and p.role is distinct from '집사';
  get diagnostics n = row_count;
  if n > 1 then raise exception '바꿀 계정이 예상보다 많습니다(%줄). 고치지 않았습니다.', n; end if;
end $$;

insert into public.schema_log(file) values ('20270102_1430_gyojeok_role_jipsa.sql') on conflict (file) do update set applied_at = now();
commit;
