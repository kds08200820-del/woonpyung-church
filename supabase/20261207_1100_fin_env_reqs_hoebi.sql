-- 20261207_1100_fin_env_reqs_hoebi.sql
-- 봉투 신청에 회비 봉투도 (2026-12-07 담임목사: "봉투 신청에서 회비 봉투 신청도 할 수 있도록. 권사회비, 남전도회비, 여전도회비." · "구제선교위원회 회비")
--   fin_env_reqs 에 봉투 종류(env: common 공용 / hoebi 회비)와 기관(org)을 더한다. 앞 신청은 모두 common.
--   새 신청 함수 fin_envreq_submit2(봉투 · 기관 포함). 앞 함수 fin_envreq_submit 은 그대로 둔다(공용 신청).
-- 파괴적 변경 없음: 열 둘 더하기 + 함수 하나. 두 번 실행해도 같다.
-- 되돌리기(사람이 실행): 함수 fin_envreq_submit2 를 지우고 열 env · org 를 지운다.

alter table public.fin_env_reqs add column if not exists env text not null default 'common';
alter table public.fin_env_reqs add column if not exists org text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fin_env_reqs_env_chk') then
    alter table public.fin_env_reqs add constraint fin_env_reqs_env_chk check (env in ('common', 'hoebi'));
  end if;
end $$;

create or replace function public.fin_envreq_submit2(p_env text, p_org text, p_kind text, p_name1 text, p_name2 text, p_qty int, p_memo text)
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
  v_kind text := case when p_env = 'hoebi' then 'single' else p_kind end;
  v_n1 text := nullif(regexp_replace(coalesce(p_name1, ''), '\s', '', 'g'), '');
  v_n2 text := nullif(regexp_replace(coalesce(p_name2, ''), '\s', '', 'g'), '');
  v_org text := nullif(trim(coalesce(p_org, '')), '');
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if p_env not in ('common', 'hoebi') then raise exception '봉투를 골라 주세요.'; end if;
  if p_env = 'hoebi' and coalesce(v_org, '') not in ('권사회', '남전도회', '여전도회', '구제선교위원회') then raise exception '회비 기관을 골라 주세요(권사회 · 남전도회 · 여전도회 · 구제선교위원회).'; end if;
  if v_kind not in ('single', 'couple') then raise exception '봉투 종류를 골라 주세요.'; end if;
  if v_n1 is null or char_length(v_n1) > 8 then raise exception '이름을 넣어 주세요(8자까지).'; end if;
  if v_kind = 'couple' and (v_n2 is null or char_length(v_n2) > 8) then raise exception '부부용은 배우자 이름을 넣어 주세요(8자까지).'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 200 then raise exception '장수는 1 ~ 200장입니다.'; end if;
  if (select count(*) from public.fin_env_reqs where requester_uid = v_uid and status = 'open') >= 5 then
    raise exception '인쇄를 기다리는 신청이 이미 있습니다. 인쇄된 뒤 다시 신청해 주세요.';
  end if;
  select member_name, member_key into v_name, v_key from public.member_links where user_id = v_uid limit 1;
  if v_name is null then select name into v_name from public.profiles where id = v_uid; end if;
  v_batch := to_char(case when extract(day from v_now) <= 25 then v_now else v_now + interval '1 month' end, 'YYYY-MM');
  insert into public.fin_env_reqs (requester_uid, requester_name, member_key, env, org, kind, name1, name2, qty, memo, batch)
  values (v_uid, v_name, v_key, p_env, case when p_env = 'hoebi' then v_org end, v_kind, v_n1, case when v_kind = 'couple' then v_n2 end, p_qty, left(coalesce(p_memo, ''), 300), v_batch)
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id, 'batch', v_batch);
end;
$$;

revoke all on function public.fin_envreq_submit2(text, text, text, text, text, int, text) from public, anon;
grant execute on function public.fin_envreq_submit2(text, text, text, text, text, int, text) to authenticated;
