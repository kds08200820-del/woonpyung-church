-- ============================================================
--  새가족 등록 신청을 홈페이지에 저장 + 알림 숫자 (2026-12-24 담임목사: "네, 넣어 주세요")
--
--  · 「처음 오셨나요」(welcome.html) 의 등록 신청이 메일로만 오던 것을 newcomer_requests 에도 쌓는다.
--  · 표는 화면에서 직접 읽고 쓰지 못한다. 함수로만 다룬다.
--      newcomer_submit  누구나(로그인 없이) — 저장만 하고 아무것도 내주지 않는다. 같은 연락처 10분 안의 되풀이는 한 번으로, 한 시간에 30건까지.
--      newcomer_list · newcomer_handle  관리자만 — 목록 보기, 「연락함」 표시와 되돌리기.
--  · request_alerts() 에 newcomer(아직 연락하지 않은 것) 를 더한다. 나머지는 1800 과 같다.
--  · 비파괴 · 여러 번 실행해도 된다. 먼저 있어야 하는 파일: 20261224_1800
--
--  되돌리기: 20261224_1800 파일을 다시 실행하고, alter table public.newcomer_requests rename to newcomer_requests_archived; (함수 셋은 사람이 지운다)
-- ============================================================
create table if not exists public.newcomer_requests (
  id         bigint generated always as identity primary key,
  name       text not null check (char_length(name) between 1 and 40),
  phone      text not null check (char_length(phone) between 1 and 30),
  visit      text not null default '' check (char_length(visit) <= 100),
  family     text not null default '' check (char_length(family) <= 200),
  message    text not null default '' check (char_length(message) <= 1000),
  created_at timestamptz not null default now(),
  done_at    timestamptz,
  done_by    uuid
);
create index if not exists newcomer_requests_wait_idx on public.newcomer_requests (id) where done_at is null;
alter table public.newcomer_requests enable row level security;
revoke all on public.newcomer_requests from anon, authenticated;

create or replace function public.newcomer_submit(p_name text, p_phone text, p_visit text default '', p_family text default '', p_message text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text := btrim(coalesce(p_name, '')); v_phone text := btrim(coalesce(p_phone, ''));
begin
  if v_name = '' or char_length(v_name) > 40 then raise exception '이름을 40자 안으로 적어 주세요.'; end if;
  if char_length(v_phone) > 30 or char_length(regexp_replace(v_phone, '\D', '', 'g')) < 8 then raise exception '연락처를 확인해 주세요.'; end if;
  perform pg_advisory_xact_lock(hashtext('newcomer_submit'));
  if exists (select 1 from public.newcomer_requests where created_at > now() - interval '10 minutes'
               and regexp_replace(phone, '\D', '', 'g') = regexp_replace(v_phone, '\D', '', 'g')) then return; end if;
  if (select count(*) from public.newcomer_requests where created_at > now() - interval '1 hour') >= 30 then raise exception '신청이 많아 잠시 뒤 다시 시도해 주세요.'; end if;
  insert into public.newcomer_requests (name, phone, visit, family, message)
  values (v_name, v_phone, left(btrim(coalesce(p_visit, '')), 100), left(btrim(coalesce(p_family, '')), 200), left(btrim(coalesce(p_message, '')), 1000));
end $$;
revoke all on function public.newcomer_submit(text, text, text, text, text) from public;
grant execute on function public.newcomer_submit(text, text, text, text, text) to anon, authenticated;

create or replace function public.newcomer_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.admins a where a.uid = auth.uid()) then raise exception '관리자만 볼 수 있습니다'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'at', n.created_at, 'name', n.name, 'phone', n.phone, 'visit', n.visit, 'family', n.family, 'message', n.message, 'doneAt', n.done_at)
                                    order by (n.done_at is not null), n.created_at desc)
                     from (select * from public.newcomer_requests order by (done_at is not null), created_at desc limit 200) n), '[]');
end $$;
revoke all on function public.newcomer_list() from public, anon;
grant execute on function public.newcomer_list() to authenticated;

create or replace function public.newcomer_handle(p_id bigint, p_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.admins a where a.uid = auth.uid()) then raise exception '관리자만 할 수 있습니다'; end if;
  update public.newcomer_requests set done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end where id = p_id;
  if not found then raise exception '신청을 찾지 못했습니다'; end if;
end $$;
revoke all on function public.newcomer_handle(bigint, boolean) from public, anon;
grant execute on function public.newcomer_handle(bigint, boolean) to authenticated;

create or replace function public.request_alerts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); v_admin boolean; v_fin boolean; v_meal boolean; v_fy int; r jsonb := '{}';
begin
  if u is null then return '[]'; end if;
  v_admin := exists (select 1 from public.admins a where a.uid = u);
  v_fin := public.is_finance();
  v_meal := v_admin or exists (select 1 from public.member_links l where l.user_id = u and l.can_fellowship);
  if v_fin then
    r := r || jsonb_build_object(
      'tax', (select count(*) from jsonb_array_elements(public.finance_tax_requests()) q where not exists (
                select 1 from public.donation_receipts d where d.status = 'issued' and d.fy = (q ->> 'fy')::int and (d.member_key = q ->> 'key' or q ->> 'key' = any (d.included_keys)))),
      'env', (select count(*) from public.fin_env_reqs where status = 'open'),
      'missing', (select count(*) from public.fin_missing_reqs where status = 'open'),
      'petition', (select count(*) from public.fin_petitions where status = 'submitted'));
  end if;
  if v_admin then
    r := r || jsonb_build_object(
      'form', (select count(*) from public.app_entries e where e.status = 'active' and e.user_id <> u
                 and e.created_at > coalesce((select s.seen_at from public.request_alert_seen_at s where s.user_id = u and s.kind = 'form'), now() - interval '30 days')),
      'newcomer', (select count(*) from public.newcomer_requests where done_at is null),
      'match', (select count(*) from public.member_match_requests where status = '대기'),
      'report', (select count(*) from public.org_reports where status = '제출' and not hidden));
  end if;
  select f.fy into v_fy from public.mission_fy(null) f;
  if public.mission_staff(v_fy) then
    r := r || jsonb_build_object('mission', (select count(*) from public.mission_regular_members where status = '신청'));
  end if;
  if v_meal then
    r := r || jsonb_build_object('meal', (select count(*) from public.fellowship_signups e where e.cancelled_at is null and e.entered_by is null and e.user_id <> u
                 and e.created_at > coalesce((select s.seen_at from public.request_alert_seen_at s where s.user_id = u and s.kind = 'meal'), now() - interval '30 days')));
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('k', x.key, 'n', x.value::int) order by array_position(array['tax','env','form','newcomer','match','missing','petition','report','mission','meal'], x.key))
                     from jsonb_each_text(r) x where x.value <> '0'), '[]');
end $$;
revoke all on function public.request_alerts() from public, anon;
grant execute on function public.request_alerts() to authenticated;

insert into public.schema_log(file) values ('20261224_1900_newcomer_requests.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
