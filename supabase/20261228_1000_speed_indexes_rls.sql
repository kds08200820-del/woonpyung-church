-- ============================================================
--  홈페이지 여는 속도: 설교 색인 두 개 · 권한 검사를 줄마다가 아니라 한 번만 (2026-12-28 담임목사 "0.2초 안에")
--
--  [무엇]
--    · sermons 에 날짜 색인과 (예배, 날짜) 색인을 둔다 — 오늘의 말씀 · 이번 달 설교를 표 전체를 훑지 않고 찾는다
--    · 읽기 권한 규칙(RLS)에서 is_ss_teacher() · is_finance() · auth.uid() 를 (select …) 로 감싼다.
--      누가 무엇을 볼 수 있는지는 그대로다. 줄마다 다시 묻던 것을 물음 하나에 한 번만 묻는다(예: 인증 기록 800줄에 0.3초).
--    · analyze: 통계를 새로 잡는다(자료는 바꾸지 않는다)
--  [안전] 자료 · 칸 · 표를 바꾸지 않는다. 두 번 실행해도 같다.
--
--  [되돌리는 방법]
--    alter policy ss_submissions_select on public.ss_submissions using (public.is_ss_teacher() or member_key in (select public.my_member_keys()) or member_key in (select c.member_key from public.ss_my_children() c));
--    alter policy ss_talents_select on public.ss_talents using (public.is_ss_teacher() or member_key in (select public.my_member_keys()) or member_key in (select c.member_key from public.ss_my_children() c));
--    alter policy ss_talents_write on public.ss_talents using (public.is_ss_teacher()) with check (public.is_ss_teacher());
--    alter policy offerings_select on public.offerings using (public.is_finance() or member_key in (select public.my_member_keys()));
--    alter policy offerings_write on public.offerings using (public.is_finance()) with check (public.is_finance());
--    alter policy qt_checks_own on public.qt_checks using (auth.uid() = user_id) with check (auth.uid() = user_id);
--    색인은 두어도 해가 없다(없애려면 사람이 직접).
-- ============================================================
begin;

create index if not exists sermons_date_idx on public.sermons (sermon_date desc, created_at desc);
create index if not exists sermons_service_date_idx on public.sermons (service, sermon_date desc);

alter policy ss_submissions_select on public.ss_submissions
  using ((select public.is_ss_teacher()) or member_key in (select public.my_member_keys()) or member_key in (select c.member_key from public.ss_my_children() c));
alter policy ss_talents_select on public.ss_talents
  using ((select public.is_ss_teacher()) or member_key in (select public.my_member_keys()) or member_key in (select c.member_key from public.ss_my_children() c));
alter policy ss_talents_write on public.ss_talents
  using ((select public.is_ss_teacher())) with check ((select public.is_ss_teacher()));
alter policy offerings_select on public.offerings
  using ((select public.is_finance()) or member_key in (select public.my_member_keys()));
alter policy offerings_write on public.offerings
  using ((select public.is_finance())) with check ((select public.is_finance()));
alter policy qt_checks_own on public.qt_checks
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

insert into public.schema_log(file) values ('20261228_1000_speed_indexes_rls.sql') on conflict (file) do update set applied_at = now();

commit;

analyze public.sermons;
analyze public.ss_submissions;
analyze public.ss_talents;
analyze public.garden_ledger;
