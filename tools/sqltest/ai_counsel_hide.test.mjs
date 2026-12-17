// 말씀지기 지난 질문 지우기(20261217_1210_ai_counsel_hide) 시험 — 가짜 자료만(PGlite).
//   node tools/sqltest/ai_counsel_hide.test.mjs <저장소 경로>      (@electric-sql/pglite@0.2 필요)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2] || '.';
const db = new PGlite();
const q = (s, p) => db.query(s, p);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const ADMIN = '00000000-0000-0000-0000-000000000009', A = '00000000-0000-0000-0000-000000000001', B = '00000000-0000-0000-0000-000000000002';
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth to authenticated, anon, service_role; grant execute on function auth.uid() to authenticated, anon, service_role;
grant usage on schema public to authenticated, anon, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;   -- Supabase 기본 권한 흉내
create table public.admins(uid uuid primary key); insert into public.admins values ('${ADMIN}');
create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
`);
await db.exec(fs.readFileSync(repo + '/supabase/counsel-usage.sql', 'utf8'));
await db.exec(fs.readFileSync(repo + '/supabase/ai_jobs.sql', 'utf8'));
await db.exec(`grant select, update on public.ai_jobs to service_role;`);   // 워커(service_role)는 RLS 를 건너뛰고 결과를 적는다
const mig = fs.readFileSync(repo + '/supabase/20261217_1210_ai_counsel_hide.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
ok(true, 'migration x2');
const col = (await q(`select is_nullable, data_type from information_schema.columns where table_name = 'ai_jobs' and column_name = 'hidden_at'`)).rows[0];
ok(col && col.is_nullable === 'YES' && /timestamp with time zone/.test(col.data_type), 'ai_jobs.hidden_at: 비워 둘 수 있는 timestamptz');

const as = async (role, uid, sql, p) => {
  await db.exec(`select set_config('t.uid','${uid || ''}',false)`); await db.exec('set role ' + role);
  try { return (await q(sql, p)).rows; } finally { await db.exec('reset role'); }
};
const ask = async (uid, text, kind = 'counsel') =>
  (await as('authenticated', uid, `select public.ai_enqueue($1, $2::jsonb) r`, [kind, JSON.stringify({ messages: [{ role: 'user', content: text }] })]))[0].r;
const row = async (id) => (await q(`select status, result, error, hidden_at, claimed_by from public.ai_jobs where id = $1`, [id])).rows[0];
const mine = async (uid) => (await as('authenticated', uid, `select id from public.ai_jobs where kind = 'counsel' and hidden_at is null order by id`)).map((r) => Number(r.id));

// ── 가짜 자료: 성도 갑 질문 넷, 성도 을 질문 하나, 관리자의 기도문 작업 하나 ──
const a1 = (await ask(A, '가짜 질문 1')).id;
// 워커가 a1 을 가져가 답을 쓴다
const c1 = (await as('service_role', null, `select id from public.claim_ai_job('test-pc')`))[0];
ok(Number(c1.id) === Number(a1), '워커가 첫 질문을 가져감');
await as('service_role', null, `update public.ai_jobs set status = 'done', result = '가짜 답 1' where id = ${a1}`);
const a2 = (await ask(A, '가짜 질문 2')).id;
await db.exec(`update public.ai_jobs set created_at = now() - interval '10 minutes' where id = ${a2}`);   // 「앞선 질문 처리 중」 제한(3분)을 피한다
const a3 = (await ask(A, '가짜 질문 3')).id;
await db.exec(`update public.ai_jobs set created_at = now() - interval '9 minutes' where id = ${a3}`);
const a4 = (await ask(A, '가짜 질문 4')).id;
await db.exec(`update public.ai_jobs set created_at = now() - interval '8 minutes' where id = ${a4}`);
const b1 = (await ask(B, '가짜 질문 을')).id;
const p1 = (await ask(ADMIN, '가짜 기도문', 'prayer')).id;
ok([a1, a2, a3, a4, b1, p1].every((x) => x != null), '가짜 질문 · 작업 6건 등록');
ok((await mine(A)).join() === [a1, a2, a3, a4].join(), '갑: 내 질문 넷이 보임(다른 사람 것은 RLS 로 안 보임)');

// ── 하나 지우기 ──
let r = (await as('authenticated', A, `select public.ai_counsel_hide(${a1}) r`))[0].r;
let x = await row(a1);
ok(r.ok === true && r.n === 1 && x.hidden_at && x.status === 'done' && x.result === '가짜 답 1', '답이 끝난 질문 지우기: 시각만 남고 줄 · 답은 그대로');
ok((await mine(A)).join() === [a2, a3, a4].join(), '지운 질문은 내 기록에서 빠짐');
r = (await as('authenticated', A, `select public.ai_counsel_hide(${a1}) r`))[0].r;
ok(r.ok === true && r.n === 0, '이미 지운 것을 또 지우면 0건(오류 없음)');

r = (await as('authenticated', A, `select public.ai_counsel_hide(${a2}) r`))[0].r;
x = await row(a2);
ok(r.n === 1 && x.hidden_at && x.status === 'error' && /취소/.test(x.error), '아직 안 가져간(pending) 질문 지우기 → 취소(status error)');
const c2 = (await as('service_role', null, `select id from public.claim_ai_job('test-pc')`))[0];
ok(Number(c2.id) === Number(a3), '워커는 취소한 질문을 건너뛰고 다음 질문을 가져감');

// 워커가 쓰는 중(processing)인 질문을 지우면: 그대로 끝나고, 화면에는 안 보인다
r = (await as('authenticated', A, `select public.ai_counsel_hide(${a3}) r`))[0].r;
x = await row(a3);
ok(r.n === 1 && x.hidden_at && x.status === 'processing' && x.error == null, '쓰는 중(processing)인 질문 지우기: 상태는 그대로');
await as('service_role', null, `update public.ai_jobs set status = 'done', result = '가짜 답 3' where id = ${a3}`);
x = await row(a3);
ok(x.status === 'done' && x.hidden_at, '워커가 답을 다 써도 지운 표시는 남음');

// ── 남의 것 · 다른 종류는 못 지움 ──
r = (await as('authenticated', A, `select public.ai_counsel_hide(${b1}) r`))[0].r;
ok(r.ok === true && r.n === 0 && (await row(b1)).hidden_at == null, '다른 사람 질문은 못 지움(0건)');
r = (await as('authenticated', ADMIN, `select public.ai_counsel_hide(${p1}) r`))[0].r;
ok(r.n === 0 && (await row(p1)).hidden_at == null && (await row(p1)).status === 'pending', '목회행정 AI 작업(기도문)은 이 함수로 못 지움 · 취소도 안 됨');
r = (await as('authenticated', A, `select public.ai_counsel_hide(null) r`))[0].r;
ok(r.ok === false && (await mine(A)).join() === [a4].join(), '번호 없이 부르면 아무것도 안 지움');

// ── 권한 ──
try { await as('anon', null, `select public.ai_counsel_hide(${a4})`); ok(false, '로그인 없이 못 부름'); } catch (e) { ok(/permission denied/.test(e.message), '로그인 없이 못 부름(하나 지우기)'); }
try { await as('anon', null, `select public.ai_counsel_hide_all()`); ok(false, '로그인 없이 못 부름'); } catch (e) { ok(/permission denied/.test(e.message), '로그인 없이 못 부름(모두 지우기)'); }
r = (await as('authenticated', null, `select public.ai_counsel_hide(${a4}) r`))[0].r;
ok(r.ok === false && r.code === 'login_required', '사용자 번호가 없으면 로그인 안내');
try { await as('authenticated', A, `update public.ai_jobs set hidden_at = now() where id = ${a4}`); ok(false, '표를 직접 못 고침'); } catch (e) { ok(/permission denied/.test(e.message), '화면에서 표를 직접 고칠 수는 없음(함수로만)'); }

// ── 모두 지우기 ──
const a5 = (await ask(A, '가짜 질문 5')).id;
await db.exec(`update public.ai_jobs set created_at = now() - interval '7 minutes' where id = ${a5}`);
const b2 = (await ask(B, '가짜 질문 을 2')).id;
r = (await as('authenticated', A, `select public.ai_counsel_hide_all() r`))[0].r;
ok(r.ok === true && r.n === 2 && (await mine(A)).length === 0, '모두 지우기: 남아 있던 내 질문 2건이 빠짐');
ok((await row(a4)).status === 'error' && (await row(a5)).status === 'error', '모두 지우기: 기다리던 질문은 취소');
ok((await mine(B)).join() === [b1, b2].join() && (await row(p1)).hidden_at == null, '모두 지우기: 다른 사람 질문 · 목회행정 작업은 그대로');
r = (await as('authenticated', A, `select public.ai_counsel_hide_all() r`))[0].r;
ok(r.ok === true && r.n === 0, '지울 것이 없으면 0건');
ok((await q(`select count(*)::int n from public.ai_jobs`)).rows[0].n === 8, '줄은 하나도 없어지지 않음(8건 그대로)');

// 지운 뒤에도 새 질문을 할 수 있다(취소한 질문이 「처리 중」으로 세어지지 않음)
const a6 = await ask(A, '가짜 질문 6');
ok(a6.ok === true && (await mine(A)).join() === [a6.id].join(), '지운 뒤 새 질문이 정상으로 들어감');
const c3 = (await as('service_role', null, `select id from public.claim_ai_job('test-pc')`)).map((z) => Number(z.id));
ok(c3[0] === Number(b1), '워커는 남은 질문(을 1)을 차례대로 가져감');

ok((await q(`select count(*)::int n from public.schema_log where file = '20261217_1210_ai_counsel_hide.sql'`)).rows[0].n === 1, '실행 기록 남김');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
