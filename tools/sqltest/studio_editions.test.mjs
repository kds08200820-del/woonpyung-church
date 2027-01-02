// 주보 편집본 서버 보관(20270102_2030) — 관리자만 읽고 넣고, 고치거나 지우지 못한다. 가짜 자료만(PGlite).
//   node tools/sqltest/run-all.mjs studio_editions
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const S = fs.readFileSync(process.argv[2] + '/supabase/20270102_2030_studio_editions.sql', 'utf8').replace(/\r\n/g, '\n'), db = new PGlite();
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, JSON.stringify(x)); } };
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`, ADM = id(9), ADM2 = id(8), MEM = id(3), FIN = id(4);
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create table public.admins(uid uuid primary key); alter table public.admins enable row level security;
  create policy me on public.admins for select using (uid = auth.uid());
  create table public.member_links(user_id uuid primary key, can_finance boolean);
  create table public.schema_log(file text primary key, applied_at timestamptz default now());
  insert into public.admins values ('${ADM}'), ('${ADM2}'); insert into public.member_links values ('${FIN}', true), ('${MEM}', false);`);
await db.exec(S); await db.exec(S);
ok('파괴적 구문 없음', !/\b(drop\s+\w+|delete\s+from|truncate)\b/i.test(S.replace(/--.*$/gm, '')));
const as = async (u, q, role = 'authenticated') => { await db.exec(`select set_config('test.uid','${u || ''}',false); set role ${role};`); try { return { rows: (await db.query(q)).rows }; } catch (e) { return { err: e.message }; } finally { await db.exec('reset role'); } };
const put = (n, by, bases = '{}') => `insert into public.studio_editions(id, bdate, kind, bases, data${by ? ', created_by' : ''}) values ('${id(n)}', '2027-01-03', '주일', '${bases}', '{"pages":[[],[]]}'${by ? `, '${by}'` : ''}) on conflict (id) do nothing`;
ok('관리자는 넣는다', !(await as(ADM, put(1))).err);
ok('같은 것을 다시 보내도 탈이 없다', !(await as(ADM, put(1))).err && (await db.query('select 1 from studio_editions')).rows.length === 1);
ok('다른 관리자도 같은 것을 읽는다', (await as(ADM2, 'select id from public.studio_editions')).rows?.length === 1);
ok('로그인하지 않으면 읽지 못한다', !!(await as('', 'select 1 from public.studio_editions', 'anon')).err);
for (const [n, u] of [['일반 교인', MEM], ['재정 담당', FIN], ['아이디 없는 로그인', '']]) {
  ok(n + '은 읽지 못한다', (await as(u, 'select 1 from public.studio_editions')).rows?.length === 0);
  ok(n + '은 넣지 못한다', !!(await as(u, put(2, u || ADM))).err);
}
ok('남의 이름으로 넣지 못한다', !!(await as(ADM, put(2, ADM2))).err);
ok('고치지 못한다', !!(await as(ADM, `update public.studio_editions set kind = '전도용'`)).err);
ok('지우지 못한다', !!(await as(ADM, 'delete from public.studio_editions')).err);
ok('주보 모양이 아니면 받지 않는다', !!(await as(ADM, put(2).replace('{"pages":[[],[]]}', '{}'))).err);
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
