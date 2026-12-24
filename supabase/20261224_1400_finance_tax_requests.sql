-- ============================================================
--  재정 ▸ 기부금영수증 화면에 신청자 보이기 (2026-12-24 담임목사 지시)
--
--  · finance_tax_requests(): 재정 권한자 · 관리자만. tax_requests 의 신청에 교적 매칭키를 붙여 돌려준다.
--      fy  고른 귀속연도. 옛 신청(비어 있음)은 신청일로 정한다 — 상반기면 지난해, 하반기면 그해.
--      key 신청한 계정에 연결된 교적. 받는 분 이름이 그 배우자면 배우자의 매칭키.
--          연결이 없으면 이름 + 생년월일이 교적과 같을 때만 붙이고 linked = false(본인 확인이 필요하다고 화면에 보인다).
--      same 신청서 이름이 연결된 교적(또는 배우자) 이름과 같은가
--  · 표의 읽기 · 지우기 규칙은 그대로다(본인 · 관리자). 비파괴 · 여러 번 실행해도 된다.
--  · 먼저 있어야 하는 파일: 20261224_1300_tax_request_scope.sql · gyojeok.sql(is_finance)
--
--  되돌리기: revoke execute on function public.finance_tax_requests() from authenticated;
-- ============================================================
create or replace function public.finance_tax_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_finance() then raise exception '재정 권한이 필요합니다'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', q.id, 'at', q.created_at, 'name', q.name, 'phone', q.phone, 'birth', q.birth, 'rrn', q.rrn_front, 'addr', q.address,
        'fy', coalesce(q.fy, extract(year from q.ts)::int - case when extract(month from q.ts) <= 6 then 1 else 0 end),
        'scope', q.scope, 'spouseName', q.spouse_name, 'linked', q.lkey is not null,
        'key', case when q.lkey is null then (select max(g.member_key) from public.gyojeok g where g.member_key = q.name || '|' || regexp_replace(q.birth, '\D', '', 'g'))
                    when q.name <> q.lname and q.name = q.sname then q.skey else q.lkey end,
        'same', q.lkey is not null and (q.name = q.lname or q.name = coalesce(q.sname, ''))) order by q.created_at desc)
      from (select t.*, t.created_at at time zone 'Asia/Seoul' as ts, nullif(l.member_key, '') as lkey, coalesce(g.name, l.member_name, '') as lname, g.spouse as sname, nullif(g.spouse_key, '') as skey
              from public.tax_requests t
              left join public.member_links l on l.user_id = t.user_id
              left join lateral (select g0.name, g0.spouse, g0.spouse_key from public.gyojeok g0 where g0.member_key = nullif(l.member_key, '') limit 1) g on true) q), '[]');
end $$;
revoke all on function public.finance_tax_requests() from public, anon;
grant execute on function public.finance_tax_requests() to authenticated;

insert into public.schema_log(file) values ('20261224_1400_finance_tax_requests.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
