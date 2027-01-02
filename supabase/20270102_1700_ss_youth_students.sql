-- ============================================================
-- 중등부 · 고등부도 주일학교 학생으로 (2027-01-02 담임목사 지시)
--  "중등부, 고등부도 큐티를 올리면 달란트를 똑같이" · "성장기 전체에 이름이 다 있어야" · "부모 계정에서도 똑같이"
--  달란트 · 인증 · 부모 화면은 모두 교적의 '주일학교' 칸(ss_role)으로 학생을 가린다(ss_student_roles()).
--  중등부 · 고등부에 있으면서 이 칸이 빈 학생이 있어 명단과 부모 화면에 나오지 않았다.
--  1) 부서가 유초등부 · 중등부 · 고등부인데 칸이 빈 학생 → 어린이 · 중학생 · 고등학생
--  2) 매칭키가 없는 학생 → '이름|'(생년월일 없는 교적의 기존 방식). 생년월일을 넣으면 기록은 gyojeok_rekey 가 옮긴다
--  3) gyojeok_ss_role_fill : 앞으로 그 부서에 넣으면 빈 칸이 저절로 채워진다(적혀 있는 값은 안 건드림)
--  4) ss_growth_names()    : 홈 「주일학교 성장기」 이름 단추용 학생 명단(교인 · 교사단만, 이름뿐)
--  달란트 장부(ss_talents)와 이미 적힌 주일학교 칸은 건드리지 않는다. 여러 번 실행해도 된다.
--
-- 되돌리는 방법:
--   alter table public.gyojeok disable trigger gyojeok_ss_role_fill;
--   update public.gyojeok g set ss_role = '' from public.ss_promote_log l
--     where l.year = 2027 and l.gyojeok_row = g.id and coalesce(l.to_role, '') = '';
--   (새로 적은 '이름|' 매칭키는 기록이 달릴 수 있으므로 그대로 둔다)
--   revoke execute on function public.ss_growth_names() from authenticated;
-- ============================================================

begin;

create or replace function public.ss_role_of_group(p_groups text)
returns text language sql immutable as $$
  select case btrim(coalesce(p_groups, '')) when '유초등부' then '어린이' when '중등부' then '중학생' when '고등부' then '고등학생' end
$$;

update public.gyojeok g set ss_role = public.ss_role_of_group(g.groups)
 where coalesce(btrim(g.ss_role), '') = '' and public.ss_role_of_group(g.groups) is not null;

update public.gyojeok g set member_key = g.name || '|'
 where coalesce(g.member_key, '') = '' and g.birth is null and coalesce(btrim(g.name), '') <> ''
   and g.ss_role = any (public.ss_student_roles())
   and not exists (select 1 from public.gyojeok x where x.id <> g.id and x.name = g.name);

create or replace function public.gyojeok_ss_role_fill_tg()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(btrim(new.ss_role), '') = '' then
    new.ss_role := coalesce(public.ss_role_of_group(new.groups), new.ss_role);
  end if;
  return new;
end $$;
create or replace trigger gyojeok_ss_role_fill before insert or update of groups, ss_role on public.gyojeok
  for each row execute function public.gyojeok_ss_role_fill_tg();

create or replace function public.ss_growth_names()
returns json language plpgsql security definer stable
set search_path = public as $$
begin
  if not public.ss_growth_viewer() then
    raise exception '교인만 볼 수 있습니다.' using errcode = '42501';
  end if;
  return (select coalesce(json_agg(distinct g.name), '[]'::json) from public.gyojeok g
           where g.ss_role = any (public.ss_student_roles()) and coalesce(g.name, '') <> '');
end $$;
revoke execute on function public.ss_growth_names() from public, anon;
grant  execute on function public.ss_growth_names() to authenticated;

notify pgrst, 'reload schema';

insert into public.schema_log(file) values ('20270102_1700_ss_youth_students.sql')
  on conflict (file) do update set applied_at = now();

commit;
