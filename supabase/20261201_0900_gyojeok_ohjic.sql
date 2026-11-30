-- 교적관리를 오직 교적처럼 (2026-12-01, 담임목사 지시)
--  · 교적카드 칸 추가: 이메일·영문이름·결혼·환영일·인도자·임직/집례교회·이전교회·직장·학교·차량·특이사항·교인구분
--  · 기도/특이사항 표 gyojeok_notes (주간 기도목록 · 중요/긴급 · 특이사항 · 연간메모)
--  · 칸·표를 더하기만 한다. 지우거나 바꾸는 것은 없다.
--  · 권한: gyojeok 과 같다(is_finance() = 관리자 또는 재정권한자).
-- 되돌리기(DROP 대신 RENAME):
--   alter table public.gyojeok_notes rename to gyojeok_notes_archived;
--   (새 칸은 남겨 두어도 화면·기존 기능에 영향이 없다)

alter table public.gyojeok add column if not exists member_type    text not null default '교인';  -- 교인 · 미분류 · 비교인 · 소천
alter table public.gyojeok add column if not exists email          text;
alter table public.gyojeok add column if not exists eng_name       text;
alter table public.gyojeok add column if not exists blood          text;
alter table public.gyojeok add column if not exists tel            text;                           -- 집 전화
alter table public.gyojeok add column if not exists marriage       text;                           -- 기혼 · 미혼 · 사별 …
alter table public.gyojeok add column if not exists wedding_date   date;
alter table public.gyojeok add column if not exists welcome_date   date;                           -- 교회 환영일(처음 온 날)
alter table public.gyojeok add column if not exists inducer        text;                           -- 인도자
alter table public.gyojeok add column if not exists ordain_church  text;                           -- 임직교회
alter table public.gyojeok add column if not exists baptism_church text;                           -- 집례교회
alter table public.gyojeok add column if not exists baptism_by     text;                           -- 집례자
alter table public.gyojeok add column if not exists prev_church    text;                           -- 이전교회(교회·직분·봉사)
alter table public.gyojeok add column if not exists job            text;                           -- 직장(업종·직장명·직위)
alter table public.gyojeok add column if not exists school         text;                           -- 학교(학교명·학년·반)
alter table public.gyojeok add column if not exists car            text;                           -- 차종·차량번호
alter table public.gyojeok add column if not exists memo           text;                           -- 개인 특이사항
alter table public.gyojeok add column if not exists memo_secure    text;                           -- 보안 특이사항
alter table public.gyojeok add column if not exists updated_at     timestamptz;

-- 주의: delete_gyojeok/restore_gyojeok 은 옛 칸만 옮긴다. 보관함에서 되살리면 새 칸 값은 비어 돌아온다(후속 과제).

create table if not exists public.gyojeok_notes (
  id          bigserial primary key,
  gyojeok_ref bigint      not null,                 -- gyojeok.id
  member_key  text        not null default '',
  member_name text        not null default '',
  kind        text        not null default 'prayer' check (kind in ('prayer', 'note', 'yearly')),
  level       text        not null default '일반'   check (level in ('일반', '중요', '긴급')),
  note_date   date        not null default current_date,
  body        text        not null default '',
  created_by  uuid        default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists idx_gyojeok_notes_ref  on public.gyojeok_notes (gyojeok_ref, note_date desc);
create index if not exists idx_gyojeok_notes_kind on public.gyojeok_notes (kind, level, note_date desc);

alter table public.gyojeok_notes enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'gyojeok_notes' and policyname = 'gyojeok_notes_all') then
    create policy gyojeok_notes_all on public.gyojeok_notes for all to authenticated
      using ( public.is_finance() ) with check ( public.is_finance() );
  end if;
end $$;
grant select, insert, update, delete on public.gyojeok_notes to authenticated;
grant usage, select on sequence public.gyojeok_notes_id_seq to authenticated;
