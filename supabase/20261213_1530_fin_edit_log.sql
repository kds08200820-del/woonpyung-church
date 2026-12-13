-- ============================================================
--  운평장로교회 — 재정 수정 기록 (2026-12-13 담임목사 지시)
--   "재정 입력 시 수정을 하면 수정 한 로그 기록이 옆에 남아야 합니다. 누가 언제 수정 했는지.
--    그렇지 않으면 아무나 재정부원이 재정을 수정 합니다."
--
--  1) 헌금 전표(offerings) · 지출 전표(expenses)를 넣고 · 고치고 · 지울 때마다 DB 가 스스로
--     fin_edit_log 에 남긴다(누가 · 언제 · 무엇을 무엇에서 무엇으로). 화면을 거치지 않고 고쳐도 남는다.
--     기록 표는 재정 권한자가 읽기만 한다 — 아무도 고치거나 지울 수 없다(쓰는 것은 아래 트리거뿐).
--  2) 고친 전표에는 마지막으로 고친 분 이름 · 시각을 붙인다(updated_by · updated_at, 화면이 보내도 DB 가 덮어씀).
--  3) 지출결의서(app_settings 의 'petition_<주일>')는 이미 저장할 때마다 예전 값을 app_settings_history 에 남긴다
--     (20261125_1100). 화면을 거치지 않고 바로 고쳐도 남도록 트리거를 더하고,
--     결의서 화면이 「누가 언제 어느 줄을 어떻게 고쳤는지」를 보여 줄 수 있게 이력 읽기 함수를 둔다.
--
--  들어 있는 것 (모두 비파괴: ADD COLUMN(null 가능) · CREATE TABLE · CREATE OR REPLACE FUNCTION/TRIGGER 뿐):
--   expenses.updated_by · expenses.updated_at · offerings.updated_by · offerings.updated_at (없으면 더함)
--   fin_edit_log(id, at, actor, actor_name, tbl, row_id, day, action, changes)   — 재정 권한자만 읽음
--   fin_actor_name(uid) · fin_voucher_fields(tbl) · fin_voucher_diff(tbl, old, new)
--   fin_voucher_stamp() · fin_voucher_log()  → 트리거 fin_edit_stamp_trg · fin_edit_log_trg (offerings · expenses)
--   app_settings_hist_guard() → 트리거 app_settings_hist_trg (petition_ 키만)
--   fin_setting_history(key, limit)   — 결의서 저장 이력(누가 · 언제 · 그때 값)
--   필요한 것: offerings.sql · finance_migration.sql · 20261125_1100_fin_save_guard.sql · can_access_finance()
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    · 기록을 멈추려면: drop trigger if exists fin_edit_log_trg on public.offerings;  drop trigger if exists fin_edit_log_trg on public.expenses;
--                       drop trigger if exists fin_edit_stamp_trg on public.offerings;  drop trigger if exists fin_edit_stamp_trg on public.expenses;
--                       drop trigger if exists app_settings_hist_trg on public.app_settings;
--    · 화면은 fin_edit_log · fin_setting_history 가 없으면 기록 칸만 비운 채 예전처럼 동작한다.
--    · 표 · 칸: 지우지 말고 이름만 바꾼다 — alter table public.fin_edit_log rename to fin_edit_log_archived;
--      (expenses.updated_by · updated_at 은 남겨 두어도 해가 없다)
-- ============================================================

-- ── 1) 고친 분 · 시각 칸 ───────────────────────────────────────
alter table public.expenses  add column if not exists updated_by text;
alter table public.expenses  add column if not exists updated_at timestamptz;
alter table public.offerings add column if not exists updated_by text;
alter table public.offerings add column if not exists updated_at timestamptz;

-- ── 2) 기록 표 ────────────────────────────────────────────────
create table if not exists public.fin_edit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid,                          -- 고친 분 계정(SQL 편집기에서 고치면 비어 있음)
  actor_name text not null default '',      -- 그때의 이름(교적 연결 이름 → 프로필 이름)
  tbl        text not null check (tbl in ('offerings', 'expenses')),
  row_id     bigint not null,               -- 전표 번호(헌금 O · 지출 E 뒤의 숫자)
  day        date,                          -- 전표 날짜(고친 뒤 날짜 · 지운 것은 지우기 전 날짜)
  action     text not null check (action in ('insert', 'update', 'delete')),
  changes    jsonb                          -- update: {"칸": [예전, 새것]} · delete: 지우기 전 내용 · insert: 없음
);
create index if not exists fin_edit_log_row_idx on public.fin_edit_log (tbl, row_id, at desc);
create index if not exists fin_edit_log_day_idx on public.fin_edit_log (tbl, day, at desc);
alter table public.fin_edit_log enable row level security;
revoke all on public.fin_edit_log from anon, authenticated;
grant select on public.fin_edit_log to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'fin_edit_log' and policyname = 'fin_edit_log_read') then
    create policy fin_edit_log_read on public.fin_edit_log for select using (public.can_access_finance());
  end if;
end $$;

-- ── 3) 이름 · 비교 도우미 ──────────────────────────────────────
create or replace function public.fin_actor_name(p_uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select nullif(btrim(l.member_name), '') from public.member_links l where l.user_id = p_uid limit 1),
    (select nullif(btrim(p.name), '') from public.profiles p where p.id = p_uid limit 1),
    case when p_uid is null then '관리 작업(SQL)' else '이름 없는 계정' end)
$$;
revoke all on function public.fin_actor_name(uuid) from public, anon, authenticated;

-- 기록할 칸(연결 표시 category 같은 프로그램용 칸은 뺀다 — 지출 자동 입력이 바꾸는 것)
create or replace function public.fin_voucher_fields(p_tbl text)
returns text[] language sql immutable as $$
  select case when p_tbl = 'offerings'
    then array['offer_date', 'category', 'service', 'giver', 'member_key', 'amount', 'method', 'memo']
    else array['exp_date', 'account', 'payee', 'amount', 'method', 'memo'] end
$$;

create or replace function public.fin_voucher_diff(p_tbl text, o jsonb, n jsonb)
returns jsonb language plpgsql immutable as $$
declare f text; d jsonb := '{}'::jsonb;
begin
  foreach f in array public.fin_voucher_fields(p_tbl) loop
    if (o -> f) is distinct from (n -> f) then
      d := d || jsonb_build_object(f, jsonb_build_array(o -> f, n -> f));
    end if;
  end loop;
  return d;
end $$;

-- ── 4) 고친 분 · 시각 붙이기 (화면이 보낸 값은 쓰지 않는다) ─────────
create or replace function public.fin_voucher_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.updated_by := null; new.updated_at := null;
  elsif public.fin_voucher_diff(tg_table_name, to_jsonb(old), to_jsonb(new)) <> '{}'::jsonb then
    new.updated_by := public.fin_actor_name(auth.uid());
    new.updated_at := now();
  else
    new.updated_by := old.updated_by; new.updated_at := old.updated_at;
  end if;
  return new;
end $$;
revoke all on function public.fin_voucher_stamp() from public, anon, authenticated;

-- ── 5) 기록 남기기 ─────────────────────────────────────────────
create or replace function public.fin_voucher_log()
returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; d jsonb; dcol text; f text; snap jsonb := '{}'::jsonb;
begin
  dcol := case when tg_table_name = 'offerings' then 'offer_date' else 'exp_date' end;
  if tg_op = 'INSERT' then
    n := to_jsonb(new);
    insert into public.fin_edit_log (actor, actor_name, tbl, row_id, day, action)
      values (auth.uid(), public.fin_actor_name(auth.uid()), tg_table_name, (n ->> 'id')::bigint, (n ->> dcol)::date, 'insert');
  elsif tg_op = 'UPDATE' then
    o := to_jsonb(old); n := to_jsonb(new);
    d := public.fin_voucher_diff(tg_table_name, o, n);
    if d <> '{}'::jsonb then
      insert into public.fin_edit_log (actor, actor_name, tbl, row_id, day, action, changes)
        values (auth.uid(), public.fin_actor_name(auth.uid()), tg_table_name, (n ->> 'id')::bigint, (n ->> dcol)::date, 'update', d);
    end if;
  else
    o := to_jsonb(old);
    foreach f in array public.fin_voucher_fields(tg_table_name) loop snap := snap || jsonb_build_object(f, o -> f); end loop;
    insert into public.fin_edit_log (actor, actor_name, tbl, row_id, day, action, changes)
      values (auth.uid(), public.fin_actor_name(auth.uid()), tg_table_name, (o ->> 'id')::bigint, (o ->> dcol)::date, 'delete', snap);
  end if;
  return null;
end $$;
revoke all on function public.fin_voucher_log() from public, anon, authenticated;

create or replace trigger fin_edit_stamp_trg before insert or update on public.offerings
  for each row execute function public.fin_voucher_stamp();
create or replace trigger fin_edit_stamp_trg before insert or update on public.expenses
  for each row execute function public.fin_voucher_stamp();
create or replace trigger fin_edit_log_trg after insert or update or delete on public.offerings
  for each row execute function public.fin_voucher_log();
create or replace trigger fin_edit_log_trg after insert or update or delete on public.expenses
  for each row execute function public.fin_voucher_log();

-- ── 6) 지출결의서: 바로 고쳐도 이력이 남게 ───────────────────────
--   setting_save_if 가 이미 남긴 것(같은 분 · 5분 안)은 다시 남기지 않는다.
create or replace function public.app_settings_hist_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_last public.app_settings_history%rowtype;
begin
  if new.key like 'petition\_%' and old.value is distinct from new.value then
    select * into v_last from public.app_settings_history where key = new.key order by changed_at desc limit 1;
    if not found or v_last.changed_by is distinct from auth.uid() or v_last.changed_at < clock_timestamp() - interval '5 minutes' then
      insert into public.app_settings_history (key, old_value, changed_by, changed_at) values (new.key, old.value, auth.uid(), clock_timestamp());
    end if;
  end if;
  return new;
end $$;
revoke all on function public.app_settings_hist_guard() from public, anon, authenticated;
create or replace trigger app_settings_hist_trg before update on public.app_settings
  for each row execute function public.app_settings_hist_guard();

-- 결의서 저장 이력: [{at, by, old}] (오래된 것부터) + 지금 값. 화면이 차례로 견주어 줄마다 무엇이 바뀌었는지 보여 준다.
--   이력 한 줄 = 그분이 그 시각에 저장하기 「전」 값. 그다음 줄(또는 지금 값)이 그분이 저장한 「뒤」 값.
create or replace function public.fin_setting_history(p_key text, p_limit integer default 200)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_access_finance() then raise exception '재정 권한이 필요합니다.' using errcode = '42501'; end if;
  if coalesce(p_key, '') !~ '^petition_[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception '지출결의서 이력만 볼 수 있습니다.'; end if;
  return json_build_object(
    'ok', true,
    'current', (select json_build_object('value', s.value, 'at', s.updated_at) from public.app_settings s where s.key = p_key),
    'hist', coalesce((
      select json_agg(json_build_object('at', h.changed_at, 'by', public.fin_actor_name(h.changed_by), 'old', h.old_value) order by h.changed_at)
        from (select * from public.app_settings_history where key = p_key order by changed_at desc
              limit greatest(1, least(coalesce(p_limit, 200), 500))) h), '[]'::json));
end $$;
revoke all on function public.fin_setting_history(text, integer) from public, anon;
grant execute on function public.fin_setting_history(text, integer) to authenticated;

insert into public.schema_log(file) values ('20261213_1530_fin_edit_log.sql') on conflict (file) do update set applied_at = now();

-- ── 확인(메타데이터 · 건수만) ──
-- select to_regclass('public.fin_edit_log') is not null as tbl,
--        (select count(*) from pg_trigger where tgname in ('fin_edit_stamp_trg', 'fin_edit_log_trg', 'app_settings_hist_trg') and not tgisinternal) as trg,   -- 5
--        (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'expenses' and column_name in ('updated_by', 'updated_at')) as exp_cols,  -- 2
--        has_table_privilege('authenticated', 'public.fin_edit_log', 'insert') as auth_insert,   -- false
--        has_function_privilege('anon', 'public.fin_setting_history(text,integer)', 'execute') as anon_hist;   -- false
