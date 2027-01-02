// 중등부 · 고등부 소그룹 성경공부 모임 — 가짜 자료만(PGlite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const repo = process.argv[2] || '.', db = new PGlite();
let fail = 0;
const ok = (c, m, v) => { console.log(c ? '  ok' : '  FAIL', m, c ? '' : JSON.stringify(v)); if (!c) fail++; };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
await db.exec(`
create role anon nologin; create role authenticated nologin; create schema auth; create schema realtime;
grant usage on schema auth to authenticated, anon;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.u', true), '')::uuid $$;
create table public.pings(ev text, topic text);
create function realtime.send(p jsonb, e text, t text, priv boolean) returns void language sql as $$ insert into public.pings values (e, t) $$;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.print_room_owners(uid uuid primary key);
create table public.gyojeok(id bigserial primary key, name text, member_key text, groups text, ss_role text, ss_dept text);
create table public.member_links(user_id uuid primary key, member_key text, spouse_key text, member_name text);
create table public.ss_talent_items(id bigserial, name text, amount int);
insert into public.ss_talent_items(name, amount) values ('출석', 5), ('출석(지각)', 1);
create table public.ss_talents(id bigserial primary key, member_key text not null, child_name text, amount int not null default 0, reason text, talent_date date not null default current_date, created_by text);
create table public.attendance(id bigserial primary key, att_date date, service text, member_key text, member_name text, method text, late boolean, created_by text, checked_at timestamptz default now(), unique(att_date, service, member_key));
create function public.ss_student_roles() returns text[] language sql immutable as $$ select array['어린이','중학생','고등학생']::text[] $$;
create function public.ss_talent_attend() returns trigger language plpgsql security definer as $$ begin
  if tg_op = 'DELETE' then if not exists (select 1 from public.ss_talents t where t.member_key = old.member_key and t.talent_date = old.talent_date and t.reason like '%출석%') then
    delete from public.attendance where service = '주일학교' and member_key = old.member_key and att_date = old.talent_date; end if; return old; end if;
  if new.reason like '%출석%' then insert into public.attendance(att_date, service, member_key, member_name, method, late, created_by) values (new.talent_date, '주일학교', new.member_key, '', 'talent', false, '') on conflict do nothing; end if; return new; end $$;
create trigger ss_talent_attend after insert or delete on public.ss_talents for each row execute function public.ss_talent_attend();
insert into public.gyojeok(name, member_key, groups, ss_role, ss_dept) values
 ('가짜일', 'a|1', '중등부', '중학생', null), ('가짜이', 'b|1', '중등부', '중학생', null), ('가짜고', 'h|1', '고등부', '고등학생', null),
 ('가짜교사', 't|1', '1구역', '서기', '유초등부,중등부'), ('가짜고교사', 'u|1', '1구역', null, '고등부'), ('가짜부모', 'p|1', '1구역', '', null);
insert into public.member_links(user_id, member_key, spouse_key, member_name) values
 ('00000000-0000-0000-0000-000000000001', 'a|1', null, '가짜일'), ('00000000-0000-0000-0000-000000000002', 'b|1', null, '가짜이'), ('00000000-0000-0000-0000-000000000003', 'h|1', null, '가짜고'),
 ('00000000-0000-0000-0000-000000000004', 't|1', null, '가짜교사'), ('00000000-0000-0000-0000-000000000005', 'u|1', null, '가짜고교사'), ('00000000-0000-0000-0000-000000000006', 'p|1', 'a|1', '가짜부모');
insert into public.print_room_owners values ('00000000-0000-0000-0000-000000000009');`);
const F = '20270102_1800_ss_group_study.sql';
await db.exec(sql(F)); await db.exec(sql(F));
const S = JSON.stringify([{ t: 'cover', h: '표지', note: '교사만' }, { t: 'choice', h: '고르기', options: ['가', '나'] }, { t: 'ask', h: '나눔', note: '비밀' }]);
const L = (await db.query(`insert into public.ss_group_lessons(dept, lesson_date, title, scripture, slides) values
 ('중등부', public.ss_group_today(), '오늘', '본문', $1), ('고등부', public.ss_group_today(), '오늘고', '본문', $1), ('중등부', public.ss_group_today() + 7, '다음', '본문', $1) returning id, code`, [S])).rows;
const as = (n) => db.exec(`reset role; set t.u='${n ? '00000000-0000-0000-0000-00000000000' + n : ''}'; set role ${n ? 'authenticated' : 'anon'}`);
const call = async (n, f, ...a) => { await as(n); try { return (await db.query(`select public.${f}(${a.map((_, i) => '$' + (i + 1)).join(',')}) j`, a)).rows[0].j; } catch (e) { return { err: e.message, code: e.code }; } finally { await db.exec('reset role'); } };
const one = async (q) => (await db.query(q)).rows[0];
const P = 9, A = 1, B = 2, H = 3, T = 4, U = 5, PA = 6, [m, h, nx] = L;
let r;
ok(L[0].code.length === 12 && L[0].code !== L[1].code, 'QR 코드가 교재마다 다름');
ok((await call(0, 'ss_group_home')).code === '42501', '비회원 거절');
for (const t of ['lessons', 'rooms', 'entries', 'answers']) { await as(T); ok((await db.query('select * from public.ss_group_' + t).catch((e) => e)).code === '42501', '표 직접 읽기 거절 ' + t); }
await as(A); ok((await db.query("select public.ss_group_join(null, 'a|1', 'qr', null, '')").catch((e) => e)).code === '42501', '안쪽 함수 거절'); await db.exec('reset role');
ok((await call(T, 'ss_group_home')).depts[0].lessons.length === 0, '초안은 교사에게 안 보임');
ok((await call(P, 'ss_group_home')).depts.length === 2, '담임목사는 두 부서');
ok((await call(A, 'ss_group_enter', m.code)).state === 'none', '초안 QR 은 열리지 않음');
ok(!(await call(T, 'ss_group_publish', m.id, true)).ok && !(await call(T, 'ss_group_start', m.id)).ok, '교사는 공개 · 초안 시작 못 함');
for (const x of L) await call(P, 'ss_group_publish', x.id, true);
r = await call(T, 'ss_group_home'); ok(r.depts.length === 1 && r.depts[0].dept === '중등부' && r.depts[0].lessons.length === 2, '중등부 교사는 중등부만', r);
ok((await call(PA, 'ss_group_home')).depts.length === 0, '부모 계정에는 안 보임');
ok((await call(A, 'ss_group_enter', m.code)).state === 'before', '시작 전');
r = await call(A, 'ss_group_view', m.id); ok(r.ok && !r.slides && !r.slide && !r.code && !r.topic, '시작 전 학생에게 내용 · 코드 없음', r);
ok(!(await call(U, 'ss_group_start', m.id)).ok && !(await call(A, 'ss_group_start', m.id)).ok, '다른 부서 교사 · 학생은 시작 못 함');
ok((await call(T, 'ss_group_start', m.id)).ok, '교사 시작');
ok((await call(H, 'ss_group_enter', m.code)).state === 'dept' && !(await call(H, 'ss_group_view', m.id)).ok, '고등부 학생은 중등부 교재 거절');
ok((await call(PA, 'ss_group_enter', m.code)).state === 'unknown', '부모 계정은 입장 안 됨');
ok((await call(T, 'ss_group_enter', m.code)).state === 'teacher', '교사가 찍으면 교사 화면');
r = await call(A, 'ss_group_view', m.id); ok(r.state === 'live' && !r.entered && !r.slide, '목록으로는 입장 안 됨', r);
r = await call(A, 'ss_group_enter', m.code); ok(r.state === 'in' && r.first, '입장', r);
r = await call(A, 'ss_group_enter', m.code); ok(r.state === 'in' && !r.first, '두 번째는 그대로');
r = await one("select count(*)::int n, sum(amount)::int a, (select count(*)::int from public.attendance) t from public.ss_talents"); ok(r.n === 1 && r.a === 5 && r.t === 1, '출석 5달란트 한 번 · 출석 한 줄', r);
r = await call(A, 'ss_group_view', m.id); ok(r.slide.h === '표지' && !('note' in r.slide) && !r.slides && !r.students && !r.code, '학생은 지금 장면만, 교사 메모 없음', r);
r = await call(T, 'ss_group_view', m.id); ok(r.slides.length === 3 && r.students.length === 2 && r.students[0].name === '가짜일' && r.students[0].at && !r.students[1].at && r.code, '교사: 입장한 차례 명단', r);
await call(T, 'ss_group_move', m.id, 1);
ok((await call(A, 'ss_group_view', m.id, false)).slide.h === '고르기', '교사가 넘기면 학생 장면이 바뀜');
ok((await one("select count(*)::int n from public.pings where ev='room'")).n === 1, '바뀜 신호');
ok((await call(A, 'ss_group_move', m.id, 2)).code === '42501' && (await call(U, 'ss_group_move', m.id, 2)).code === '42501', '학생 · 다른 부서 교사는 못 넘김');
ok((await call(A, 'ss_group_answer', m.id, 1, 1, null)).ok && !(await call(A, 'ss_group_answer', m.id, 1, 5, null)).ok, '고르기 답');
ok(!(await call(B, 'ss_group_answer', m.id, 1, 1, null)).ok, '입장 안 한 학생은 답 못 함');
await call(T, 'ss_group_move', m.id, 2); await call(A, 'ss_group_answer', m.id, 2, null, ' 내 생각 ');
r = await call(T, 'ss_group_view', m.id, false); const ans = r.answers.find((x) => x.no === 2); ok(ans.body === '내 생각' && !r.slides, '교사가 답을 봄', r);
await call(T, 'ss_group_mark', m.id, 'b|1', true);
r = await call(B, 'ss_group_view', m.id, false); ok(r.entered && !JSON.stringify(r).includes('내 생각') && !r.answers, '다른 학생에게 답이 안 보임', r);
await call(T, 'ss_group_show', m.id, ans.id);
r = await call(B, 'ss_group_view', m.id, false); ok(r.shown === '내 생각' && !JSON.stringify(r).includes('가짜일'), '함께 보기는 이름 없이', r);
await call(A, 'ss_group_answer', m.id, 2, null, '고친 생각'); ok((await call(B, 'ss_group_view', m.id, false)).shown === null, '고쳐 쓰면 내려감');
await db.exec("insert into public.ss_talents(member_key, amount, reason, talent_date) values ('b|1', 2, '착한 일', public.ss_group_today())");
await call(T, 'ss_group_mark', m.id, 'b|1', false);
r = await one("select (select count(*)::int from public.ss_talents where member_key='b|1') n, (select count(*)::int from public.attendance where member_key='b|1') t"); ok(r.n === 1 && r.t === 0, '취소하면 출석 달란트만 빠짐', r);
ok((await call(B, 'ss_group_enter', m.code)).state === 'cancelled' && !(await call(B, 'ss_group_view', m.id)).entered, '취소된 학생은 QR 로 다시 못 들어옴');
await call(T, 'ss_group_mark', m.id, 'b|1', true); ok((await one("select count(*)::int n from public.attendance where member_key='b|1'")).n === 1, '교사가 다시 넣음');
ok(!(await call(T, 'ss_group_mark', m.id, 'h|1', true)).ok, '다른 부서 학생은 못 넣음');
// 교사가 먼저 준 출석이 있을 때
await call(P, 'ss_group_start', h.id); await db.exec("insert into public.ss_talents(member_key, amount, reason, talent_date) values ('h|1', 1, '출석(지각)', public.ss_group_today())");
await call(H, 'ss_group_enter', h.code); await call(U, 'ss_group_mark', h.id, 'h|1', false);
r = await one("select count(*)::int n, sum(amount)::int a from public.ss_talents where member_key='h|1'"); ok(r.n === 1 && r.a === 1, '이미 받은 출석은 더하지도 빼지도 않음', r);
// 연습
await call(T, 'ss_group_start', nx.id); r = await call(A, 'ss_group_enter', nx.code); ok(r.state === 'in' && (await call(A, 'ss_group_view', nx.id)).practice, '날짜가 다르면 연습');
ok((await one("select count(*)::int n from public.ss_talents where member_key='a|1'")).n === 1, '연습은 출석 · 달란트 없음');
await call(T, 'ss_group_end', nx.id); ok((await call(A, 'ss_group_enter', nx.code)).state === 'before' && !(await call(A, 'ss_group_view', nx.id)).slides, '연습이 끝나도 교재는 안 열림');
// 마침
await call(T, 'ss_group_end', m.id);
ok((await call(A, 'ss_group_enter', m.code)).state === 'ended' && (await call(T, 'ss_group_move', m.id, 0)).err, '마친 뒤 입장 · 넘기기 안 됨');
r = await call(A, 'ss_group_view', m.id); ok(r.state === 'done' && r.slides.length === 3 && !JSON.stringify(r.slides).includes('비밀') && r.mine['2'].body === '고친 생각' && r.attended, '끝난 뒤 다시 보기와 내 답', r);
ok(!(await call(A, 'ss_group_answer', m.id, 2, null, 'x')).ok, '끝난 뒤 답 못 보냄');
ok((await call(T, 'ss_group_view', m.id)).students.filter((x) => x.at).length === 2, '끝난 뒤 명단');
await call(T, 'ss_group_start', m.id); ok((await call(A, 'ss_group_view', m.id)).entered && (await one('select count(*)::int n from public.ss_group_rooms')).n === 3, '다시 열면 그 모임 그대로');
await db.exec(`update public.ss_group_rooms set closes_at = now() - interval '1 second' where lesson_id = '${m.id}'`);
ok((await call(A, 'ss_group_enter', m.code)).state === 'ended', '두 시간 지나면 저절로 닫힘');
console.log(fail ? `실패 ${fail}` : '모두 통과');
process.exit(fail ? 1 : 0);
