-- 20261206_2300_fin_env_learn.sql
-- 봉투 스캔 입력: 글씨 학습 (2026-12-06 담임목사: "사람의 글씨체가 다 다릅니다. 이를 학습해서 매칭하도록 해 주세요.
--   반복되는 매칭 과정을 통해 학습을 통해 일치율을 높여 가는 시스템을 구축하세요.")
--   · fin_env_learn : AI 가 읽은 글자(raw) → 재정부가 확정한 글자(final). 같은 짝이 다시 나오면 hits 를 올린다.
--                     다음 스캔에서 같은 raw 가 나오면 화면이 가장 많이 확정된 final 로 바로 맞춘다.
--                     kind: name(이름 · 배우자) / label(봉투 항목 → 장부 계정)
--   · fin_env_log   : 봉투 한 장마다 「AI 가 읽은 그대로 맞았나」를 남긴다 → 일치율(처음 · 최근)을 보여 준다.
--   · 그림은 저장하지 않는다. 재정 권한자만 읽고 쓴다(함수로만).
-- 파괴적 변경 없음: 표 둘 · 함수 둘. 두 번 실행해도 같다.
-- 되돌리기(사람이 실행): 함수 fin_env_learn_save · fin_env_learn_list 와 표 fin_env_learn · fin_env_log 를 지운다.

create table if not exists public.fin_env_learn (
  id          bigserial primary key,
  kind        text not null check (kind in ('name', 'label')),
  raw         text not null,
  final       text not null,
  member_key  text,
  hits        int  not null default 1,
  last_at     timestamptz not null default now(),
  unique (kind, raw, final)
);
create table if not exists public.fin_env_log (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  raw_name    text,
  final_name  text,
  name_ok     boolean not null,      -- AI 가 읽은 이름이 그대로 맞음
  auto_ok     boolean not null,      -- 화면이 (학습 · 비슷한 이름으로) 맞춘 이름이 맞음
  amount_ok   boolean not null,      -- 금액을 고치지 않음
  by_uid      uuid
);
alter table public.fin_env_learn enable row level security;
alter table public.fin_env_log enable row level security;
revoke all on public.fin_env_learn from anon, authenticated;
revoke all on public.fin_env_log from anon, authenticated;
revoke all on sequence public.fin_env_learn_id_seq from anon, authenticated;
revoke all on sequence public.fin_env_log_id_seq from anon, authenticated;

-- p_learn: [{kind, raw, final, member_key}]  p_log: [{raw_name, final_name, name_ok, auto_ok, amount_ok}]
create or replace function public.fin_env_learn_save(p_learn json, p_log json)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  r json; n_l int := 0; n_g int := 0;
begin
  if not public.is_finance() then raise exception '재정 권한이 필요합니다.'; end if;
  for r in select * from json_array_elements(coalesce(p_learn, '[]'::json)) loop
    if coalesce(r->>'kind', '') in ('name', 'label') and nullif(trim(r->>'raw'), '') is not null and nullif(trim(r->>'final'), '') is not null then
      insert into public.fin_env_learn (kind, raw, final, member_key)
      values (r->>'kind', left(trim(r->>'raw'), 60), left(trim(r->>'final'), 60), nullif(r->>'member_key', ''))
      on conflict (kind, raw, final) do update set hits = public.fin_env_learn.hits + 1, last_at = now(),
        member_key = coalesce(excluded.member_key, public.fin_env_learn.member_key);
      n_l := n_l + 1;
    end if;
  end loop;
  for r in select * from json_array_elements(coalesce(p_log, '[]'::json)) loop
    insert into public.fin_env_log (raw_name, final_name, name_ok, auto_ok, amount_ok, by_uid)
    values (left(r->>'raw_name', 60), left(r->>'final_name', 60), coalesce((r->>'name_ok')::boolean, false),
            coalesce((r->>'auto_ok')::boolean, false), coalesce((r->>'amount_ok')::boolean, false), auth.uid());
    n_g := n_g + 1;
  end loop;
  return json_build_object('ok', true, 'learned', n_l, 'logged', n_g);
end;
$$;

-- 학습한 짝 전부 + 일치율(처음 50장 · 최근 50장 · 전체)
create or replace function public.fin_env_learn_list()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows json; v_stat json;
begin
  if not public.is_finance() then raise exception '재정 권한이 필요합니다.'; end if;
  select coalesce(json_agg(json_build_object('kind', kind, 'raw', raw, 'final', final, 'member_key', member_key, 'hits', hits) order by hits desc), '[]'::json)
    into v_rows from public.fin_env_learn;
  select json_build_object(
    'total', (select count(*) from public.fin_env_log),
    'first', (select json_build_object('n', count(*), 'name', round(100.0 * avg(name_ok::int)), 'auto', round(100.0 * avg(auto_ok::int)), 'amount', round(100.0 * avg(amount_ok::int)))
              from (select * from public.fin_env_log order by id asc limit 50) a),
    'recent', (select json_build_object('n', count(*), 'name', round(100.0 * avg(name_ok::int)), 'auto', round(100.0 * avg(auto_ok::int)), 'amount', round(100.0 * avg(amount_ok::int)))
              from (select * from public.fin_env_log order by id desc limit 50) b)
  ) into v_stat;
  return json_build_object('ok', true, 'rows', v_rows, 'stat', v_stat);
end;
$$;

revoke all on function public.fin_env_learn_save(json, json) from public, anon;
revoke all on function public.fin_env_learn_list() from public, anon;
grant execute on function public.fin_env_learn_save(json, json) to authenticated;
grant execute on function public.fin_env_learn_list() to authenticated;
