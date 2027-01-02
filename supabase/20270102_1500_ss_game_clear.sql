-- ============================================================
--  말씀 게임: 완주 보상 · 어른도 하기 (2027-01-02 담임목사: 「완주 상장 + 30달란트」, "어른들도 할 수 있어야 돼")
--   · 완주: 다섯 게임의 1~5단계(25단계)를 모두 마침. 한 아이에게 한 번만, 한 주 최대 10개 한도와 따로 30달란트.
--   · 어른 정회원도 본인 이름으로 한다. 별 · 등급 · 카드 · 상장은 똑같이 쌓이고, 달란트는 주일학교 학생에게만.
--     부르는 말: 교적 직책 → 회원정보 직분 차례로 찾아 '권사' · '집사' 등을 돌려준다(없으면 성도). 본인에게만 보인다.
--     어른에게도 주려면: update public.ss_game_config set adult_talent = true;
--   · 만드는 것: 표 ss_game_clears(완주 기록), 칸 ss_game_config.clear_amount(완주 달란트 양) · adult_talent(어른에게도 달란트), 함수 ss_game_gets(달란트를 받는 사람인지) · ss_game_title(부르는 직분) — 둘 다 안에서만
--     바꾸는 것: ss_game_home()(완주 기록을 함께 돌려줌) · ss_game_finish()(완주를 확인하고 지급) · ss_game_players()(어른 본인을 더함)
--   · 먼저 실행할 것: 20270102_1300_ss_word_game.sql
--  [되돌리기]
--   update public.ss_game_config set clear_amount = 0;   -- 상장만 주고 완주 달란트는 멈춘다
--   더 되돌리려면 20270102_1300_ss_word_game.sql 을 다시 실행한다(함수들이 예전으로 돌아간다). 완주 기록과 나간 달란트는 그대로 둔다.
--  여러 번 실행해도 안전.
-- ============================================================
begin;

alter table public.ss_game_config add column if not exists clear_amount integer not null default 30 check (clear_amount between 0 and 100);

alter table public.ss_game_config add column if not exists adult_talent boolean not null default false;

create table if not exists public.ss_game_clears (
  member_key text primary key,
  cleared_on date not null,
  awarded    integer not null default 0
);
alter table public.ss_game_clears enable row level security;
revoke all on public.ss_game_clears from anon, authenticated;

-- 이 계정으로 할 수 있는 사람: 정회원 본인(어른도) + 보호자면 자녀. 학생 계정은 본인만
create or replace function public.ss_game_players()
returns table (member_key text, name text, self boolean)
language sql security definer stable
set search_path = public as $$
  select g.member_key, g.name, true
    from public.member_links l join public.gyojeok g on g.member_key = l.member_key
   where l.user_id = auth.uid() and l.member_status = '정회원' and coalesce(g.member_key, '') <> ''
  union all
  select c.member_key, c.name, false from public.ss_my_children() c
   where exists (select 1 from public.member_links l where l.user_id = auth.uid() and l.member_status = '정회원')
     and not exists (select 1 from public.member_links l where l.user_id = auth.uid() and l.member_key = c.member_key)
     and not exists (select 1 from public.member_links l join public.gyojeok g on g.member_key = l.member_key
                      where l.user_id = auth.uid() and g.ss_role = any (public.ss_student_roles()))
$$;

-- 달란트를 받는 사람인가: 주일학교 학생. 어른은 설정(adult_talent)을 켰을 때만
create or replace function public.ss_game_gets(p_member text)
returns boolean language sql security definer stable
set search_path = public as $$
  select exists (select 1 from public.gyojeok g where g.member_key = p_member and g.ss_role = any (public.ss_student_roles()))
      or exists (select 1 from public.ss_game_config where adult_talent)
$$;
-- 어른을 부르는 직분('권사' 등). 학생은 빈 글 — 이름만 부른다
create or replace function public.ss_game_title()
returns text language sql security definer stable
set search_path = public as $$
  select case
           when g.ss_role = any (public.ss_student_roles()) then ''
           when g.role ~ '(목사|전도사|강도사|장로|권사|집사|사모)' then substring(g.role from '(목사|전도사|강도사|장로|권사|집사|사모)')
           when p.role ~ '(목사|전도사|강도사|장로|권사|집사|사모)' then substring(p.role from '(목사|전도사|강도사|장로|권사|집사|사모)')
           when p.role ~ '(청년|학생|어린이)' then ''
           else '성도' end
    from public.member_links l join public.gyojeok g on g.member_key = l.member_key left join public.profiles p on p.id = l.user_id
   where l.user_id = auth.uid() limit 1
$$;
revoke all on function public.ss_game_title() from public, anon, authenticated;
revoke all on function public.ss_game_players() from public, anon, authenticated;
revoke all on function public.ss_game_gets(text) from public, anon, authenticated;

create or replace function public.ss_game_home()
returns json language plpgsql security definer stable
set search_path = public as $$
declare c record; v_week date := public.ss_week_start(public.kst_today());
begin
  if not public.ss_growth_viewer() then
    raise exception '교인만 볼 수 있습니다.' using errcode = '42501';
  end if;
  select * into c from public.ss_game_config where id = 1;
  if not c.is_open and not public.ss_game_admin() then
    return json_build_object('open', false, 'admin', false);
  end if;
  return json_build_object(
    'open', c.is_open, 'admin', public.ss_game_admin(), 'teacher', public.is_ss_teacher(),
    'week_start', v_week, 'week_max', c.week_max, 'clear_amount', c.clear_amount,
    'games', (select json_agg(json_build_object('id', g.id, 'title', g.title, 'amount', g.amount, 'active', g.active) order by g.sort) from public.ss_games g),
    'players', (select coalesce(json_agg(json_build_object('key', k.member_key, 'name', k.name, 'self', k.self,
        'stars', (select coalesce(json_object_agg(s.game_id, s.j), '{}'::json) from (
                    select p.game_id, json_object_agg(p.stage, p.stars) j from public.ss_game_progress p where p.member_key = k.member_key group by p.game_id) s),
        'cards', (select coalesce(json_agg(d.card order by d.id), '[]'::json) from public.ss_game_cards d where d.member_key = k.member_key),
        'gets', public.ss_game_gets(k.member_key), 'title', case when k.self then public.ss_game_title() else '' end,
        -- 이번 주 미션: 달란트를 받는 사람은 받은 게임, 아닌 사람은 해낸 게임
        'done',  (select coalesce(json_agg(distinct p.game_id), '[]'::json) from public.ss_game_plays p where p.member_key = k.member_key and p.week_start = v_week
                   and (p.awarded > 0 or (not public.ss_game_gets(k.member_key) and p.stage >= 2 and p.stars >= 2))),
        'clear', (select json_build_object('at', d.cleared_on, 'amount', d.awarded) from public.ss_game_clears d where d.member_key = k.member_key),
        'earned', public.ss_game_week_sum(k.member_key, v_week)) order by k.self desc), '[]'::json) from public.ss_game_players() k),
    -- 모두가 이번 주에 모은 별(이름 없이 합계만)
    'together', (select coalesce(sum(p.stars), 0) from public.ss_game_plays p where p.week_start = v_week and p.ended_at is not null)
  );
end $$;

create or replace function public.ss_game_finish(p_play uuid, p_stars integer, p_card text default null)
returns json language plpgsql security definer
set search_path = public as $$
declare r record; g record; c record; v_week date := public.ss_week_start(public.kst_today()); v_give integer := 0; v_why text := ''; v_name text; v_sum integer; v_clear integer; v_gets boolean;
begin
  select * into r from public.ss_game_plays where id = p_play and user_id = auth.uid() for update;
  if not found or r.ended_at is not null then raise exception '이미 끝난 판입니다.'; end if;
  select k.name into v_name from public.ss_game_players() k where k.member_key = r.member_key;
  if v_name is null then raise exception '본인이나 자녀만 할 수 있습니다.' using errcode = '42501'; end if;
  v_gets := public.ss_game_gets(r.member_key);
  select * into g from public.ss_games where id = r.game_id;
  select * into c from public.ss_game_config where id = 1;
  if p_stars is null or p_stars not between 1 and 3 then raise exception '별 수가 올바르지 않습니다.'; end if;
  if now() - r.started_at < make_interval(secs => g.min_sec) or now() - r.started_at > interval '3 hours' then
    raise exception '기록 시간이 맞지 않아 저장하지 않았습니다.';
  end if;
  perform pg_advisory_xact_lock(hashtext('ss_game:' || r.member_key));

  insert into public.ss_game_progress (member_key, game_id, stage, stars) values (r.member_key, r.game_id, r.stage, p_stars)
  on conflict (member_key, game_id, stage) do update set stars = greatest(ss_game_progress.stars, excluded.stars), updated_at = now();
  if p_card ~ '^[a-z]{2,20}$' then
    insert into public.ss_game_cards (member_key, card) values (r.member_key, p_card) on conflict do nothing;
  end if;

  v_sum := public.ss_game_week_sum(r.member_key, v_week);
  if not c.is_open then v_why := 'closed';
  elsif not g.active then v_why := 'off';
  elsif r.stage < 2 or p_stars < 2 then v_why := 'mission';
  elsif not v_gets then v_why := 'adult';
  elsif exists (select 1 from public.ss_game_plays p where p.member_key = r.member_key and p.game_id = r.game_id and p.week_start = v_week and p.awarded > 0) then v_why := 'done';
  else
    v_give := least(g.amount, greatest(c.week_max - v_sum, 0));
    if v_give = 0 then v_why := 'max'; end if;
  end if;

  update public.ss_game_plays set ended_at = now(), stars = p_stars, week_start = v_week, awarded = v_give where id = r.id;
  if v_give > 0 then
    -- 이유에 '출석'이라는 낱말을 쓰지 않는다(출석부에 적히는 트리거 ss_talent_attend)
    insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by, game_play_id)
    values (r.member_key, v_name, v_give, '말씀 게임: ' || g.title, public.kst_today(), '자동 지급', r.id);
  end if;
  -- 완주: 모든 게임의 1~5단계를 마친 아이에게 한 번만(주간 한도와 따로). 열기 전에는 주지 않고, 연 뒤 첫 판을 마칠 때 준다
  if c.is_open and (select count(*) from public.ss_game_progress p where p.member_key = r.member_key) >= 5 * (select count(*) from public.ss_games) then
    insert into public.ss_game_clears (member_key, cleared_on, awarded) values (r.member_key, public.kst_today(), case when v_gets then c.clear_amount else 0 end)
    on conflict (member_key) do nothing returning awarded into v_clear;
    if v_clear > 0 then
      insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by)
      values (r.member_key, v_name, v_clear, '말씀 게임 완주', public.kst_today(), '자동 지급');
    end if;
  end if;
  return json_build_object('ok', true, 'clear', v_clear, 'awarded', v_give, 'why', v_why, 'earned', v_sum + v_give, 'week_max', c.week_max);
end $$;

revoke all on function public.ss_game_home() from public, anon;
revoke all on function public.ss_game_finish(uuid, integer, text) from public, anon;
grant execute on function public.ss_game_home() to authenticated;
grant execute on function public.ss_game_finish(uuid, integer, text) to authenticated;

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20270102_1500_ss_game_clear.sql')
  on conflict (file) do update set applied_at = now();

commit;
