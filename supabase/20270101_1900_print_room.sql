-- ============================================================
--  운평장로교회 — 자료실 > 인쇄실 (2027-01-01 담임목사 지시)
--   "자료실에 인쇄실을 만들어서 그곳에서 나만 들어가 인쇄를 진행 할 수 있도록 해야 합니다.
--    자료실 인쇄실에는 중고등부 교제, 기도문이 올라가 있어야 합니다. 그 외에 찬송, 기도는 txt로 주세요. 복사 할 수 있도록."
--
--  · 들어가는 사람: print_room_owners 에 적힌 계정만(담임목사 한 분). 다른 관리자(admins)도 못 본다.
--    이 표는 화면 · API 로 읽거나 고칠 수 없다(정책 없음 + 권한 회수). 바꾸려면 SQL 로만.
--    처음 지명: 계정 이름이 김동석이고 관리자 · 당회원인 계정이 꼭 하나일 때만 적는다. 아니면 오류로 모두 취소한다.
--  · print_docs  : 날짜별 목록. 파일(path) 이거나 글(body, txt) — 글은 화면에서 바로 복사 · 인쇄한다.
--  · 버킷 print-room : 비공개. 파일도 같은 함수로 막는다 → 주소를 알아도 못 받는다.
--  비파괴: 표 2개 · 함수 1개 · 버킷 1개 · 정책 추가만. 다시 실행해도 안전.
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    alter table public.print_docs rename to print_docs_archived;
--    alter table public.print_room_owners rename to print_room_owners_archived;
--    (함수가 그 표를 찾지 못해 아무도 파일을 열 수 없게 된다. 화면에서는 인쇄실이 조용히 숨는다)
-- ============================================================
begin;

-- 1) 들어갈 수 있는 사람
create table if not exists public.print_room_owners (
  uid        uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.print_room_owners enable row level security;
revoke all on public.print_room_owners from public, anon, authenticated;

do $$
declare n int;
begin
  if not exists (select 1 from public.print_room_owners) then
    insert into public.print_room_owners(uid)
      select l.user_id from public.member_links l join public.admins a on a.uid = l.user_id
       where btrim(l.member_name) = '김동석' and l.can_session;
    get diagnostics n = row_count;
    if n <> 1 then raise exception '인쇄실 주인을 한 분으로 정하지 못했습니다(%명)', n; end if;
  end if;
end $$;

create or replace function public.print_room_is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
     and exists (select 1 from public.print_room_owners o where o.uid = auth.uid())
$$;
revoke all on function public.print_room_is_owner() from public, anon;
grant execute on function public.print_room_is_owner() to authenticated;

-- 2) 목록
create table if not exists public.print_docs (
  id           bigint generated always as identity primary key,
  service_date date not null,                    -- 쓰는 날(주일)
  section      text not null check (section in ('youth', 'prayer', 'hymn', 'etc')),   -- 중고등부 교재 · 기도문 · 찬송 · 기타
  file_name    text not null check (btrim(file_name) <> ''),   -- 보이는 이름 = 내려받을 이름(확장자까지)
  path         text,                             -- 버킷 print-room 안의 경로(파일일 때)
  body         text,                             -- 글(txt)일 때
  size         bigint,
  created_at   timestamptz not null default now(),
  constraint print_docs_one check ((path is null) <> (body is null)),
  constraint print_docs_uniq unique (service_date, section, file_name)   -- 같은 이름을 다시 올리면 새 것으로 바뀐다
);
alter table public.print_docs enable row level security;
revoke all on public.print_docs from public, anon;
grant select, insert, update, delete on public.print_docs to authenticated;

-- 3) 비공개 버킷
insert into storage.buckets (id, name, public)
values ('print-room', 'print-room', false)
on conflict (id) do nothing;

-- 4) 권한: 목록도 파일도 주인만
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'print_docs' and policyname = 'print_docs_owner') then
    create policy print_docs_owner on public.print_docs for all to authenticated
      using ((select public.print_room_is_owner())) with check ((select public.print_room_is_owner()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'print_room_obj_owner') then
    create policy print_room_obj_owner on storage.objects for all to authenticated
      using (bucket_id = 'print-room' and (select public.print_room_is_owner()))
      with check (bucket_id = 'print-room' and (select public.print_room_is_owner()));
  end if;
end $$;

insert into public.schema_log(file) values ('20270101_1900_print_room.sql') on conflict (file) do update set applied_at = now();

commit;

notify pgrst, 'reload schema';

-- ── 실행 뒤 확인(이름 · 건수만) ──────────────────────────────────
--   select count(*) from public.print_room_owners;                      -- 1
--   select public from storage.buckets where id = 'print-room';         -- false
--   select policyname from pg_policies where policyname in ('print_docs_owner', 'print_room_obj_owner');   -- 2줄
