// 중등부 · 고등부도 주일학교 학생 — 가짜 자료만(PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.', db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
await db.exec(`
create role anon nologin; create role authenticated nologin;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.gyojeok(id bigserial primary key, name text, birth date, member_key text, groups text, ss_role text);
create table public.ss_talents(id bigserial primary key, member_key text, amount int);
create function public.ss_student_roles() returns text[] language sql immutable as $$ select array['어린이','중학생','고등학생']::text[] $$;
create function public.ss_growth_viewer() returns boolean language sql stable as $$ select current_setting('t.v', true) = '1' $$;
insert into public.gyojeok(name,birth,member_key,groups,ss_role) values
 ('가짜중',null,null,'중등부',''), ('가짜고',null,null,'고등부',null), ('가짜올림','2014-01-01','가짜올림|20140101','중등부','중학생'),
 ('가짜교사','1980-01-01','가짜교사|19800101','고등부','교사'), ('가짜어른','1970-01-01','가짜어른|19700101','1구역',''),
 ('가짜동명',null,null,'중등부',''), ('가짜동명',null,'가짜동명|','2구역',''), ('가짜초','2018-01-01','가짜초|20180101','유초등부','어린이');
insert into public.ss_talents(member_key,amount) values ('가짜올림|20140101',100);`);
const F = '20270102_1700_ss_youth_students.sql';
await db.exec(sql(F)); await db.exec(sql(F));
const g = (await db.query('select name, member_key k, ss_role r from public.gyojeok order by id')).rows;
ok(g[0].r === '중학생' && g[0].k === '가짜중|', '중등부 빈 칸 → 중학생 + 매칭키', g[0]);
ok(g[1].r === '고등학생' && g[1].k === '가짜고|', '고등부 빈 칸 → 고등학생 + 매칭키', g[1]);
ok(g[2].r === '중학생' && g[2].k === '가짜올림|20140101', '이미 올라간 학생 그대로', g[2]);
ok((await db.query('select sum(amount)::int n from public.ss_talents where member_key=$1', [g[2].k])).rows[0].n === 100, '달란트 그대로');
ok(g[3].r === '교사' && g[4].r === '', '교사 · 어른은 안 건드림', g);
ok(g[5].r === '중학생' && g[5].k === null, '이름이 같은 교적이 있으면 매칭키는 만들지 않음', g[5]);
await db.exec(`insert into public.gyojeok(name,groups,ss_role) values ('가짜새','고등부',''); update public.gyojeok set groups='중등부' where name='가짜어른';`);
const n = (await db.query("select name, ss_role r from public.gyojeok where name in ('가짜새','가짜어른')")).rows;
ok(n.find((x) => x.name === '가짜새').r === '고등학생' && n.find((x) => x.name === '가짜어른').r === '중학생', '앞으로 부서에 넣으면 저절로', n);
await db.exec("set t.v='1'; set role authenticated");
const names = (await db.query('select public.ss_growth_names() j').catch((e) => ({ rows: [{ j: e.message }] }))).rows[0].j;
ok(Array.isArray(names) && names.includes('가짜중') && names.includes('가짜고') && !names.includes('가짜교사'), '교인: 학생 이름 모두', names);
await db.exec("set t.v='0'");
ok((await db.query('select public.ss_growth_names()').catch((e) => e)).code === '42501', '준회원 거절');
await db.exec('reset role; set role anon');
ok(/permission denied/.test((await db.query('select public.ss_growth_names()').catch((e) => e)).message), '비회원 거절');
// 담당 부서
await db.exec(`reset role; create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.u', true), '')::uuid $$;
create table public.member_links(user_id uuid, member_key text, can_teach boolean); create table public.ss_talent_items(id bigserial, name text, amount int, sort int);
insert into public.ss_talent_items(name,amount,sort) values ('출석',5,1);
create function public.is_ss_teacher() returns boolean language sql as 'select true'; create function public.is_ss_editor() returns boolean language sql as 'select false';
create function public.ss_my_role() returns text language sql as 'select null::text';
insert into public.member_links values ('00000000-0000-0000-0000-000000000001','가짜교사|19800101',true),('00000000-0000-0000-0000-000000000002','가짜어른|19700101',true);`);
const F2 = '20270102_1710_ss_teacher_dept.sql'; await db.exec(sql(F2)); await db.exec(sql(F2));
await db.exec("update public.gyojeok set ss_dept='고등부', ss_title='행정 간사' where name='가짜교사'");
const ctx = async (n) => { await db.exec(`set t.u='00000000-0000-0000-0000-00000000000${n}'`); return (await db.query('select public.ss_context() j')).rows[0].j; };
const a = await ctx(1), b = await ctx(2);
ok(a.dept === '고등부' && a.role === '교사' && a.title === '행정 간사' && b.dept === '' && b.title === '', '담당 부서를 돌려줌', [a, b]);
ok((await db.query('select count(*)::int n from public.ss_talent_items')).rows[0].n === 3, '항목 두 개 추가(두 번 실행해도 한 번)');
console.log(fail ? `실패 ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
