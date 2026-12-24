-- ============================================================
--  들어온 신청 알림 숫자 (2026-12-24 담임목사: "모든 신청은 이곳 알람으로 오게 하세요")
--
--  · request_alerts()            — 로그인한 사람이 처리할 수 있는 신청만 종류별 건수로. 이름 · 내용은 내주지 않는다. 권한이 없으면 빈 목록.
--      재정   : tax 기부금영수증(아직 발급 안 한 것) · env 헌금봉투 · missing 헌금누락확인 · petition 부서 청원
--      관리자 : form 신청서(학습 · 세례, 행사 등) · match 교적 인증 · report 기관 보고서
--      선교   : mission 구제선교위원회 정회원 가입
--      식탁교제 담당 : meal 식탁교제 봉사 신청
--  · 처리 단계가 따로 없는 form · meal 은 "내가 마지막으로 본 뒤 새로 들어온 것"을 센다.
--      request_alert_seen(종류) 로 본 시각을 남긴다(사람마다 따로). 한 번도 안 봤으면 최근 30일 것.
--  · 비파괴 · 여러 번 실행해도 된다. 먼저 있어야 하는 파일: 20261224_1600
--
--  되돌리기: 함수 request_alerts · request_alert_seen 은 사람이 지운다. alter table public.request_alert_seen_at rename to request_alert_seen_at_archived;
-- ============================================================
create table if not exists public.request_alert_seen_at (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind    text not null check (kind in ('form', 'meal')),
  seen_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.request_alert_seen_at enable row level security;
revoke all on public.request_alert_seen_at from anon, authenticated;

create or replace function public.request_alert_seen(p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if p_kind is null or p_kind not in ('form', 'meal') then return; end if;
  insert into public.request_alert_seen_at (user_id, kind) values (auth.uid(), p_kind) on conflict (user_id, kind) do update set seen_at = now();
end $$;
revoke all on function public.request_alert_seen(text) from public, anon;
grant execute on function public.request_alert_seen(text) to authenticated;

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
  return coalesce((select jsonb_agg(jsonb_build_object('k', x.key, 'n', x.value::int) order by array_position(array['tax','env','form','match','missing','petition','report','mission','meal'], x.key))
                     from jsonb_each_text(r) x where x.value <> '0'), '[]');
end $$;
revoke all on function public.request_alerts() from public, anon;
grant execute on function public.request_alerts() to authenticated;

insert into public.schema_log(file) values ('20261224_1800_request_alerts.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
