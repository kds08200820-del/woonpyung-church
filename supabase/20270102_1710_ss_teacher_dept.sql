-- ============================================================
-- 주일학교 교사의 담당 부서 (2027-01-02 담임목사 지시)
--  "중등부 교사, 고등부 교사 이렇게 배정" · 출석 · 발표 · 소그룹 성경공부로 달란트를 줄 수 있게
--  1) gyojeok.ss_dept  : 담당 부서(유초등부 · 중등부 · 고등부. 둘 이상이면 쉼표로. 빈 칸 = 정하지 않음)
--     gyojeok.ss_title : 화면에 보일 직책 이름(예: 주일학교 행정 간사). 권한은 그대로 ss_role 이 정한다
--  2) ss_context()     : dept · title 을 함께 돌려준다 → 교사 화면 명단이 담당 부서부터 열린다
--  3) 달란트 항목 '발표' · '소그룹 성경공부' (각 1, 화면의 「항목 관리」에서 바꿀 수 있음)
--  달란트를 주는 권한(is_ss_teacher)은 바꾸지 않는다. 배정(누가 어느 부서)은 이름이 들어가므로 이 파일에 적지 않는다.
--
-- 되돌리는 방법:
--   update public.gyojeok set ss_dept = null, ss_title = null where ss_dept is not null or ss_title is not null;
--   (ss_context 는 supabase/20261212_2125_teacher_role_grant.sql 의 정의를 다시 실행. 항목은 「항목 관리」에서)
-- ============================================================

begin;

alter table public.gyojeok add column if not exists ss_dept text;
alter table public.gyojeok add column if not exists ss_title text;

create or replace function public.ss_context()
returns json language sql security definer stable
set search_path = public as $$
  select json_build_object(
    'role', coalesce(nullif(public.ss_my_role(), ''),
                     case when exists(select 1 from public.member_links l where l.user_id = auth.uid() and l.can_teach)
                          then '교사' end, ''),
    'dept', coalesce((select g.ss_dept from public.member_links l join public.gyojeok g on g.member_key = l.member_key
                       where l.user_id = auth.uid() and coalesce(g.ss_dept, '') <> '' limit 1), ''),
    'title', coalesce((select g.ss_title from public.member_links l join public.gyojeok g on g.member_key = l.member_key
                        where l.user_id = auth.uid() and coalesce(g.ss_title, '') <> '' limit 1), ''),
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

insert into public.ss_talent_items(name, amount, sort)
select v.n, 1, v.s from (values ('발표', 2), ('소그룹 성경공부', 2)) v(n, s)
 where not exists (select 1 from public.ss_talent_items i where i.name = v.n);

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20270102_1710_ss_teacher_dept.sql')
  on conflict (file) do update set applied_at = now();

commit;
