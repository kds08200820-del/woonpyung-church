-- ============================================================
--  운평장로교회 — 구제선교위원회 임원 자료방 (2026-11-29 담임목사 지시)
--  "회칙 아래에 임원 자료방을 만들어 주세요. 해당 회기의 임원은 자료실을 열람할 수 있습니다.
--   임원에게만 자료실이 보이고, 다른 회원은 보이지 않아야 합니다."
--
--  · 파일은 Supabase 비공개 버킷 'mission-officer-docs' 에 둔다. 경로 첫 칸이 회기 연도다: 2026/…, 2027/…
--  · 목록(mission_officer_docs 표)과 파일(storage.objects) 둘 다 같은 권한 함수로 막는다 → 주소를 알아도 권한이 없으면 못 받는다.
--  · 권한 mission_officer_doc_can(회기):
--      그 회기 구제선교위원회 임원(위원장 · 부위원장 · 서기 · 회계 — 임원 정하기에서 교적으로 연결된 분) 또는 관리자.
--      재정 담당 · 일반회원 · 정회원은 볼 수 없다.
--  · 올리기 · 열람: 그 회기 임원과 관리자. 지우기: 올린 사람 또는 관리자.
--  · 비파괴: 버킷 · 표 · 함수 · 정책을 새로 만들 뿐이다. 먼저 실행되어 있어야 하는 것: 20261113_1200 (mission_officers)
--
--  실행 뒤 확인(건수만):
--    select count(*) from storage.buckets where id = 'mission-officer-docs';   -- 1
--    select count(*) from public.mission_officer_docs;                        -- 0
--
--  되돌리기(사람이 직접, 자료가 있으면 먼저 내려받아 둘 것):
--    alter table public.mission_officer_docs rename to mission_officer_docs_archived;
--    drop policy mission_offdocs_obj_read / _insert / _delete on storage.objects;
--    drop function public.mission_officer_doc_can(int), public.mission_officer_doc_year(text);
--    버킷 'mission-officer-docs' 는 대시보드에서 비운 뒤 지운다.
-- ============================================================

begin;

-- 1) 비공개 버킷
insert into storage.buckets (id, name, public)
values ('mission-officer-docs', 'mission-officer-docs', false)
on conflict (id) do nothing;

-- 2) 권한 함수
create or replace function public.mission_officer_doc_can(p_year int)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and p_year is not null and (
    exists (select 1 from public.admins a where a.uid = auth.uid())
    or exists (
      select 1 from public.mission_officers o join public.member_links l on l.member_key = o.member_key
       where l.user_id = auth.uid() and coalesce(o.member_key, '') <> '' and o.active and o.fy_year = p_year
         and o.role in ('위원장', '부위원장', '서기', '회계')))
$$;
-- 파일 경로 첫 칸 → 회기 연도 (숫자 네 자리가 아니면 null → 권한 없음)
create or replace function public.mission_officer_doc_year(p_name text)
returns int language sql immutable as $$
  select case when split_part(coalesce(p_name, ''), '/', 1) ~ '^[0-9]{4}$' then split_part(p_name, '/', 1)::int end
$$;
revoke all on function public.mission_officer_doc_can(int) from public, anon;
grant execute on function public.mission_officer_doc_can(int) to authenticated;
grant execute on function public.mission_officer_doc_year(text) to authenticated;

-- 3) 목록 표
create table if not exists public.mission_officer_docs (
  id          bigint generated always as identity primary key,
  fy_year     int  not null check (fy_year between 2000 and 2100),
  title       text not null check (char_length(title) between 1 and 200),
  doc_date    date,                                  -- 자료 날짜(회의일 등, 비워도 됨)
  note        text not null default '',
  file_name   text not null,                         -- 원본 파일명(내려받을 때 이름)
  path        text not null,                         -- 버킷 안 경로: <회기>/<시각>_<무작위>.<확장자>
  size        bigint,
  uploaded_by uuid default auth.uid() references auth.users (id) on delete set null,
  author_name text not null default '',
  created_at  timestamptz not null default now(),
  constraint mission_officer_docs_path_year check (public.mission_officer_doc_year(path) = fy_year)
);
create index if not exists mission_officer_docs_year_idx on public.mission_officer_docs (fy_year, doc_date desc);
alter table public.mission_officer_docs enable row level security;
revoke all on public.mission_officer_docs from anon;
grant select, insert, delete on public.mission_officer_docs to authenticated;

drop policy if exists mission_offdocs_read on public.mission_officer_docs;
create policy mission_offdocs_read on public.mission_officer_docs for select to authenticated
  using (public.mission_officer_doc_can(fy_year));
drop policy if exists mission_offdocs_insert on public.mission_officer_docs;
create policy mission_offdocs_insert on public.mission_officer_docs for insert to authenticated
  with check (public.mission_officer_doc_can(fy_year) and uploaded_by = auth.uid());
drop policy if exists mission_offdocs_delete on public.mission_officer_docs;
create policy mission_offdocs_delete on public.mission_officer_docs for delete to authenticated
  using (public.mission_officer_doc_can(fy_year)
         and (uploaded_by = auth.uid() or exists (select 1 from public.admins a where a.uid = auth.uid())));

-- 4) 파일 권한(같은 함수, 경로 첫 칸 = 회기)
drop policy if exists mission_offdocs_obj_read on storage.objects;
create policy mission_offdocs_obj_read on storage.objects for select to authenticated
  using (bucket_id = 'mission-officer-docs' and public.mission_officer_doc_can(public.mission_officer_doc_year(name)));
drop policy if exists mission_offdocs_obj_insert on storage.objects;
create policy mission_offdocs_obj_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'mission-officer-docs' and public.mission_officer_doc_can(public.mission_officer_doc_year(name)));
drop policy if exists mission_offdocs_obj_delete on storage.objects;
create policy mission_offdocs_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'mission-officer-docs' and public.mission_officer_doc_can(public.mission_officer_doc_year(name)));

commit;
