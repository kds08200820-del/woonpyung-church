-- 20261206_1900_fin_missing_reqs.sql
-- 헌금누락확인요청 (2026-12-06 담임목사 승인: 오직의 「헌금누락확인요청」처럼)
--   성도가 대시보드 「헌금」에서 빠진 헌금이 있다고 알리면(일자 · 항목 · 금액 · 메모), 재정부가 재정관리 ▸ 전표입력 ▸ 헌금누락확인요청에서
--   보고 「처리함」 또는 「해당 없음」으로 답한다. 성도는 자기 요청과 답만, 재정 권한자는 모두 본다.
--   요청자 이름 · 교적 열쇠는 화면이 아니라 서버가 member_links 에서 채운다.
-- 파괴적 변경 없음: 표 하나와 함수 둘. 두 번 실행해도 같다.
-- 되돌리기(사람이 실행): 함수 fin_missing_submit · fin_missing_handle 과 표 fin_missing_reqs 를 지운다.

create table if not exists public.fin_missing_reqs (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  requester_uid uuid not null,
  requester_name text,
  member_key    text,
  offer_date    date not null,
  account       text,
  amount        bigint not null check (amount > 0),
  memo          text,
  status        text not null default 'open' check (status in ('open', 'done', 'rejected')),
  reply         text,
  handled_by    uuid,
  handled_at    timestamptz
);
create index if not exists fin_missing_reqs_status_idx on public.fin_missing_reqs (status, created_at desc);
alter table public.fin_missing_reqs enable row level security;
revoke all on public.fin_missing_reqs from anon, authenticated;
grant select on public.fin_missing_reqs to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'fin_missing_reqs' and policyname = 'fin_missing_reqs_read') then
    create policy fin_missing_reqs_read on public.fin_missing_reqs for select
      using (requester_uid = auth.uid() or public.is_finance());
  end if;
end $$;

-- 성도: 요청 올리기
create or replace function public.fin_missing_submit(p_date date, p_account text, p_amount bigint, p_memo text default '')
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_key text;
  v_id bigint;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if p_date is null then raise exception '헌금한 날짜를 넣어 주세요.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception '금액을 넣어 주세요.'; end if;
  if (select count(*) from public.fin_missing_reqs where requester_uid = v_uid and status = 'open') >= 20 then
    raise exception '확인 기다리는 요청이 너무 많습니다. 재정부 답을 기다려 주세요.';
  end if;
  select member_name, member_key into v_name, v_key from public.member_links where user_id = v_uid limit 1;
  if v_name is null then select name into v_name from public.profiles where id = v_uid; end if;
  insert into public.fin_missing_reqs (requester_uid, requester_name, member_key, offer_date, account, amount, memo)
  values (v_uid, v_name, v_key, p_date, nullif(trim(coalesce(p_account, '')), ''), p_amount, left(coalesce(p_memo, ''), 500))
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id);
end;
$$;

-- 재정부: 처리함 / 해당 없음 / 다시 열기 + 답
create or replace function public.fin_missing_handle(p_id bigint, p_status text, p_reply text default '')
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_finance() then raise exception '재정 권한이 필요합니다.'; end if;
  if p_status not in ('open', 'done', 'rejected') then raise exception '알 수 없는 상태: %', p_status; end if;
  update public.fin_missing_reqs
     set status = p_status, reply = left(coalesce(p_reply, ''), 500),
         handled_by = case when p_status = 'open' then null else auth.uid() end,
         handled_at = case when p_status = 'open' then null else now() end
   where id = p_id;
  if not found then raise exception '요청을 찾지 못했습니다(%).', p_id; end if;
  return json_build_object('ok', true);
end;
$$;

revoke all on function public.fin_missing_submit(date, text, bigint, text) from public, anon;
revoke all on function public.fin_missing_handle(bigint, text, text) from public, anon;
grant execute on function public.fin_missing_submit(date, text, bigint, text) to authenticated;
grant execute on function public.fin_missing_handle(bigint, text, text) to authenticated;
