-- ============================================================
--  운평장로교회 — 구제선교위원회 임원회 회의록 (2026-11-29 담임목사 지시)
--  "임원자료방에 임원 회의록 작성란을 만들어 주세요. 자동으로 회차를 카운팅해 주세요."
--
--  목사님(같은 날): "임원자료방은 2026년 등의 연도에 구애받지 않아야 합니다. 별도로 운영되고 어느 임원이든
--                   지난 회기의 자료를 열람할 수 있어야 합니다."
--
--  · 임원 자료방 권한을 회기와 떼어 낸다: mission_officer_doc_can(아무 회기) = 지금 회기나 다음(준비) 회기의 임원
--    (위원장 · 부위원장 · 서기 · 회계) 또는 관리자 → 그런 임원은 지난 모든 회기의 자료와 회의록을 본다.
--    임원에서 내려온 분(지난 회기에만 임원이었던 분)은 보지 못한다. (20261129_0930 의 함수를 다시 정의 — 비파괴)
--  · 회의록 회차는 회기와 상관없이 처음부터 이어서 센다: 제1차, 제2차 … (가장 큰 회차 + 1). 화면에서 정하지 않는다.
--    지운 회의록이 있어도 회차를 다시 쓰지 않는다(지우지 않고 hidden 으로만 내린다). fy_year 는 '어느 회기의 회의였나' 기록용.
--  · 고치기: 쓴 사람 또는 관리자. 숨기기(내리기)도 같다. 내린 회의록은 쓴 사람과 관리자에게만 남는다(화면은 감춘다).
--  · 비파괴: 표 · 함수 · 정책만 새로 만들고 권한 함수 하나를 다시 정의한다. 먼저 실행되어 있어야 하는 것: 20261129_0930
--  · 되돌리기(권한): 20261129_0930 의 mission_officer_doc_can 부분을 다시 실행하면 '그 회기 임원만'으로 돌아간다.
--
--  실행 뒤 확인(건수만):  select count(*) from public.mission_officer_minutes;   -- 0
--  되돌리기(사람이 직접): alter table public.mission_officer_minutes rename to mission_officer_minutes_archived;
--                         drop function public.mission_minutes_add(int, date, text, text, text, text, text, text, text);
-- ============================================================

begin;

-- 0) 자료방 권한을 회기와 떼어 낸다 — 지금 · 다음 회기 임원 또는 관리자면 어느 회기 자료든
--    (p_year 는 '회기 연도로 된 경로인가'만 본다 — 파일 경로 첫 칸이 연도가 아니면 막는다)
create or replace function public.mission_officer_doc_can(p_year int)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and p_year is not null and (
    exists (select 1 from public.admins a where a.uid = auth.uid())
    or exists (
      select 1 from public.mission_officers o join public.member_links l on l.member_key = o.member_key
       where l.user_id = auth.uid() and coalesce(o.member_key, '') <> '' and o.active
         and o.fy_year >= (select f.fy from public.mission_fy(null) f)
         and o.role in ('위원장', '부위원장', '서기', '회계')))
$$;
revoke all on function public.mission_officer_doc_can(int) from public, anon;
grant execute on function public.mission_officer_doc_can(int) to authenticated;

create table if not exists public.mission_officer_minutes (
  id          bigint generated always as identity primary key,
  fy_year     int  not null check (fy_year between 2000 and 2100),
  seq         int  not null check (seq >= 1),                  -- 회차(회기와 상관없이 1, 2, 3 …)
  meet_date   date not null,
  place       text not null default '',
  attendees   text not null default '',                       -- 참석자
  presider    text not null default '',                       -- 사회(의장)
  agenda      text not null default '',                       -- 안건과 토의
  decisions   text not null default '',                       -- 결의 사항
  recorder    text not null default '',                       -- 기록(서기)
  hidden      boolean not null default false,
  written_by  uuid default auth.uid() references auth.users (id) on delete set null,
  author_name text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (seq)
);
create index if not exists mission_officer_minutes_year_idx on public.mission_officer_minutes (fy_year, seq desc);
alter table public.mission_officer_minutes enable row level security;
revoke all on public.mission_officer_minutes from anon;
grant select, update on public.mission_officer_minutes to authenticated;   -- 새 회의록은 아래 함수로만(회차를 서버가 매긴다)

drop policy if exists mission_minutes_read on public.mission_officer_minutes;
create policy mission_minutes_read on public.mission_officer_minutes for select to authenticated
  using (public.mission_officer_doc_can(fy_year)
         and (hidden = false or written_by = auth.uid() or exists (select 1 from public.admins a where a.uid = auth.uid())));
drop policy if exists mission_minutes_update on public.mission_officer_minutes;
create policy mission_minutes_update on public.mission_officer_minutes for update to authenticated
  using (public.mission_officer_doc_can(fy_year)
         and (written_by = auth.uid() or exists (select 1 from public.admins a where a.uid = auth.uid())))
  with check (public.mission_officer_doc_can(fy_year));

-- 새 회의록 — 회차는 지금까지 가장 큰 회차 + 1 (동시에 두 사람이 써도 겹치지 않게 잠근다)
create or replace function public.mission_minutes_add(p_year int, p_date date, p_place text, p_attendees text,
                                                      p_presider text, p_agenda text, p_decisions text,
                                                      p_recorder text default '', p_author text default '')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_seq int;  v_id bigint;
begin
  if not public.mission_officer_doc_can(p_year) then raise exception '그 회기 임원만 회의록을 쓸 수 있습니다'; end if;
  if p_date is null then raise exception '회의 날짜를 적어 주세요'; end if;
  perform pg_advisory_xact_lock(hashtext('mission_minutes'));
  select coalesce(max(seq), 0) + 1 into v_seq from public.mission_officer_minutes;
  insert into public.mission_officer_minutes (fy_year, seq, meet_date, place, attendees, presider, agenda, decisions, recorder, written_by, author_name)
  values (p_year, v_seq, p_date, left(coalesce(p_place, ''), 200), left(coalesce(p_attendees, ''), 2000), left(coalesce(p_presider, ''), 100),
          left(coalesce(p_agenda, ''), 20000), left(coalesce(p_decisions, ''), 20000), left(coalesce(p_recorder, ''), 100), auth.uid(), left(coalesce(p_author, ''), 100))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'seq', v_seq);
end $$;
revoke all on function public.mission_minutes_add(int, date, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.mission_minutes_add(int, date, text, text, text, text, text, text, text) to authenticated;

commit;
