-- ============================================================
--  기부금 영수증 신청 — 귀속연도 · 나 / 가족 합산 (2026-12-24 담임목사 지시)
--
--  · 대시보드 「헌금」 칸의 신청(js/tax-request.js)과 내 정보의 연말정산 신청(js/admin.js)이 같은 tax_requests 에 쌓인다.
--  · fy = 귀속연도 · scope = self(나) | family(가족 합산, 배우자) · spouse_name = 합산할 배우자 이름.
--    옛 신청은 셋 다 비어 있다(목록에 '-' 로 보임).
--  · 한 사람이 같은 연도를 두 번 신청하지 못한다(두 번 누르기 방지). 바꾸려면 신청을 취소하고 다시 한다.
--  · 읽기 · 지우기 권한은 그대로다(본인 · 관리자만). 비파괴 · 여러 번 실행해도 된다.
--
--  되돌리기:
--    alter index public.tax_requests_user_fy rename to tax_requests_user_fy_archived;  (막기를 풀려면 색인은 사람이 지운다)
--    alter table public.tax_requests rename column fy to fy_archived;
--    alter table public.tax_requests rename column scope to scope_archived;
--    alter table public.tax_requests rename column spouse_name to spouse_name_archived;
-- ============================================================
alter table public.tax_requests add column if not exists fy int check (fy between 2000 and 2100);
alter table public.tax_requests add column if not exists scope text check (scope in ('self', 'family'));
alter table public.tax_requests add column if not exists spouse_name text check (length(spouse_name) <= 40);
create unique index if not exists tax_requests_user_fy on public.tax_requests (user_id, fy) where fy is not null;

insert into public.schema_log(file) values ('20261224_1300_tax_request_scope.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
