-- ============================================================
--  처음 배우기 — 새 가입자 열흘 튜토리얼 (2026-12-27 담임목사 "시나리오대로 100점씩")
--
--  [무엇] 이 파일을 처음 실행한 때보다 뒤에 만들어진 계정만, 하루에 한 가지씩 배운다. 한 가지마다 성장 점수(XP) 100점을 한 번만(달란트 0).
--    · garden_tutorials : 본인 진행(어느 기기에서나 같다). 직접 읽기·쓰기는 막고 아래 함수로만
--    · garden_tutorial(교회)            : 지금 상태
--    · garden_tutorial_do(교회, 것, 일)  : 일 = done(마침, 점수) | skip(건너뜀, 점수 없음)
--    · garden_tutorial_set(교회, 일)     : stop(그만 보기) | resume(다시 시작) | close(마지막 인사를 봄)
--    · 대시보드·헌금 내역은 정회원(또는 관리자)에게만 차례가 온다. 아니면 다음 것을 먼저
--  [안전] 기존 표의 자료는 읽기만 하고, 장부(garden_ledger)에 kind='tutorial' 줄만 더한다. 헌금·교적 본문은 읽지 않는다. 두 번 실행해도 같다.
--
--  [되돌리는 방법] (지우지 않고 이름만)
--    alter table public.garden_tutorials rename to garden_tutorials_archived;
--      → 함수가 오류를 내면 화면은 조용히 아무것도 띄우지 않는다.
--    update public.garden_rules set active = false where church_id is null and kind = 'tutorial';
-- ============================================================
begin;

create table if not exists public.garden_tutorials (
  church_id  uuid not null references public.garden_churches (id),
  user_id    uuid not null references auth.users (id) on delete cascade,
  status     text not null default 'active' check (status in ('active', 'stopped', 'finished', 'closed')),
  steps      jsonb not null default '{}'::jsonb,        -- {"seed":"done","water":"skip"}
  last_day   date,                                      -- 마지막으로 하나를 마친 날(교회 시간대) — 하루 하나
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (church_id, user_id)
);
alter table public.garden_tutorials enable row level security;
revoke all on public.garden_tutorials from public, anon, authenticated;

insert into public.garden_rules (church_id, kind, label, xp, talent, daily_cap, active, sort) values
  (null, 'tutorial', '{"ko":"처음 배우기","en":"Getting started"}', 100, 0, 0, true, 12)
on conflict (kind) where church_id is null do nothing;

-- 이때부터 가입한 분만 대상 (처음 실행한 때로 한 번만 적힌다)
update public.garden_churches
   set settings = settings || jsonb_build_object('tutorial_from', now())
 where id = public.garden_default_church() and not (settings ? 'tutorial_from');

create or replace function public.garden_tutorial_keys() returns text[] language sql immutable as $$
  select array['seed', 'water', 'qt', 'info', 'notice', 'heart', 'worship', 'dashboard', 'offering', 'forms']::text[]
$$;

create or replace function public.garden_tutorial_json(p_church uuid, p_uid uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.garden_churches; r public.garden_tutorials; v_made timestamptz; v_day date; v_member boolean;
        v_steps jsonb; v_next text; v_today boolean; v_left int; v_xp int;
begin
  select * into c from public.garden_churches where id = p_church and is_active;
  if not found then return json_build_object('ok', false, 'why', 'church'); end if;
  select u.created_at into v_made from auth.users u where u.id = p_uid;
  if v_made is null or not (c.settings ? 'tutorial_from') or v_made < (c.settings->>'tutorial_from')::timestamptz then
    return json_build_object('ok', true, 'eligible', false);
  end if;
  v_day := (now() at time zone coalesce(c.timezone, 'Asia/Seoul'))::date;
  select * into r from public.garden_tutorials t where t.church_id = p_church and t.user_id = p_uid;
  v_steps := coalesce(r.steps, '{}'::jsonb);
  v_member := exists (select 1 from public.member_links m where m.user_id = p_uid and m.member_status = '정회원')
           or exists (select 1 from public.admins a where a.uid = p_uid);
  select k.key into v_next from unnest(public.garden_tutorial_keys()) with ordinality k(key, n)
   where not (v_steps ? k.key) and (v_member or k.key not in ('dashboard', 'offering')) order by k.n limit 1;
  select count(*) into v_left from unnest(public.garden_tutorial_keys()) k(key) where not (v_steps ? k.key);
  v_today := coalesce(r.last_day = v_day, false);
  select e.xp into v_xp from public.garden_rules_eff(p_church) e where e.kind = 'tutorial' and e.active;
  return json_build_object('ok', true, 'eligible', true, 'status', coalesce(r.status, 'active'), 'steps', v_steps,
    'member', v_member, 'today_done', v_today, 'next', v_next,
    'current', case when v_today or coalesce(r.status, 'active') <> 'active' then null else v_next end,
    'waiting', v_next is null and v_left > 0, 'left', v_left, 'xp', coalesce(v_xp, 0));
end $$;

create or replace function public.garden_tutorial(p_church text default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare v_church uuid;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  v_church := public.garden_resolve_church(p_church);
  if v_church is null then return json_build_object('ok', false, 'why', 'church'); end if;
  return public.garden_tutorial_json(v_church, auth.uid());
end $$;

create or replace function public.garden_tutorial_do(p_church text, p_step text, p_act text default 'done') returns json
language plpgsql security definer set search_path = public as $$
declare v_church uuid; v_uid uuid := auth.uid(); s json; v_day date; v_gain int := 0; v_n int; v_redo boolean;
begin
  if v_uid is null then return json_build_object('ok', false, 'why', 'login'); end if;
  if p_step is null or not (p_step = any (public.garden_tutorial_keys())) or coalesce(p_act, '') not in ('done', 'skip') then
    return json_build_object('ok', false, 'why', 'step'); end if;
  v_church := public.garden_resolve_church(p_church);
  if v_church is null then return json_build_object('ok', false, 'why', 'church'); end if;
  s := public.garden_tutorial_json(v_church, v_uid);
  if not coalesce((s->>'eligible')::boolean, false) then return json_build_object('ok', false, 'why', 'eligible'); end if;
  insert into public.garden_tutorials (church_id, user_id) values (v_church, v_uid) on conflict do nothing;
  perform 1 from public.garden_tutorials t where t.church_id = v_church and t.user_id = v_uid for update;   -- 두 기기에서 함께 눌러도 하나씩
  s := public.garden_tutorial_json(v_church, v_uid);
  -- 지금 차례인 것, 또는 (오늘 몫을 아직 안 썼으면) 예전에 건너뛴 것
  v_redo := p_act = 'done' and coalesce(s->'steps'->>p_step, '') = 'skip' and not (s->>'today_done')::boolean
            and (p_step not in ('dashboard', 'offering') or (s->>'member')::boolean);
  if s->>'current' is distinct from p_step and not coalesce(v_redo, false) then
    return json_build_object('ok', true, 'gain', 0, 'state', s); end if;

  select (now() at time zone coalesce(c.timezone, 'Asia/Seoul'))::date into v_day from public.garden_churches c where c.id = v_church;
  if p_act = 'done' then
    if not exists (select 1 from public.garden_gardens g where g.church_id = v_church and g.user_id = v_uid) then
      return json_build_object('ok', false, 'why', 'garden', 'state', s); end if;
    if p_step = 'seed' and not exists (select 1 from public.garden_gardens g where g.church_id = v_church and g.user_id = v_uid and g.chosen_at is not null) then
      return json_build_object('ok', false, 'why', 'seed', 'state', s); end if;
    if p_step = 'water' and not exists (select 1 from public.garden_ledger l where l.church_id = v_church and l.user_id = v_uid and l.kind = 'water' and l.ref = v_day::text) then
      return json_build_object('ok', false, 'why', 'water', 'state', s); end if;
    insert into public.garden_ledger (church_id, user_id, kind, ref, xp, talent, at, source)
    select v_church, v_uid, 'tutorial', p_step, e.xp, 0, now(), 'platform'
      from public.garden_rules_eff(v_church) e where e.kind = 'tutorial' and e.active
    on conflict (church_id, user_id, kind, ref) do nothing;
    get diagnostics v_n = row_count;
    if v_n > 0 then v_gain := (s->>'xp')::int; end if;
  end if;
  update public.garden_tutorials t
     set steps = t.steps || jsonb_build_object(p_step, p_act),
         last_day = case when p_act = 'done' then v_day else t.last_day end,
         status = case when t.status = 'active' and (select bool_and((t.steps || jsonb_build_object(p_step, p_act)) ? k) from unnest(public.garden_tutorial_keys()) k)
                       then 'finished' else t.status end,
         updated_at = now()
   where t.church_id = v_church and t.user_id = v_uid;
  return json_build_object('ok', true, 'gain', v_gain, 'state', public.garden_tutorial_json(v_church, v_uid));
end $$;

create or replace function public.garden_tutorial_set(p_church text, p_act text) returns json
language plpgsql security definer set search_path = public as $$
declare v_church uuid; v_uid uuid := auth.uid(); s json;
begin
  if v_uid is null then return json_build_object('ok', false, 'why', 'login'); end if;
  v_church := public.garden_resolve_church(p_church);
  if v_church is null then return json_build_object('ok', false, 'why', 'church'); end if;
  s := public.garden_tutorial_json(v_church, v_uid);
  if not coalesce((s->>'eligible')::boolean, false) then return json_build_object('ok', false, 'why', 'eligible'); end if;
  insert into public.garden_tutorials (church_id, user_id) values (v_church, v_uid) on conflict do nothing;
  update public.garden_tutorials t
     set status = case when p_act = 'stop' and t.status = 'active' then 'stopped'
                       when p_act = 'resume' and t.status = 'stopped' then 'active'
                       when p_act = 'close' and t.status = 'finished' then 'closed' else t.status end,
         updated_at = now()
   where t.church_id = v_church and t.user_id = v_uid;
  return json_build_object('ok', true, 'state', public.garden_tutorial_json(v_church, v_uid));
end $$;

revoke all on function public.garden_tutorial_keys(), public.garden_tutorial_json(uuid, uuid) from public, anon, authenticated;
revoke all on function public.garden_tutorial(text), public.garden_tutorial_do(text, text, text), public.garden_tutorial_set(text, text) from public, anon;
grant execute on function public.garden_tutorial(text), public.garden_tutorial_do(text, text, text), public.garden_tutorial_set(text, text) to authenticated;

insert into public.schema_log(file) values ('20261227_0100_garden_tutorial.sql')
  on conflict (file) do update set applied_at = now();

commit;
