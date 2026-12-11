-- ============================================================
--  운평장로교회 — 교사자료실은 교사만 (2026-12-11 담임목사 지시)
--  Supabase → SQL Editor 에서 1회 실행 (여러 번 실행해도 안전)
--
--  교사 = 교적의 주일학교 직분이 교사 · 부장 · 서기인 분(계정이 교적에 연결된 정회원) + 관리자.
--         판정은 이미 있는 public.is_ss_teacher() 를 그대로 쓴다(주일학교 달란트 · 현황판과 같은 기준).
--         교적에 교사의 부서(주일학교 / 중고등부) 구분이 없어서 교사는 두 칸을 모두 본다.
--
--  들어 있는 것 (비파괴: ALTER POLICY 하나 + CREATE OR REPLACE FUNCTION 하나, 표 · 칼럼 변경 없음):
--   1) resources_tbl_read : 교사자료실 줄(category teacher-ss · teacher-youth)은 교사 · 관리자에게만 보인다.
--                           다른 자료실 줄은 예전처럼 로그인한 성도 누구나.
--   2) file_access        : 지키는 폴더 resources/ 의 파일은 "그 파일을 가리키는 자료실 줄이 내게 보일 때"만
--                           서명 주소를 준다(관리자 · 올린 사람 본인은 예전처럼). 교사자료실 파일은 교사만 연다.
--                           (resources/ 에 올리는 곳은 자료실 · 교사자료실 둘뿐이고 둘 다 올린 뒤 줄을 남긴다.)
--   필요한 것: resources.sql · sunday_school.sql(is_ss_teacher) · 20261125_0100_file_access.sql
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    alter policy "resources_tbl_read" on public.resources to authenticated using (true);
--    그리고 supabase/20261125_0100_file_access.sql 을 다시 실행(자료실 파일 = 로그인한 성도 누구나로 돌아간다)
-- ============================================================

-- 1) 목록: 교사자료실 줄은 교사 · 관리자만
alter policy "resources_tbl_read" on public.resources
  to authenticated
  using (category not in ('teacher-ss', 'teacher-youth') or (select public.is_ss_teacher()));

-- 2) 파일: 자료실 파일은 그 줄이 보이는 사람만
create or replace function public.file_access(p_keys text[])
returns text[] language plpgsql stable security invoker set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_out   text[] := '{}';
  v_fin   boolean;
  v_admin boolean;
  k       text;
  f       text;
begin
  if v_uid is null or p_keys is null then return v_out; end if;
  v_fin   := coalesce(public.is_finance(), false);
  v_admin := exists (select 1 from public.admins a where a.uid = v_uid);
  foreach k in array p_keys[1:300] loop
    continue when k is null or k = '' or char_length(k) > 300 or position('..' in k) > 0 or split_part(k, '/', 3) = '';   -- 폴더/올린 사람/파일 이름
    f := split_part(k, '/', 1);
    if split_part(k, '/', 2) = v_uid::text then
      v_out := v_out || k;
    elsif f in ('gyojeok', 'financereceipt', 'churchseal') then
      if v_fin then v_out := v_out || k; end if;
    elsif f = 'affairsdocuments' then
      if v_admin then v_out := v_out || k; end if;
    elsif f = 'archive' then
      if v_admin or exists (select 1 from public.member_files m
                             where m.file_key = k or position('/f/' || k in coalesce(m.file_url, '')) > 0) then
        v_out := v_out || k;
      end if;
    elsif f = 'resources' then
      -- 2026-12-11: 그 파일을 가리키는 자료실 줄이 내게 보일 때만(교사자료실 줄은 교사 · 관리자에게만 보인다 — 위 1)
      if v_admin or exists (select 1 from public.resources r
                             where right(r.path, char_length(k) + 3) = '/f/' || k) then
        v_out := v_out || k;
      end if;
    end if;
  end loop;
  return v_out;
end $$;

revoke all on function public.file_access(text[]) from public, anon;
grant execute on function public.file_access(text[]) to authenticated;

insert into public.schema_log(file) values ('20261211_1130_teacher_res_teachers_only.sql') on conflict (file) do update set applied_at = now();

-- ── 실행 뒤 확인(이름 · 건수만) ──────────────────────────────────
--   select policyname, qual from pg_policies where tablename = 'resources' and policyname = 'resources_tbl_read';
--     → qual 에 teacher-ss · is_ss_teacher 가 들어 있으면 됨
--   select position('2026-12-11' in prosrc) > 0 from pg_proc where proname = 'file_access';   -- true
--   교사로 보일 계정 수: select count(*) from public.member_links l join public.gyojeok g on g.member_key = l.member_key
--                         where g.ss_role in ('교사', '부장', '서기');
