// 파일 올리기 표(20270101_2000_upload_tickets) 시험 — 가짜 자료만(PGlite).  node tools/sqltest/run-all.mjs upload_tickets
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const repo = process.argv[2];
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FAIL', m); } };
await db.exec(`
create role anon; create role authenticated;
create schema storage; grant usage on schema public, storage to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table storage.objects(bucket_id text, name text, unique (bucket_id, name));
alter table storage.objects enable row level security; grant all on storage.objects to anon, authenticated;
create policy "resources_read_authenticated" on storage.objects for select to authenticated using (bucket_id = 'resources');
create function public.is_ss_teacher() returns boolean language sql stable as $$ select current_setting('t.teacher', true) = 'y' $$;
create table public.schema_log(file text primary key, applied_at timestamptz not null default now(), note text);
`);
const mig = fs.readFileSync(repo + '/supabase/20270101_2000_upload_tickets.sql', 'utf8');
await db.exec(mig); await db.exec(mig);
const as = async (role, sql, p) => { await db.exec('set role ' + role); try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); } };
const no = async (...a) => { try { await as(...a); return false; } catch (e) { return /row-level security|permission denied|duplicate key/.test(e.message); } };
const ticket = async (b, f, e) => (await db.query('select public.upload_ticket($1,$2,$3) v', [b, f, e])).rows[0].v;
const put = (b, n) => ['anon', 'insert into storage.objects(bucket_id, name) values ($1, $2)', [b, n]];

const t = await ticket('print-room', '2027-01-03', 'docx');
ok(/^2027-01-03\/[0-9a-f]{64}\.docx$/.test(t), '추측할 수 없는 이름');
ok(await no(...put('print-room', '2027-01-03/x.docx')) && await no(...put('resources', t)) && await no(...put('meeting-docs', t)), '표 없는 이름 · 다른 버킷: 거절');
await as(...put('print-room', t)); ok(true, '표가 있는 이름: 올라감');
ok(await no(...put('print-room', t)), '두 번째는 거절');
ok((await as('anon', 'select * from storage.objects')).length === 0, '올린 사람도 읽지 못함');
await as('anon', 'delete from storage.objects'); await as('anon', `update storage.objects set name = 'x'`);
ok((await db.query('select 1 from storage.objects where name = $1', [t])).rows.length === 1, '지우거나 바꾸지 못함');
const old = await ticket('resources', 'high', 'docx');
await db.query(`update public.upload_tickets set expires_at = now() - interval '1 second' where name = $1`, [old]);
ok(await no(...put('resources', old)), '30분이 지나면 거절');
for (const r of ['anon', 'authenticated']) ok(await no(r, `select public.upload_ticket('resources', 'high', 'docx')`) && await no(r, 'select * from public.upload_tickets') && await no(r, `insert into public.upload_tickets(bucket, name) values ('resources', 'x')`), r + ': 표를 만들거나 보지 못함');
let bad = 0; for (const a of [['meeting-docs', 'a', 'pdf'], ['resources', '../a', 'pdf'], ['resources', 'a', 'html']]) try { await ticket(...a); } catch (e) { bad++; }
ok(bad === 3, '다른 버킷 · 이상한 폴더 · 형식은 표를 못 만듦');
await db.exec(`insert into storage.objects values ('resources', 'teacher-youth/a.docx'), ('resources', 'middle/a.docx')`);
ok((await as('authenticated', 'select name from storage.objects')).map(r => r.name).join() === 'middle/a.docx', '보통 성도: 교사용 파일은 안 보임');
await db.exec(`set t.teacher = 'y'`);
ok((await as('authenticated', 'select name from storage.objects')).length === 2, '교사: 둘 다 보임');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
