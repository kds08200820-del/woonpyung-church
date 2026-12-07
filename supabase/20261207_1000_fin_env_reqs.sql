-- 20261207_1000_fin_env_reqs.sql
-- 이름 넣은 공용 헌금봉투 신청 (2026-12-07 담임목사)
--   "개인이 자신의 이름이 들어간 공용 헌금봉투 인쇄를 신청할 수 있도록. 교회행정에 공용헌금봉투 신청하기에서 이름, 부부용 등을 선택하여
--    신청하면 개인의 이름과 qr 코드가 관리자에서 생성되어 인쇄되고 기록에 남겨 다음에 신청하면 바로 뽑을 수 있도록. 대시보드에서도."
--   "인쇄는 매월 25일 마감. 익월 둘째 주 배포"
--   성도는 자기 신청만, 재정 권한자는 모두 본다. 신청자 이름 · 교적 열쇠는 화면이 아니라 서버가 member_links 에서 채운다.
--   batch = 마감 달(YYYY-MM): 그 달 25일까지 신청 → 다음 달 둘째 주에 나눠 줌. 26일부터는 다음 달 묶음.
-- 파괴적 변경 없음: 표 하나와 함수 둘. 두 번 실행해도 같다.
-- 되돌리기(사람이 실행): 함수 fin_envreq_submit · fin_envreq_handle 과 표 fin_env_reqs 를 지운다.

create table if not exists public.fin_env_reqs (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  requester_uid uuid not null,
  requester_name text,
  member_key    text,
  kind          text not null default 'single' check (kind in ('single', 'couple')),
  name1         text not null,
  name2         text,
  qty           int not null check (qty between 1 and 200),
  memo          text,
  batch         text not null,
  status        text not null default 'open' check (status in ('open', 'printed', 'done', 'rejected')),
  reply         text,
  handled_by    uuid,
  handled_at    timestamptz
);
create index if not exists fin_env_reqs_batch_idx on public.fin_env_reqs (batch, status, created_at);
alter table public.fin_env_reqs enable row level security;
revoke all on public.fin_env_reqs from anon, authenticated;
grant select on public.fin_env_reqs to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'fin_env_reqs' and policyname = 'fin_env_reqs_read') then
    create policy fin_env_reqs_read on public.fin_env_reqs for select
      using (requester_uid = auth.uid() or public.is_finance());
  end if;
end $$;

-- 성도: 신청 올리기
create or replace function public.fin_envreq_submit(p_kind text, p_name1 text, p_name2 text, p_qty int, p_memo text default '')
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
  v_now timestamp := (now() at time zone 'Asia/Seoul');
  v_batch text;
  v_n1 text := nullif(regexp_replace(coalesce(p_name1, ''), '\s', '', 'g'), '');
  v_n2 text := nullif(regexp_replace(coalesce(p_name2, ''), '\s', '', 'g'), '');
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if p_kind not in ('single', 'couple') then raise exception '봉투 종류를 골라 주세요.'; end if;
  if v_n1 is null or char_length(v_n1) > 8 then raise exception '이름을 넣어 주세요(8자까지).'; end if;
  if p_kind = 'couple' and (v_n2 is null or char_length(v_n2) > 8) then raise exception '부부용은 배우자 이름을 넣어 주세요(8자까지).'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 200 then raise exception '장수는 1 ~ 200장입니다.'; end if;
  if (select count(*) from public.fin_env_reqs where requester_uid = v_uid and status = 'open') >= 5 then
    raise exception '인쇄를 기다리는 신청이 이미 있습니다. 인쇄된 뒤 다시 신청해 주세요.';
  end if;
  select member_name, member_key into v_name, v_key from public.member_links where user_id = v_uid limit 1;
  if v_name is null then select name into v_name from public.profiles where id = v_uid; end if;
  v_batch := to_char(case when extract(day from v_now) <= 25 then v_now else v_now + interval '1 month' end, 'YYYY-MM');
  insert into public.fin_env_reqs (requester_uid, requester_name, member_key, kind, name1, name2, qty, memo, batch)
  values (v_uid, v_name, v_key, p_kind, v_n1, case when p_kind = 'couple' then v_n2 end, p_qty, left(coalesce(p_memo, ''), 300), v_batch)
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id, 'batch', v_batch);
end;
$$;

-- 재정부: 인쇄함 / 나눠 줌 / 반려 / 다시 열기 + 답
create or replace function public.fin_envreq_handle(p_id bigint, p_status text, p_reply text default '')
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_finance() then raise exception '재정 권한이 필요합니다.'; end if;
  if p_status not in ('open', 'printed', 'done', 'rejected') then raise exception '알 수 없는 상태: %', p_status; end if;
  update public.fin_env_reqs
     set status = p_status,
         reply = case when coalesce(p_reply, '') = '' then reply else left(p_reply, 300) end,
         handled_by = case when p_status = 'open' then null else auth.uid() end,
         handled_at = case when p_status = 'open' then null else now() end
   where id = p_id;
  if not found then raise exception '신청을 찾지 못했습니다(%).', p_id; end if;
  return json_build_object('ok', true);
end;
$$;

revoke all on function public.fin_envreq_submit(text, text, text, int, text) from public, anon;
revoke all on function public.fin_envreq_handle(bigint, text, text) from public, anon;
grant execute on function public.fin_envreq_submit(text, text, text, int, text) to authenticated;
grant execute on function public.fin_envreq_handle(bigint, text, text) to authenticated;
