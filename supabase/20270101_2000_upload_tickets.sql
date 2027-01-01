-- ============================================================
--  운평장로교회 — 예배 자료 파일 올리기 표 (2027-01-01 담임목사 지시: PPT · 교재 · 기도문을 홈페이지에 올려 달라)
--
--  설교 뒤에 만든 Word · PDF · PPT 를 작업 도우미가 홈페이지 저장소에 직접 올리게 한다. 비밀 열쇠는 어디에도 두지 않는다.
--   1) upload_ticket(버킷, 폴더, 확장자) : 파일 하나의 자리(추측할 수 없는 이름)를 30분 동안만 연다.
--      SQL 편집기(postgres)에서만 부를 수 있고, 화면 · API 로는 아무도(관리자도) 못 부른다.
--   2) 그 이름 그대로 한 번만 올릴 수 있다. 읽기 · 바꾸기 · 지우기는 열리지 않는다. 버킷은 print-room · resources 둘뿐.
--   3) 올린 뒤 목록 줄(print_docs · resources)을 SQL 로 넣어야 화면에 보인다. 쓰는 법: docs/예배자료-올리기.md
--  또: resources 버킷의 teacher-… 폴더(교사용 교재)는 교사 · 관리자만 읽게 좁힌다.
--      (지금까지 이 버킷의 교사자료실 파일은 0개 — 교사자료는 파일 워커에 있었다)
--  비파괴: 표 1개 · 함수 2개 · 정책 1개 추가, 정책 1개 좁힘(ALTER POLICY). 다시 실행해도 안전.
--  필요한 것: resources.sql · sunday_school.sql(is_ss_teacher) · 20270101_1900_print_room.sql
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    alter table public.upload_tickets rename to upload_tickets_archived;   (표가 없으면 아무 표도 통하지 않는다)
--    alter policy "resources_read_authenticated" on storage.objects to authenticated using (bucket_id = 'resources');
-- ============================================================
begin;

create table if not exists public.upload_tickets (
  bucket     text not null check (bucket in ('print-room', 'resources')),
  name       text not null,
  expires_at timestamptz not null default now() + interval '30 minutes',
  primary key (bucket, name)
);
alter table public.upload_tickets enable row level security;
revoke all on public.upload_tickets from public, anon, authenticated;

create or replace function public.upload_ticket(p_bucket text, p_folder text, p_ext text)
returns text language plpgsql set search_path = public as $$
declare v text;
begin
  if p_folder !~ '^[a-z0-9-]{1,40}$' then raise exception '폴더 이름은 영문 소문자 · 숫자 · - 만'; end if;
  if p_ext not in ('docx', 'pdf', 'pptx', 'txt') then raise exception '올릴 수 없는 형식: %', p_ext; end if;
  v := p_folder || '/' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') || '.' || p_ext;
  insert into public.upload_tickets(bucket, name) values (p_bucket, v);
  return v;
end $$;
revoke all on function public.upload_ticket(text, text, text) from public, anon, authenticated;

create or replace function public.upload_ticket_ok(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.upload_tickets t where t.bucket = p_bucket and t.name = p_name and t.expires_at > now())
$$;
revoke all on function public.upload_ticket_ok(text, text) from public, authenticated;
grant execute on function public.upload_ticket_ok(text, text) to anon;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'upload_ticket_insert') then
    create policy upload_ticket_insert on storage.objects for insert to anon
      with check (bucket_id in ('print-room', 'resources') and public.upload_ticket_ok(bucket_id, name));
  end if;
end $$;

alter policy "resources_read_authenticated" on storage.objects to authenticated
  using (bucket_id = 'resources' and (name not like 'teacher-%' or (select public.is_ss_teacher())));

insert into public.schema_log(file) values ('20270101_2000_upload_tickets.sql') on conflict (file) do update set applied_at = now();

commit;
