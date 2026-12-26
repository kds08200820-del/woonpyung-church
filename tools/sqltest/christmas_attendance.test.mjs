// 성탄 감사예배 출석(20261220_0130_christmas_attendance) 시험 — 가짜 자료만(PGlite).
//   node tools/sqltest/christmas_attendance.test.mjs <저장소 경로>      (@electric-sql/pglite@0.2 필요)
//   날짜·시각을 바꿔 보려고 SQL 의 now() 를 가짜 시계 public.t_now() 로 바꿔 넣는다.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
const repo = process.argv[2] || '.';
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m, v) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m, v === undefined ? '' : JSON.stringify(v)); } };
const sql = (f) => fs.readFileSync(path.join(repo, 'supabase', f), 'utf8');
const fake = (s) => s.replace(/\bnow\(\)/g, 'public.t_now()');
const one = async (s, p) => (await db.query(s, p)).rows[0];
const PASTOR = '00000000-0000-0000-0000-000000000001', A = '00000000-0000-0000-0000-000000000002', B = '00000000-0000-0000-0000-000000000003', N = '00000000-0000-0000-0000-000000000004';

await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table public.t_clock(t timestamptz);
insert into public.t_clock values ('2026-12-20T00:00:00+09:00');
create function public.t_now() returns timestamptz language sql stable as $$ select t from public.t_clock $$;
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
create table public.admins(uid uuid primary key);
create table public.profiles(id uuid primary key, role text);
create table public.sync_owners(user_id uuid primary key);
create table public.member_links(user_id uuid primary key, member_key text, member_name text, spouse_key text);
create function public.my_member_keys() returns setof text language sql stable security definer as $$ select member_key from public.member_links where user_id = auth.uid() and coalesce(member_key, '') <> '' $$;
create function public.ss_my_children() returns table(member_key text) language sql stable as $$ select null::text where false $$;
create function public.is_ss_teacher() returns boolean language sql stable as $$ select false $$;
create table public.ss_talents(id bigserial primary key, member_key text, child_name text, amount int, reason text, talent_date date, created_by text, created_at timestamptz default now());
create table public.ss_talent_items(id bigserial primary key, name text, amount int, sort int);
insert into public.admins values ('${PASTOR}');
insert into public.sync_owners values ('${PASTOR}');
insert into public.member_links values ('${PASTOR}', '테스트_목사|19700101', '테스트_목사', null), ('${A}', '테스트_가|19800101', '테스트_가', null), ('${B}', '테스트_나|19900101', '테스트_나', null);
`);
for (const f of ['20260927_1500_attendance.sql', '20261111_1555_dawn_attendance_5am.sql', '20261111_2330_attendance_pastor_basis.sql']) await db.exec(fake(sql(f)));

const FILE = '20261220_0130_christmas_attendance.sql';
const clock = (t) => db.query('update public.t_clock set t = $1', [t]);
const as = (u) => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const win = (s) => one('select * from public.att_window($1)', [s]);
const hero = async (u, s) => { await as(u); return (await one('select public.attend_hero($1) j', [s])).j; };
const preach = async (u, s) => { await as(u); return (await one('select public.attend_preach($1) j', [s])).j; };
const basis = async (u) => { await as(u); return (await one('select public.attendance_basis() j')).j; };
const OLD = ['주일 1부', '주일 2부', '주일 예배', '수요기도회', '새벽기도회'];

// ── 실행 전: 성탄 감사예배는 '없는 예배'
await clock('2026-12-25T10:55:00+09:00');
ok((await hero(A, '성탄 감사예배')).why === 'service', '실행 전에는 없는 예배');
const before = JSON.stringify(await Promise.all(OLD.map(win)));

await db.exec(fake(sql(FILE)));
await db.exec(fake(sql(FILE)));   // 두 번 실행해도 같다
ok(JSON.stringify(await Promise.all(OLD.map(win))) === before, '다른 예배 시간표는 그대로');
ok((await one('select count(*)::int n from public.schema_log where file = $1', [FILE])).n === 1, '실행 기록 한 줄');
ok(!/\b(drop|truncate|delete\s+from)\b/i.test(sql(FILE).replace(/--[^\n]*/g, '')), '지우는 문장 없음');

// ── 출석 창
const at = async (hm, d = '2026-12-25') => { await clock(`${d}T${hm}:00+09:00`); return hero(B, '성탄 감사예배'); };
ok((await at('10:49')).why === 'time', '10:49 은 아직');
ok((await at('12:41')).why === 'time', '12:41 은 끝남');
ok((await at('11:00', '2026-12-18')).why === 'service', '한 주 전 금요일은 안 됨');
ok((await at('11:00', '2026-12-24')).why === 'service' && (await at('11:00', '2026-12-26')).why === 'service', '24일 · 26일은 안 됨');
await clock('2026-12-24T23:00:00Z');   // 한국 시각으로는 25일 오전 8시
ok((await win('성탄 감사예배')).start_min === 660 && (await hero(B, '성탄 감사예배')).why === 'time', '날짜는 한국 시각으로 본다(오전 8시 = 시간 전)');
ok((await one('select count(*)::int n from public.attendance')).n === 0, '시간 밖에서는 남지 않음');
let j = await at('10:50');
ok(j.ok && !j.already && j.late === false && j.service === '성탄 감사예배', '10:50 정시 출석', j);
j = await at('11:20');
ok(j.ok && j.already, '두 번 눌러도 한 번', j);
await clock('2026-12-25T11:07:00+09:00');
j = await hero(A, '성탄 감사예배');
ok(j.ok && j.late && j.late_min === 7, '11:07 은 7분 늦음', j);
ok((await hero(N, '성탄 감사예배')).why === 'member', '교적을 잇지 않은 계정은 남지 않음');
ok((await hero('', '성탄 감사예배')).why === 'login', '로그인 필요');

// ── 설교하기
await clock('2026-12-25T06:59:00+09:00');
ok((await preach(PASTOR, '성탄 감사예배')).why === 'time', '설교하기: 4시간 전보다 이르면 안 남음');
await clock('2026-12-25T08:00:00+09:00');
j = await preach(PASTOR, '성탄 감사예배');
ok(j.ok && !j.late, '설교하기: 08:00 에 눌러도 정시 출석', j);
ok((await preach(A, '성탄 감사예배')).why === 'admin', '설교하기는 관리자만');

// ── 출석률의 분모
await db.exec(`insert into public.attendance(att_date, service, member_key) values
  ('2026-12-20', '주일 1부', '테스트_가|19800101'), ('2026-12-20', '주일 2부', '테스트_나|19900101'), ('2026-12-16', '수요기도회', '테스트_가|19800101'),
  ('2026-12-22', '새벽기도회', '테스트_나|19900101'), ('2026-12-20', '주일학교', '테스트_아이|20180101'), ('2026-12-18', '금요기도회', '테스트_가|19800101')`);
j = await basis(A);
ok(JSON.stringify(j.held) === JSON.stringify([{ d: '2026-12-16', k: 'wed' }, { d: '2026-12-20', k: 'sunday' }, { d: '2026-12-22', k: 'dawn' }, { d: '2026-12-25', k: 'christmas' }]), '모인 예배에 성탄 감사예배 한 번', j.held);
ok(j.pastor.length === 0 && (await basis(PASTOR)).pastor[0] === '테스트_목사|19700101', '담임목사 열쇠는 담임목사에게만');
ok(!JSON.stringify(j).includes('테스트_나'), '누가 왔는지는 주지 않음');
await clock('2026-12-24T12:00:00+09:00');
ok(!(await basis(A)).held.some((h) => h.k === 'christmas'), '25일이 되기 전에는 세지 않음');

// ── 송구영신예배 (20261226_2030_watchnight_worship) — 12월 31일 오후 7:30~9:00
const YE = '송구영신예배', FILE2 = '20261226_2030_watchnight_worship.sql';
await clock('2026-12-31T19:25:00+09:00');
ok((await hero(A, YE)).why === 'service', '송구영신: 실행 전에는 없는 예배');
await db.exec(`create table public.sermons(id bigserial primary key, sermon_date date, service text, title text, scripture text, hymns text, gyodok text, preacher text, summary text, worship_order text, content text)`);
for (const f of ['20261011_1000_worship_song_images.sql', '20260930_1100_worship_summary.sql', '20261225_0850_christmas_worship_published.sql']) await db.exec(fake(sql(f)));
await db.exec('grant select on public.worship_published to anon');
const wo = (sp) => JSON.stringify([{ label: '묵도', detail: '한 해를', aud: 'all', ...(sp ? { spAt: 5 } : {}) }, { label: '목회 기도', detail: '사회자', body: '비밀 기도문', aud: 'pastor' }, { label: '기도송', detail: '비밀 메모', aud: 'accomp' }, { label: '합심 기도', detail: '하나\n둘', body: '비밀 본문', aud: 'all' }, { label: '성시교독', detail: '119', aud: 'all' }, { label: '숨김', detail: '비밀 칸', noexport: true, aud: 'all' }]);
await db.query(`insert into public.sermons(sermon_date, service, title, worship_order) values ('2026-12-31', '송구영신예배', '송구', $1), ('2026-12-27', '주일 낮 예배', '주일', $2), ('2027-12-31', '송구영신예배', '앞날', $1), ('2026-12-30', '기타', '기타', $1)`, [wo(true), wo(false)]);
const seen = async () => (await db.query('select title, conti from public.worship_published order by title')).rows;
const b4 = JSON.stringify((await seen()).filter((r) => r.title === '주일'));
ok((await seen()).length === 1, '송구영신: 실행 전에는 공개 뷰에 안 보임');
const keep = JSON.stringify(await Promise.all([...OLD, '성탄 감사예배'].map(win)));
await db.exec(fake(sql(FILE2))); await db.exec(fake(sql(FILE2)));
ok(JSON.stringify(await Promise.all([...OLD, '성탄 감사예배'].map(win))) === keep, '송구영신: 다른 예배 시간표는 그대로');
const rs = await seen(), yr = rs.find((r) => r.title === '송구');
ok(rs.map((r) => r.title).join() === '송구,주일' && JSON.stringify(rs.filter((r) => r.title === '주일')) === b4, '송구영신만 더 보이고 앞날 · 기타는 안 보임, 주일 순서는 그대로', rs);
ok(yr.conti.map((e) => e.label + ':' + e.detail).join('|') === '묵도:한 해를|합심 기도:하나\n둘|성시교독:119' && !JSON.stringify(rs).includes('비밀'), '맞춘 순서는 내용까지, 기도문 · 목회자 · 반주자 칸은 안 나감', yr);
ok((await one("select has_table_privilege('anon', 'public.worship_published', 'select') x")).x, '공개 뷰 읽기 권한 그대로');
const ye = async (hm, d = '2026-12-31') => { await clock(`${d}T${hm}:00+09:00`); return hero(B, YE); };
ok((await ye('19:19')).why === 'time' && (await ye('21:11')).why === 'time' && (await ye('19:30', '2026-12-30')).why === 'service', '송구영신: 창 밖은 안 됨');
j = await ye('19:20'); ok(j.ok && !j.late, '송구영신: 19:20 정시 출석', j);
await clock('2026-12-31T19:35:00+09:00'); j = await hero(A, YE); ok(j.ok && j.late && j.late_min === 5, '송구영신: 19:35 는 5분 늦음', j);
await clock('2026-12-31T18:30:00+09:00'); j = await preach(PASTOR, YE); ok(j.ok && !j.late, '송구영신: 한 시간 전 설교하기도 정시 출석', j);
ok((await basis(A)).held.filter((h) => h.k === 'yearend').length === 1, '모인 예배에 송구영신예배 한 번');
ok(!/\b(drop|truncate|delete\s+from)\b/i.test(sql(FILE2).replace(/--[^\n]*/g, '')), '송구영신: 지우는 문장 없음');

// ── 권한
const can = async (r, f) => (await one(`select has_function_privilege($1, $2, 'execute') x`, [r, f])).x;
ok(!(await can('anon', 'public.attendance_basis()')) && await can('authenticated', 'public.attendance_basis()'), '출석률 함수는 로그인한 사람만');

// ── 화면(js/bulletins.js)의 특별예배와 이름 · 시각이 같은가
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(repo, 'js/bulletins.js'), 'utf8') + '\n;globalThis.__S = SPECIAL_SERVICES;', ctx);
const mins = (t) => { const p = t.split(':'); return +p[0] * 60 + +p[1]; };
for (const s of ctx.__S) {
  await clock(`${s.date}T09:00:00+09:00`);
  const w = await win(s.name);
  ok(w.start_min === mins(s.start) && w.end_min === mins(s.end) && w.dow === new Date(s.date + 'T00:00:00Z').getUTCDay(), `화면과 시각이 같음: ${s.date} ${s.name}`, w);
}
console.log(`${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
