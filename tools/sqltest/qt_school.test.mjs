// 강의실 QT 학교(20261227_1000_qt_school) 시험 — 가짜 자료만(PGlite).
//   node tools/sqltest/run-all.mjs qt_school
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2];
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
const U = n => '00000000-0000-0000-0000-00000000000' + n;
const ADMIN = U(9), A = U(1), B = U(2);
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth, public to authenticated, anon;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table public.admins(uid uuid primary key);
create table public.profiles(id uuid primary key, name text);
create table public.member_links(user_id uuid primary key, member_name text);
create table public.member_files(file_key text, file_url text);
create table public.resources(path text);
create function public.is_finance() returns boolean language sql stable as $$ select false $$;
create table public.schema_log(file text primary key, applied_at timestamptz not null default now(), note text);
insert into auth.users values ('${ADMIN}'), ('${A}'), ('${B}');
insert into public.admins values ('${ADMIN}');
insert into public.profiles values ('${A}', '테스트_가'), ('${B}', '테스트_나');
`);
const mig = fs.readFileSync(repo + '/supabase/20261227_1000_qt_school.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
ok(true, '두 번 실행');

const as = async (uid, sql, params) => {
  await db.exec(`select set_config('t.uid','${uid || ''}',false); set role ${uid ? 'authenticated' : 'anon'}`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role'); }
};
const rpc = async (uid, fn, ...args) => (await as(uid, `select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) r`, args))[0].r;
const denied = async (uid, sql) => { try { await as(uid, sql); return false; } catch (e) { return /permission denied/.test(e.message); } };
const V1 = `resources/${ADMIN}/1765400000000-a.mp4`, V2 = `resources/${ADMIN}/1765400000001-b.mp4`, P1 = `resources/${ADMIN}/1765400000002-c.pdf`;
const info = (no, x = {}) => JSON.stringify({ id: 'qt-0' + no, ch: no, week: 1, title: '제목' + no, summary: '소개', q: '문제' + no, o: ['정답', '나', '다', '라'], ex: '풀이' + no, ...x });

// 1) 열기 전에는 관리자만
ok((await rpc(A, 'qts_state')).open === false && !('lessons' in await rpc(null, 'qts_state')), '열기 전: 성도 · 로그인 전 화면에는 아무것도 없음');
ok((await rpc(ADMIN, 'qts_state')).admin === true, '열기 전: 관리자는 봄');
ok((await rpc(A, 'qts_apply')).ok === false, '열기 전: 신청 안 됨');

// 2) 표는 직접 못 읽고, 관리 함수는 관리자만
for (const t of ['qts_settings', 'qts_enroll', 'qts_lessons', 'qts_files', 'qts_progress']) ok(await denied(A, `select * from public.${t}`), t + ': 직접 읽기 막힘');
ok(await denied(null, `select public.qts_apply()`) && await denied(null, `select public.qts_quiz(1)`), '로그인 전: 신청 · 퀴즈 함수 막힘');
ok((await rpc(A, 'qts_admin_lesson', 1, info(1), V1)).ok === false && (await rpc(A, 'qts_admin_publish', 'lesson', 1, true)).ok === false &&
  (await rpc(A, 'qts_admin_people')).ok === false && (await rpc(A, 'qts_admin_enroll', A, 'active')).ok === false &&
  (await rpc(A, 'qts_admin_settings', true, null)).ok === false && (await rpc(A, 'qts_admin_file', 'x.pdf', 'x', null, P1)).ok === false, '성도: 관리 함수 모두 거절');

// 3) 편 저장 검사
const bad = async (no, x, m) => ok((await rpc(ADMIN, 'qts_admin_lesson', no, typeof x === 'string' ? x : info(no, x), null)).ok === false, '거절: ' + m);
await bad(29, info(29), '29편'); await bad(1, info(2), '이름과 ch 가 다름'); await bad(1, { week: 2 }, '주차가 다름'); await bad(1, { title: ' ' }, '제목 없음');
await bad(1, { q: '' }, '문제 없음'); await bad(1, { o: ['하나'] }, '보기 하나'); await bad(1, { o: ['가', '가'] }, '같은 보기'); await bad(1, { o: '글' }, '보기가 글'); await bad(1, { ox: true, o: null, a: 'true' }, 'O/X 정답이 글');
ok((await rpc(ADMIN, 'qts_admin_lesson', 1, null, `resources/${ADMIN}/../x.mp4`)).ok === false, '거절: 이상한 영상 자리');
ok((await rpc(ADMIN, 'qts_admin_lesson', 1, null, V1)).ok && (await rpc(ADMIN, 'qts_admin_publish', 'lesson', 1, true)).ok === false, '영상만 있으면 공개 안 됨');
ok((await rpc(ADMIN, 'qts_admin_lesson', 1, info(1), null)).ok, '퀴즈를 나중에 따로 저장');
const l1 = (await db.query('select * from public.qts_lessons where no = 1')).rows[0];
ok(l1.video_key === V1 && l1.quiz_o[l1.quiz_a] === '정답' && l1.quiz_o.length === 4, '섞은 뒤에도 정답 번호가 맞고 영상은 그대로');
await rpc(ADMIN, 'qts_admin_lesson', 2, info(2, { ox: true, a: false, o: undefined }), V2);
ok((await db.query('select quiz_a from public.qts_lessons where no = 2')).rows[0].quiz_a === 1, 'O/X: a=false → X');
ok((await rpc(ADMIN, 'qts_admin_publish', 'lesson', 1, true)).ok, '1편 공개');
await rpc(ADMIN, 'qts_admin_file', '교재.pdf', '교재', null, P1);
await rpc(ADMIN, 'qts_admin_settings', true, null);

// 4) 신청 전 · 신청 즉시 수강
let s = await rpc(null, 'qts_state');
ok(s.open && s.lessons.length === 1 && s.lessons[0].key === null && s.files.length === 0, '로그인 전: 공개된 제목만, 영상 자리 없음');
const access = (uid, keys) => rpc(uid, 'file_access', keys);
ok((await access(A, [V1, V2, P1])).length === 0, '신청 전: 파일 서명 안 줌');
ok((await rpc(A, 'qts_watched', 1)).ok === false && (await rpc(A, 'qts_quiz', 1)).ok === false, '신청 전: 보기 · 퀴즈 거절');
ok((await rpc(A, 'qts_apply')).status === 'active', '신청 즉시 수강');
ok(JSON.stringify(await access(A, [V1, V2, P1])) === JSON.stringify([V1]), '수강 중: 공개한 영상만 서명');
await rpc(ADMIN, 'qts_admin_publish', 'file', 1, true);
ok((await access(A, [P1])).length === 1, '공개한 자료 서명');
s = await rpc(A, 'qts_state');
ok(s.lessons.length === 1 && s.lessons[0].key === V1 && s.lessons[0].quiz === null, '수강생 화면: 공개한 편만');

// 5) 영상 → 퀴즈 → 채점
ok((await rpc(A, 'qts_quiz', 1)).why === 'watch' && (await rpc(A, 'qts_answer', 1, 0)).why === 'watch', '영상을 보기 전에는 퀴즈 안 열림');
ok((await rpc(A, 'qts_watched', 2)).ok === false, '공개 전 편은 본 것으로 못 함');
await rpc(A, 'qts_watched', 1);
let z = await rpc(A, 'qts_quiz', 1);
ok(z.ok && z.o.length === 4 && z.a === null && z.ex === null, '퀴즈에 정답 · 풀이가 실리지 않음', z);
let r = await rpc(A, 'qts_answer', 1, (l1.quiz_a + 1) % 4);
ok(r.ok && r.right === false && !('ex' in r), '틀리면 정답을 알려 주지 않음');
ok((await rpc(A, 'qts_answer', 1, 9)).ok === false, '없는 보기는 거절');
r = await rpc(A, 'qts_answer', 1, l1.quiz_a);
ok(r.right && r.ex === '풀이1', '맞히면 풀이');
s = await rpc(A, 'qts_state');
ok(s.lessons[0].passed && s.lessons[0].tries === 2, '마친 편으로 기록');
z = await rpc(A, 'qts_quiz', 1);
ok(z.a === l1.quiz_a && z.ex === '풀이1', '마친 뒤에는 정답과 풀이를 다시 봄');

// 6) 승인 방식 · 멈춤
await rpc(ADMIN, 'qts_admin_settings', null, 'approve');
ok((await rpc(B, 'qts_apply')).status === 'pending' && (await access(B, [V1])).length === 0, '승인 방식: 신청만으로는 못 봄');
const pp = (await rpc(ADMIN, 'qts_admin_people')).people;
ok(pp.length === 2 && pp[0].status === 'pending' && pp[0].name === '테스트_나' && pp[1].passed === 1, '수강생 목록: 기다리는 분이 먼저');
await rpc(ADMIN, 'qts_admin_enroll', B, 'active');
ok((await access(B, [V1])).length === 1, '승인 뒤 봄');
await rpc(ADMIN, 'qts_admin_enroll', B, 'stopped');
ok((await access(B, [V1])).length === 0 && (await rpc(B, 'qts_apply')).status === 'stopped', '멈추면 못 보고, 다시 신청해도 풀리지 않음');
await db.exec(`update public.qts_enroll set status = 'pending' where user_id = '${B}'`);
await rpc(ADMIN, 'qts_admin_settings', null, 'open');
ok((await rpc(B, 'qts_state')).status === 'active', '즉시 방식으로 바꾸면 기다리던 신청도 수강으로');

// 7) 자료실 규칙은 그대로 · 닫으면 막힘
await db.exec(`insert into public.resources values ('https://x.test/f/resources/${ADMIN}/9-r.pdf')`);
ok((await access(B, [`resources/${ADMIN}/9-r.pdf`, `resources/${ADMIN}/8-n.pdf`, `gyojeok/${ADMIN}/1-p.jpg`])).length === 1, '자료실 파일은 예전처럼, 다른 것은 막힘');
await rpc(ADMIN, 'qts_admin_settings', false, null);
ok((await access(A, [V1])).length === 0 && (await rpc(A, 'qts_state')).open === false, '과정을 닫으면 영상도 막힘');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
