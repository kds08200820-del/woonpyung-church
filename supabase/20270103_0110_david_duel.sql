-- ============================================================
--  다윗의 돌 던지기 대결 — 레벨 · 가진 무기 · 게임 머니로 사기 (2027-01-03 담임목사 지시)
--   · 무기 · 돌은 레벨이 되면 그냥 받고, 게임 머니를 내면 먼저 산다. 산 것은 게임 머니로 단계를 올린다
--   · 값은 js/david-duel-data.js 와 같다(이 파일의 duel_items 는 그 파일에서 만들어 낸 것)
--   · 이기면 게임 머니: 혼자 하기에서 처음 이긴 상대 10(골리앗 50), 다시 이긴 상대 2데나리온(하루 20까지). 방에서 겨룬 것은 경험만
--   · 게임으로 진짜 달란트는 늘지 않는다
--  [먼저 실행할 것] 20270103_0100_play_wallet.sql
--  [표] duel_items · duel_players · duel_owned   [함수] duel_home · duel_buy · duel_result · (안에서만) duel_level · duel_json
--  [되돌리기] drop function if exists public.duel_home(), public.duel_buy(text, text, text, integer), public.duel_result(text, integer, text, integer),
--     public.duel_json(text), public.duel_level(integer);
--   alter table public.duel_items rename to duel_items_archived; alter table public.duel_players rename to duel_players_archived;
--   alter table public.duel_owned rename to duel_owned_archived;
--  여러 번 실행해도 안전.
-- ============================================================
begin;

create table if not exists public.duel_items (
  kind text not null check (kind in ('w', 's', 'g')), id text not null, name text not null,
  free_level int not null, cost int not null, up int[] not null, primary key (kind, id)
);
insert into public.duel_items (kind, id, name, free_level, cost, up) values
  ('w', 'sling1', '목동의 물매', 1, 0, '{2,3,5,8}'),
  ('w', 'sling2', '양털 물매', 2, 10, '{2,3,5,8}'),
  ('w', 'sling3', '가죽 물매', 3, 12, '{2,4,6,9}'),
  ('w', 'sling4', '긴 줄 물매', 4, 15, '{3,4,6,9}'),
  ('w', 'sling5', '막대 물매', 6, 20, '{3,5,7,10}'),
  ('w', 'shot1', '나무 새총', 3, 13, '{2,4,6,9}'),
  ('w', 'shot2', '올리브나무 새총', 5, 18, '{3,5,7,10}'),
  ('w', 'shot3', '청동 새총', 8, 25, '{4,6,8,12}'),
  ('w', 'shot4', '쌍줄 새총', 10, 30, '{4,6,9,13}'),
  ('w', 'cat1', '나무 투석기', 9, 28, '{4,6,9,13}'),
  ('w', 'cat2', '망대 투석기', 12, 35, '{5,8,11,15}'),
  ('w', 'can1', '작은 대포', 13, 38, '{5,8,11,16}'),
  ('w', 'can2', '청동 대포', 16, 45, '{6,9,13,18}'),
  ('w', 'can3', '사자 대포', 20, 50, '{8,12,16,22}'),
  ('s', 'pebble', '조약돌', 1, 0, '{1,2,3,5}'),
  ('s', 'brook', '시냇돌', 1, 0, '{1,2,3,5}'),
  ('s', 'fist', '주먹돌', 2, 10, '{1,2,4,6}'),
  ('s', 'big', '큰 돌', 5, 15, '{2,3,5,8}'),
  ('s', 'rock', '바위', 9, 23, '{3,5,7,10}'),
  ('s', 'sharp', '모난 돌', 4, 13, '{2,3,4,7}'),
  ('s', 'roll', '구르는 돌', 4, 13, '{2,3,4,7}'),
  ('s', 'hop', '통통돌', 3, 11, '{1,2,4,6}'),
  ('s', 'twin', '쌍둥이돌', 5, 14, '{2,3,4,7}'),
  ('s', 'five', '다섯 시냇돌', 11, 26, '{3,5,7,10}'),
  ('s', 'flint', '부싯돌', 6, 17, '{2,3,5,8}'),
  ('s', 'mud', '진흙덩이', 2, 10, '{1,2,3,5}'),
  ('s', 'dust', '모래주머니', 5, 14, '{2,3,4,7}'),
  ('s', 'salt', '소금돌', 6, 15, '{2,3,5,8}'),
  ('s', 'feather', '깃털돌', 3, 11, '{1,2,4,6}'),
  ('s', 'iron', '쇠돌', 8, 21, '{2,4,6,9}'),
  ('s', 'mole', '두더지돌', 7, 18, '{2,4,5,8}'),
  ('s', 'hail', '우박돌', 12, 30, '{3,5,8,11}'),
  ('s', 'horn', '나팔돌', 7, 18, '{2,4,5,8}'),
  ('s', 'spring', '샘물 한 모금', 4, 13, '{2,3,4,7}'),
  ('g', 'vest', '목동의 옷', 1, 0, '{3,4,6,9,13}'),
  ('g', 'shoes', '들판 신발', 1, 0, '{2,3,4,6,9}'),
  ('g', 'shield', '나무 방패', 1, 0, '{3,5,7,10,14}'),
  ('g', 'staff', '목동의 지팡이', 1, 0, '{2,3,4,6,9}'),
  ('g', 'bag', '돌 주머니', 1, 0, '{5,8,12,17,24}'),
  ('g', 'eye', '밝은 눈', 1, 0, '{2,3,5,7,10}')
on conflict (kind, id) do update set name = excluded.name, free_level = excluded.free_level, cost = excluded.cost, up = excluded.up;

create table if not exists public.duel_players (
  member_key text primary key, xp int not null default 0, clear int not null default 0, wins int not null default 0,
  last_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.duel_owned (
  member_key text not null, kind text not null, item text not null, lv int not null default 0,
  updated_at timestamptz not null default now(), primary key (member_key, kind, item)
);
alter table public.duel_items enable row level security;
alter table public.duel_players enable row level security;
alter table public.duel_owned enable row level security;
revoke all on table public.duel_items, public.duel_players, public.duel_owned from anon, authenticated;

-- 경험치로 레벨 셈(js/david-duel.js 의 level 과 같다)
create or replace function public.duel_level(p_xp integer)
returns integer language plpgsql immutable set search_path = public as $$
declare l int := 1; n int := 60; x int := p_xp;
begin
  while x >= n and l < 30 loop x := x - n; l := l + 1; n := 60 + l * 14; end loop;
  return l;
end $$;

-- 한 사람의 모습: 산 것과 레벨로 받은 것을 합친다
create or replace function public.duel_json(p_member text)
returns json language sql security definer stable set search_path = public as $$
  with p as (select coalesce(max(xp), 0) xp, coalesce(max(clear), 0) clear, coalesce(max(wins), 0) wins from public.duel_players where member_key = p_member),
  o as (select i.kind, i.id, coalesce(d.lv, 0) lv from public.duel_items i cross join p
          left join public.duel_owned d on d.member_key = p_member and d.kind = i.kind and d.item = i.id
         where d.lv is not null or (i.kind <> 'g' and i.free_level <= public.duel_level(p.xp)))
  select json_build_object('key', p_member, 'xp', p.xp, 'clear', p.clear, 'win', p.wins,
    'money', coalesce((select w.money from public.play_wallets w where w.member_key = p_member), 0),
    'w', (select coalesce(json_object_agg(id, lv), '{}'::json) from o where kind = 'w'),
    's', (select coalesce(json_object_agg(id, lv), '{}'::json) from o where kind = 's'),
    'g', (select coalesce(json_object_agg(id, lv), '{}'::json) from o where kind = 'g')) from p
$$;
revoke all on function public.duel_level(integer), public.duel_json(text) from public, anon, authenticated;

create or replace function public.duel_home()
returns json language plpgsql security definer stable set search_path = public as $$
begin
  if not public.ss_growth_viewer() then raise exception '교인만 볼 수 있습니다.' using errcode = '42501'; end if;
  return json_build_object('money_name', (select c.money_name from public.play_shop_config c where c.id = 1),
    'players', (select coalesce(json_agg(json_build_object('key', k.member_key, 'name', k.name, 'self', k.self, 'save', public.duel_json(k.member_key)) order by k.self desc, k.name), '[]'::json)
            from public.ss_game_players() k));
end $$;

-- 사기 · 키우기. p_to = 되려는 단계(0 = 새로 사기). 두 번 눌러도 한 번만 산다
create or replace function public.duel_buy(p_member text, p_kind text, p_item text, p_to integer)
returns json language plpgsql security definer set search_path = public as $$
declare i public.duel_items; v_lv int; v_cost int;
begin
  if not public.play_is_mine(p_member) then raise exception '본인이나 자녀의 것만 살 수 있습니다.' using errcode = '42501'; end if;
  select * into i from public.duel_items where kind = p_kind and id = p_item;
  if not found then raise exception '없는 물건입니다.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('play_wallet:' || p_member));
  select lv into v_lv from public.duel_owned where member_key = p_member and kind = p_kind and item = p_item;
  if v_lv is null and (p_kind = 'g' or i.free_level <= public.duel_level(coalesce((select xp from public.duel_players where member_key = p_member), 0))) then v_lv := 0; end if;
  if p_to is distinct from coalesce(v_lv + 1, 0) then raise exception '이미 산 것입니다. 화면을 다시 열어 주세요.' using errcode = 'P0001'; end if;
  if p_to > coalesce(array_length(i.up, 1), 0) then raise exception '끝까지 키웠습니다.' using errcode = 'P0001'; end if;
  v_cost := case when p_to = 0 then i.cost else i.up[p_to] end;
  perform public.play_money_add(p_member, -v_cost, 'david', p_kind || ':' || p_item || ':' || p_to);
  insert into public.duel_owned (member_key, kind, item, lv) values (p_member, p_kind, p_item, p_to)
    on conflict (member_key, kind, item) do update set lv = excluded.lv, updated_at = now();
  return public.duel_json(p_member);
end $$;

-- 한 판 끝. p_foe = 혼자 하기 상대 번호(0~11), 방에서 겨룬 것은 null. p_end = win | lose | draw
create or replace function public.duel_result(p_member text, p_foe integer, p_end text, p_hits integer)
returns json language plpgsql security definer set search_path = public as $$
declare p public.duel_players; v_xp int; v_money int := 0; v_today int; v_first boolean := false;
begin
  if not public.play_is_mine(p_member) then raise exception '본인이나 자녀의 기록만 남길 수 있습니다.' using errcode = '42501'; end if;
  if p_end not in ('win', 'lose', 'draw') or p_foe not between 0 and 11 then raise exception '잘못된 기록입니다.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('play_wallet:' || p_member));
  insert into public.duel_players (member_key) values (p_member) on conflict do nothing;
  select * into p from public.duel_players where member_key = p_member;
  if p_foe > p.clear then raise exception '아직 열리지 않은 상대입니다.' using errcode = 'P0001'; end if;
  if p.last_at > now() - interval '20 seconds' then raise exception '시간이 맞지 않아 저장하지 않았습니다.' using errcode = 'P0001'; end if;
  v_xp := case when p_end = 'win' then 50 else 18 end + least(greatest(coalesce(p_hits, 0), 0), 12) * 4;
  if p_end = 'win' then
    v_first := p_foe is not null and p_foe = p.clear;
    if v_first then v_money := case when p_foe = 11 then 50 else 10 end;
    else
      select coalesce(sum(delta), 0) into v_today from public.play_money_log where member_key = p_member and log_date = public.kst_today() and kind = 'david' and ref = 'win';
      v_money := least(case when p_foe is null then 0 else 2 end, greatest(0, 20 - v_today));
    end if;
  end if;
  update public.duel_players set xp = xp + v_xp, wins = wins + (p_end = 'win')::int, clear = clear + v_first::int, last_at = now() where member_key = p_member;
  if v_money > 0 then perform public.play_money_add(p_member, v_money, 'david', case when v_first then 'first:' || p_foe else 'win' end); end if;
  return json_build_object('xp', v_xp, 'money', v_money, 'save', public.duel_json(p_member));
end $$;

revoke all on function public.duel_home(), public.duel_buy(text, text, text, integer), public.duel_result(text, integer, text, integer) from public, anon;
grant execute on function public.duel_home(), public.duel_buy(text, text, text, integer), public.duel_result(text, integer, text, integer) to authenticated;
notify pgrst, 'reload schema';
insert into public.schema_log(file) values ('20270103_0110_david_duel.sql') on conflict (file) do update set applied_at = now();
commit;
