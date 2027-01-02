-- 놀이터 겨루기 참가비 (2027-01-03 담임목사 지시: 1달란트 = 100데나리온, 한 판에 한 사람 1데나리온)
--  먼저 실행: 20270103_0010_playground.sql, 20270103_0100_play_wallet.sql
--  [함수] play_round 만 바꾼다. 표는 그대로.
--   판이 실제로 시작되는 순간에 두 사람 것을 함께 낸다. 한 사람이라도 모자라면 아무도 내지 않고 판도 시작되지 않으며,
--   { short: ['host' 또는 'guest'] } 를 돌려주고 방에도 알린다. 구경 · 혼자 하기 · 달란트를 쓰지 않는 어른은 내지 않는다.
--   달란트 마켓이 닫혀 있으면(play_shop_config.is_open = false) 살 곳이 없으므로 아무도 내지 않는다.
-- 되돌리기: 20270103_0010_playground.sql 의 play_round 를 그대로 다시 실행. 참가비만 없애려면 update public.play_shop_config set entry_fee = 0 where id = 1;
begin;

create or replace function public.play_round(p_code text, p_member text, p_from integer)
returns jsonb language plpgsql security definer
set search_path = public as $$
declare s public.play_seats := public.play_seat(p_code, p_member); r record; p record; v_short text;
begin
  if s.role <> 'host' then raise exception '방을 연 사람만 시작할 수 있습니다.' using errcode = '42501'; end if;
  select * into r from public.play_rooms where code = p_code for update;
  if r.closed_at is not null then raise exception '닫힌 방입니다.' using errcode = 'P0002'; end if;
  if r.round = p_from then
    if not exists (select 1 from public.play_seats where code = p_code and role = 'guest' and seen_at > now() - interval '40 seconds') then raise exception '상대가 아직 없습니다.'; end if;
    if exists (select 1 from public.play_shop_config where id = 1 and is_open) then
      begin   -- 안에서 모자라면 먼저 낸 사람 것도 함께 되돌아간다. 늘 같은 차례로 내어 서로 기다리지 않게 한다
        for p in select member_key, role from public.play_seats where code = p_code and role in ('host', 'guest') order by member_key loop
          v_short := p.role; perform public.play_entry_pay(p.member_key, r.game, p_code || ':' || (r.round + 1));
        end loop;
        v_short := null;
      exception when raise_exception then null;
      end;
    end if;
    if v_short is not null then
      perform public.play_ping(p_code, 'short', jsonb_build_object('short', jsonb_build_array(v_short)));
      return jsonb_build_object('short', jsonb_build_array(v_short));
    end if;
    update public.play_rooms set round = round + 1, seed = floor(random() * 2000000000)::int, round_at = now(), done_at = null, draw_sid = null where code = p_code returning * into r;
    update public.play_seats set in_round = r.round where code = p_code and role in ('host', 'guest');
    update public.play_seats set seen_at = now() where id = s.id;
    perform public.play_ping(p_code, 'round', jsonb_build_object('round', r.round, 'seed', r.seed));
  end if;
  return jsonb_build_object('round', r.round, 'seed', r.seed);
end $$;
revoke all on function public.play_round(text, text, integer) from public, anon;
grant execute on function public.play_round(text, text, integer) to authenticated;
notify pgrst, 'reload schema';
insert into public.schema_log(file) values ('20270103_0300_play_entry_fee.sql') on conflict (file) do update set applied_at = now();
commit;
