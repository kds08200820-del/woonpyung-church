// 청원 다음 주로 옮기기(20261206_1700) 시험 — PGlite. 가짜 청원만.
//   빈 폴더에서 npm i @electric-sql/pglite@0.2 후  node fin_petition_move.test.mjs <저장소 경로>
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';

const ROOT = process.argv[2];
const sql = fs.readFileSync(path.join(ROOT, 'supabase/20261206_1700_fin_petition_move.sql'), 'utf8');
const db = new PGlite();
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } }
async function err(s) { try { await db.query(s); return ''; } catch (e) { return e.message; } }

await db.exec(`create role anon; create role authenticated;
create table public.fin_flag (on_ boolean); insert into public.fin_flag values (true);
create function public.is_finance() returns boolean language sql as 'select on_ from public.fin_flag';
create table public.fin_petitions (id bigint primary key, status text, paid_at timestamptz, week_sunday date, updated_at timestamptz);
insert into public.fin_petitions values (1, 'submitted', null, '2026-12-06', null), (2, 'approved', '2026-12-06', '2026-12-06', null),
  (3, 'cancelled', null, '2026-12-06', null), (4, 'approved', null, '2026-12-06', null);`);
ok('파괴적 구문 없음', !/\b(drop|delete|truncate)\b/i.test(sql.replace(/--.*$/gm, '')));
async function run() { try { await db.exec(sql); return ''; } catch (e) { return e.message; } }
ok('1회 실행', (await run()) === ''); ok('2회 실행(같은 결과)', (await run()) === '');
const w = async (id) => (await db.query(`select week_sunday::text w from public.fin_petitions where id = ${id}`)).rows[0].w;
ok('확인 대기 청원 → 다음 주', (await err(`select public.fin_petition_move(1, '2026-12-13')`)) === '' && (await w(1)) === '2026-12-13');
ok('확인된(지급 전) 청원 → 다음 주', (await err(`select public.fin_petition_move(4, '2026-12-13')`)) === '' && (await w(4)) === '2026-12-13');
ok('지급 완료 → 막힘', /지급/.test(await err(`select public.fin_petition_move(2, '2026-12-13')`)) && (await w(2)) === '2026-12-06');
ok('취소 → 막힘', /취소/.test(await err(`select public.fin_petition_move(3, '2026-12-13')`)) && (await w(3)) === '2026-12-06');
ok('주일 아님 → 막힘', /주일/.test(await err(`select public.fin_petition_move(1, '2026-12-14')`)));
ok('없는 청원 → 막힘', /찾지/.test(await err(`select public.fin_petition_move(99, '2026-12-13')`)));
await db.exec(`update public.fin_flag set on_ = false`);
ok('재정 권한 없으면 막힘', /권한/.test(await err(`select public.fin_petition_move(1, '2026-12-20')`)) && (await w(1)) === '2026-12-13');
console.log(`pass ${pass} fail ${fail}`);
process.exit(fail ? 1 : 0);
