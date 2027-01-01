-- ============================================================
--  기부금영수증 신청 알림: 신청한 뒤에 발급한 것만 처리된 신청으로 센다 (2027-01-01 담임목사)
--
--  · 7월에 발급한 영수증이 있으면 1월 1일에 새로 들어온 신청도 처리된 것으로 세어 알림에서 빠졌다.
--  · request_alerts() 의 tax 건수에 issued_at >= 신청 시각 조건을 더한다. 나머지는 20261224_1900 과 같다.
--    재정 화면(js/finance.js taxReqHTML)과 같은 기준이다.
--  · 자료는 바꾸지 않는다. 비파괴 · 여러 번 실행해도 된다. 먼저 있어야 하는 파일: 20261224_1900
--
--  되돌리기: 20261224_1900 파일의 request_alerts() 부분을 다시 실행한다.
-- ============================================================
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
                select 1 from public.donation_receipts d where d.status = 'issued' and d.fy = (q ->> 'fy')::int and (d.member_key = q ->> 'key' or q ->> 'key' = any (d.included_keys))
                  and d.issued_at >= (q ->> 'at')::timestamptz)),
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

insert into public.schema_log(file) values ('20270101_2200_tax_alert_after_request.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
