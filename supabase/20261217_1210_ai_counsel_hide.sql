-- ============================================================
--  운평장로교회 — 말씀지기 지난 질문 지우기 (2026-12-17 담임목사 지시)
--   "AI 질문 시 과거 질문이 아카이브 되는데, 삭제할 수 있도록 해주세요."
--
--  홈 「운평 말씀지기」는 지난 질문 · 답(ai_jobs kind = counsel, 내 것만)을 다시 보여 준다.
--  이제 질문한 사람이 그 기록을 지울 수 있다 — 하나씩, 또는 모두.
--  · 지운 줄은 hidden_at 에 시각만 남기고 화면에서 뺀다(삭제 정책: 줄을 없애지 않는다).
--  · 아직 교회 PC 가 가져가지 않은(pending) 질문을 지우면 그 질문은 취소된다(status = error) —
--    워커가 답을 만들지 않는다. 이미 쓰는 중(processing)이면 그대로 끝나고, 화면에는 안 보인다.
--  · 내 말씀지기 질문만 지울 수 있다. 다른 사람 것 · 목회행정 AI 작업(기도문 · 설교 변환 등)은 건드리지 못한다.
--
--  들어 있는 것 (비파괴: ADD COLUMN(nullable) · CREATE OR REPLACE FUNCTION 뿐)
--   ai_jobs.hidden_at timestamptz            — 질문한 사람이 지운 시각(비어 있으면 보임)
--   ai_counsel_hide(p_id bigint) → json      — 내 질문 하나 지우기  { ok, n }
--   ai_counsel_hide_all() → json             — 내 질문 모두 지우기  { ok, n }
--   필요한 것: ai_jobs.sql
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    drop function if exists public.ai_counsel_hide(bigint);
--    drop function if exists public.ai_counsel_hide_all();
--    alter table public.ai_jobs rename column hidden_at to hidden_at_archived;   -- 삭제 정책: DROP 대신 RENAME
--   (화면 js/counsel.js 는 이 칸이 없으면 예전처럼 기록을 모두 보여 주고 「지우기」만 감춘다)
--   지운 기록을 다시 보이게:  update public.ai_jobs set hidden_at = null where id = <번호>;
--
--  ── 지운 줄을 정말 없애려면 (사람이 직접 · 4주 뒤 · 백업 확인 뒤) ──
--    delete from public.ai_jobs where hidden_at < now() - interval '28 days';
-- ============================================================

alter table public.ai_jobs add column if not exists hidden_at timestamptz;

comment on column public.ai_jobs.hidden_at is
  '질문한 사람이 말씀지기 기록에서 지운 시각 — 비어 있으면 화면에 보인다(줄은 없애지 않는다)';

-- ── 내 질문 하나 지우기 ─────────────────────────────────────
create or replace function public.ai_counsel_hide(p_id bigint)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_n   int;
begin
  if v_uid is null then
    return json_build_object('ok', false, 'code', 'login_required', 'error', '로그인이 필요합니다.');
  end if;
  if p_id is null then
    return json_build_object('ok', false, 'error', '지울 질문을 찾지 못했습니다.');
  end if;

  update public.ai_jobs
     set hidden_at = now(),
         error  = case when status = 'pending' then '질문한 분이 지워서 취소했습니다.' else error end,
         status = case when status = 'pending' then 'error' else status end
   where id = p_id
     and requested_by = v_uid
     and kind = 'counsel'
     and hidden_at is null;
  get diagnostics v_n = row_count;

  return json_build_object('ok', true, 'n', v_n);
end $$;

revoke all on function public.ai_counsel_hide(bigint) from public, anon;
grant execute on function public.ai_counsel_hide(bigint) to authenticated;

-- ── 내 질문 모두 지우기 ─────────────────────────────────────
create or replace function public.ai_counsel_hide_all()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_n   int;
begin
  if v_uid is null then
    return json_build_object('ok', false, 'code', 'login_required', 'error', '로그인이 필요합니다.');
  end if;

  update public.ai_jobs
     set hidden_at = now(),
         error  = case when status = 'pending' then '질문한 분이 지워서 취소했습니다.' else error end,
         status = case when status = 'pending' then 'error' else status end
   where requested_by = v_uid
     and kind = 'counsel'
     and hidden_at is null;
  get diagnostics v_n = row_count;

  return json_build_object('ok', true, 'n', v_n);
end $$;

revoke all on function public.ai_counsel_hide_all() from public, anon;
grant execute on function public.ai_counsel_hide_all() to authenticated;

-- 새 칸 · 새 함수를 REST API 가 바로 알아보게 한다.
notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20261217_1210_ai_counsel_hide.sql') on conflict (file) do update set applied_at = now();

-- ── 확인(메타데이터 · 건수만) ──
-- select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'ai_jobs' and column_name = 'hidden_at') as col,   -- 1
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('ai_counsel_hide', 'ai_counsel_hide_all')) as fns,       -- 2
--        (select count(*) from public.ai_jobs where hidden_at is not null) as hidden_rows;                                                                  -- 처음엔 0
