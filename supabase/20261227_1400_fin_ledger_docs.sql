-- ============================================================
--  운평장로교회 — 장부 원본 PDF 보관함 (2026-12-27 담임목사 지시)
--   "장부 관리에 장부 원본을 만들고 그곳에 PDF를 드래그 앤 드랍으로 올리면 주차 별로 관리 되고 열람 할 수 있도록"
--
--  파일은 파일 저장소(R2)의 지키는 폴더 financereceipt/ 에 들어간다. 공개 주소로 열리지 않고,
--  재정 권한자가 화면에서 누를 때마다 6시간짜리 서명 주소로만 열린다(20261125_0100_file_access 그대로 — 워커는 고치지 않는다).
--  이 표에는 「어느 주의 무슨 파일인가」만 적는다.
--
--  들어 있는 것 (모두 비파괴: CREATE TABLE · CREATE OR REPLACE FUNCTION/TRIGGER · CREATE POLICY 뿐, 두 번 실행해도 같다):
--   fin_ledger_docs   — 재정 권한자만 읽고 · 넣고 · 주 바꾸기 · 빼기. 지우는 권한은 아무에게도 없다(빼면 숨기기만 하고 되돌릴 수 있다)
--   fin_ledger_docs_stamp() → 트리거 fin_ledger_docs_stamp_trg : 누가 · 언제 올렸고 뺐는지는 DB 가 적는다
--   필요한 것: finance-membership.sql(can_access_finance) · 20261213_1530_fin_edit_log.sql(fin_actor_name)
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    alter table public.fin_ledger_docs rename to fin_ledger_docs_archived;   -- 화면은 「준비 중」으로 돌아간다. 올린 파일은 그대로 남는다
-- ============================================================
begin;

create table if not exists public.fin_ledger_docs (
  id            bigint generated always as identity primary key,
  week_sunday   date not null check (extract(dow from week_sunday) = 0),   -- 그 주의 주일
  file_name     text not null check (char_length(btrim(file_name)) between 1 and 200),
  file_key      text not null unique check (file_key ~ '^financereceipt/[0-9a-f-]{36}/[^/]+\.pdf$' and position('..' in file_key) = 0),
  file_size     bigint not null default 0 check (file_size >= 0),
  uploaded_by   uuid,
  uploaded_name text not null default '',
  uploaded_at   timestamptz not null default now(),
  hidden        boolean not null default false,
  updated_name  text,                                                      -- 마지막으로 주를 바꾸거나 뺀 · 되돌린 분
  updated_at    timestamptz
);
create index if not exists fin_ledger_docs_week_idx on public.fin_ledger_docs (week_sunday);

alter table public.fin_ledger_docs enable row level security;
revoke all on public.fin_ledger_docs from anon, authenticated;
grant select on public.fin_ledger_docs to authenticated;
grant insert (week_sunday, file_name, file_key, file_size) on public.fin_ledger_docs to authenticated;
grant update (week_sunday, hidden) on public.fin_ledger_docs to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'fin_ledger_docs' and policyname = 'fin_ledger_docs_read') then
    create policy fin_ledger_docs_read on public.fin_ledger_docs for select to authenticated using (public.can_access_finance());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'fin_ledger_docs' and policyname = 'fin_ledger_docs_add') then
    create policy fin_ledger_docs_add on public.fin_ledger_docs for insert to authenticated
      with check (public.can_access_finance() and split_part(file_key, '/', 2) = auth.uid()::text);   -- 본인이 방금 올린 파일만
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'fin_ledger_docs' and policyname = 'fin_ledger_docs_edit') then
    create policy fin_ledger_docs_edit on public.fin_ledger_docs for update to authenticated
      using (public.can_access_finance()) with check (public.can_access_finance());
  end if;
end $$;

create or replace function public.fin_ledger_docs_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.uploaded_by := auth.uid();
    new.uploaded_name := public.fin_actor_name(auth.uid());
    new.uploaded_at := now();
  else
    new.updated_name := public.fin_actor_name(auth.uid());
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke all on function public.fin_ledger_docs_stamp() from public, anon, authenticated;

create or replace trigger fin_ledger_docs_stamp_trg before insert or update on public.fin_ledger_docs
  for each row execute function public.fin_ledger_docs_stamp();

insert into public.schema_log(file) values ('20261227_1400_fin_ledger_docs.sql') on conflict (file) do update set applied_at = now();
commit;

notify pgrst, 'reload schema';

-- ── 실행 뒤 확인(이름 · 건수만) ──
select to_regclass('public.fin_ledger_docs') is not null as "표",
       (select count(*) from pg_policies where tablename = 'fin_ledger_docs') as "정책 3",
       has_table_privilege('anon', 'public.fin_ledger_docs', 'select') as "로그인 전 읽기 false",
       has_table_privilege('authenticated', 'public.fin_ledger_docs', 'delete') as "지우기 false";
