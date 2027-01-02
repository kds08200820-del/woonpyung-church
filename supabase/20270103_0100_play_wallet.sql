-- ============================================================
--  성경 놀이터 게임 머니 지갑 · 달란트로 게임 머니 사기 (2027-01-03 담임목사: "달란트로 게임 머니를 살 수 있게", "그 놀이터에서 결제",
--   "하루에 10달란트까지", "결제는 1달란트씩", "데나리온으로", "1달란트에 100데나리온", 참가비 1데나리온)
--   · 게임 머니는 놀이터의 모든 게임이 함께 쓰는 지갑 하나. 게임 머니를 달란트로 되바꾸지는 않는다
--   · 한 번에 1달란트 = 100데나리온, 한 사람 하루 10달란트까지(한국 날짜). 이름과 값은 play_shop_config 한 줄에서 바꾼다. 사는 화면은 달란트 마켓
--   · 달란트를 내는 사람: 말씀 게임에서 달란트를 받는 사람과 같다(ss_game_gets — 주일학교 학생). 본인 계정이나 부모 계정으로(ss_game_players)
--   · 낸 달란트는 ss_talents 에 -1 한 줄. 정원 마이월렛은 이 줄을 그대로 따라간다(garden_candidates_v2)
--     쓸 수 있는 달란트 = ss_talents 합계 - 정원에서 이미 쓴 것(정원에서 따로 받은 것으로 메우고 남은 만큼)
--   · 이유 글에 '출석'이라는 낱말을 쓰지 않는다(ss_talent_attend)
--  [먼저 실행할 것] 20270102_1500_ss_game_clear.sql · 20261023_1500_garden_wallet_shop.sql
--  [표] play_shop_config · play_wallets · play_money_log   [함수] play_shop_home · play_shop_buy · (안에서만) play_is_mine · play_talents_left · play_money_add · play_entry_pay
--  [되돌리기] 표는 지우지 않고 이름만 바꾼다. 이미 바꾼 달란트 줄(ss_talents)은 그대로 둔다
--   drop function if exists public.play_shop_home(), public.play_shop_buy(text), public.play_money_add(text, integer, text, text), public.play_entry_pay(text, text, text),
--     public.play_talents_left(text), public.play_is_mine(text);
--   alter table public.play_shop_config rename to play_shop_config_archived; alter table public.play_wallets rename to play_wallets_archived;
--   alter table public.play_money_log rename to play_money_log_archived;
--  잠깐 멈추기: update public.play_shop_config set is_open = false;
--  여러 번 실행해도 안전.
-- ============================================================
begin;

create table if not exists public.play_shop_config (
  id int primary key default 1 check (id = 1),
  is_open boolean not null default true,
  money_name text not null default '데나리온',      -- 화면에 보이는 이름
  money_per_talent int not null default 100 check (money_per_talent > 0),
  day_max int not null default 10 check (day_max >= 0)
);
alter table public.play_shop_config add column if not exists entry_fee int not null default 1 check (entry_fee >= 0);   -- 방에서 겨룰 때 한 판 참가비(한 사람)
alter table public.play_shop_config add column if not exists money_name text not null default '데나리온';
insert into public.play_shop_config (id) values (1) on conflict do nothing;

create table if not exists public.play_wallets (
  member_key text primary key,
  money int not null default 0 check (money >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.play_money_log (
  id bigint generated always as identity primary key,
  member_key text not null,
  delta int not null,                       -- 받음(+) / 씀(-)
  kind text not null,                       -- shop = 달란트로 산 것, 그 밖은 게임 이름(david …)
  ref text not null default '',
  talent int not null default 0,            -- 낸 달란트
  talent_id bigint,                         -- ss_talents.id
  log_date date not null,
  by_user uuid,
  created_at timestamptz not null default now()
);
create index if not exists play_money_log_day_idx on public.play_money_log (member_key, log_date, kind);

alter table public.play_shop_config enable row level security;   -- 정책 없음 = 함수로만
alter table public.play_wallets enable row level security;
alter table public.play_money_log enable row level security;
revoke all on table public.play_shop_config, public.play_wallets, public.play_money_log from anon, authenticated;

-- 이 계정으로 놀 수 있는 사람인가(본인 또는 자녀)
create or replace function public.play_is_mine(p_member text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.ss_game_players() k where k.member_key = p_member)
$$;

-- 쓸 수 있는 달란트
create or replace function public.play_talents_left(p_member text)
returns integer language sql security definer stable set search_path = public as $$
  select greatest(0, floor(
      (select coalesce(sum(t.amount), 0) from public.ss_talents t where t.member_key = p_member)
    + least(0, (select coalesce(sum(l.talent), 0) from public.garden_ledger l
                 where l.kind <> 'ss_talent' and l.user_id in (select m.user_id from public.member_links m where m.member_key = p_member)))))::int
$$;

-- 지갑에 넣고 빼기(다른 게임의 함수가 부른다). 모자라면 오류
create or replace function public.play_money_add(p_member text, p_delta integer, p_kind text, p_ref text)
returns integer language plpgsql security definer set search_path = public as $$
declare v int;
begin
  perform pg_advisory_xact_lock(hashtext('play_wallet:' || p_member));
  insert into public.play_wallets (member_key) values (p_member) on conflict do nothing;
  select money into v from public.play_wallets where member_key = p_member;
  if v + p_delta < 0 then raise exception '데나리온이 모자랍니다.' using errcode = 'P0001'; end if;
  update public.play_wallets set money = money + p_delta, updated_at = now() where member_key = p_member returning money into v;
  insert into public.play_money_log (member_key, delta, kind, ref, log_date, by_user)
    values (p_member, p_delta, p_kind, coalesce(p_ref, ''), public.kst_today(), auth.uid());
  return v;
end $$;
-- 방에서 겨루는 한 판의 참가비. 방을 시작하는 서버 함수가 두 사람 것을 함께 부른다(구경 · 혼자 하기는 부르지 않는다).
--   달란트를 쓰지 않는 사람(어른)은 내지 않는다.
--   같은 판(p_round)은 여러 번 불러도 한 번만 낸다. 모자라면 오류라 판이 시작되지 않는다. 이긴 사람에게 몰아주지 않는다
create or replace function public.play_entry_pay(p_member text, p_game text, p_round text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_fee int;
begin
  perform pg_advisory_xact_lock(hashtext('play_wallet:' || p_member));
  select entry_fee into v_fee from public.play_shop_config where id = 1;
  if v_fee = 0 or not public.ss_game_gets(p_member) or exists (select 1 from public.play_money_log where member_key = p_member and kind = p_game and ref = 'entry:' || p_round) then
    return coalesce((select money from public.play_wallets where member_key = p_member), 0);
  end if;
  return public.play_money_add(p_member, -v_fee, p_game, 'entry:' || p_round);
end $$;
revoke all on function public.play_entry_pay(text, text, text), public.play_is_mine(text), public.play_talents_left(text), public.play_money_add(text, integer, text, text) from public, anon, authenticated;

-- 사는 곳(달란트 마켓)에 보일 것
create or replace function public.play_shop_home()
returns json language plpgsql security definer stable set search_path = public as $$
declare c public.play_shop_config;
begin
  if not public.ss_growth_viewer() then raise exception '교인만 볼 수 있습니다.' using errcode = '42501'; end if;
  select * into c from public.play_shop_config where id = 1;
  return json_build_object('open', c.is_open, 'money_name', c.money_name, 'rate', c.money_per_talent, 'day_max', c.day_max, 'entry_fee', c.entry_fee,
    'players', (select coalesce(json_agg(json_build_object(
        'key', k.member_key, 'name', k.name, 'self', k.self, 'gets', public.ss_game_gets(k.member_key),
        'talents', case when public.ss_game_gets(k.member_key) then public.play_talents_left(k.member_key) else 0 end,
        'today', (select coalesce(sum(g.talent), 0) from public.play_money_log g where g.member_key = k.member_key and g.log_date = public.kst_today() and g.kind = 'shop'),
        'money', coalesce((select w.money from public.play_wallets w where w.member_key = k.member_key), 0)) order by k.self desc, k.name), '[]'::json)
      from public.ss_game_players() k));
end $$;

-- 1달란트로 게임 머니 사기
create or replace function public.play_shop_buy(p_member text)
returns json language plpgsql security definer set search_path = public as $$
declare c public.play_shop_config; v_today int; v_money int; v_tid bigint; v_left int; v_name text;
begin
  if not public.play_is_mine(p_member) then raise exception '본인이나 자녀의 지갑만 쓸 수 있습니다.' using errcode = '42501'; end if;
  if not public.ss_game_gets(p_member) then raise exception '주일학교 학생만 달란트로 살 수 있습니다.' using errcode = '42501'; end if;
  select * into c from public.play_shop_config where id = 1;
  if not c.is_open then raise exception '게임 머니 사기를 잠시 쉽니다.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('play_wallet:' || p_member));
  select coalesce(sum(talent), 0) into v_today from public.play_money_log where member_key = p_member and log_date = public.kst_today() and kind = 'shop';
  if v_today >= c.day_max then raise exception '오늘은 %달란트를 모두 썼습니다.', c.day_max using errcode = 'P0001'; end if;
  v_left := public.play_talents_left(p_member);
  if v_left < 1 then raise exception '달란트가 모자랍니다.' using errcode = 'P0001'; end if;
  select g.name into v_name from public.gyojeok g where g.member_key = p_member limit 1;
  insert into public.ss_talents (member_key, child_name, amount, reason, talent_date, created_by)
    values (p_member, v_name, -1, c.money_name || ' ' || c.money_per_talent || ' 사기', public.kst_today(), '성경 놀이터') returning id into v_tid;
  v_money := public.play_money_add(p_member, c.money_per_talent, 'shop', '');
  update public.play_money_log set talent = 1, talent_id = v_tid
   where id = (select max(id) from public.play_money_log where member_key = p_member and kind = 'shop');
  return json_build_object('money', v_money, 'talents', v_left - 1, 'today', v_today + 1);
end $$;

revoke all on function public.play_shop_home(), public.play_shop_buy(text) from public, anon;
grant execute on function public.play_shop_home(), public.play_shop_buy(text) to authenticated;
notify pgrst, 'reload schema';
insert into public.schema_log(file) values ('20270103_0100_play_wallet.sql') on conflict (file) do update set applied_at = now();
commit;
