-- ============================================================
--  기부금영수증 메일로 보내기 (2026-12-24 담임목사: "메일로 바로 보낼 수도 있어야 합니다")
--
--  · donation_receipts.mailed_to · mailed_at — 어느 주소로 언제 보냈는지(다시 보내면 마지막 것). 둘 다 비어 있어도 된다.
--  · finance_tax_requests() 에 email — 신청한 계정의 메일 주소(받는 메일 칸에 미리 채운다). 나머지는 1400 과 같다.
--  · 실제 발송은 재정 Apps Script(apps-script/finance-api.gs · sendReceipt)가 한다.
--  · 비파괴 · 여러 번 실행해도 된다. 먼저 있어야 하는 파일: donation_receipts.sql · 20261224_1400_finance_tax_requests.sql
--
--  되돌리기: 20261224_1400 파일을 다시 실행하면 email 이 빠진다. 새 칸 둘은 비워 둔 채 두면 된다.
-- ============================================================
alter table public.donation_receipts add column if not exists mailed_to text;
alter table public.donation_receipts add column if not exists mailed_at timestamptz;

create or replace function public.finance_tax_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_finance() then raise exception '재정 권한이 필요합니다'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', q.id, 'at', q.created_at, 'name', q.name, 'phone', q.phone, 'birth', q.birth, 'rrn', q.rrn_front, 'addr', q.address, 'email', coalesce(q.email, ''),
        'fy', coalesce(q.fy, extract(year from q.ts)::int - case when extract(month from q.ts) <= 6 then 1 else 0 end),
        'scope', q.scope, 'spouseName', q.spouse_name, 'linked', q.lkey is not null,
        'key', case when q.lkey is null then (select max(g.member_key) from public.gyojeok g where g.member_key = q.name || '|' || regexp_replace(q.birth, '\D', '', 'g'))
                    when q.name <> q.lname and q.name = q.sname then q.skey else q.lkey end,
        'same', q.lkey is not null and (q.name = q.lname or q.name = coalesce(q.sname, ''))) order by q.created_at desc)
      from (select t.*, u.email, t.created_at at time zone 'Asia/Seoul' as ts, nullif(l.member_key, '') as lkey, coalesce(g.name, l.member_name, '') as lname, g.spouse as sname, nullif(g.spouse_key, '') as skey
              from public.tax_requests t
              left join auth.users u on u.id = t.user_id
              left join public.member_links l on l.user_id = t.user_id
              left join lateral (select g0.name, g0.spouse, g0.spouse_key from public.gyojeok g0 where g0.member_key = nullif(l.member_key, '') limit 1) g on true) q), '[]');
end $$;
revoke all on function public.finance_tax_requests() from public, anon;
grant execute on function public.finance_tax_requests() to authenticated;

insert into public.schema_log(file) values ('20261224_1500_receipt_mail.sql') on conflict (file) do update set applied_at = now();
notify pgrst, 'reload schema';
