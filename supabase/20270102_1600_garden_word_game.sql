-- ============================================================
--  말씀 게임을 하면 어른의 신앙정원 나무가 자란다 (2027-01-02 담임목사: "어른들은 별과 등급을 주고 나무가 자라게 해 줘")
--   · 어른 정회원이 본인 이름으로 한 판을 별 2개 이상으로 마치면 나무에 5, 같은 게임은 하루 한 번, 하루 두 게임까지(큐티 아멘 한 번 = 10 과 같다)
--   · 다섯 게임 완주: 50, 한 번만. 달란트는 두 가지 모두 0
--   · 주일학교 학생은 지금처럼 달란트로 받고 여기서는 빠진다. 이미 마친 판도 다음에 정원을 셀 때 들어온다
--   · 바꾸는 것: garden_rules 두 줄(word_game · word_game_clear), 함수 garden_candidates_v2 (20261023_1900 의 것에 말씀 게임 부분만 더함)
--   · 먼저 실행할 것: 20261023_1900_garden_hearts.sql, 20270102_1500_ss_game_clear.sql. 1900 을 다시 실행하면 이 파일도 다시 실행한다
--  [되돌리기]
--   update public.garden_rules set active = false where church_id is null and kind in ('word_game', 'word_game_clear');
--   (함수까지 되돌리려면 20261023_1900_garden_hearts.sql 을 다시 실행. 이미 자란 만큼은 그대로 둔다)
--  여러 번 실행해도 안전.
-- ============================================================
begin;

insert into public.garden_rules (church_id, kind, label, xp, talent, daily_cap, active, sort) values
  (null, 'word_game',       '{"ko":"말씀 게임","en":"Bible game"}',                5, 0, 2, true, 91),
  (null, 'word_game_clear', '{"ko":"말씀 게임 완주","en":"Bible game completed"}', 50, 0, 0, true, 92)
on conflict (kind) where church_id is null do nothing;

create or replace function public.garden_candidates_v2(p_uid uuid, p_church uuid)
returns table (kind text, ref text, happened_at timestamptz, source text, amount numeric)
language plpgsql stable security definer set search_path = public as $$
declare c public.garden_churches; v_key text;
begin
  select * into c from public.garden_churches where id = p_church;
  if not found then return; end if;
  -- 하트(2026-10-23 저녁 고침): 성장기 하트는 누른 뒤 처음 셈하는 때(지금)로 적는다 — 인증 날짜로 적으면 오늘의 할 일에 안 잡히고
  --   지난날 한도에 걸린다. 글의 '사랑해요(❤️)' 반응은 하트 = 'reaction_heart'(1달란트). 예전에 '반응'으로 적힌 것은 다시 주지 않는다
  return query
    with b as (select * from public.garden_candidates(p_uid, p_church))
    select x.kind, x.ref, case when x.kind = 'heart_given' then now() else x.happened_at end, x.source, null::numeric
      from b x where not (x.kind = 'reaction' and x.ref like '%|사랑해요')
    union all
    select 'reaction_heart'::text, x.ref, x.happened_at, x.source, null::numeric
      from b x where x.kind = 'reaction' and x.ref like '%|사랑해요'
       and not exists (select 1 from public.garden_ledger l where l.church_id = p_church and l.user_id = p_uid and l.kind = 'reaction' and l.ref = x.ref);
  if coalesce(c.settings->>'adapter', '') <> 'woonpyung' then return; end if;
  if to_regclass('public.member_links') is not null then
    select ml.member_key into v_key from public.member_links ml where ml.user_id = p_uid and coalesce(ml.member_key, '') <> '';
  end if;
  if v_key is null then return; end if;
  -- 주일학교 달란트: 어린이 본인 계정(교적 매칭키)의 장부 한 줄 = 마이월렛 한 줄(차감도 그대로)
  if to_regclass('public.ss_talents') is not null then
    return query select 'ss_talent'::text, t.id::text, t.created_at, 'woonpyung_adapter'::text, t.amount::numeric
                   from public.ss_talents t where t.member_key = v_key and t.amount <> 0;
  end if;
  -- 교육 이수: 참석자/이수자로 올라 있고 교육이 끝난(끝 날짜·없으면 교육 날짜가 지난) 교육의 정한 달란트
  if to_regclass('public.edu_records') is not null and to_regprocedure('public.edu_participant_keys(text)') is not null then
    return query execute
      'select ''edu_done''::text, e.id::text, ((coalesce(e.end_date, e.edu_date) + time ''18:00'') at time zone $2), ''woonpyung_adapter''::text, e.talent_reward::numeric
         from public.edu_records e
        where coalesce(e.talent_reward, 0) > 0 and coalesce(e.end_date, e.edu_date) <= (now() at time zone $2)::date
          and $1 in (select public.edu_participant_keys(e.participants::text))'
      using v_key, c.timezone;
  end if;
  -- 주일학교 인증: 나(어린이) 또는 내 자녀의 QT·필사·미션 인증 한 건 = 마음(XP) 한 줄
  if to_regclass('public.ss_submissions') is not null then
    return query execute
      'select case s.stype when ''QT'' then ''ss_qt'' when ''필사'' then ''ss_pilsa'' else ''ss_mission'' end::text,
              ''ss'' || s.id::text, ((s.sub_date + time ''12:00'') at time zone $2), ''woonpyung_adapter''::text, null::numeric
         from public.ss_submissions s
        where s.stype in (''QT'', ''필사'', ''미션'') and s.member_key in (select k.member_key from public.garden_ss_kids($1) k)'
      using p_uid, c.timezone;
  end if;
  -- 말씀 게임(2027-01-02): 어른이 본인 이름으로 한 판만. 주일학교 학생은 달란트(ss_talent)로 받으므로 뺀다
  if to_regclass('public.ss_game_plays') is not null and to_regclass('public.ss_game_clears') is not null
     and not exists (select 1 from public.gyojeok m where m.member_key = v_key and m.ss_role = any (public.ss_student_roles())) then
    return query select 'word_game'::text, p.game_id || '|' || ((min(p.ended_at) at time zone c.timezone)::date)::text, min(p.ended_at), 'woonpyung_adapter'::text, null::numeric
                   from public.ss_game_plays p
                  where p.user_id = p_uid and p.member_key = v_key and p.ended_at is not null and p.stars >= 2
                  group by p.game_id, (p.ended_at at time zone c.timezone)::date;
    return query select 'word_game_clear'::text, 'all'::text, ((k.cleared_on + time '12:00') at time zone c.timezone), 'woonpyung_adapter'::text, null::numeric
                   from public.ss_game_clears k where k.member_key = v_key;
  end if;
  return;
end $$;

revoke all on function public.garden_candidates_v2(uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20270102_1600_garden_word_game.sql')
  on conflict (file) do update set applied_at = now();

commit;
