// 봉투 글씨 학습(20261206_2300) 시험 — PGlite. 가짜 이름만.
//   빈 폴더에서 npm i @electric-sql/pglite@0.2 후  node fin_env_learn.test.mjs <저장소 경로>
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';

const ROOT = process.argv[2];
const sql = fs.readFileSync(path.join(ROOT, 'supabase/20261206_2300_fin_env_learn.sql'), 'utf8');
const db = new PGlite();
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } }
async function err(s) { try { await db.query(s); return ''; } catch (e) { return e.message; } }
async function run() { try { await db.exec(sql); return ''; } catch (e) { return e.message; } }
const FIN = '33333333-3333-3333-3333-333333333333', OTHER = '44444444-4444-4444-4444-444444444444';
await db.exec(`create role anon; create role authenticated;
create schema auth; create table auth.cur (uid uuid); insert into auth.cur values (null);
create function auth.uid() returns uuid language sql as 'select uid from auth.cur';
create function public.is_finance() returns boolean language sql as $$ select (select uid from auth.cur) = '${FIN}'::uuid $$;`);
const as = (u) => db.exec(`update auth.cur set uid = ${u ? `'${u}'` : 'null'}`);
const q = async (s) => (await db.query(s)).rows[0].j;

ok('파괴적 구문 없음', !/\b(drop|delete|truncate)\b/i.test(sql.replace(/--.*$/gm, '')));
ok('1회 실행', (await run()) === ''); ok('2회 실행', (await run()) === '');
await as(OTHER);
ok('재정 권한 없으면 저장 막힘', /권한/.test(await err(`select public.fin_env_learn_save('[]', '[]')`)));
ok('재정 권한 없으면 목록 막힘', /권한/.test(await err(`select public.fin_env_learn_list()`)));
await as(FIN);
const L1 = JSON.stringify([{ kind: 'name', raw: '가나라', final: '가나다', member_key: 'k1' }, { kind: 'label', raw: '일천번예물', final: '일천번기도' }, { kind: 'name', raw: '', final: 'x' }, { kind: 'bad', raw: 'a', final: 'b' }]);
const G1 = JSON.stringify([{ raw_name: '가나라', final_name: '가나다', name_ok: false, auto_ok: false, amount_ok: true }, { raw_name: '혼자님', final_name: '혼자님', name_ok: true, auto_ok: true, amount_ok: true }]);
const s1 = await q(`select public.fin_env_learn_save('${L1}', '${G1}') j`);
ok('잘못된 짝은 건너뜀', s1.learned === 2 && s1.logged === 2, s1);
await q(`select public.fin_env_learn_save('${JSON.stringify([{ kind: 'name', raw: '가나라', final: '가나다' }])}', '${JSON.stringify([{ raw_name: '가나라', final_name: '가나다', name_ok: false, auto_ok: true, amount_ok: false }])}') j`);
const l = await q(`select public.fin_env_learn_list() j`);
const g = l.rows.find((x) => x.raw === '가나라');
ok('같은 짝은 hits 가 오름 · member_key 유지', g && g.hits === 2 && g.member_key === 'k1' && g.final === '가나다', l.rows);
ok('짝 줄 수(행 2개)', l.rows.length === 2, l.rows);
ok('많이 맞은 짝이 앞', l.rows[0].raw === '가나라');
ok('일치율 계산', l.stat.total === 3 && l.stat.recent.n === 3 && Number(l.stat.recent.name) === 33 && Number(l.stat.recent.auto) === 67 && Number(l.stat.recent.amount) === 67, l.stat);
await db.exec(`grant usage on schema public to authenticated`);
await db.exec(`set role authenticated`);
ok('authenticated 는 학습 표를 직접 못 읽음', /permission denied/.test(await err(`select * from public.fin_env_learn`)));
ok('authenticated 는 기록 표를 직접 못 씀', /permission denied/.test(await err(`insert into public.fin_env_log (name_ok, auto_ok, amount_ok) values (true, true, true)`)));
await db.exec(`reset role`);
console.log(`pass ${pass} fail ${fail}`);
process.exit(fail ? 1 : 0);
