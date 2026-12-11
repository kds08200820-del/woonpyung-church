// 교사자료실은 교사만(20261211_1130_teacher_res_teachers_only) 시험 — 가짜 자료만(PGlite).
//   node tools/sqltest/run-all.mjs teacher_res     (또는 빈 폴더에서 npm i @electric-sql/pglite@0.2 후
//   이 파일을 그 폴더로 복사해 node teacher_res_teachers_only.test.mjs <저장소 경로>)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2];
const db = new PGlite();
const q = (s, p) => db.query(s, p);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const U = n => '00000000-0000-0000-0000-00000000000' + n;
const ADMIN = U(9), TEACHER = U(1), BUJANG = U(2), MEM = U(3), KID = U(4), NOLINK = U(5);
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon; grant usage on schema public to authenticated, anon;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table public.admins(uid uuid primary key);
alter table public.admins enable row level security;
create policy admins_select_self on public.admins for select using (auth.uid() = uid);
grant select on public.admins to authenticated;
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || g)::uuid from generate_series(1, 9) g;
insert into public.admins values ('${ADMIN}');
create table public.gyojeok(id bigint generated always as identity primary key, member_key text, name text);
create table public.schema_log(file text primary key, applied_at timestamptz not null default now(), note text);
`);
await db.exec(fs.readFileSync(repo + '/supabase/finance-membership.sql', 'utf8').split('-- ★ 운영 참고')[0]);
await db.exec(`alter table public.member_links add column if not exists spouse_key text;`);
const fm = fs.readFileSync(repo + '/supabase/finance_migration.sql', 'utf8');
await db.exec(fm.slice(0, fm.indexOf('-- ── 마스터/거래 테이블')));   // is_finance() · my_member_keys()
await db.exec(fs.readFileSync(repo + '/supabase/member_files.sql', 'utf8'));
// 주일학교 권한 함수(ss_my_role · is_ss_teacher · is_ss_editor) — 저장소 파일 그대로
const ss = fs.readFileSync(repo + '/supabase/sunday_school.sql', 'utf8');
await db.exec(ss.slice(ss.indexOf('-- ── 1) 교적'), ss.indexOf('-- ── 3) 달란트 장부')));
// 자료실 표(저장소 파일의 표 · 정책 부분) + Supabase 기본 표 권한
const rs = fs.readFileSync(repo + '/supabase/resources.sql', 'utf8');
await db.exec(rs.slice(rs.indexOf('-- 3) 자료 목록 테이블')));
await db.exec(`grant select, insert, update, delete on public.resources to authenticated; grant select, insert, update, delete on public.member_files to authenticated;`);
await db.exec(fs.readFileSync(repo + '/supabase/20261125_0100_file_access.sql', 'utf8'));

const W = 'https://church-files.example.test/f/';
const K = {
  edu:    `resources/${ADMIN}/1765400000000-edu.pdf`,
  ss:     `resources/${ADMIN}/1765400000001-ss.pptx`,
  youth:  `resources/${ADMIN}/1765400000002-yo.mp4`,
  orphan: `resources/${ADMIN}/1765400000003-or.pdf`,   // 줄이 없는 파일
  mine:   `resources/${MEM}/1765400000004-mine.pdf`,   // 본인이 올린 파일(줄 없음)
  gj:     `gyojeok/${ADMIN}/1765400000005-p.jpg`,
};
await db.exec(`
insert into public.gyojeok(member_key, name, ss_role) values
  ('교사갑|19800101', '교사갑', '교사'), ('부장을|19700101', '부장을', '부장'),
  ('성도병|19900101', '성도병', null), ('어린이정|20150101', '어린이정', '어린이');
insert into public.member_links(user_id, member_status, member_key, member_name, can_finance) values
  ('${TEACHER}', '정회원', '교사갑|19800101', '교사갑', false),
  ('${BUJANG}', '정회원', '부장을|19700101', '부장을', false),
  ('${MEM}', '정회원', '성도병|19900101', '성도병', false),
  ('${KID}', '정회원', '어린이정|20150101', '어린이정', false);
insert into public.resources(category, title, path, size) values
  ('edu-leader', '리더대본.pdf', '${W}${K.edu}', 10),
  ('teacher-ss', '2612_hk/01_예배/1과.pptx', '${W}${K.ss}', 20),
  ('teacher-youth', '중등/영상.mp4', '${W}${K.youth}', 30),
  ('edu-old', '예전 저장소 파일.pdf', 'edu-old/1700000000000_ab.pdf', 40);
`);

const mig = fs.readFileSync(repo + '/supabase/20261211_1130_teacher_res_teachers_only.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
ok(true, 'migration x2');
ok((await q(`select count(*)::int n from public.schema_log where file = '20261211_1130_teacher_res_teachers_only.sql'`)).rows[0].n === 1, 'schema_log 에 실행 기록 한 줄');

const as = async (uid, sql, params) => {
  await db.exec(`select set_config('t.uid','${uid}',false)`); await db.exec('set role authenticated');
  try { return (await q(sql, params)).rows; } finally { await db.exec('reset role'); }
};
const cats = async (uid) => (await as(uid, 'select category from public.resources order by id')).map(r => r.category).join(',');
const access = async (uid, keys) => (await as(uid, 'select public.file_access($1::text[]) r', [keys]))[0].r;
const teacherFlag = async (uid) => (await as(uid, 'select public.is_ss_teacher() t'))[0].t;
const all = Object.values(K);

// 1) 목록
ok(await cats(ADMIN) === 'edu-leader,teacher-ss,teacher-youth,edu-old', '관리자: 교사자료실 줄까지 다 보임');
ok(await cats(TEACHER) === 'edu-leader,teacher-ss,teacher-youth,edu-old', '교사: 교사자료실 두 칸 다 보임');
ok(await cats(BUJANG) === 'edu-leader,teacher-ss,teacher-youth,edu-old', '부장: 교사자료실 다 보임');
ok(await cats(MEM) === 'edu-leader,edu-old', '보통 정회원: 교사자료실 줄은 안 보이고 다른 자료실은 그대로');
ok(await cats(KID) === 'edu-leader,edu-old', '어린이: 교사자료실 줄 안 보임');
ok(await cats(NOLINK) === 'edu-leader,edu-old', '교적 연결 없는 계정: 교사자료실 줄 안 보임');
ok((await as(MEM, `select count(*)::int n from public.resources where category = 'teacher-ss'`))[0].n === 0, '정회원이 칸을 콕 집어 물어도 0줄');

// 2) 화면이 묻는 교사 여부(rpc is_ss_teacher)
ok(await teacherFlag(TEACHER) === true && await teacherFlag(BUJANG) === true && await teacherFlag(ADMIN) === true, 'is_ss_teacher: 교사 · 부장 · 관리자 = true');
ok(await teacherFlag(MEM) === false && await teacherFlag(KID) === false && await teacherFlag(NOLINK) === false, 'is_ss_teacher: 정회원 · 어린이 · 연결 없음 = false');

// 3) 파일 서명(file_access)
let r = await access(ADMIN, all);
ok([K.edu, K.ss, K.youth, K.orphan, K.gj].every(k => r.includes(k)), '관리자: 자료실 · 교사자료실 · 줄 없는 파일 · 교적 사진 모두');
r = await access(TEACHER, all);
ok(r.includes(K.edu) && r.includes(K.ss) && r.includes(K.youth) && !r.includes(K.orphan) && !r.includes(K.gj), '교사: 자료실 · 교사자료실 파일, 줄 없는 파일 · 교적 사진은 아님');
r = await access(MEM, all);
ok(r.includes(K.edu) && !r.includes(K.ss) && !r.includes(K.youth) && !r.includes(K.orphan) && r.includes(K.mine), '정회원: 보통 자료실 파일 · 내가 올린 파일만, 교사자료실 파일은 서명 안 줌');
r = await access(KID, [K.ss, K.youth]);
ok(r.length === 0, '어린이: 교사자료실 파일 서명 안 줌');
r = await access(NOLINK, [K.edu, K.ss]);
ok(r.length === 1 && r[0] === K.edu, '교적 연결 없는 계정: 보통 자료실만');
// 경로 끝이 정확히 맞아야 한다(다른 키의 꼬리로 끼어들지 못함)
r = await access(MEM, [`resources/${ADMIN}/765400000000-edu.pdf`, `resources/${ADMIN}/1765400000000-edu.pd`]);
ok(r.length === 0, '키 일부만 같은 것은 거절');

// 4) 올리기 · 지우기는 그대로 관리자만
let denied = false;
try { await as(TEACHER, `insert into public.resources(category, title, path) values ('teacher-ss', 'x', 'y')`); } catch (e) { denied = /row-level security/.test(e.message); }
ok(denied, '교사는 줄을 넣지 못함(관리자만)');
await as(TEACHER, `delete from public.resources where category = 'teacher-ss'`);
ok((await as(ADMIN, `select count(*)::int n from public.resources where category = 'teacher-ss'`))[0].n === 1, '교사는 줄을 지우지 못함');

// 5) 정책 · 함수 확인 쿼리(운영에서 쓸 것)
const pol = (await q(`select qual from pg_policies where tablename = 'resources' and policyname = 'resources_tbl_read'`)).rows[0];
ok(pol && /teacher-ss/.test(pol.qual) && /is_ss_teacher/.test(pol.qual), 'pg_policies 로 바뀐 정책 확인 가능');
ok((await q(`select position('2026-12-11' in prosrc) > 0 v from pg_proc where proname = 'file_access'`)).rows[0].v === true, 'pg_proc 로 새 file_access 확인 가능');

// 6) 되돌리기(주석의 방법)
await db.exec(`alter policy "resources_tbl_read" on public.resources to authenticated using (true);`);
await db.exec(fs.readFileSync(repo + '/supabase/20261125_0100_file_access.sql', 'utf8'));
ok(await cats(MEM) === 'edu-leader,teacher-ss,teacher-youth,edu-old' && (await access(MEM, [K.ss])).length === 1, '되돌리기: 예전처럼 로그인한 성도 누구나');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
