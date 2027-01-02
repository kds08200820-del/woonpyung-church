-- ============================================================
--  성경 놀이터 — 방 개설 · 참여 · 구경 · 채팅 · 이긴 횟수 (2027-01-02 담임목사 지시)
--   「놀이터에 모이면 방을 개설하고 아무나 개설을 해. 누구든지 들어와서 하고 싶은 게임을 같이 참여하는 거지」
--   · 들어오는 사람: 말씀 게임과 같다 — ss_growth_viewer() 이고 ss_game_config 가 열려 있을 때(관리자는 늘)
--   · 누구로 하는가: ss_game_players() — 본인 또는 자녀. 이름은 늘 교적 이름(스스로 지어 쓰지 못한다)
--   · 게임 속 움직임은 표에 남기지 않는다. 두 기기가 Realtime 비공개 채널 'play:방코드' 로 주고받고,
--     듣기는 그 방에 들어온 사람만, 보내기는 겨루는 두 사람만 할 수 있다(realtime.messages 정책 두 개).
--   · 이기고 진 것: 진 사람이 알리면 바로 적는다. 이긴 사람의 말은 상대가 나갔거나 25초 넘게 소식이 없을 때만 받는다.
--     순위는 30초 넘게 한 판만, 같은 상대에게 이긴 것은 하루 세 번까지만 센다.
--   · 채팅: 서버가 낱말과 번호를 거르고 이름을 붙여 보낸다. 우리 표에는 남기지 않는다(Realtime 이 사흘 안팎 뒤 스스로 비운다).
--   · 달란트는 나가지 않는다.
--
--  [만드는 것]
--   표   play_games(겨루는 게임) · play_rooms(방) · play_seats(자리) · play_results(한 사람 한 판 결과)
--   함수 play_home() · play_open() · play_enter() · play_beat() · play_leave() · play_round() · play_done() · play_say() · play_ranks()
--        안에서만: play_gate() · play_name() · play_unkind() · play_ping() · play_room_json() / 정책에서만: play_can()
--   새 게임은 play_games 에 한 줄 더하면 놀이터에 나온다.
--
--  [되돌리기 — DROP 대신 닫기]
--   update public.play_games set active = false;   -- 놀이터에서 방을 열 수 없게 된다(혼자 하기는 그대로)
--   더 되돌리려면 표 이름에 _archived 를 붙여 RENAME 하고 화면의 「둘이 겨루기」를 뺀다.
--  여러 번 실행해도 안전.
-- ============================================================
begin;

create table if not exists public.play_games (
  id      text primary key check (id ~ '^[a-z0-9]{2,20}$'),
  title   text not null,
  info    jsonb not null default '{}'::jsonb,   -- page(게임 화면) · img · opts(개설 때 고르는 것) · titles([[이긴 횟수, 이름]])
  active  boolean not null default true,
  sort    integer not null default 0
);
insert into public.play_games (id, title, info, sort) values
  ('nehemiah2', '느헤미야 성벽 쌓기 시즌 2',
   '{"page":"nehemiah2.html","img":"images/ssgame/neh_cheer.webp","opts":["아이템전","실력전"],"titles":[[0,"일꾼"],[3,"석공"],[10,"문지기"],[25,"파수꾼"],[50,"총독"]]}', 1)
on conflict (id) do nothing;

create table if not exists public.play_rooms (
  code       text primary key check (code ~ '^[a-z0-9]{6}$'),
  game       text not null references public.play_games(id),
  opt        integer not null default 0,
  opened_by  uuid not null,
  opened_at  timestamptz not null default now(),
  closed_at  timestamptz,
  round      integer not null default 0,
  seed       integer not null default 0,
  round_at   timestamptz,
  done_at    timestamptz,
  draw_sid   text                                -- 비겼다고 먼저 알린 자리
);
create index if not exists play_rooms_open_idx on public.play_rooms (opened_at) where closed_at is null;
create index if not exists play_rooms_by_idx on public.play_rooms (opened_by, opened_at);

create table if not exists public.play_seats (
  id         bigint generated always as identity primary key,
  code       text not null references public.play_rooms(code),
  member_key text not null,
  user_id    uuid not null,
  sid        text not null default substr(md5(random()::text || clock_timestamp()::text), 1, 8),   -- 남에게 보이는 자리표(교적 키는 내보내지 않는다)
  name       text not null,
  role       text not null check (role in ('host', 'guest', 'watch', 'left')),
  in_round   integer not null default 0,         -- 마지막으로 겨룬 판 번호
  seen_at    timestamptz not null default now(),
  said_at    timestamptz,
  unique (code, member_key)
);
create unique index if not exists play_seats_two_idx on public.play_seats (code, role) where role in ('host', 'guest');
create index if not exists play_seats_user_idx on public.play_seats (user_id, code);

create table if not exists public.play_results (
  id         bigint generated always as identity primary key,
  code       text not null,
  round      integer not null,
  game       text not null,
  member_key text not null,
  result     text not null check (result in ('win', 'lose', 'draw')),
  foe_sid    text not null,
  foe_id     bigint,                             -- 상대 결과 줄의 id (교적 키가 바뀌어도 따라간다)
  sec        integer not null,
  ended_at   timestamptz not null default now(),
  unique (code, round, member_key)
);
create index if not exists play_results_rank_idx on public.play_results (game, ended_at) where result = 'win';

alter table public.play_games   enable row level security;
alter table public.play_rooms   enable row level security;
alter table public.play_seats   enable row level security;
alter table public.play_results enable row level security;
revoke all on public.play_games, public.play_rooms, public.play_seats, public.play_results from anon, authenticated;

-- ── 안에서만 쓰는 함수 ──
create or replace function public.play_gate()
returns void language plpgsql security definer stable
set search_path = public as $$
begin
  if not public.ss_growth_viewer() then raise exception '교인만 할 수 있습니다.' using errcode = '42501'; end if;
  if not exists (select 1 from public.ss_game_config where is_open) and not public.ss_game_admin() then
    raise exception '아직 열리지 않았습니다.' using errcode = '42501';
  end if;
end $$;

create or replace function public.play_name(p_member text)
returns text language plpgsql security definer stable
set search_path = public as $$
declare v text;
begin
  perform public.play_gate();
  select k.name into v from public.ss_game_players() k where k.member_key = p_member;
  if v is null then raise exception '본인이나 자녀만 고를 수 있습니다.' using errcode = '42501'; end if;
  return v;
end $$;

-- 걸리면 까닭을, 괜찮으면 빈 글을 돌려준다
create or replace function public.play_unkind(p text)
returns text language sql immutable
set search_path = public as $$
  select case
    when p ~* '((^|[^다])시[^가-힣]{0,3}[발팔벌]($|[^점사견전표음명령])|씨[^가-힣]{0,3}[발팔]($|[^라])|ㅅ[^가-힣ㄱ-ㅎ]{0,2}ㅂ|ㅂ[^가-힣ㄱ-ㅎ]{0,2}ㅅ|ㅈ[^가-힣ㄱ-ㅎ]{0,2}ㄹ|ㄲㅈ|병[^가-힣]{0,2}신($|[^도])|븅신|지[^가-힣]{0,2}랄|개[^가-힣]{0,2}[새세]끼|새끼|[좆좃]|존나|졸라|씹|썅|쌍[년놈]|미친|[년놈]아|닥쳐|꺼져|죽어라|죽을래|뒤져라|뒈[져지]|등신|찐따|멍청|바보|섹스|야동|f+u+c+k|sh[i1]t|b[i1]tch)'
      then '고운 말로 바꿔 주세요'
    when p ~ '[0-9][-0-9 .]{6,}[0-9]' or p ~* '(https?:|www[.]|[.](com|kr|net)|@|카톡 *(아이디|id)|오픈 *채팅)'
      then '전화번호나 주소는 적을 수 없습니다'
    else '' end
$$;

-- 방에 있는 기기들에게 알림. 신호가 막혀도 화면이 몇 초마다 다시 읽는다
create or replace function public.play_ping(p_code text, p_event text, p_body jsonb)
returns void language plpgsql security definer
set search_path = public as $$
begin
  execute 'select realtime.send($1, $2, $3, true)' using p_body, p_event, 'play:' || p_code;
exception when others then null;
end $$;

create or replace function public.play_room_json(p_code text)
returns jsonb language sql security definer stable
set search_path = public as $$
  select jsonb_build_object('code', r.code, 'game', r.game, 'opt', r.opt, 'closed', r.closed_at is not null,
    'round', r.round, 'seed', r.seed, 'done', r.done_at is not null,
    'seats', (select coalesce(jsonb_agg(jsonb_build_object('sid', s.sid, 'name', s.name, 'role', s.role) order by s.id), '[]'::jsonb)
                from public.play_seats s where s.code = r.code and (s.role in ('host', 'guest') or (s.role = 'watch' and s.seen_at > now() - interval '40 seconds'))))
    from public.play_rooms r where r.code = p_code
$$;

-- Realtime 정책이 부른다: 듣기는 방에 있는 사람, 보내기는 겨루는 두 사람
create or replace function public.play_can(p_topic text, p_send boolean)
returns boolean language sql security definer stable
set search_path = public as $$
  select exists (select 1 from public.play_seats s join public.play_rooms r on r.code = s.code
                  where p_topic = 'play:' || s.code and s.user_id = auth.uid() and r.closed_at is null
                    and (s.role in ('host', 'guest') or (s.role = 'watch' and not p_send)))
$$;

revoke all on function public.play_gate() from public, anon, authenticated;
revoke all on function public.play_name(text) from public, anon, authenticated;
revoke all on function public.play_unkind(text) from public, anon, authenticated;
revoke all on function public.play_ping(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.play_room_json(text) from public, anon, authenticated;
revoke all on function public.play_can(text, boolean) from public, anon;
grant execute on function public.play_can(text, boolean) to authenticated;

do $do$
begin
  if not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'play_listen') then
    create policy play_listen on realtime.messages for select to authenticated
      using (extension = 'broadcast' and (select realtime.topic()) like 'play:%' and (select public.play_can((select realtime.topic()), false)));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'play_send') then
    create policy play_send on realtime.messages for insert to authenticated
      with check (extension = 'broadcast' and (select realtime.topic()) like 'play:%' and (select public.play_can((select realtime.topic()), true)));
  end if;
end $do$;

-- ── 놀이터 첫 화면: 누구로 할지 · 게임 · 열린 방 ── (몇 초마다 다시 부른다)
create or replace function public.play_home()
returns jsonb language plpgsql security definer stable
set search_path = public as $$
begin
  perform public.play_gate();
  return jsonb_build_object(
    'players', (select coalesce(jsonb_agg(jsonb_build_object('key', k.member_key, 'name', k.name, 'self', k.self) order by k.self desc, k.name), '[]'::jsonb) from public.ss_game_players() k),
    'games', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'info', g.info) order by g.sort, g.id), '[]'::jsonb) from public.play_games g where g.active),
    'rooms', (select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) from (
        select r.opened_at at, jsonb_build_object('code', r.code, 'game', r.game, 'opt', r.opt, 'host', h.name,
                 'guest', (select s.name from public.play_seats s where s.code = r.code and s.role = 'guest' and s.seen_at > now() - interval '40 seconds'),
                 'watch', (select count(*) from public.play_seats s where s.code = r.code and s.role = 'watch' and s.seen_at > now() - interval '40 seconds')) j
          from public.play_rooms r join public.play_seats h on h.code = r.code and h.role = 'host'
         where r.closed_at is null and h.seen_at > now() - interval '40 seconds'
         order by r.opened_at desc limit 40) x));
end $$;

-- ── 방 개설 ──
create or replace function public.play_open(p_game text, p_opt integer, p_member text)
returns text language plpgsql security definer
set search_path = public as $$
declare v_name text := public.play_name(p_member); g record; v_code text;
begin
  select * into g from public.play_games where id = p_game and active;
  if not found then raise exception '없는 게임입니다.'; end if;
  if p_opt is null or p_opt < 0 or p_opt >= greatest(1, coalesce(jsonb_array_length(g.info -> 'opts'), 0)) then raise exception '고른 것이 올바르지 않습니다.'; end if;
  perform pg_advisory_xact_lock(hashtext('play_open'));
  if (select count(*) from public.play_rooms where opened_by = auth.uid() and opened_at > now() - interval '1 day') >= 100 then
    raise exception '오늘은 방을 많이 열었습니다. 내일 다시 열어 주세요.';
  end if;
  -- 이 사람이 열어 둔 방은 닫는다
  update public.play_rooms r set closed_at = now() from public.play_seats s
   where s.code = r.code and s.role = 'host' and s.member_key = p_member and r.closed_at is null;
  if (select count(*) from public.play_rooms r join public.play_seats h on h.code = r.code and h.role = 'host'
       where r.closed_at is null and h.seen_at > now() - interval '40 seconds') >= 40 then
    raise exception '지금은 방이 가득 찼습니다. 열린 방에 들어가 주세요.';
  end if;
  loop
    v_code := substr(md5(gen_random_uuid()::text), 1, 6);
    exit when not exists (select 1 from public.play_rooms where code = v_code);
  end loop;
  insert into public.play_rooms (code, game, opt, opened_by) values (v_code, p_game, p_opt, auth.uid());
  insert into public.play_seats (code, member_key, user_id, name, role) values (v_code, p_member, auth.uid(), v_name, 'host');
  return v_code;
end $$;

-- ── 들어가기 ── p_want: 'guest' 참여 · 'watch' 구경 · null 이미 앉은 자리로 다시(새로고침). 자리가 찼으면 구경으로 앉힌다
create or replace function public.play_enter(p_code text, p_member text, p_want text default null)
returns jsonb language plpgsql security definer
set search_path = public as $$
declare v_name text := public.play_name(p_member); r record; me record; g record; v_role text;
begin
  select * into r from public.play_rooms where code = p_code for update;
  if not found or r.closed_at is not null then raise exception '닫힌 방입니다.' using errcode = 'P0002'; end if;
  select * into me from public.play_seats where code = p_code and member_key = p_member;
  if me.role in ('host', 'guest') then v_role := me.role;
  elsif p_want is null then
    if me.role is null or me.role = 'left' then raise exception '놀이터에서 들어와 주세요.' using errcode = 'P0002'; end if;
    v_role := me.role;
  else
    if not exists (select 1 from public.play_seats where code = p_code and role = 'host' and seen_at > now() - interval '60 seconds') then
      raise exception '닫힌 방입니다.' using errcode = 'P0002';
    end if;
    v_role := 'watch';
    if p_want = 'guest' then
      select * into g from public.play_seats where code = p_code and role = 'guest';
      if g.id is not null and g.seen_at < now() - interval '40 seconds' then
        update public.play_seats set role = 'left' where id = g.id; g.id := null;
      end if;
      if g.id is null then v_role := 'guest'; end if;
    end if;
    if v_role = 'watch' and (select count(*) from public.play_seats where code = p_code and role = 'watch' and member_key <> p_member and seen_at > now() - interval '40 seconds') >= 20 then
      raise exception '구경하는 자리가 찼습니다.';
    end if;
  end if;
  insert into public.play_seats (code, member_key, user_id, name, role) values (p_code, p_member, auth.uid(), v_name, v_role)
  on conflict (code, member_key) do update set user_id = excluded.user_id, name = excluded.name, role = excluded.role, seen_at = now();
  perform public.play_ping(p_code, 'seats', '{}');
  return public.play_room_json(p_code) || jsonb_build_object('role', v_role, 'sid', (select sid from public.play_seats where code = p_code and member_key = p_member));
end $$;

-- 내 자리 찾기(이 계정이 앉은 것만)
create or replace function public.play_seat(p_code text, p_member text)
returns public.play_seats language plpgsql security definer stable
set search_path = public as $$
declare s public.play_seats;
begin
  select * into s from public.play_seats where code = p_code and member_key = p_member and user_id = auth.uid() and role <> 'left';
  if not found then raise exception '이 방에 들어와 있지 않습니다.' using errcode = '42501'; end if;
  return s;
end $$;
revoke all on function public.play_seat(text, text) from public, anon, authenticated;

-- ── 아직 있어요 ── 15초마다. p_hi: 막 이어졌으니 모두 지금 모습을 보내 달라고 부탁
create or replace function public.play_beat(p_code text, p_member text, p_hi boolean default false)
returns jsonb language plpgsql security definer
set search_path = public as $$
declare s public.play_seats := public.play_seat(p_code, p_member);
begin
  update public.play_seats set seen_at = now() where id = s.id;
  if p_hi then perform public.play_ping(p_code, 'seats', '{}'); end if;
  return public.play_room_json(p_code) || jsonb_build_object('role', s.role);
end $$;

create or replace function public.play_leave(p_code text, p_member text)
returns void language plpgsql security definer
set search_path = public as $$
declare s public.play_seats;
begin
  select * into s from public.play_seats where code = p_code and member_key = p_member and user_id = auth.uid() and role <> 'left';
  if not found then return; end if;
  perform 1 from public.play_rooms where code = p_code for update;
  if s.role = 'host' then update public.play_rooms set closed_at = now() where code = p_code and closed_at is null;
  else update public.play_seats set role = 'left' where id = s.id; end if;
  if s.role = 'host' then update public.play_seats set seen_at = now() - interval '1 hour' where id = s.id; end if;
  perform public.play_ping(p_code, 'seats', '{}');
end $$;

-- ── 판 시작 ── 방을 연 사람만. p_from: 지금 아는 판 번호(두 번 눌려도 한 판만 오른다)
create or replace function public.play_round(p_code text, p_member text, p_from integer)
returns jsonb language plpgsql security definer
set search_path = public as $$
declare s public.play_seats := public.play_seat(p_code, p_member); r record;
begin
  if s.role <> 'host' then raise exception '방을 연 사람만 시작할 수 있습니다.' using errcode = '42501'; end if;
  select * into r from public.play_rooms where code = p_code for update;
  if r.closed_at is not null then raise exception '닫힌 방입니다.' using errcode = 'P0002'; end if;
  if r.round = p_from then
    if not exists (select 1 from public.play_seats where code = p_code and role = 'guest' and seen_at > now() - interval '40 seconds') then raise exception '상대가 아직 없습니다.'; end if;
    update public.play_rooms set round = round + 1, seed = floor(random() * 2000000000)::int, round_at = now(), done_at = null, draw_sid = null where code = p_code returning * into r;
    update public.play_seats set in_round = r.round where code = p_code and role in ('host', 'guest');
    update public.play_seats set seen_at = now() where id = s.id;
    perform public.play_ping(p_code, 'round', jsonb_build_object('round', r.round, 'seed', r.seed));
  end if;
  return jsonb_build_object('round', r.round, 'seed', r.seed);
end $$;

-- ── 판 결과 ── 돌려주는 글: saved 적음 · wait 아직(이긴 쪽의 말은 상대가 사라진 뒤에) · old 지난 판
create or replace function public.play_done(p_code text, p_member text, p_round integer, p_result text)
returns text language plpgsql security definer
set search_path = public as $$
declare me record; foe record; r record; v_sec integer; v_me text; v_a bigint; v_b bigint;
begin
  perform public.play_gate();
  if p_result is null or p_result not in ('win', 'lose', 'draw') then raise exception '결과가 올바르지 않습니다.'; end if;
  select * into r from public.play_rooms where code = p_code for update;
  -- 나간 뒤(자리가 left)에도 자기 판의 결과는 알릴 수 있다
  select * into me from public.play_seats where code = p_code and member_key = p_member and user_id = auth.uid();
  if r.code is null or me.id is null then raise exception '이 방에 들어와 있지 않습니다.' using errcode = '42501'; end if;
  if r.round <> p_round or me.in_round <> p_round or p_round < 1 then return 'old'; end if;
  if r.done_at is not null then return 'saved'; end if;
  select * into foe from public.play_seats where code = p_code and in_round = p_round and id <> me.id limit 1;
  if foe.id is null then return 'old'; end if;
  if p_result = 'win' and foe.role in ('host', 'guest') and foe.seen_at > now() - interval '25 seconds' then return 'wait'; end if;
  if p_result = 'draw' and (r.draw_sid is null or r.draw_sid = me.sid) then
    update public.play_rooms set draw_sid = me.sid where code = p_code; return 'wait';   -- 두 사람이 모두 비겼다고 해야 비김
  end if;
  v_sec := least(extract(epoch from now() - r.round_at), 86400)::int; v_me := p_result;
  insert into public.play_results (code, round, game, member_key, result, foe_sid, sec) values (p_code, p_round, r.game, me.member_key, v_me, foe.sid, v_sec) returning id into v_a;
  insert into public.play_results (code, round, game, member_key, result, foe_sid, foe_id, sec)
  values (p_code, p_round, r.game, foe.member_key, case v_me when 'win' then 'lose' when 'lose' then 'win' else 'draw' end, me.sid, v_a, v_sec) returning id into v_b;
  update public.play_results set foe_id = v_b where id = v_a;
  update public.play_rooms set done_at = now() where code = p_code;
  return 'saved';
end $$;

-- ── 채팅 ──
create or replace function public.play_say(p_code text, p_member text, p_text text)
returns text language plpgsql security definer
set search_path = public as $$
declare s public.play_seats := public.play_seat(p_code, p_member); v text; v_bad text;
begin
  v := btrim(regexp_replace(regexp_replace(coalesce(p_text, ''), '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]', '', 'g'), ' +', ' ', 'g'));
  if v = '' then return ''; end if;
  if char_length(v) > 40 then return '40자까지 적을 수 있습니다'; end if;
  v_bad := public.play_unkind(v); if v_bad <> '' then return v_bad; end if;
  update public.play_seats set said_at = now(), seen_at = now() where id = s.id and (said_at is null or said_at < now() - interval '1.2 seconds');
  if not found then return '조금 천천히 보내 주세요'; end if;
  perform public.play_ping(p_code, 'say', jsonb_build_object('sid', s.sid, 'name', s.name, 'role', s.role, 'text', v));
  return '';
end $$;

-- ── 순위 ── 이긴 횟수. 30초 넘게 한 판만, 같은 상대에게 이긴 것은 하루 세 번까지
create or replace function public.play_ranks(p_game text)
returns jsonb language plpgsql security definer stable
set search_path = public as $$
begin
  perform public.play_gate();
  return (
    with w as (select a.member_key, row_number() over (partition by a.member_key, b.member_key, (a.ended_at at time zone 'Asia/Seoul')::date order by a.id) n
                 from public.play_results a join public.play_results b on b.id = a.foe_id
                where a.game = p_game and a.result = 'win' and a.sec >= 30 and a.member_key <> b.member_key),
         t as (select member_key, count(*)::int wins from w where n <= 3 group by member_key),
         k as (select t.*, rank() over (order by t.wins desc)::int rk, (select g.name from public.gyojeok g where g.member_key = t.member_key limit 1) nm from t),
         m as (select member_key from public.ss_game_players())
    select jsonb_build_object(
      'top',  coalesce((select jsonb_agg(jsonb_build_object('rank', q.rk, 'name', q.nm, 'wins', q.wins, 'me', q.member_key in (select member_key from m)) order by q.rk, q.nm) from (select * from k where nm is not null order by rk, nm limit 30) q), '[]'::jsonb),
      'mine', coalesce((select jsonb_agg(jsonb_build_object('rank', k.rk, 'name', k.nm, 'wins', k.wins) order by k.rk) from k join m using (member_key)), '[]'::jsonb)));
end $$;

do $do$
declare f text;
begin
  foreach f in array array['play_home()', 'play_open(text, integer, text)', 'play_enter(text, text, text)', 'play_beat(text, text, boolean)', 'play_leave(text, text)',
                           'play_round(text, text, integer)', 'play_done(text, text, integer, text)', 'play_say(text, text, text)', 'play_ranks(text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $do$;

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20270103_0010_playground.sql')
  on conflict (file) do update set applied_at = now();

commit;
