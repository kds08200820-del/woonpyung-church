-- 모든 헌금봉투 개인 맞춤 신청 (2026-12-07 담임목사: "공용 헌금 등 모든 헌금 봉투에 개인 맞춤형 제작이 가능 하도록")
--   봉투: common 공용 · monthly 월정(십일조 · 건축헌금 · 선교헌금) · baptism 세례교인 의무금 · special 특별헌금
--         hoebi 회비(권사회 · 남전도회 · 여전도회 · 구제선교위원회) · ilcheon 일천번기도
--   opts(jsonb): monthly {item} · baptism {jik 직분} · ilcheon {t 기도제목, per 기간, v 말씀}
--   표 · 자료는 지우지 않는다. env 검사 조건만 넓힌다(같은 이름으로 다시 만듦).

alter table public.fin_env_reqs add column if not exists opts jsonb not null default '{}'::jsonb;

alter table public.fin_env_reqs drop constraint if exists fin_env_reqs_env_chk;
alter table public.fin_env_reqs add constraint fin_env_reqs_env_chk
  check (env in ('common', 'monthly', 'baptism', 'special', 'hoebi', 'ilcheon'));

create or replace function public.fin_envreq_submit3(p_env text, p_org text, p_kind text, p_name1 text, p_name2 text, p_qty int, p_memo text, p_opts jsonb)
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
  v_kind text := case when p_env in ('hoebi', 'baptism', 'ilcheon') then 'single' else p_kind end;
  v_n1 text := nullif(regexp_replace(coalesce(p_name1, ''), '\s', '', 'g'), '');
  v_n2 text := nullif(regexp_replace(coalesce(p_name2, ''), '\s', '', 'g'), '');
  v_org text := nullif(trim(coalesce(p_org, '')), '');
  o jsonb := coalesce(p_opts, '{}'::jsonb);
  v_opts jsonb := '{}'::jsonb;
  v_item text := nullif(trim(coalesce(o->>'item', '')), '');
  v_jik text := nullif(trim(coalesce(o->>'jik', '')), '');
  v_t text := nullif(btrim(coalesce(o->>'t', ''), E' \t\r\n'), '');
  v_per text := nullif(trim(coalesce(o->>'per', '')), '');
  v_v text := nullif(trim(coalesce(o->>'v', '')), '');
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if coalesce(p_env, '') not in ('common', 'monthly', 'baptism', 'special', 'hoebi', 'ilcheon') then raise exception '봉투를 골라 주세요.'; end if;
  if p_env = 'hoebi' and coalesce(v_org, '') not in ('권사회', '남전도회', '여전도회', '구제선교위원회') then raise exception '회비 기관을 골라 주세요(권사회 · 남전도회 · 여전도회 · 구제선교위원회).'; end if;
  if p_env = 'monthly' then
    if coalesce(v_item, '') not in ('십일조', '건축헌금', '선교헌금') then raise exception '월정 봉투 항목을 골라 주세요(십일조 · 건축헌금 · 선교헌금).'; end if;
    v_opts := jsonb_build_object('item', v_item);
  elsif p_env = 'baptism' then
    if char_length(coalesce(v_jik, '')) > 6 then raise exception '직분은 6자까지입니다.'; end if;
    if v_jik is not null then v_opts := jsonb_build_object('jik', v_jik); end if;
  elsif p_env = 'ilcheon' then
    if char_length(coalesce(v_t, '')) > 120 or char_length(coalesce(v_per, '')) > 30 or char_length(coalesce(v_v, '')) > 120 then
      raise exception '기도제목 · 말씀은 120자, 기간은 30자까지입니다.';
    end if;
    v_opts := jsonb_strip_nulls(jsonb_build_object('t', v_t, 'per', v_per, 'v', v_v));
  end if;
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
  insert into public.fin_env_reqs (requester_uid, requester_name, member_key, env, org, kind, name1, name2, qty, memo, batch, opts)
  values (v_uid, v_name, v_key, p_env, case when p_env = 'hoebi' then v_org end, v_kind, v_n1, case when v_kind = 'couple' then v_n2 end,
          p_qty, left(coalesce(p_memo, ''), 300), v_batch, v_opts)
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id, 'batch', v_batch);
end;
$$;

revoke all on function public.fin_envreq_submit3(text, text, text, text, text, int, text, jsonb) from public, anon;
grant execute on function public.fin_envreq_submit3(text, text, text, text, text, int, text, jsonb) to authenticated;
