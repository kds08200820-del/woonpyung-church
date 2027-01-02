-- ============================================================
--  주일학교 말씀 게임 — 정회원 전용 · 미션을 깨면 달란트 (2027-01-02 담임목사 지시)
--   · 보는 사람: ss_growth_viewer() — 로그인한 정회원 · 주일학교 교사단 · 관리자
--   · 달란트: 게임마다 한 주(주일~토요일)에 한 번 2개, 한 주에 모두 더해 10개까지.
--             받는 사람은 주일학교 학생(어린이 · 중학생 · 고등학생)만 — 본인 계정 또는 보호자 계정의 자녀.
--   · 미션: 그 게임의 2단계 이상을 별 2개 이상으로 마치기.
--   · 게임은 아이 기기에서 돌아 '이겼다'는 신호를 완전히 믿을 수는 없다 → 시작 시각 · 최소 시간 · 단계 차례 · 주간 한도로 줄인다.
--   · 관리자가 열기 전(is_open = false)에는 관리자만 들어가 보고, 달란트는 나가지 않는다.
--
--  [만드는 것]
--   표   ss_game_config(열림) · ss_games(게임 · 달란트 양) · ss_game_progress(단계별 별) · ss_game_cards(모은 카드) · ss_game_plays(한 판 기록)
--        ss_talents.game_play_id (비어 있어도 됨)
--   함수 ss_game_home() · ss_game_start() · ss_game_finish() · ss_game_open()(관리자) · ss_game_set()(교사단)
--        안에서만: ss_game_admin() · ss_game_players() · ss_game_week_sum()
--   표는 화면에서 바로 읽고 쓰지 못한다(정책 없음) — 모두 위 함수로만.
--   교적 매칭키가 바뀌면 rekey_member_more 가 member_key 칸을 보고 함께 옮긴다.
--
--  [되돌리기 — DROP 대신 닫기]
--   update public.ss_game_config set is_open = false;          -- 화면과 지급이 바로 멈춘다
--   더 되돌리려면 표 이름에 _archived 를 붙여 RENAME 하고, 화면(ss-game.html)의 들어가는 단추를 뺀다. 나간 달란트 기록은 그대로 둔다.
--  여러 번 실행해도 안전.
-- ============================================================
begin;

create table if not exists public.ss_game_config (
  id         integer primary key default 1 check (id = 1),
  is_open    boolean not null default false,
  week_max   integer not null default 10 check (week_max between 0 and 100),
  updated_at timestamptz not null default now()
);
insert into public.ss_game_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.ss_games (
  id      text primary key,
  title   text not null,
  amount  integer not null default 2 check (amount between 0 and 50),
  min_sec integer not null default 10,
  active  boolean not null default true,
  sort    integer not null default 0
);
insert into public.ss_games (id, title, min_sec, sort) values
  ('pairs',  '말씀 짝꿍',          12, 1),
  ('lamps',  '열두 등불',          15, 2),
  ('books',  '말씀 책장',          10, 3),
  ('wall',   '느헤미야 성벽 쌓기', 10, 4),
  ('david',  '다윗의 물맷돌',       8, 5)
on conflict (id) do nothing;

create table if not exists public.ss_game_progress (
  id         bigint generated always as identity primary key,
  member_key text not null,
  game_id    text not null references public.ss_games(id),
  stage      integer not null check (stage between 1 and 5),
  stars      integer not null check (stars between 1 and 3),
  updated_at timestamptz not null default now(),
  unique (member_key, game_id, stage)
);

create table if not exists public.ss_game_cards (
  id         bigint generated always as identity primary key,
  member_key text not null,
  card       text not null,
  got_at     timestamptz not null default now(),
  unique (member_key, card)
);

create table if not exists public.ss_game_plays (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null,
  member_key text not null,
  game_id    text not null references public.ss_games(id),
  stage      integer not null check (stage between 1 and 5),
  started_at timestamptz not null default now(),
  ended_at   timestamptz,
  stars      integer,
  week_start date,
  awarded    integer not null default 0
);
-- 한 어린이 · 한 게임 · 한 주에 지급은 한 번
create unique index if not exists ss_game_plays_award_idx on public.ss_game_plays (member_key, game_id, week_start) where awarded > 0;
create index if not exists ss_game_plays_week_idx on public.ss_game_plays (week_start) where ended_at is not null;
create index if not exists ss_game_plays_user_idx on public.ss_game_plays (user_id, started_at);

alter table public.ss_talents add column if not exists game_play_id uuid;
create unique index if not exists ss_talents_game_play_idx on public.ss_talents (game_play_id) where game_play_id is not null;

alter table public.ss_game_config   enable row level security;
alter table public.ss_games         enable row level security;
alter table public.ss_game_progress enable row level security;
alter table public.ss_game_cards    enable row level security;
alter table public.ss_game_plays    enable row level security;
revoke all on public.ss_game_config, public.ss_games, public.ss_game_progress, public.ss_game_cards, public.ss_game_plays from anon, authenticated;

-- ── 안에서만 쓰는 함수 ──
create or replace function public.ss_game_admin()
returns boolean language sql security definer stable
set search_path = public as $$
  select exists(select 1 from public.admins a where a.uid = auth.uid())
$$;

-- 이 계정으로 할 수 있는 어린이: 학생 계정은 본인만(배우자 키 · 형제는 뺀다), 보호자 계정은 자녀
create or replace function public.ss_game_players()
returns table (member_key text, name text, self boolean)
language sql security definer stable
set search_path = public as $$
  select g.member_key, g.name, true
    from public.member_links l join public.gyojeok g on g.member_key = l.member_key
   where l.user_id = auth.uid() and l.member_status = '정회원'
     and g.ss_role = any (public.ss_student_roles()) and coalesce(g.member_key, '') <> ''
  union all
  select c.member_key, c.name, false from public.ss_my_children() c
   where exists (select 1 from public.member_links l where l.user_id = auth.uid() and l.member_status = '정회원')
     and not exists (select 1 from public.member_links l join public.gyojeok g on g.member_key = l.member_key
                      where l.user_id = auth.uid() and g.ss_role = any (public.ss_student_roles()))
$$;

create or replace function public.ss_game_week_sum(p_member text, p_week date)
returns integer language sql security definer stable
set search_path = public as $$
  select coalesce(sum(p.awarded), 0)::int from public.ss_game_plays p where p.member_key = p_member and p.week_start = p_week
$$;
revoke all on function public.ss_game_admin() from public, anon, authenticated;
revoke all on function public.ss_game_players() from public, anon, authenticated;
revoke all on function public.ss_game_week_sum(text, date) from public, anon, authenticated;

-- ── 첫 화면 ──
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
    'week_start', v_week, 'week_max', c.week_max,
    'games', (select json_agg(json_build_object('id', g.id, 'title', g.title, 'amount', g.amount, 'active', g.active) order by g.sort) from public.ss_games g),
    'players', (select coalesce(json_agg(json_build_object('key', k.member_key, 'name', k.name, 'self', k.self,
        'stars', (select coalesce(json_object_agg(s.game_id, s.j), '{}'::json) from (
                    select p.game_id, json_object_agg(p.stage, p.stars) j from public.ss_game_progress p where p.member_key = k.member_key group by p.game_id) s),
        'cards', (select coalesce(json_agg(d.card order by d.id), '[]'::json) from public.ss_game_cards d where d.member_key = k.member_key),
        'done',  (select coalesce(json_agg(p.game_id), '[]'::json) from public.ss_game_plays p where p.member_key = k.member_key and p.week_start = v_week and p.awarded > 0),
        'earned', public.ss_game_week_sum(k.member_key, v_week)) order by k.self desc), '[]'::json) from public.ss_game_players() k),
    -- 모두가 이번 주에 모은 별(이름 없이 합계만)
    'together', (select coalesce(sum(p.stars), 0) from public.ss_game_plays p where p.week_start = v_week and p.ended_at is not null)
  );
end $$;

-- ── 한 판 시작 ──
create or replace function public.ss_game_start(p_game text, p_stage integer, p_member text)
returns uuid language plpgsql security definer
set search_path = public as $$
declare v_id uuid;
begin
  if not public.ss_growth_viewer() then raise exception '교인만 할 수 있습니다.' using errcode = '42501'; end if;
  if not exists (select 1 from public.ss_game_config where is_open) and not public.ss_game_admin() then
    raise exception '아직 열리지 않았습니다.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ss_game_players() k where k.member_key = p_member) then
    raise exception '본인이나 자녀만 고를 수 있습니다.' using errcode = '42501';
  end if;
  if p_stage is null or p_stage not between 1 and 5 or not exists (select 1 from public.ss_games where id = p_game and active) then
    raise exception '없는 게임입니다.';
  end if;
  if p_stage > 1 and not exists (select 1 from public.ss_game_progress where member_key = p_member and game_id = p_game and stage = p_stage - 1) then
    raise exception '앞 단계를 먼저 마쳐 주세요.';
  end if;
  if (select count(*) from public.ss_game_plays where user_id = auth.uid() and started_at > now() - interval '1 day') >= 300 then
    raise exception '오늘은 많이 했어요. 내일 또 만나요!';
  end if;
  insert into public.ss_game_plays (user_id, member_key, game_id, stage) values (auth.uid(), p_member, p_game, p_stage) returning id into v_id;
  return v_id;
end $$;

-- ── 한 판 마침(이겼을 때만 부른다) ──
create or replace function public.ss_game_finish(p_play uuid, p_stars integer, p_card text default null)
returns json language plpgsql security definer
set search_path = public as $$
declare r record; g record; c record; v_week date := public.ss_week_start(public.kst_today()); v_give integer := 0; v_why text := ''; v_name text; v_sum integer;
begin
  select * into r from public.ss_game_plays where id = p_play and user_id = auth.uid() for update;
  if not found or r.ended_at is not null then raise exception '이미 끝난 판입니다.'; end if;
  select k.name into v_name from public.ss_game_players() k where k.member_key = r.member_key;
  if v_name is null then raise exception '본인이나 자녀만 할 수 있습니다.' using errcode = '42501'; end if;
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
  return json_build_object('ok', true, 'awarded', v_give, 'why', v_why, 'earned', v_sum + v_give, 'week_max', c.week_max);
end $$;

-- ── 관리자: 열고 닫기 / 교사단: 게임마다 달란트 양과 쉬기 ──
create or replace function public.ss_game_open(p_open boolean)
returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if not public.ss_game_admin() then raise exception '관리자만 할 수 있습니다.' using errcode = '42501'; end if;
  update public.ss_game_config set is_open = coalesce(p_open, false), updated_at = now() where id = 1;
  return coalesce(p_open, false);
end $$;

create or replace function public.ss_game_set(p_game text, p_amount integer, p_active boolean)
returns void language plpgsql security definer
set search_path = public as $$
begin
  if not public.is_ss_teacher() then raise exception '교사단만 할 수 있습니다.' using errcode = '42501'; end if;
  if p_amount is null or p_amount not between 0 and 50 then raise exception '달란트는 0에서 50 사이로 적어 주세요.'; end if;
  update public.ss_games set amount = p_amount, active = coalesce(p_active, true) where id = p_game;
end $$;

revoke all on function public.ss_game_home() from public, anon;
revoke all on function public.ss_game_start(text, integer, text) from public, anon;
revoke all on function public.ss_game_finish(uuid, integer, text) from public, anon;
revoke all on function public.ss_game_open(boolean) from public, anon;
revoke all on function public.ss_game_set(text, integer, boolean) from public, anon;
grant execute on function public.ss_game_home() to authenticated;
grant execute on function public.ss_game_start(text, integer, text) to authenticated;
grant execute on function public.ss_game_finish(uuid, integer, text) to authenticated;
grant execute on function public.ss_game_open(boolean) to authenticated;
grant execute on function public.ss_game_set(text, integer, boolean) to authenticated;

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20270102_1300_ss_word_game.sql')
  on conflict (file) do update set applied_at = now();

commit;
