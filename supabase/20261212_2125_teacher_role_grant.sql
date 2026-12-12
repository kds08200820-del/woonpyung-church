-- ============================================================
--  운평장로교회 — 권한 관리에서 「교사」 권한 주기 (2026-12-12 담임목사 지시)
--  Supabase → SQL Editor 에서 1회 실행 (여러 번 실행해도 안전)
--
--  목사님: "교사 권한이 있는 자가 교사 자료를 이용할 수 있는데, 교사 자격을 부여할 수 없습니다. 수정하세요."
--  지금까지 교사 = 교적의 주일학교 직분이 교사 · 부장 · 서기인 분(계정이 교적에 연결된 정회원) + 관리자뿐이라
--  교적관리 ▸ 권한 관리의 「+ 권한 추가」로는 교사를 줄 수 없었다.
--  이제 재정 청원 · 당회원처럼 권한 관리에서 「교사」를 주고 뺀다(member_links.can_teach).
--  교적 직분으로 교사인 분은 예전처럼 그대로 교사다(둘 중 하나만 있어도 교사).
--
--  교사가 되면 할 수 있는 것(모두 is_ss_teacher() 하나로 판정 — 교적 직분 교사와 똑같다):
--   교사자료실(주일학교 · 중고등부) 보기 · 내려받기, 주일학교 현황 · 어린이 달란트 · 출석 · 인증 확인.
--   현황판(공지) 편집은 예전처럼 부장 · 서기(is_ss_editor)만 — 이 권한으로는 늘지 않는다.
--
--  들어 있는 것 (모두 비파괴: ADD COLUMN(기본값 false) · CREATE OR REPLACE FUNCTION 뿐):
--   1) member_links.can_teach      : 권한 관리에서 준 교사 권한
--   2) list_access()               : canTeach(준 권한) · ssRole(교적의 주일학교 직분)을 더한다
--                                    (나머지는 20261124_0800_fin_petitions.sql 과 같다)
--   3) set_worship_role(…,'teacher'): 관리자가 교사를 주고 뺀다 (나머지는 20261124_0800_fin_petitions.sql 과 같다)
--   4) is_ss_teacher()             : 교적 직분 교사 · 부장 · 서기 또는 can_teach 또는 관리자
--   5) ss_context()                : 권한으로 교사가 된 분의 「내 직분」을 '교사'로, 교사 수에 그분들도 센다
--                                    (나머지는 20260817_2345_ss_school_levels.sql 과 같다)
--   필요한 것: public.admins, public.member_links, public.profiles, public.gyojeok(ss_role),
--              sunday_school.sql(ss_my_role · is_ss_editor), 20260817_2345_ss_school_levels.sql(ss_student_roles)
--
--  ── 되돌리는 방법 (사람이 직접) ──
--    · 함수: 20261124_0800_fin_petitions.sql 의 list_access · set_worship_role 부분,
--            20260817_2345_ss_school_levels.sql 의 ss_context 부분을 다시 실행하고, is_ss_teacher 는 아래로:
--            create or replace function public.is_ss_teacher()
--            returns boolean language sql security definer stable
--            set search_path = public as $$
--              select coalesce(public.ss_my_role() in ('교사', '부장', '서기'), false)
--                  or exists(select 1 from public.admins a where a.uid = auth.uid())
--            $$;
--    · 칼럼(함수를 먼저 되돌린 뒤): alter table public.member_links rename column can_teach to can_teach_archived;   (DROP 대신 RENAME)
-- ============================================================

-- ── 1) 교사 권한 칸 ───────────────────────────────────────────
alter table public.member_links add column if not exists can_teach boolean not null default false;

-- ── 2) 권한 목록(관리자만) — canTeach · ssRole 추가 ───────────────
create or replace function public.list_access()
returns json language sql security definer set search_path = public as $$
  select coalesce(json_agg(row), '[]'::json) from (
    select json_build_object(
      'uid', p.id, 'name', coalesce(l.member_name, p.name, ''), 'email', coalesce(p.email,''),
      'status', coalesce(l.member_status,'준회원'), 'canFinance', coalesce(l.can_finance,false),
      'canBroadcast', coalesce(l.can_broadcast,false),
      'canAccompany', coalesce(l.can_accompany,false),
      'canPastor', coalesce(l.can_pastor,false),
      'canSession', coalesce(l.can_session,false),
      'canPetition', coalesce(l.can_petition,false),
      'canTeach', coalesce(l.can_teach,false),
      'ssRole', coalesce((select g.ss_role from public.gyojeok g
                           where coalesce(l.member_key, '') <> '' and g.member_key = l.member_key
                             and coalesce(g.ss_role, '') <> '' limit 1), ''),
      'isAdmin', exists(select 1 from public.admins a where a.uid = p.id)
    ) as row
    from public.profiles p left join public.member_links l on l.user_id = p.id
    where exists(select 1 from public.admins where uid = auth.uid())
    order by exists(select 1 from public.admins a where a.uid = p.id) desc, coalesce(l.member_name, p.name)
  ) t;
$$;

-- ── 3) 지명/해제(관리자만) — 'teacher' 추가 ──────────────────────
create or replace function public.set_worship_role(p_uid uuid, p_role text, p_on boolean)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from public.admins where uid = auth.uid()) then
    return json_build_object('ok', false, 'error', '관리자만 지명할 수 있습니다.');
  end if;
  if p_role = 'accompany' then
    insert into public.member_links(user_id, can_accompany, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_accompany = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'pastor' then
    insert into public.member_links(user_id, can_pastor, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_pastor = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'session' then
    insert into public.member_links(user_id, can_session, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_session = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'petition' then
    insert into public.member_links(user_id, can_petition, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_petition = coalesce(p_on,false), updated_at = now();
  elsif p_role = 'teacher' then
    insert into public.member_links(user_id, can_teach, updated_at) values (p_uid, coalesce(p_on,false), now())
    on conflict (user_id) do update set can_teach = coalesce(p_on,false), updated_at = now();
  else
    return json_build_object('ok', false, 'error', '알 수 없는 권한입니다.');
  end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.set_worship_role(uuid, text, boolean) from public, anon;
grant execute on function public.set_worship_role(uuid, text, boolean) to authenticated;

-- ── 4) 교사 판정 — 교적 직분 또는 권한 관리의 교사 권한 또는 관리자 ──
create or replace function public.is_ss_teacher()
returns boolean language sql security definer stable
set search_path = public as $$
  select coalesce(public.ss_my_role() in ('교사', '부장', '서기'), false)
      or exists(select 1 from public.member_links l where l.user_id = auth.uid() and l.can_teach)
      or exists(select 1 from public.admins a where a.uid = auth.uid())
$$;
grant execute on function public.is_ss_teacher() to authenticated;

-- ── 5) 내 주일학교 상태 — 권한으로 교사가 된 분도 「교사」로 보이게 ──
create or replace function public.ss_context()
returns json language sql security definer stable
set search_path = public as $$
  select json_build_object(
    'role', coalesce(nullif(public.ss_my_role(), ''),
                     case when exists(select 1 from public.member_links l where l.user_id = auth.uid() and l.can_teach)
                          then '교사' end, ''),
    'isTeacher', public.is_ss_teacher(),
    'isEditor', public.is_ss_editor(),
    'isStudent', coalesce(public.ss_my_role() = any (public.ss_student_roles()), false),
    'teacherCount', case when public.is_ss_teacher()
      then (select count(*) from public.gyojeok where ss_role in ('교사', '부장', '서기'))
         + (select count(*) from public.member_links l
             where l.can_teach
               and not exists(select 1 from public.gyojeok g
                               where coalesce(l.member_key, '') <> '' and g.member_key = l.member_key
                                 and g.ss_role in ('교사', '부장', '서기')))
      else 0 end,
    'studentCount', case when public.is_ss_teacher()
      then (select count(*) from public.gyojeok where ss_role = any (public.ss_student_roles()))
      else 0 end
  )
$$;

insert into public.schema_log(file) values ('20261212_2125_teacher_role_grant.sql') on conflict (file) do update set applied_at = now();

-- ── 실행 뒤 확인(이름 · 건수만) ──────────────────────────────────
--   select column_name, data_type, column_default from information_schema.columns
--    where table_schema = 'public' and table_name = 'member_links' and column_name = 'can_teach';   -- boolean · false
--   select position('can_teach' in prosrc) > 0 from pg_proc where proname in ('is_ss_teacher', 'list_access', 'set_worship_role', 'ss_context');   -- 모두 true
--   select count(*) from public.member_links where can_teach;   -- 처음에는 0
--   select count(*) from public.schema_log where file = '20261212_2125_teacher_role_grant.sql';   -- 1
