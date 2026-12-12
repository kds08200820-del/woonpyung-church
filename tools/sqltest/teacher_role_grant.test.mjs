// 권한 관리에서 「교사」 권한 주기(20261212_2125_teacher_role_grant) 시험 — 가짜 자료만(PGlite).
//   node tools/sqltest/run-all.mjs teacher_role     (또는 빈 폴더에서 npm i @electric-sql/pglite@0.2 후
//   이 파일을 그 폴더로 복사해 node teacher_role_grant.test.mjs <저장소 경로>)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2];
const db = new PGlite();
const q = (s, p) => db.query(s, p);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const U = n => '00000000-0000-0000-0000-00000000000' + n;
const ADMIN = U(9), TEACHER = U(1), BUJANG = U(2), MEM = U(3), KID = U(4), NOLINK = U(5), OTHER = U(6);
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
create table public.profiles(id uuid primary key, name text, email text);
create table public.schema_log(file text primary key, applied_at timestamptz not null default now(), note text);
`);
await db.exec(fs.readFileSync(repo + '/supabase/finance-membership.sql', 'utf8').split('-- ★ 운영 참고')[0]);
// 운영의 member_links 에 이미 있는 권한 칸들(방송실 · 반주자 · 목회자 · 당회원 · 재정 청원)
await db.exec(`alter table public.member_links add column if not exists spouse_key text,
  add column can_broadcast boolean not null default false, add column can_accompany boolean not null default false,
  add column can_pastor boolean not null default false, add column can_session boolean not null default false,
  add column can_petition boolean not null default false;`);
const fm = fs.readFileSync(repo + '/supabase/finance_migration.sql', 'utf8');
await db.exec(fm.slice(0, fm.indexOf('-- ── 마스터/거래 테이블')));   // is_finance() · my_member_keys()
await db.exec(fs.readFileSync(repo + '/supabase/member_files.sql', 'utf8'));
// 주일학교 권한 함수(ss_my_role · is_ss_teacher · is_ss_editor) · 학생 직분 목록 — 저장소 파일 그대로
const ss = fs.readFileSync(repo + '/supabase/sunday_school.sql', 'utf8');
await db.exec(ss.slice(ss.indexOf('-- ── 1) 교적'), ss.indexOf('-- ── 3) 달란트 장부')));
const lv = fs.readFileSync(repo + '/supabase/20260817_2345_ss_school_levels.sql', 'utf8');
await db.exec(lv.slice(lv.indexOf('create or replace function public.ss_student_roles'), lv.indexOf('-- 2) 학생 명단')));
// 자료실 표 · 정책 + 파일 서명 + 교사자료실은 교사만(12/11)
const rs = fs.readFileSync(repo + '/supabase/resources.sql', 'utf8');
await db.exec(rs.slice(rs.indexOf('-- 3) 자료 목록 테이블')));
await db.exec(`grant select, insert, update, delete on public.resources to authenticated; grant select, insert, update, delete on public.member_files to authenticated;`);
await db.exec(fs.readFileSync(repo + '/supabase/20261125_0100_file_access.sql', 'utf8'));
await db.exec(fs.readFileSync(repo + '/supabase/20261211_1130_teacher_res_teachers_only.sql', 'utf8'));

const W = 'https://church-files.example.test/f/';
const K = { edu: `resources/${ADMIN}/1765400000000-edu.pdf`, ss: `resources/${ADMIN}/1765400000001-ss.pptx`, youth: `resources/${ADMIN}/1765400000002-yo.mp4` };
await db.exec(`
insert into public.gyojeok(member_key, name, ss_role) values
  ('교사갑|19800101', '교사갑', '교사'), ('부장을|19700101', '부장을', '부장'),
  ('성도병|19900101', '성도병', null), ('어린이정|20150101', '어린이정', '어린이');
insert into public.profiles(id, name, email) values
  ('${ADMIN}', '관리자', 'admin@example.test'), ('${TEACHER}', '교사갑', 't@example.test'), ('${BUJANG}', '부장을', 'b@example.test'),
  ('${MEM}', '성도병', 'm@example.test'), ('${KID}', '어린이정', 'k@example.test'), ('${NOLINK}', '새가입', 'n@example.test'),
  ('${OTHER}', '다른성도', 'o@example.test');
insert into public.member_links(user_id, member_status, member_key, member_name, can_finance) values
  ('${TEACHER}', '정회원', '교사갑|19800101', '교사갑', false),
  ('${BUJANG}', '정회원', '부장을|19700101', '부장을', false),
  ('${MEM}', '정회원', '성도병|19900101', '성도병', false),
  ('${KID}', '정회원', '어린이정|20150101', '어린이정', false),
  ('${OTHER}', '준회원', null, '다른성도', false);
insert into public.resources(category, title, path, size) values
  ('edu-leader', '리더대본.pdf', '${W}${K.edu}', 10),
  ('teacher-ss', '2612_hk/01_예배/1과.pptx', '${W}${K.ss}', 20),
  ('teacher-youth', '중등/영상.mp4', '${W}${K.youth}', 30);
`);

const as = async (uid, sql, params) => {
  await db.exec(`select set_config('t.uid','${uid}',false)`); await db.exec('set role authenticated');
  try { return (await q(sql, params)).rows; } finally { await db.exec('reset role'); }
};
const one = async (uid, sql, params) => (await as(uid, sql, params))[0];
const teacherFlag = async (uid) => (await one(uid, 'select public.is_ss_teacher() t')).t;
const cats = async (uid) => (await as(uid, 'select category from public.resources order by id')).map(r => r.category).join(',');
const access = async (uid, keys) => (await one(uid, 'select public.file_access($1::text[]) r', [keys])).r;
const grant = async (who, uid, on) => (await one(who, `select public.set_worship_role($1::uuid, 'teacher', $2) r`, [uid, on])).r;
const ctx = async (uid) => (await one(uid, 'select public.ss_context() c')).c;
const accessList = async (who) => (await one(who, 'select public.list_access() l')).l;

// 0) 마이그레이션 전: 정회원은 교사가 아니고 줄 수도 없다(예전 함수는 'teacher' 를 모름)
ok(await teacherFlag(MEM) === false, '실행 전: 보통 정회원은 교사 아님');

const mig = fs.readFileSync(repo + '/supabase/20261212_2125_teacher_role_grant.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
ok(true, 'migration x2');
ok((await q(`select count(*)::int n from public.schema_log where file = '20261212_2125_teacher_role_grant.sql'`)).rows[0].n === 1, 'schema_log 에 실행 기록 한 줄');
const col = (await q(`select data_type, column_default, is_nullable from information_schema.columns where table_name = 'member_links' and column_name = 'can_teach'`)).rows[0];
ok(col && col.data_type === 'boolean' && col.column_default === 'false' && col.is_nullable === 'NO', 'member_links.can_teach: boolean · 기본 false');
ok((await q(`select count(*)::int n from public.member_links where can_teach`)).rows[0].n === 0, '실행 직후 교사 권한 받은 사람 0명(기존 자료 그대로)');

// 1) 예전 기준은 그대로
ok(await teacherFlag(TEACHER) === true && await teacherFlag(BUJANG) === true && await teacherFlag(ADMIN) === true, '교적 교사 · 부장 · 관리자는 예전처럼 교사');
ok(await teacherFlag(MEM) === false && await teacherFlag(KID) === false && await teacherFlag(NOLINK) === false, '정회원 · 어린이 · 연결 없는 계정은 아직 교사 아님');
ok(await cats(MEM) === 'edu-leader', '권한 전: 정회원에게 교사자료실 줄 안 보임');

// 2) 관리자만 줄 수 있다
let r = await grant(MEM, OTHER, true);
ok(r.ok === false && /관리자만/.test(r.error), '관리자가 아니면 교사 권한을 줄 수 없음');
r = await grant(TEACHER, MEM, true);
ok(r.ok === false, '교적 교사도 다른 사람에게 줄 수 없음');
ok(await teacherFlag(MEM) === false, '거절된 뒤에도 교사 아님');

// 3) 관리자가 교사 권한을 주면 교사자료실 · 주일학교 관리가 열린다
r = await grant(ADMIN, MEM, true);
ok(r.ok === true, '관리자가 정회원에게 교사 권한을 줌');
ok(await teacherFlag(MEM) === true, '권한 받은 정회원: is_ss_teacher = true');
ok(await cats(MEM) === 'edu-leader,teacher-ss,teacher-youth', '권한 받은 정회원: 교사자료실 두 칸 줄이 보임');
let fa = await access(MEM, Object.values(K));
ok(fa.includes(K.ss) && fa.includes(K.youth) && fa.includes(K.edu), '권한 받은 정회원: 교사자료실 파일 서명');
r = await grant(ADMIN, NOLINK, true);
ok(r.ok === true && await teacherFlag(NOLINK) === true, '교적 연결이 없는 가입자(member_links 줄 없음)에게도 줄 수 있음');
ok((await q(`select member_status, member_key from public.member_links where user_id = $1`, [NOLINK])).rows[0].member_key === null, '연결 없는 가입자: 교적 연결은 그대로 비어 있음(회원 상태 안 바뀜)');
ok(await cats(NOLINK) === 'edu-leader,teacher-ss,teacher-youth', '연결 없는 가입자: 권한 받으면 교사자료실 보임');
ok((await one(MEM, 'select public.is_ss_editor() e')).e === false, '교사 권한으로 현황판 편집(부장 · 서기)까지 늘지는 않음');

// 4) 주일학교 화면이 쓰는 ss_context
let c = await ctx(MEM);
ok(c.role === '교사' && c.isTeacher === true && c.isEditor === false && c.isStudent === false, 'ss_context: 권한 받은 분의 「내 직분」= 교사');
ok(c.teacherCount === 4, 'ss_context: 교사 수 = 교적 2 + 권한 2 (' + c.teacherCount + ')');
c = await ctx(BUJANG);
ok(c.role === '부장' && c.isEditor === true, 'ss_context: 교적 부장은 예전처럼 부장');
c = await ctx(KID);
ok(c.role === '어린이' && c.isStudent === true && c.isTeacher === false && c.teacherCount === 0, 'ss_context: 어린이는 예전처럼(교사 수 0)');
c = await ctx(ADMIN);
ok(c.role === '' && c.isTeacher === true, 'ss_context: 관리자는 직분 빈칸 · 교사(화면은 「관리자」로 보임)');
await grant(ADMIN, TEACHER, true);
ok((await ctx(MEM)).teacherCount === 4, 'ss_context: 교적 교사가 권한도 받으면 두 번 세지 않음');
ok((await ctx(TEACHER)).role === '교사', 'ss_context: 교적 직분이 먼저');
await grant(ADMIN, TEACHER, false);

// 5) 권한 관리 목록(list_access)
let L = await accessList(ADMIN);
const by = Object.fromEntries(L.map(x => [x.uid, x]));
ok(L.length === 7, '관리자: 가입자 7명 모두');
ok(by[MEM].canTeach === true && by[NOLINK].canTeach === true && by[OTHER].canTeach === false, 'list_access: canTeach 표시');
ok(by[TEACHER].ssRole === '교사' && by[BUJANG].ssRole === '부장' && by[KID].ssRole === '어린이' && by[MEM].ssRole === '' && by[NOLINK].ssRole === '', 'list_access: ssRole(교적의 주일학교 직분)');
ok(['canFinance', 'canBroadcast', 'canAccompany', 'canPastor', 'canSession', 'canPetition', 'isAdmin', 'status', 'email', 'name'].every(k => k in by[MEM]), 'list_access: 예전 칸들 그대로');
ok(L[0].uid === ADMIN, 'list_access: 관리자가 맨 위(예전 순서)');
L = await accessList(MEM);
ok(Array.isArray(L) && L.length === 0, '관리자가 아니면 목록 빈칸');

// 6) 다른 권한은 예전처럼, 모르는 권한은 거절
r = await one(ADMIN, `select public.set_worship_role($1::uuid, 'petition', true) r`, [OTHER]);
ok(r.r.ok === true && (await q(`select can_petition from public.member_links where user_id = $1`, [OTHER])).rows[0].can_petition === true, '재정 청원 등 다른 권한은 예전처럼');
r = await one(ADMIN, `select public.set_worship_role($1::uuid, 'teachers', true) r`, [OTHER]);
ok(r.r.ok === false && /알 수 없는/.test(r.r.error), '모르는 권한 이름은 거절');

// 7) 빼면 다시 닫힌다
r = await grant(ADMIN, MEM, false);
ok(r.ok === true && await teacherFlag(MEM) === false, '교사 권한을 빼면 교사 아님');
ok(await cats(MEM) === 'edu-leader', '뺀 뒤: 교사자료실 줄 다시 안 보임');
fa = await access(MEM, [K.ss, K.youth]);
ok(fa.length === 0, '뺀 뒤: 교사자료실 파일 서명 안 줌');
ok((await ctx(MEM)).role === '' && (await ctx(MEM)).isTeacher === false, '뺀 뒤: ss_context 도 교사 아님');
ok(await teacherFlag(TEACHER) === true, '교적 교사는 권한을 빼도 교사(교적에서 바꿈)');

// 8) 운영에서 쓸 확인 쿼리
const pr = (await q(`select proname, position('can_teach' in prosrc) > 0 v from pg_proc where proname in ('is_ss_teacher', 'list_access', 'set_worship_role', 'ss_context') order by proname`)).rows;
ok(pr.length === 4 && pr.every(x => x.v === true), 'pg_proc 로 네 함수 모두 새 판 확인 가능');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
