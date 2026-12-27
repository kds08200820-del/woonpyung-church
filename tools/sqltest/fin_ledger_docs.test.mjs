// 장부 원본 PDF 보관함(20261227_1400_fin_ledger_docs) 시험 — 가짜 사람 · 가짜 파일 이름만(PGlite).
//   node tools/sqltest/run-all.mjs fin_ledger_docs
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2];
const sql = fs.readFileSync(repo + '/supabase/20261227_1400_fin_ledger_docs.sql', 'utf8');
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const U = n => '00000000-0000-0000-0000-00000000000' + n;
const ADMIN = U(9), FIN = U(8), MEM = U(1);
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth, public to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
create table public.admins(uid uuid primary key); insert into public.admins values ('${ADMIN}');
create table public.member_links(user_id uuid, member_name text, can_finance boolean default false);
insert into public.member_links values ('${FIN}', '김가짜', true), ('${MEM}', '이가짜', false);
create table public.profiles(id uuid, name text);
create table public.schema_log(file text primary key, applied_at timestamptz default now());
alter default privileges in schema public grant all on tables to anon, authenticated;   -- 운영(Supabase)과 같은 기본 권한
`);
const fm = fs.readFileSync(repo + '/supabase/finance-membership.sql', 'utf8');
const pick = (s, name) => { const i = s.indexOf('create or replace function public.' + name), e = s.indexOf('$$;', i); const j = s.indexOf('\n$$', i); return s.slice(i, e > 0 ? e + 3 : j + 3); };
await db.exec(pick(fm, 'can_access_finance'));
const lg = fs.readFileSync(repo + '/supabase/20261213_1530_fin_edit_log.sql', 'utf8');
const i0 = lg.indexOf('create or replace function public.fin_actor_name'), i1 = lg.indexOf('create or replace function public.fin_voucher_fields');
await db.exec(lg.slice(i0, i1));

const as = async (uid, q, p, role = 'authenticated') => {
  await db.exec(`select set_config('t.uid', '${uid || ''}', false); set role ${role};`);
  try { return { rows: (await db.query(q, p)).rows }; } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); }
};
const KEY = (u, n) => `financereceipt/${u}/17000000000${n}-abc.pdf`;
const add = (u, wk, n, key) => as(u, `insert into public.fin_ledger_docs(week_sunday, file_name, file_key, file_size) values ($1, $2, $3, 10) returning *`, [wk, '가짜장부' + n + '.pdf', key || KEY(u, n)]);

ok(!/\b(drop|delete|truncate)\b/i.test(sql.replace(/--.*$/gm, '').replace(/'[^']*'/g, '')), '파괴적 구문 없음');
await db.exec(sql); await db.exec(sql); ok(true, '두 번 실행해도 됨');
let r = await add(FIN, '2026-12-27', 1);
ok(!r.err && r.rows[0].uploaded_name === '김가짜' && r.rows[0].uploaded_by === FIN, '재정부가 올림 · 이름은 DB 가 적음 ' + (r.err || ''));
ok(!(await add(ADMIN, '2026-12-20', 2)).err, '관리자가 올림');
ok(!!(await add(MEM, '2026-12-27', 3)).err, '일반 성도는 못 올림');
ok(!!(await add(FIN, '2026-12-28', 4)).err, '주일이 아닌 날짜는 막힘');
ok(!!(await add(FIN, '2026-12-27', 5, KEY(ADMIN, 5))).err, '남이 올린 파일은 내 이름으로 못 적음');
ok(!!(await add(FIN, '2026-12-27', 6, `uploads/${FIN}/1-a.pdf`)).err, '공개 폴더의 파일은 막힘');
ok(!!(await add(FIN, '2026-12-27', 1)).err, '같은 파일을 두 번 적지 못함');
ok((await as(FIN, 'select * from public.fin_ledger_docs')).rows.length === 2, '재정부는 모두 봄');
ok((await as(MEM, 'select * from public.fin_ledger_docs')).rows.length === 0, '일반 성도에게는 한 줄도 안 보임');
ok(!!(await as('', 'select * from public.fin_ledger_docs', [], 'anon')).err, '로그인 전에는 막힘');
r = await as(FIN, `update public.fin_ledger_docs set hidden = true, week_sunday = '2026-12-13' where file_name = '가짜장부2.pdf' returning *`);
ok(!r.err && r.rows[0].hidden && r.rows[0].updated_name === '김가짜' && r.rows[0].uploaded_by === ADMIN, '빼기 · 주 바꾸기 · 누가 했는지 남음 ' + (r.err || ''));
ok((await as(MEM, `update public.fin_ledger_docs set hidden = true returning id`)).rows.length === 0, '일반 성도는 못 바꿈');
ok(!!(await as(FIN, `update public.fin_ledger_docs set file_key = '${KEY(FIN, 9)}'`)).err, '파일 자리는 못 바꿈');
ok(!!(await as(FIN, `insert into public.fin_ledger_docs(week_sunday, file_name, file_key, uploaded_name) values ('2026-12-27', 'x', '${KEY(FIN, 7)}', '남')`)).err, '올린 사람 이름은 지어낼 수 없음');
ok(!!(await as(FIN, 'delete from public.fin_ledger_docs')).err, '아무도 지우지 못함');
ok((await db.query('select 1 from public.schema_log')).rows.length === 1, '실행 기록 남음');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
