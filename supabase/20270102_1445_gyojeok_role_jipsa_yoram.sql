-- ============================================================
--  교적의 직분을 '집사'로 — 2027년 요람의 서리집사 명단대로 (2027-01-02 담임목사 지시)
--
--  [무엇] 요람의 서리집사 21명 중 교적 직분이 아직 집사가 아닌 16명의 gyojeok.role 을 '집사'로 바꾸고,
--         교적에 이어진 계정의 profiles.role 도 같게 맞춘다. (4명은 이미 집사, 1명은 같은 이름이 둘이라 여쭌 뒤 따로)
--         구역장 편성은 church_settings 'districts' 에 따로 있어 그대로 남는다.
--         저장소가 공개라 이름은 적지 않고 교적 번호만 적는다.
--  [안전] 지금 직분이 확인해 둔 값과 다르면 아무것도 고치지 않는다.
--
--  [되돌리는 방법]
--    update public.gyojeok set role = null     where id in (49,70,56,33,36,57,11,62,31,7,6,27,78);   -- 7 · 78 은 빈 글자였다
--    update public.gyojeok set role = '구역장' where id in (75,35);
--    update public.gyojeok set role = '성도'   where id = 93;
--    update public.profiles p set role = '성도' from public.member_links l join public.gyojeok g on g.member_key = l.member_key
--      where g.id = 93 and p.id = l.user_id;   -- 나머지 이어진 계정은 전부터 집사였다
-- ============================================================
begin;

do $$
declare n int;
begin
  update public.gyojeok set role = '집사', updated_at = now()
   where (id in (49,70,56,33,36,57,11,62,31,7,6,27,78) and coalesce(role, '') = '')
      or (id in (75,35) and role = '구역장')
      or (id = 93 and role = '성도');
  get diagnostics n = row_count;
  if n <> 16 then raise exception '바꿀 교적이 예상과 다릅니다(%줄). 고치지 않았습니다.', n; end if;

  update public.profiles p set role = '집사'
    from public.member_links l join public.gyojeok g on g.member_key = l.member_key
   where g.id in (49,70,56,33,36,57,11,62,31,7,6,27,78,75,35,93) and p.id = l.user_id and p.role is distinct from '집사';
  get diagnostics n = row_count;
  if n > 1 then raise exception '바꿀 계정이 예상보다 많습니다(%줄). 고치지 않았습니다.', n; end if;
end $$;

insert into public.schema_log(file) values ('20270102_1445_gyojeok_role_jipsa_yoram.sql') on conflict (file) do update set applied_at = now();
commit;
