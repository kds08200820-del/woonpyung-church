// 헌금누락확인요청(20261206_1900) 시험 — PGlite. 가짜 사람 · 가짜 요청만.
//   빈 폴더에서 npm i @electric-sql/pglite@0.2 후  node fin_missing_reqs.test.mjs <저장소 경로>
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';

const ROOT = process.argv[2];
const sql = fs.readFileSync(path.join(ROOT, 'supabase/20261206_1900_fin_missing_reqs.sql'), 'utf8');
const db = new PGlite();
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } }
async function err(s) { try { await db.query(s); return ''; } catch (e) { return e.message; } }
async function run() { try { await db.exec(sql); return ''; } catch (e) { return e.message; } }
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222', FIN = '33333333-3333-3333-3333-333333333333';

await db.exec(`create role anon; create role authenticated;
create schema auth; create table auth.cur (uid uuid); insert into auth.cur values (null);
create function auth.uid() returns uuid language sql as 'select uid from auth.cur';
create function public.is_finance() returns boolean language sql as $$ select (select uid from auth.cur) = '${FIN}'::uuid $$;
create table public.member_links (user_id uuid, member_key text, member_name text);
insert into public.member_links values ('${A}', '가나다|19600101', '가나다');
create table public.profiles (id uuid, name text); insert into public.profiles values ('${B}', '라마바');`);
const as = (u) => db.exec(`update auth.cur set uid = ${u ? `'${u}'` : 'null'}`);

ok('파괴적 구문 없음', !/\b(drop|delete|truncate)\b/i.test(sql.replace(/--.*$/gm, '')));
ok('1회 실행', (await run()) === ''); ok('2회 실행', (await run()) === '');
await as(null); ok('로그인 없으면 막힘', /로그인/.test(await err(`select public.fin_missing_submit('2026-12-06', '십일조', 10000, '')`)));
await as(A); ok('성도 A 요청', (await err(`select public.fin_missing_submit('2026-12-06', '십일조', 100000, '통장으로 보냄')`)) === '');
ok('금액 0 막힘', /금액/.test(await err(`select public.fin_missing_submit('2026-12-06', '십일조', 0, '')`)));
await as(B); ok('성도 B 요청(교적 연결 없음 → 이름은 profiles)', (await err(`select public.fin_missing_submit('2026-12-06', null, 30000, '')`)) === '');
const rows = (await db.query(`select requester_name, member_key, account, amount, status from public.fin_missing_reqs order by id`)).rows;
ok('이름 · 열쇠는 서버가 채움', rows[0].requester_name === '가나다' && rows[0].member_key === '가나다|19600101' && rows[1].requester_name === '라마바' && rows[1].member_key === null, rows);
ok('처음 상태 open', rows.every((r) => r.status === 'open'));
await as(A); ok('성도는 처리 못 함', /권한/.test(await err(`select public.fin_missing_handle(1, 'done', '')`)));
await as(FIN); ok('재정부 처리함', (await err(`select public.fin_missing_handle(1, 'done', '12/6 십일조로 넣었습니다')`)) === '');
ok('알 수 없는 상태 막힘', /상태/.test(await err(`select public.fin_missing_handle(2, 'weird', '')`)));
ok('없는 요청 막힘', /찾지/.test(await err(`select public.fin_missing_handle(99, 'done', '')`)));
const r1 = (await db.query(`select status, reply, handled_by from public.fin_missing_reqs where id = 1`)).rows[0];
ok('답 · 처리자 남음', r1.status === 'done' && r1.reply === '12/6 십일조로 넣었습니다' && r1.handled_by === FIN, r1);
ok('다시 열기', (await err(`select public.fin_missing_handle(1, 'open', '')`)) === '' && (await db.query(`select status, handled_by from public.fin_missing_reqs where id = 1`)).rows[0].handled_by === null);
console.log(`pass ${pass} fail ${fail}`);
process.exit(fail ? 1 : 0);
