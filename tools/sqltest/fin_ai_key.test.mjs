// AI 키 저장(20261206_2100) 시험 — PGlite. 가짜 키만.
//   빈 폴더에서 npm i @electric-sql/pglite@0.2 후  node fin_ai_key.test.mjs <저장소 경로>
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';

const ROOT = process.argv[2];
const sql = fs.readFileSync(path.join(ROOT, 'supabase/20261206_2100_fin_ai_key.sql'), 'utf8');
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
const FAKE = 'sk-ant-fake-0000000000000000000000000000abcd';

ok('파괴적 구문 없음', !/\b(drop|delete|truncate)\b/i.test(sql.replace(/--.*$/gm, '')));
ok('1회 실행', (await run()) === ''); ok('2회 실행', (await run()) === '');
await as(OTHER); ok('재정 권한 없으면 넣기 막힘', /권한/.test(await err(`select public.fin_ai_key_set('anthropic', '${FAKE}')`)));
ok('재정 권한 없으면 상태도 막힘', /권한/.test(await err(`select public.fin_ai_key_status()`)));
await as(FIN);
ok('짧은 키 막힘', /짧/.test(await err(`select public.fin_ai_key_set('anthropic', 'abc')`)));
ok('모르는 AI 막힘', /알 수 없는/.test(await err(`select public.fin_ai_key_set('openai', '${FAKE}')`)));
const r = (await db.query(`select public.fin_ai_key_set('anthropic', '  ${FAKE}  ') j`)).rows[0].j;
ok('넣기 → 끝 4자리만 돌려줌', r.ok && r.last4 === 'abcd' && !JSON.stringify(r).includes('fake'), r);
const s1 = (await db.query(`select public.fin_ai_key_status() j`)).rows[0].j;
ok('상태: 저장됨 · 끝 4자리 · 키 전체는 안 줌', s1.saved === true && s1.last4 === 'abcd' && !JSON.stringify(s1).includes('fake'), s1);
const raw = (await db.query(`select api_key from public.fin_ai_keys where id = 1`)).rows[0].api_key;
ok('키는 앞뒤 빈칸 없이 저장', raw === FAKE);
await db.query(`select public.fin_ai_key_set('gemini', 'AIzaFakeKey000000000000000000wxyz', 'gemini-2.5-flash')`);
const s2 = (await db.query(`select public.fin_ai_key_status() j`)).rows[0].j;
ok('바꾸기(행은 하나)', s2.provider === 'gemini' && s2.last4 === 'wxyz' && s2.model === 'gemini-2.5-flash' && (await db.query(`select count(*)::int n from public.fin_ai_keys`)).rows[0].n === 1, s2);
await db.query(`select public.fin_ai_key_set('gemini', '')`);
ok('지우기(빈 값)', (await db.query(`select public.fin_ai_key_status() j`)).rows[0].j.saved === false);
// 화면 역할로는 표를 직접 못 읽음
await db.exec(`grant usage on schema public to authenticated`);
await db.exec(`set role authenticated`);
ok('authenticated 는 표를 직접 못 읽음', /permission denied/.test(await err(`select * from public.fin_ai_keys`)));
await db.exec(`reset role`);
console.log(`pass ${pass} fail ${fail}`);
process.exit(fail ? 1 : 0);
