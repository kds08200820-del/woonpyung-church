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
create schema auth; create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth, public, storage to authenticated, anon;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id bigint generated always as identity, bucket_id text, name text);
alter table storage.objects enable row level security;
grant select, insert on storage.objects to authenticated;
create table public.admins(uid uuid primary key);
create table public.profiles(id uuid primary key, name text);
create table public.member_links(user_id uuid primary key, member_status text, member_key text, member_name text, spouse_key text);
create function public.my_member_keys() returns setof text language sql stable security definer as $$
  select k from public.member_links l, unnest(array[l.member_key, l.spouse_key]) k where l.user_id = auth.uid() and k is not null $$;
create table public.resources(path text);
create function public.is_finance() returns boolean language sql stable as $$ select false $$;
create table public.schema_log(file text primary key, applied_at timestamptz not null default now(), note text);
insert into auth.users values ('${ADMIN}'), ('${A}'), ('${B}');
insert into public.admins values ('${ADMIN}');
insert into public.profiles values ('${A}', '테스트_가'), ('${B}', '테스트_나');
insert into public.member_links values ('${A}', '정회원', '테스트_가|19800101', '테스트_가', '테스트_짝|19820202');
`);
// ── 준비 끝 ──
for (const f of ['member_files', 'affairs_modules', '20261022_0940_edu_extra', '20261111_1900_edu_disciple']) await db.exec(fs.readFileSync(repo + '/supabase/' + f + '.sql', 'utf8'));
const mig = fs.readFileSync(repo + '/supabase/20261227_1000_qt_school.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
const book = fs.readFileSync(repo + '/supabase/20261227_1800_qt_book.sql', 'utf8');
await db.exec(book); await db.exec(book);
ok(true, '두 번 실행');
// 수강료(20261227_2000): 신청서 표가 있어야 한다. 이미 개설된 1기에 10,000원이 적히는지 본 뒤 지운다
await db.exec(`create table public.app_forms(id bigint primary key, title text, pay_bank text not null default '', pay_account text not null default '', pay_holder text not null default '', published boolean);
  insert into public.app_forms values (1, '다른 신청서', '은행', '111', '가', true), (2, '찬양집 ''모두의찬양 '' 신청', '은행', '222-3', '나', true), (3, '계좌 없음', '', '', '', true);
  insert into public.edu_records(title, cohort, course_code) values ('QT 학교', '1기', 'qt')`);
const fee = fs.readFileSync(repo + '/supabase/20261227_2000_qt_fee.sql', 'utf8');
await db.exec(fee); await db.exec(fee);
ok(JSON.stringify((await db.query('select fee, pay_form::int, apply_state from public.qts_runs')).rows) === JSON.stringify([{ fee: 10000, pay_form: 2, apply_state: 'draft' }]), '1기 10,000원 · 모두의찬양 계좌 · 신청은 아직 안 엶');
await db.exec(`update public.qts_runs set fee = 5000`); await db.exec(fee);
ok((await db.query('select fee from public.qts_runs')).rows[0].fee === 5000, '다시 실행해도 바꾼 수강료는 그대로');
const md5 = async () => JSON.stringify((await db.query(`select proname, md5(prosrc) h from pg_proc where proname in ('qts_state','qts_admin_state','qts_can_file','qts_watched') order by 1`)).rows.map(x => x.h.slice(0, 8)));
console.log('  앞 판 함수', await md5());
const got = fs.readFileSync(repo + '/supabase/20261228_0900_qt_pace.sql', 'utf8');
await db.exec(got); await db.exec(got);
ok((await db.query('select start_by from public.qts_runs')).rows[0].start_by === 'run', '교재 수령 확인: 두 번 실행 · 있던 기수는 꺼진 채로');
const text = fs.readFileSync(repo + '/supabase/20261228_1030_qt_textbook.sql', 'utf8');
await db.exec(text);
ok((await db.query('select start_by from public.qts_runs')).rows[0].start_by === 'receipt', '교재 수령하기: 있던 기수가 receipt 로');
await db.exec(`update public.qts_runs set start_by = 'run'`); await db.exec(text);
ok((await db.query('select start_by from public.qts_runs')).rows[0].start_by === 'run', '다시 실행해도 그사이 바꾼 방식은 그대로');
await db.exec(`delete from public.edu_records where course_code = 'qt'`);

const as = async (uid, sql, params) => {
  await db.exec(`select set_config('t.uid','${uid || ''}',false); set role ${uid ? 'authenticated' : 'anon'}`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role'); }
};
const rpc = async (uid, fn, ...args) => (await as(uid, `select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) r`, args))[0].r;
const denied = async (uid, sql) => { try { await as(uid, sql); return false; } catch (e) { return /permission denied|row-level security/.test(e.message); } };
const V = no => `resources/${ADMIN}/17654000000${String(no).padStart(2, '0')}-v.mp4`, P1 = 'qts_books/1765400000099-c.pdf', BK = P1.slice(10), P2 = `resources/${ADMIN}/1765400000098-t.pdf`;
const info = (no, x = {}) => JSON.stringify({ id: 'qt-0' + no, ch: no, week: Math.floor((no - 1) / 7) + 1, title: '제목' + no, summary: '소개', q: '문제' + no, o: ['정답', '나', '다', '라'], ex: '풀이' + no, ...x });
const access = (uid, keys) => rpc(uid, 'file_access', keys);

// 1) 개설 → 신청 받기 전
const RUN = (await as(ADMIN, `insert into public.edu_records(title, cohort, edu_date, course_code) values ('QT 학교', '1기', current_date, 'qt') returning id`))[0].id;
const OTHER = (await as(ADMIN, `insert into public.edu_records(title, edu_date) values ('다른 교육', current_date) returning id`))[0].id;
ok((await rpc(A, 'qts_state')).run === null && !('lessons' in await rpc(null, 'qts_state')), '개설만 하면 성도에게는 아무것도 안 보임');
ok((await rpc(A, 'qts_apply', RUN)).ok === false, '신청을 받기 전에는 신청 안 됨');
let r = await rpc(ADMIN, 'qts_admin_runs');
ok(r.runs.length === 1 && r.runs[0].state === 'draft' && r.runs[0].noticed === false, '교육관리 목록: 개설만 된 상태');

// 2) 권한
for (const t of ['qts_runs', 'qts_enroll', 'qts_lessons', 'qts_files', 'qts_progress', 'qts_tasks']) ok(await denied(A, `select * from public.${t}`), t + ': 직접 읽기 막힘');
ok(await denied(null, `select public.qts_apply('${RUN}')`) && await denied(null, `select public.qts_quiz('${RUN}', 1)`) && await denied(A, `select public.qts_ready('${RUN}', '${A}')`), '로그인 전 · 안쪽 함수 막힘');
ok(!(await rpc(A, 'qts_admin_lesson', 1, info(1), V(1))).ok && !(await rpc(A, 'qts_admin_publish', 'lesson', 1, true)).ok && !(await rpc(A, 'qts_admin_quiz', 1)).ok &&
  !(await rpc(A, 'qts_admin_state', RUN)).ok && !(await rpc(A, 'qts_admin_runs')).ok && !(await rpc(A, 'qts_admin_enroll', RUN, A, 'active')).ok && !(await rpc(A, 'qts_admin_run', RUN, 'open', null, null)).ok &&
  !(await rpc(A, 'qts_admin_return', RUN, A, 1, '')).ok && !(await rpc(A, 'qts_admin_cert', RUN, A)).ok && !(await rpc(A, 'qts_admin_file', 'x.pdf', 'x', null, P1)).ok, '성도: 관리 함수 모두 거절');

// 3) 편 저장 검사 · 공개 전 미리 보기
const bad = async (no, x, m) => ok((await rpc(ADMIN, 'qts_admin_lesson', no, typeof x === 'string' ? x : info(no, x), null)).ok === false, '거절: ' + m);
await bad(29, info(29), '29편'); await bad(1, info(2), '이름과 ch 가 다름'); await bad(1, { week: 2 }, '주차가 다름'); await bad(1, { title: ' ' }, '제목 없음');
await bad(1, { q: '' }, '문제 없음'); await bad(1, { o: ['하나'] }, '보기 하나'); await bad(1, { o: ['가', '가'] }, '같은 보기'); await bad(1, { o: '글' }, '보기가 글'); await bad(1, { ox: true, o: null, a: 'true' }, 'O/X 정답이 글');
ok((await rpc(ADMIN, 'qts_admin_lesson', 1, null, `resources/${ADMIN}/../x.mp4`)).ok === false, '거절: 이상한 영상 자리');
ok((await rpc(ADMIN, 'qts_admin_lesson', 1, null, V(1))).ok && (await rpc(ADMIN, 'qts_admin_publish', 'lesson', 1, true)).ok === false, '영상만 있으면 공개 안 됨');
ok((await rpc(ADMIN, 'qts_admin_lesson', 1, info(1), null)).ok, '퀴즈를 나중에 따로 저장');
const l1 = (await db.query('select * from public.qts_lessons where no = 1')).rows[0];
ok(l1.video_key === V(1) && l1.quiz_o[l1.quiz_a] === '정답' && l1.quiz_o.length === 4, '섞은 뒤에도 정답 번호가 맞고 영상은 그대로');
await rpc(ADMIN, 'qts_admin_lesson', 2, info(2, { ox: true, a: false, o: undefined }), V(2));
ok((await rpc(ADMIN, 'qts_admin_quiz', 2)).a === 1, 'O/X: a=false → X · 공개 전에도 관리자는 퀴즈를 봄');
let s = await rpc(ADMIN, 'qts_state');
ok(s.run === null && s.can && s.lessons.length === 2 && s.lessons[0].key === V(1) && (await access(ADMIN, [V(1)])).length === 1, '공개 전에도 관리자는 영상을 봄');
await rpc(ADMIN, 'qts_admin_publish', 'lesson', 1, true);
const book1 = async uid => (await as(uid, `select name from storage.objects where bucket_id = 'qts_books'`)).length;
await as(ADMIN, `insert into storage.objects(bucket_id, name) values ('qts_books', '${BK}'), ('qts_books', 'draft.pdf')`);
ok(await denied(A, `insert into storage.objects(bucket_id, name) values ('qts_books', 'x.pdf')`) && await book1(ADMIN) === 2 && await book1(A) === 0, '교재 보관함: 올리기는 관리자만');
ok(!(await rpc(ADMIN, 'qts_admin_file', '교재.pdf', '교재', null, P2)).ok && !(await rpc(ADMIN, 'qts_admin_file', '과제.pdf', '과제', 1, P1)).ok, '교재는 교재 보관함, 과제지는 자료 자리만');
await rpc(ADMIN, 'qts_admin_file', '교재.pdf', '교재', null, P1); await rpc(ADMIN, 'qts_admin_publish', 'file', 1, true);
await rpc(ADMIN, 'qts_admin_file', 'QT학교_1주_과제.pdf', '1주 과제', 1, P2); await rpc(ADMIN, 'qts_admin_publish', 'file', 2, true);

// 4) 공지 → 신청 받기 → 허락
ok(!(await rpc(ADMIN, 'qts_admin_run', OTHER, 'open', null, null)).ok, '다른 교육은 QT 학교로 못 엶');
ok(!(await rpc(ADMIN, 'qts_admin_run', RUN, 'open', '2020-01-01', null)).ok, '지난 마감일은 거절');
await rpc(ADMIN, 'qts_admin_run', RUN, 'open', '2999-01-01', null);
ok((await rpc(ADMIN, 'qts_admin_state', RUN)).start_by === 'receipt', '새 기수의 처음 값: 교재 수령하기를 누르면');
await rpc(ADMIN, 'qts_admin_start', RUN, 'run'); await rpc(ADMIN, 'qts_admin_run', RUN, null, null, true);
r = await rpc(ADMIN, 'qts_admin_state', RUN);
ok(r.applying && r.apply_to === '2999-01-01' && r.noticed_at, '공지 표시가 신청 상태와 마감일을 바꾸지 않음', r);
s = await rpc(null, 'qts_state');
ok(s.run.applying && s.lessons.length === 1 && s.lessons[0].key === null && s.files[0].key === null, '로그인 전: 제목만, 파일 자리 없음');
ok((await rpc(A, 'qts_apply', RUN)).status === 'pending', '신청하면 기다림');
s = await rpc(A, 'qts_state');
ok(s.can === false && s.lessons[0].key === null && (await access(A, [V(1), P1, P2])).length === 0 && !(await rpc(A, 'qts_got', RUN)).ok && await book1(A) === 0 && !(await rpc(A, 'qts_watched', RUN, 1)).ok, '허락 전: 영상 · 자료 · 퀴즈 안 열림');
r = await rpc(ADMIN, 'qts_admin_state', RUN);
ok(r.people.length === 1 && r.people[0].name === '테스트_가' && r.people[0].linked, '신청자 목록');
await rpc(ADMIN, 'qts_admin_enroll', RUN, A, 'active');
s = await rpc(A, 'qts_state');
ok(JSON.stringify(await access(A, [V(1), V(2), P1, P2])) === JSON.stringify([V(1), P2]) && s.book === null && s.files.find(f => !f.week).key === null && s.files.find(f => f.week).key === P2 && await book1(A) === 0, '허락 뒤: 공개한 영상과 과제지만, 교재는 수령 전이라 안 열림', s.files);
ok((await rpc(A, 'qts_got', RUN)).ok && !(await rpc(B, 'qts_got', RUN)).ok && await denied(null, `select public.qts_got('${RUN}')`), '교재 수령하기: 허락받은 본인만');
s = await rpc(A, 'qts_state');
ok(s.book && s.mine.got && s.files.find(f => !f.week).key === P1 && await book1(A) === 1 && await book1(B) === 0 && JSON.stringify(await access(A, [V(1), V(2), P1])) === JSON.stringify([V(1)]), '교재를 수령하면 화면으로 읽을 수 있고, 내려받는 주소는 나오지 않음');
await rpc(ADMIN, 'qts_admin_publish', 'file', 1, false);
ok(await book1(A) === 0, '공개를 내리면 교재도 닫힘'); await rpc(ADMIN, 'qts_admin_publish', 'file', 1, true);
await rpc(A, 'qts_got', RUN);
ok((await rpc(A, 'qts_state')).book === s.book && (await rpc(ADMIN, 'qts_admin_state', RUN)).people[0].book === s.book, '다시 눌러도 처음 신청한 때 · 관리자 화면에도');
await db.exec(`update public.edu_records set edu_date = current_date + 9 where id = '${RUN}'`);
s = await rpc(A, 'qts_state');
ok(s.started === false && !s.can && s.lessons[0].key === null && JSON.stringify(await access(A, [V(1), P1, P2])) === JSON.stringify([P2]) && await book1(A) === 1 && /개강/.test((await rpc(A, 'qts_watched', RUN, 1)).error) && (await access(ADMIN, [V(1)])).length === 1, '개강 전: 교재와 과제지만 열리고 영상은 닫힘, 관리자는 그대로 봄');
await db.exec(`update public.edu_records set edu_date = current_date where id = '${RUN}'`);
await rpc(ADMIN, 'qts_admin_run', RUN, 'closed', null, null);
ok(!(await rpc(B, 'qts_apply', RUN)).ok && (await rpc(B, 'qts_state')).run === null && (await rpc(A, 'qts_state')).can, '마감 뒤: 새 신청은 막고 수강생은 그대로');

// 5) 영상 → 퀴즈 → 채점
ok((await rpc(A, 'qts_quiz', RUN, 1)).why === 'watch' && (await rpc(A, 'qts_answer', RUN, 1, 0)).why === 'watch', '영상을 보기 전에는 퀴즈 안 열림');
ok(!(await rpc(A, 'qts_watched', RUN, 2)).ok, '공개 전 편은 본 것으로 못 함');
await rpc(A, 'qts_watched', RUN, 1);
let z = await rpc(A, 'qts_quiz', RUN, 1);
ok(z.ok && z.o.length === 4 && z.a === null && z.ex === null, '퀴즈에 정답 · 풀이가 실리지 않음', z);
r = await rpc(A, 'qts_answer', RUN, 1, (l1.quiz_a + 1) % 4);
ok(r.ok && r.right === false && !('ex' in r), '틀리면 정답을 알려 주지 않음');
ok(!(await rpc(A, 'qts_answer', RUN, 1, 9)).ok, '없는 보기는 거절');
r = await rpc(A, 'qts_answer', RUN, 1, l1.quiz_a);
ok(r.right && r.ex === '풀이1' && (await rpc(A, 'qts_quiz', RUN, 1)).a === l1.quiz_a, '맞히면 풀이, 마친 뒤 다시 봄');

// 6) 과제
const F = (u, n = 'a.pdf') => JSON.stringify([{ path: `${RUN}/${u}/1-${n}`, name: '과제.pdf' }]);
ok(!(await rpc(A, 'qts_task_save', RUN, 1, ' ', null)).ok && !(await rpc(A, 'qts_task_save', RUN, 5, '글', null)).ok && !(await rpc(A, 'qts_task_save', RUN, 1, '글', F(B))).ok && !(await rpc(B, 'qts_task_save', RUN, 1, '글', null)).ok, '과제: 빈 것 · 5주 · 남의 파일 · 수강생 아님 거절');
ok((await rpc(A, 'qts_task_save', RUN, 1, '느낀 점', F(A))).ok, '과제 냄');
ok(await denied(A, `insert into storage.objects(bucket_id, name) values ('qts_tasks', '${RUN}/${B}/x.pdf')`) && await denied(B, `insert into storage.objects(bucket_id, name) values ('qts_tasks', '${RUN}/${B}/x.pdf')`), '파일: 남의 자리 · 수강생 아닌 사람은 못 올림');
await as(A, `insert into storage.objects(bucket_id, name) values ('qts_tasks', '${RUN}/${A}/x.pdf')`);
const seen = async u => (await as(u, 'select count(*)::int n from storage.objects where bucket_id = \'qts_tasks\''))[0].n;
ok(await seen(A) === 1 && await seen(ADMIN) === 1 && await seen(B) === 0, '파일: 본인과 관리자만 봄');
await rpc(ADMIN, 'qts_admin_return', RUN, A, 1, '조금 더 적어 주세요');
s = await rpc(A, 'qts_state');
ok(s.tasks[0].returned && s.tasks[0].reply === '조금 더 적어 주세요', '돌려보냄');

// 7) 수료증
ok(!(await rpc(ADMIN, 'qts_admin_cert', RUN, A)).ok, '덜 마치면 발급 안 됨');
for (let n = 1; n <= 28; n++) { if (n > 1) await rpc(ADMIN, 'qts_admin_lesson', n, info(n), V(n)); await rpc(ADMIN, 'qts_admin_publish', 'lesson', n, true); }
const key = (await db.query('select no, quiz_a from public.qts_lessons order by no')).rows;
await db.exec(`update public.edu_records set edu_date = current_date - 28 where id = '${RUN}'`);
for (const w of [2, 3, 4]) await rpc(A, 'qts_task_save', RUN, w, '글', null);
for (const k of key) { await rpc(A, 'qts_watched', RUN, k.no); await rpc(A, 'qts_answer', RUN, k.no, k.quiz_a); }
ok((await rpc(A, 'qts_state')).ready === false && !(await rpc(ADMIN, 'qts_admin_cert', RUN, A)).ok, '돌려보낸 과제를 다시 내기 전에는 발급 안 됨');
await rpc(A, 'qts_task_save', RUN, 1, '더 적음', null);
ok((await rpc(A, 'qts_state')).ready === true, '28편 퀴즈와 4주 과제 → 발급 대상');
await db.exec(`update public.member_links set member_key = null where user_id = '${A}'`);
ok(/교적/.test((await rpc(ADMIN, 'qts_admin_cert', RUN, A)).error), '교적에 이어지지 않으면 이유를 알림');
await db.exec(`update public.member_links set member_key = '테스트_가|19800101' where user_id = '${A}'`);
r = await rpc(ADMIN, 'qts_admin_cert', RUN, A);
const Y = new Date(Date.now() + 9 * 3600e3).getUTCFullYear();
ok(r.ok && r.cert_no === `${Y}-큐-001` && (await rpc(ADMIN, 'qts_admin_cert', RUN, A)).already, '발급 번호 · 두 번 눌러도 하나', r);
ok((await rpc(A, 'qts_state')).cert.no === r.cert_no && !(await rpc(A, 'qts_task_save', RUN, 1, '또', null)).ok, '내 화면에 수료증 · 수료 뒤 과제는 못 바꿈');
await db.exec(`insert into public.member_links values ('${B}', '정회원', '테스트_짝|19820202', '테스트_짝', '테스트_가|19800101');
  insert into public.member_files(member_key, title, file_url) values ('테스트_가|19800101', '다른 문서', null)`);
const docs = async u => (await as(u, 'select title from public.member_files order by id')).map(x => x.title);
ok((await docs(A)).length === 2 && JSON.stringify(await docs(B)) === JSON.stringify(['다른 문서']), '자료실: 수료증은 본인에게만, 다른 문서는 예전처럼 배우자도', [await docs(A), await docs(B)]);
ok((await as(A, 'select id from public.edu_completions')).length === 1 && (await as(B, 'select id from public.edu_completions')).length === 0, '수료증 쪽: 본인만 열림');
await rpc(ADMIN, 'edu_complete_void', r.id, true);
ok((await rpc(ADMIN, 'qts_admin_cert', RUN, A)).cert_no === `${Y}-큐-002`, '취소한 뒤 다시 발급하면 새 번호');

// 8) 멈춤 · 다음 기수 · 다른 규칙은 그대로
await rpc(ADMIN, 'qts_admin_enroll', RUN, A, 'stopped');
ok((await access(A, [V(1)])).length === 0, '멈추면 영상 막힘');
await rpc(ADMIN, 'qts_admin_enroll', RUN, A, 'active');
const RUN2 = (await as(ADMIN, `insert into public.edu_records(title, cohort, edu_date, course_code) values ('QT 학교', '2기', current_date + 60, 'qt') returning id`))[0].id;
await rpc(ADMIN, 'qts_admin_run', RUN2, 'open', null, null);
ok((await rpc(B, 'qts_state')).run.cohort === '2기' && (await rpc(A, 'qts_state')).run.cohort === '2기' && (await rpc(A, 'qts_state')).lessons[0].passed === false, '2기를 열면 새 신청자와 수료한 분에게 2기가 보이고 진도는 따로');
await db.exec(`insert into public.resources values ('https://x.test/f/resources/${ADMIN}/9-r.pdf')`);
ok((await access(B, [`resources/${ADMIN}/9-r.pdf`, `resources/${ADMIN}/8-n.pdf`, `gyojeok/${ADMIN}/1-p.jpg`])).length === 1, '자료실 파일은 예전처럼, 다른 것은 막힘');
let kept = false; try { await as(ADMIN, `delete from public.edu_records where id = '${RUN}'`); } catch (e) { kept = /foreign key/.test(e.message); }
ok(kept, '신청이 있는 기수는 지워지지 않음');

// 9) 수강료 · 입금 확인
const C = U(3);
await db.exec(`insert into auth.users values ('${C}')`);
ok(!(await rpc(C, 'qts_admin_fee', RUN2, 0, null)).ok && !(await rpc(C, 'qts_admin_paid', RUN2, C, true)).ok && await denied(null, `select public.qts_admin_fee('${RUN2}', 0, null)`), '수강료 · 입금 확인은 관리자만');
ok(!(await rpc(ADMIN, 'qts_admin_fee', RUN2, 10000, null)).ok && !(await rpc(ADMIN, 'qts_admin_fee', RUN2, 10000, 3)).ok && !(await rpc(ADMIN, 'qts_admin_fee', RUN2, -1, 2)).ok && !(await rpc(ADMIN, 'qts_admin_fee', OTHER, 1, 2)).ok, '계좌 없는 수강료 · 음수 · 다른 교육은 거절');
ok((await rpc(ADMIN, 'qts_admin_fee', RUN2, 10000, 2)).ok, '수강료 저장');
let g = await rpc(null, 'qts_state');
ok(g.run.fee === 10000 && g.pay === null && !JSON.stringify(g).includes('222-3'), '로그인 전: 수강료는 보이고 계좌는 안 옴');
ok((await rpc(C, 'qts_state')).pay.account === '222-3', '로그인하면 계좌가 보임');
ok(!(await rpc(ADMIN, 'qts_admin_paid', RUN2, C, true)).ok, '신청 전에는 입금 확인 안 됨');
await rpc(C, 'qts_apply', RUN2);
g = await rpc(C, 'qts_state');
ok(g.status === 'pending' && g.pay.account === '222-3' && g.paid === null, '신청한 뒤에도 입금 전이면 계좌가 보임');
await rpc(ADMIN, 'qts_admin_paid', RUN2, C, true);
g = await rpc(C, 'qts_state'); r = await rpc(ADMIN, 'qts_admin_state', RUN2);
ok(g.paid && g.pay === null && g.status === 'pending' && r.fee === 10000 && r.pay_form === 2 && r.people.find(p => p.id === C).paid, '입금 확인: 계좌가 사라지고 관리자 화면에 남음 · 허락은 따로');
await rpc(ADMIN, 'qts_admin_paid', RUN2, C, false);
ok((await rpc(C, 'qts_state')).paid === null, '입금 확인 취소');

// 10) 교재 수령 확인 · 주차별 열림 · 다짐 · 진도(20261228_0900)
const days = (await db.query(`select public.qts_open_day(m, f::date, g::date)::text d from (values
  ('run','2027-01-10',null), ('receipt','2027-01-10',null), ('receipt','2027-01-10','2027-01-05'), ('receipt','2027-01-10','2027-01-13'),
  ('sunday',null,null), ('sunday',null,'2027-02-14'), ('sunday',null,'2027-02-15'), ('sunday',null,'2027-02-20'), ('sunday','2027-02-15','2027-02-10'), ('sunday','2027-02-14','2027-02-10')) v(m,f,g)`)).rows.map(x => x.d);
ok(JSON.stringify(days) === JSON.stringify(['2027-01-10', null, '2027-01-10', '2027-01-13', null, '2027-02-14', '2027-02-21', '2027-02-21', '2027-02-21', '2027-02-14']), '열리는 날: 1기식(전이면 개강일 · 뒤면 바로) · 주일식(주일이면 그날 · 아니면 다음 주일 · 시작일 전이면 시작일부터)', days);
ok(!(await rpc(C, 'qts_admin_start', RUN2, 'sunday')).ok && !(await rpc(C, 'qts_admin_got', RUN2, C, true)).ok && await denied(null, `select public.qts_got('${RUN2}')`) && await denied(C, `select public.qts_week_open('${RUN2}','${C}',1)`), '방식 · 대신 확인은 관리자만, 안쪽 함수 막힘');
ok(!(await rpc(ADMIN, 'qts_admin_start', RUN2, 'x')).ok && !(await rpc(ADMIN, 'qts_admin_start', OTHER, 'sunday')).ok, '모르는 방식 · 다른 교육은 거절');
await db.exec(`update public.edu_records set edu_date = null, end_date = null where id = '${RUN2}'`);
await rpc(ADMIN, 'qts_admin_enroll', RUN2, C, 'active'); await rpc(ADMIN, 'qts_admin_start', RUN2, 'run');
g = await rpc(C, 'qts_state');
ok(g.can && g.started && g.mine.need === false && (await access(C, [V(1)])).length === 1 , '꺼져 있으면 전과 같음(바로 열림 · 확인 단추 없음)');
await rpc(ADMIN, 'qts_admin_start', RUN2, 'receipt');
g = await rpc(C, 'qts_state');
ok(!g.can && !g.started && g.mine.got === null && g.lessons.every(l => !l.key) && (await access(C, [V(1)])).length === 0 && !(await rpc(C, 'qts_watched', RUN2, 1)).ok, '확인을 누르기 전에는 영상이 막힘');
r = await rpc(ADMIN, 'qts_admin_state', RUN2);
ok(r.start_by === 'receipt' && r.people.find(p => p.id === C).got === null, '관리 화면: 아직 누르지 않은 분');
ok((await rpc(C, 'qts_got', RUN2)).ok, '교재 수령 확인');
g = await rpc(C, 'qts_state');
ok(g.can && g.mine.got && (await access(C, [V(1)])).length === 1 && (await rpc(C, 'qts_watched', RUN2, 1)).ok, '시작일 뒤에 누르면 바로 열림');
const t0 = g.mine.got; await rpc(C, 'qts_got', RUN2);
ok((await rpc(C, 'qts_state')).mine.got === t0, '다시 눌러도 처음 누른 때가 남음');
await db.exec(`update public.edu_records set edu_date = (now() at time zone 'Asia/Seoul')::date + 5 where id = '${RUN2}'`);
g = await rpc(C, 'qts_state');
ok(!g.can && g.mine.from === g.run.from && (await access(C, [V(1)])).length === 0, '시작일 전에 눌렀으면 시작일에 열림');
await db.exec(`update public.edu_records set edu_date = null where id = '${RUN2}'`);
await rpc(ADMIN, 'qts_admin_start', RUN2, 'sunday');
const kst = new Date(Date.now() + 9 * 3600e3), dow = kst.getUTCDay(), iso = n => new Date(kst.getTime() + n * 864e5).toISOString().slice(0, 10), nx = (7 - dow) % 7;
g = await rpc(C, 'qts_state');
ok(g.mine.from === iso(nx) && g.mine.to === iso(nx + 27) && g.mine.until === iso(nx + 34) && g.can === (nx === 0), '주일식: 다가오는 주일부터 4주 · 보충 1주', g.mine);
await db.exec(`update public.qts_enroll set got_at = now() - interval '8 days' where user_id = '${C}'`);
ok((await rpc(C, 'qts_state')).can && (await access(C, [V(1)])).length === 1, '그 주일이 지나면 열림');
ok((await rpc(ADMIN, 'qts_admin_state', RUN2)).people.find(p => p.id === C).from <= iso(0), '관리 화면: 열린 날');
await rpc(ADMIN, 'qts_admin_got', RUN2, C, false);
ok(!(await rpc(C, 'qts_state')).can && (await rpc(ADMIN, 'qts_admin_got', RUN2, C, true)).ok && (await rpc(C, 'qts_state')).mine.got, '관리자: 확인 취소 · 대신 확인');
await rpc(B, 'qts_apply', RUN2);
ok(!(await rpc(B, 'qts_got', RUN2)).ok && !(await rpc(ADMIN, 'qts_admin_got', RUN2, B, true)).ok && (await rpc(B, 'qts_state')).mine === null, '허락받기 전에는 누를 수 없음');

// 11) 주차별 열림: 날이 되고 앞 주 과제를 내야 다음 주 일곱 편이 열린다
const wd = (await db.query(`select public.qts_week_day(m, f::date, g::date, w)::text d from (values
  ('run','2027-01-10',null,1), ('run','2027-01-10',null,2), ('run','2027-01-10',null,4), ('receipt','2027-01-10','2027-01-05',2), ('receipt','2027-01-10','2027-01-13',2), ('receipt','2027-01-10','2027-01-20',2),
  ('sunday',null,'2027-02-16',1), ('sunday',null,'2027-02-16',4), ('sunday',null,null,2)) v(m,f,g,w)`)).rows.map(x => x.d);
ok(JSON.stringify(wd) === JSON.stringify(['2027-01-10', '2027-01-17', '2027-01-31', '2027-01-17', '2027-01-17', '2027-01-20', '2027-02-21', '2027-03-14', null]), '주마다 열리는 날: 1기 1/10 · 1/17 · 1/31, 주일식은 자기 첫 주일부터', wd);
const RUN3 = (await as(ADMIN, `insert into public.edu_records(title, cohort, edu_date, course_code) values ('QT 학교', '3기', (now() at time zone 'Asia/Seoul')::date - 3, 'qt') returning id`))[0].id;
await rpc(ADMIN, 'qts_admin_run', RUN3, 'open', null, null); await rpc(ADMIN, 'qts_admin_start', RUN3, 'run'); await rpc(ADMIN, 'qts_admin_enroll', RUN2, B, 'stopped');
const D = U(4); await db.exec(`insert into auth.users values ('${D}')`);
await rpc(D, 'qts_apply', RUN3);
ok(!(await rpc(D, 'qts_pledge', RUN3, '06:30')).ok, '다짐: 허락받기 전에는 안 됨');
await rpc(ADMIN, 'qts_admin_enroll', RUN3, D, 'active');
const st3 = async () => rpc(D, 'qts_state'), opened = x => x.mine.weeks.map(w => +w.open).join('');
g = await st3();
ok(opened(g) === '1000' && g.lessons.filter(l => l.key).length === 7 && (await access(D, [V(1), V(7), V(8)])).length === 2 && g.mine.weeks[1].day === iso(4), '첫 주: 일곱 편만 열림', g.mine);
ok((await rpc(D, 'qts_watched', RUN3, 7)).ok && /과제/.test((await rpc(D, 'qts_watched', RUN3, 8)).error), '한 주 안에서는 순서 없이, 다음 주는 막힘');
ok(!(await rpc(D, 'qts_task_save', RUN3, 2, '미리', null)).ok && (await rpc(D, 'qts_task_save', RUN3, 1, '했음', null)).ok && opened(await st3()) === '1000', '열리지 않은 주 과제는 못 냄 · 과제를 일찍 내도 날이 되어야 열림');
await db.exec(`update public.edu_records set edu_date = edu_date - 7 where id = '${RUN3}'`);
ok(opened(await st3()) === '1100' && (await access(D, [V(8), V(14), V(15)])).length === 2, '날이 되고 과제를 냈으면 2주 일곱 편이 열림');
await rpc(ADMIN, 'qts_admin_return', RUN3, D, 1, '다시');
ok(opened(await st3()) === '1100' && (await rpc(D, 'qts_task_save', RUN3, 1, '다시 냄', null)).ok, '과제를 돌려보내도 열린 주는 그대로, 다시 낼 수 있음');
await db.exec(`update public.edu_records set edu_date = edu_date - 21 where id = '${RUN3}'`);
ok(opened(await st3()) === '1100', '날이 지나도 앞 주 과제를 내지 않으면 안 열림');
await rpc(D, 'qts_task_save', RUN3, 2, '함', null);
ok(opened(await st3()) === '1110', '2주 과제를 내면 3주가 바로 열림');
ok(!(await rpc(D, 'qts_pledge', RUN3, '25:00')).ok && !(await rpc(D, 'qts_pledge', RUN3, null)).ok && (await rpc(D, 'qts_pledge', RUN3, '06:30')).ok && (await rpc(D, 'qts_pledge', RUN3, '21:00')).ok && (await st3()).mine.pledge === '21:00' && await denied(null, `select public.qts_pledge('${RUN3}','06:30')`), '다짐 시간: 적고 바꿈');
r = await rpc(ADMIN, 'qts_admin_state', RUN3);
const pd = r.people.find(p => p.id === D);
ok(!JSON.stringify(r).includes('21:00') && !JSON.stringify(r).includes('pledge'), '다짐은 관리자 화면에 실리지 않음');
await rpc(D, 'qts_answer', RUN3, 7, (await db.query('select quiz_a from public.qts_lessons where no = 7')).rows[0].quiz_a);
const pe = (await rpc(ADMIN, 'qts_admin_state', RUN3)).people.find(p => p.id === D);
ok(JSON.stringify(pd.weeks) === '[0,0,0,0]' && JSON.stringify(pe.weeks) === '[1,0,0,0]' && pe.open === 3 && pe.last && pe.passed === 1 && pe.watched === 1, '진도: 주차별로 마친 강의 · 열린 주 · 마지막 수강', pe);
ok((await rpc(ADMIN, 'qts_admin_runs')).runs.find(x => x.id === RUN3).rate === 4 && (await rpc(ADMIN, 'qts_admin_runs')).runs.find(x => x.id === RUN).rate === 100, '기수 목록: 평균 진도');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
