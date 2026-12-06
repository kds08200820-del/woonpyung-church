-- 20261206_2100_fin_ai_key.sql
-- 봉투 스캔 입력용 AI 키를 홈페이지에서 넣는다 (2026-12-06 담임목사: "api 입력할 수 있도록 하세요")
--   · 키는 fin_ai_keys 표에 둔다. 이 표는 화면(anon · authenticated)에서 읽기 · 쓰기가 모두 막혀 있고(정책 없음 + 권한 회수),
--     서버의 봉투 읽기 기능(Edge Function envelope-ocr)만 service role 로 꺼내 쓴다.
--   · 화면은 함수로만 다룬다: fin_ai_key_set(넣기 · 바꾸기 · 지우기), fin_ai_key_status(제공자 · 끝 4자리 · 바꾼 때만).
--   · 재정 권한자만.
-- 파괴적 변경 없음: 표 하나와 함수 둘. 두 번 실행해도 같다. (키를 지울 때도 행을 지우지 않고 빈 값으로 둔다)
-- 되돌리기(사람이 실행): 함수 fin_ai_key_set · fin_ai_key_status 와 표 fin_ai_keys 를 지운다.

create table if not exists public.fin_ai_keys (
  id          int primary key check (id = 1),
  provider    text not null default 'anthropic' check (provider in ('anthropic', 'gemini')),
  api_key     text,
  model       text,
  updated_by  uuid,
  updated_at  timestamptz not null default now()
);
alter table public.fin_ai_keys enable row level security;
revoke all on public.fin_ai_keys from anon, authenticated;

create or replace function public.fin_ai_key_set(p_provider text, p_key text, p_model text default null)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := nullif(trim(coalesce(p_key, '')), '');
begin
  if not public.is_finance() then raise exception '재정 권한이 필요합니다.'; end if;
  if p_provider not in ('anthropic', 'gemini') then raise exception '알 수 없는 AI: %', p_provider; end if;
  if v_key is not null and length(v_key) < 20 then raise exception 'AI 키가 너무 짧습니다. 다시 확인해 주세요.'; end if;
  insert into public.fin_ai_keys (id, provider, api_key, model, updated_by, updated_at)
  values (1, p_provider, v_key, nullif(trim(coalesce(p_model, '')), ''), auth.uid(), now())
  on conflict (id) do update set provider = excluded.provider, api_key = excluded.api_key, model = excluded.model,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return json_build_object('ok', true, 'provider', p_provider, 'last4', case when v_key is null then null else right(v_key, 4) end);
end;
$$;

create or replace function public.fin_ai_key_status()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_provider text; v_key text; v_model text; v_at timestamptz;
begin
  if not public.is_finance() then raise exception '재정 권한이 필요합니다.'; end if;
  select provider, api_key, model, updated_at into v_provider, v_key, v_model, v_at from public.fin_ai_keys where id = 1;
  return json_build_object('ok', true, 'saved', v_key is not null, 'provider', v_provider,
    'last4', case when v_key is null then null else right(v_key, 4) end, 'model', v_model, 'updated_at', v_at);
end;
$$;

revoke all on function public.fin_ai_key_set(text, text, text) from public, anon;
revoke all on function public.fin_ai_key_status() from public, anon;
grant execute on function public.fin_ai_key_set(text, text, text) to authenticated;
grant execute on function public.fin_ai_key_status() to authenticated;
