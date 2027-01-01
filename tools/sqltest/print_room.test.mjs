// 인쇄실(20270101_1900_print_room) 시험 — 가짜 자료만(PGlite).  node tools/sqltest/run-all.mjs print_room
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2];
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
const U = n => '00000000-0000-0000-0000-00000000000' + n;
const OWNER = U(1), ADMIN = U(2), MEM = U(3);
await db.exec(`
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
grant usage on schema auth, public, storage to authenticated, anon;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table storage.buckets(id text primary key, name text, public boolean);
create table storage.objects(id serial primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated; grant usage on all sequences in schema storage to anon, authenticated;
create table public.admins(uid uuid primary key);
create table public.member_links(user_id uuid primary key, member_name text, can_session boolean not null default false);
create table public.schema_log(file text primary key, applied_at timestamptz not null default now(), note text);
insert into auth.users values ('${OWNER}'), ('${ADMIN}'), ('${MEM}');
insert into public.admins values ('${OWNER}'), ('${ADMIN}');
insert into public.member_links values ('${ADMIN}', '다른관리자', true), ('${MEM}', '김동석', false);
`);
const mig = fs.readFileSync(repo + '/supabase/20270101_1900_print_room.sql', 'utf8');
let stopped = false;
try { await db.exec(mig); } catch (e) { stopped = /한 분으로/.test(e.message); await db.exec('rollback'); }
ok(stopped && (await db.query(`select to_regclass('public.print_docs') r`)).rows[0].r === null, '주인을 못 정하면(같은 이름의 보통 교인만 있음) 모두 취소');
await db.exec(`insert into public.member_links values ('${OWNER}', '김동석', true)`);
await db.exec(mig); await db.exec(mig);
const owners = (await db.query('select uid from public.print_room_owners')).rows;
ok(owners.length === 1 && owners[0].uid === OWNER, '두 번 실행해도 주인은 한 분');

const as = async (uid, sql, role = 'authenticated') => {
  await db.exec(`select set_config('t.uid','${uid}',false)`); await db.exec('set role ' + role);
  try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
};
const denied = async (...a) => { try { await as(...a); return false; } catch (e) { return /row-level security|permission denied/.test(e.message); } };
const INS = `insert into public.print_docs(service_date, section, file_name, body) values ('2027-01-03', 'prayer', '대표기도.txt', '가짜 기도')`;
await as(OWNER, INS);
await as(OWNER, `insert into storage.objects(bucket_id, name) values ('print-room', '2027-01-03/a.pdf')`);
ok((await as(OWNER, 'select * from public.print_docs')).length === 1 && (await as(OWNER, 'select * from storage.objects')).length === 1, '주인: 올리고 본다');
await as(OWNER, INS + ` on conflict (service_date, section, file_name) do update set body = excluded.body`);
ok((await as(OWNER, 'select * from public.print_docs')).length === 1, '같은 이름을 다시 올리면 한 줄 그대로');
for (const [u, n] of [[ADMIN, '다른 관리자'], [MEM, '정회원']]) {
  ok((await as(u, 'select * from public.print_docs')).length === 0 && (await as(u, 'select * from storage.objects')).length === 0, n + ': 목록도 파일도 안 보임');
  ok(await denied(u, INS.replace('대표', '다른')) && await denied(u, `insert into storage.objects(bucket_id, name) values ('print-room', 'x')`), n + ': 올리지 못함');
  await as(u, `update public.print_docs set body = 'x'`); await as(u, 'delete from public.print_docs'); await as(u, 'delete from storage.objects');
  ok(await denied(u, 'select * from public.print_room_owners') && await denied(u, `insert into public.print_room_owners values ('${u}')`), n + ': 주인 표를 보거나 자기를 넣지 못함');
  ok((await as(u, 'select public.print_room_is_owner() r'))[0].r === false, n + ': 주인 아님');
}
const left = await as(OWNER, 'select body from public.print_docs');
ok(left.length === 1 && left[0].body === '가짜 기도' && (await as(OWNER, 'select * from storage.objects')).length === 1, '남이 고치거나 지우려 해도 그대로');
ok(await denied('', 'select * from public.print_docs', 'anon') && await denied('', 'select public.print_room_is_owner()', 'anon'), '로그인 안 한 사람: 거절');
await as(OWNER, `insert into storage.objects(bucket_id, name) values ('meeting-docs', 'x')`).then(() => ok(false, 'x'), () => ok(true, '다른 버킷 권한은 넓어지지 않음'));
// ── 권한 나눠 주기(20270101_2100) ──
const m2 = fs.readFileSync(repo + '/supabase/20270101_2100_print_room_members.sql', 'utf8');
await db.exec(m2); await db.exec(m2);
const give = async (by, to, on) => (await as(by, `select public.set_print_room('${to}', ${on}) r`))[0].r;
const acc = async u => (await as(u, 'select public.print_room_access() r'))[0].r;
const sees = async u => (await as(u, 'select * from public.print_docs')).length + ',' + (await as(u, `select * from storage.objects where bucket_id = 'print-room'`)).length;
ok(await sees(ADMIN) === '0,0' && await sees(MEM) === '0,0' && await sees(OWNER) === '1,1', '주기 전: 주인만 보임');
ok((await give(ADMIN, ADMIN, true)).ok === false && (await give(MEM, MEM, true)).ok === false && await sees(ADMIN) === '0,0', '다른 관리자 · 정회원은 자기에게도 못 줌');
ok((await give(OWNER, U(8), true)).ok === false, '가입하지 않은 계정에는 못 줌');
ok((await give(OWNER, MEM, true)).ok === true && await sees(MEM) === '1,1' && await sees(ADMIN) === '0,0', '주인이 주면 그분만 보임');
let a = await acc(OWNER); ok(a.owner && a.read && a.uids.join() === MEM && a.me === OWNER, '주인: 누구에게 주었는지 보임');
a = await acc(MEM); ok(!a.owner && a.read && a.uids.length === 0, '받은 분: 보기만, 명단은 안 보임');
ok(await denied(MEM, INS.replace('대표', '다른')) && await denied(MEM, `insert into storage.objects(bucket_id, name) values ('print-room', 'x')`), '받은 분: 올리지 못함');
await as(MEM, `update public.print_docs set body = 'x'`); await as(MEM, 'delete from public.print_docs'); await as(MEM, 'delete from storage.objects');
ok(await sees(OWNER) === '1,1' && (await as(OWNER, 'select body from public.print_docs'))[0].body === '가짜 기도', '받은 분: 고치거나 지우지 못함');
ok(await denied(ADMIN, 'select * from public.print_room_members') && await denied(ADMIN, `insert into public.print_room_members(uid) values ('${ADMIN}')`), '다른 관리자: 권한 표를 직접 못 고침');
ok(await denied('', 'select public.print_room_access()', 'anon'), '로그인 안 한 사람: 거절');
ok((await give(OWNER, MEM, false)).ok === true && await sees(MEM) === '0,0' && (await acc(OWNER)).uids.length === 0, '빼면 바로 안 보임');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
