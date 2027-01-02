-- ============================================================
--  주일학교 주보용 달란트 읽기에 필사 횟수와 미션 성공 더하기 (2027-01-02 담임목사 지시)
--   "챗gpt가 주보를 만들 때 이 같이 미션 성공 한 것을 찾지 못했습니다."
--
--  [왜] 미션을 '미션' 사진 인증(ss_submissions.stype='미션')으로만 세면, 필사 · QT 로 세는 미션은 늘 0 이 된다.
--       성공은 달란트 지급 기록(ss_talents)에 남는다:
--         · 여러 번 하는 미션(필사 · 사진)   : mission_id
--         · QT 미션(연속 QT)                : qt_streak_id
--         · 한 번 하는 사진 미션, 예전 미션  : submission_id 가 '미션' 인증
--       취소된 미션은 amount 가 0 이므로 세지 않는다.
--
--  [바뀌는 것] ss_bulletin_talents 의 rows 에 칸 둘을 더한다. 전에 있던 칸(name · weekly · total · qt)은 그대로.
--     pilsa   : 기간 안 필사 인증 횟수
--     mission : 기간 안 미션 성공 횟수(0 이면 성공 없음)
--
--  [되돌리기] 20261115_2230_ss_bulletin_api.sql 의 ss_bulletin_talents 를 다시 실행.
--  여러 번 실행해도 안전. 20261228_1800 다음에 실행.
-- ============================================================
begin;

create or replace function public.ss_bulletin_talents(p_key text, p_from date, p_to date)
returns json language plpgsql security definer volatile
set search_path = public as $$
declare
  v_id   bigint;
  v_rows json;
begin
  if p_key is null or length(p_key) < 32 then
    raise sqlstate 'PT403' using message = 'invalid api key';
  end if;

  select k.id into v_id
  from public.api_keys k
  where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
    and k.scope = 'ss_bulletin'
    and k.revoked_at is null;

  if v_id is null then
    raise sqlstate 'PT403' using message = 'invalid api key';
  end if;

  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 92 then
    raise sqlstate 'PT400' using message = 'invalid date range';
  end if;

  update public.api_keys
     set last_used_at = now(), use_count = use_count + 1
   where id = v_id;

  select coalesce(json_agg(json_build_object(
           'name', r.name, 'weekly', r.weekly, 'total', r.total, 'qt', r.qt,
           'pilsa', r.pilsa, 'mission', r.mission) order by r.name), '[]'::json)
    into v_rows
  from (
    select g.name,
           coalesce((select sum(t.amount) from public.ss_talents t
                      where t.member_key = g.member_key
                        and t.talent_date between p_from and p_to), 0)::bigint as weekly,
           coalesce((select sum(t.amount) from public.ss_talents t
                      where t.member_key = g.member_key), 0)::bigint as total,
           (select count(*) from public.ss_submissions s
             where s.member_key = g.member_key and s.stype = 'QT'
               and s.sub_date between p_from and p_to)::bigint as qt,
           (select count(*) from public.ss_submissions s
             where s.member_key = g.member_key and s.stype = '필사'
               and s.sub_date between p_from and p_to)::bigint as pilsa,
           (select count(*) from public.ss_talents t
             where t.member_key = g.member_key and t.amount > 0
               and t.talent_date between p_from and p_to
               and (t.mission_id is not null or t.qt_streak_id is not null
                    or exists (select 1 from public.ss_submissions s
                                where s.id = t.submission_id and s.stype = '미션')))::bigint as mission
    from public.gyojeok g
    where g.ss_role = '어린이'
  ) r;

  return json_build_object(
    'from', p_from, 'to', p_to, 'retrieved_at', now(),
    'verified', true, 'rows', v_rows);
end $$;

revoke all on function public.ss_bulletin_talents(text, date, date) from public;
grant execute on function public.ss_bulletin_talents(text, date, date) to anon, authenticated;

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20270102_1840_ss_bulletin_mission.sql')
  on conflict (file) do update set applied_at = now();

commit;
