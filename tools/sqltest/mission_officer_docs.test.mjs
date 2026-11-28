// 구제선교위원회 임원 자료방(20261129_0930) 시험 — 가짜 자료만(PGlite).
//   빈 폴더에서 npm i @electric-sql/pglite@0.2 후 이 파일을 복사해  node mission_officer_docs.test.mjs <저장소 경로>
import { PGlite } from "@electric-sql/pglite";
import fs from "fs";
import path from "path";
const ROOT = process.argv[2];
const rd = (f) => fs.readFileSync(path.join(ROOT, "supabase", f), "utf8");
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m); } };
const ADM = "00000000-0000-0000-0000-000000000001", SEC = "00000000-0000-0000-0000-000000000002",
      MEM = "00000000-0000-0000-0000-000000000003", FIN = "00000000-0000-0000-0000-000000000004";
await db.exec(`
create role anon; create role authenticated;
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
grant usage on schema public to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id serial primary key, bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated; grant select, insert, delete on storage.objects to authenticated;
grant usage, select on sequence storage.objects_id_seq to authenticated;
create table public.admins (uid uuid primary key); grant select on public.admins to authenticated;
create table public.app_settings (key text primary key, value text);
create table public.member_links (user_id uuid primary key, member_key text, member_name text, can_finance boolean not null default false);
create table public.offerings (id serial primary key, category text, offer_date date, amount bigint, member_key text, giver text);
create or replace function public.my_member_keys() returns setof text language sql security definer stable set search_path = public as $$ select member_key from public.member_links where user_id = auth.uid() $$;
create or replace function public.is_finance() returns boolean language sql security definer stable set search_path = public as $$ select exists(select 1 from public.admins a where a.uid = auth.uid()) or exists(select 1 from public.member_links m where m.user_id = auth.uid() and m.can_finance) $$;
insert into auth.users values ('${ADM}'), ('${SEC}'), ('${MEM}'), ('${FIN}'); insert into admins values ('${ADM}');
insert into member_links (user_id, member_key, can_finance) values ('${SEC}', '서기|1', false), ('${MEM}', '회원|1', false), ('${FIN}', '재정|1', true);`);
for (const f of ["20261110_1900_mission_committee.sql", "20261113_1200_mission_officers_ledger.sql", "20261129_0930_mission_officer_docs.sql", "20261129_0930_mission_officer_docs.sql"]) await db.exec(rd(f));
await db.exec(`insert into mission_officers (fy_year, role, name, member_key) values (2026, '서기', '서기', '서기|1');`);
async function as(uid, sql, p) {
  await db.exec(`set session authorization postgres; select set_config('test.uid', '${uid || ""}', false);`);
  await db.exec(`set session authorization ${uid ? "authenticated" : "anon"}`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec("set session authorization postgres"); }
}
async function err(uid, sql, p) { try { await as(uid, sql, p); return null; } catch (e) { return e.message; } }
const one = async (uid, sql, p) => Object.values((await as(uid, sql, p))[0] || {})[0];

ok((await db.query("select count(*)::int n from storage.buckets where id = 'mission-officer-docs'")).rows[0].n === 1, "버킷 하나(두 번 실행해도)");
ok(await one(SEC, "select mission_officer_doc_can(2026)") === true, "2026 서기는 열람 가능");
ok(await one(SEC, "select mission_officer_doc_can(2027)") === false, "2027 은 아직 임원 아님");
ok(await one(MEM, "select mission_officer_doc_can(2026)") === false, "일반 회원은 불가");
ok(await one(FIN, "select mission_officer_doc_can(2026)") === false, "재정 담당도 불가(임원만)");
ok(await one(ADM, "select mission_officer_doc_can(2026)") === true, "관리자는 가능");
// 파일 올리기
ok(!(await err(SEC, "insert into storage.objects (bucket_id, name) values ('mission-officer-docs', '2026/a.pdf')")), "서기가 2026 폴더에 올림");
ok(!!(await err(SEC, "insert into storage.objects (bucket_id, name) values ('mission-officer-docs', '2027/a.pdf')")), "2027 폴더에는 못 올림");
ok(!!(await err(MEM, "insert into storage.objects (bucket_id, name) values ('mission-officer-docs', '2026/b.pdf')")), "회원은 못 올림");
ok(!!(await err(SEC, "insert into storage.objects (bucket_id, name) values ('mission-officer-docs', 'x/a.pdf')")), "회기 아닌 경로 막힘");
ok((await as(MEM, "select * from storage.objects where bucket_id = 'mission-officer-docs'")).length === 0, "회원은 파일이 안 보임");
ok((await as(SEC, "select * from storage.objects where bucket_id = 'mission-officer-docs'")).length === 1, "서기는 파일이 보임");
// 목록
const id = await one(SEC, `insert into mission_officer_docs (fy_year, title, file_name, path, uploaded_by) values (2026, '임원회 회의록', 'a.pdf', '2026/a.pdf', '${SEC}') returning id`);
ok(id > 0, "서기가 목록에 올림");
ok(!!(await err(SEC, `insert into mission_officer_docs (fy_year, title, file_name, path, uploaded_by) values (2026, 'x', 'a.pdf', '2027/a.pdf', '${SEC}')`)), "경로와 회기가 다르면 막힘");
ok(!!(await err(MEM, `insert into mission_officer_docs (fy_year, title, file_name, path, uploaded_by) values (2026, 'x', 'b.pdf', '2026/b.pdf', '${MEM}')`)), "회원은 목록에 못 올림");
ok((await as(MEM, "select * from mission_officer_docs")).length === 0, "회원은 목록이 안 보임");
ok((await as(FIN, "select * from mission_officer_docs")).length === 0, "재정 담당도 목록이 안 보임");
ok((await as(ADM, "select * from mission_officer_docs")).length === 1, "관리자는 보임");
ok(!!(await err(null, "select * from mission_officer_docs")), "비로그인은 막힘");
// 임원에서 내리면 못 봄
await db.exec("update mission_officers set active = false where member_key = '서기|1'");
ok((await as(SEC, "select * from mission_officer_docs")).length === 0, "임원에서 내리면 더는 못 봄");
await db.exec("update mission_officers set active = true where member_key = '서기|1'");
await as(SEC, `delete from mission_officer_docs where id = ${id}`);
ok((await db.query("select count(*)::int n from mission_officer_docs")).rows[0].n === 0, "올린 사람은 지울 수 있음");
console.log(`pass ${pass}  fail ${fail}`);
process.exit(fail ? 1 : 0);
