// 구제선교위원회 임원 자료방(20261129_0930) · 임원회 회의록(20261129_1000) 시험 — 가짜 자료만(PGlite).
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
for (const f of ["20261110_1900_mission_committee.sql", "20261113_1200_mission_officers_ledger.sql", "20261129_0930_mission_officer_docs.sql", "20261129_0930_mission_officer_docs.sql", "20261129_1000_mission_officer_minutes.sql", "20261129_1000_mission_officer_minutes.sql"]) await db.exec(rd(f));
// 회기는 12월 1일에 바뀐다 → 해를 박아 두지 않고 「지금 회기」를 DB 에 물어 쓴다(2026 으로 박아 두어 2026-12-01 부터 실패했다)
const FY = (await db.query("select fy from public.mission_fy(null)")).rows[0].fy, LAST = FY - 1, NEXT = FY + 1;
await db.exec(`insert into mission_officers (fy_year, role, name, member_key) values (${FY}, '서기', '서기', '서기|1');`);
async function as(uid, sql, p) {
  await db.exec(`set session authorization postgres; select set_config('test.uid', '${uid || ""}', false);`);
  await db.exec(`set session authorization ${uid ? "authenticated" : "anon"}`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec("set session authorization postgres"); }
}
async function err(uid, sql, p) { try { await as(uid, sql, p); return null; } catch (e) { return e.message; } }
const one = async (uid, sql, p) => Object.values((await as(uid, sql, p))[0] || {})[0];

ok((await db.query("select count(*)::int n from storage.buckets where id = 'mission-officer-docs'")).rows[0].n === 1, "버킷 하나(두 번 실행해도)");
ok(await one(SEC, `select mission_officer_doc_can(${FY})`) === true, "지금 회기 서기는 열람 가능");
ok(await one(SEC, `select mission_officer_doc_can(${LAST})`) === true, "지금 회기 임원은 지난 회기 자료도 열람");
ok(await one(MEM, `select mission_officer_doc_can(${FY})`) === false, "일반 회원은 불가");
ok(await one(FIN, `select mission_officer_doc_can(${FY})`) === false, "재정 담당도 불가(임원만)");
ok(await one(ADM, `select mission_officer_doc_can(${FY})`) === true, "관리자는 가능");
// 파일 올리기
ok(!(await err(SEC, `insert into storage.objects (bucket_id, name) values ('mission-officer-docs', '${FY}/a.pdf')`)), "서기가 지금 회기 폴더에 올림");
ok(!(await err(SEC, `insert into storage.objects (bucket_id, name) values ('mission-officer-docs', '${LAST}/a.pdf')`)), "회기 폴더와 상관없이 올림");
ok(!!(await err(MEM, `insert into storage.objects (bucket_id, name) values ('mission-officer-docs', '${FY}/b.pdf')`)), "회원은 못 올림");
ok(!!(await err(SEC, "insert into storage.objects (bucket_id, name) values ('mission-officer-docs', 'x/a.pdf')")), "회기 아닌 경로 막힘");
ok((await as(MEM, "select * from storage.objects where bucket_id = 'mission-officer-docs'")).length === 0, "회원은 파일이 안 보임");
ok((await as(SEC, "select * from storage.objects where bucket_id = 'mission-officer-docs'")).length === 2, "서기는 파일이 다 보임");
// 목록
const id = await one(SEC, `insert into mission_officer_docs (fy_year, title, file_name, path, uploaded_by) values (${FY}, '임원회 회의록', 'a.pdf', '${FY}/a.pdf', '${SEC}') returning id`);
ok(id > 0, "서기가 목록에 올림");
ok(!!(await err(SEC, `insert into mission_officer_docs (fy_year, title, file_name, path, uploaded_by) values (${FY}, 'x', 'a.pdf', '${NEXT}/a.pdf', '${SEC}')`)), "경로와 회기가 다르면 막힘");
ok(!!(await err(MEM, `insert into mission_officer_docs (fy_year, title, file_name, path, uploaded_by) values (${FY}, 'x', 'b.pdf', '${FY}/b.pdf', '${MEM}')`)), "회원은 목록에 못 올림");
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
// ── 임원회 회의록: 회차 자동 ──
const add = (uid, y, d) => one(uid, `select mission_minutes_add(${y}, '${d}', '교회', '위원장 · 서기', '위원장', '안건', '결의', '서기', '')`);
let r1 = await add(SEC, FY, `${LAST}-12-06`); let r2 = await add(SEC, FY, `${LAST}-12-20`);
ok(r1.seq === 1 && r2.seq === 2, "회차 1, 2 자동");
ok(!!(await err(MEM, `select mission_minutes_add(${FY}, '${LAST}-12-27', '', '', '', '', '')`)), "회원은 못 씀");
let r3 = await add(ADM, NEXT, `${FY}-12-05`);
ok(r3.seq === 3, "회기가 바뀌어도 회차는 이어서(3차)");
await as(SEC, `update mission_officer_minutes set hidden = true where id = ${r2.id}`);
let r4 = await add(SEC, FY, `${FY}-01-10`);
ok(r4.seq === 4, "내린 회의록이 있어도 회차는 이어서(4차)");
ok((await as(SEC, "select * from mission_officer_minutes where not hidden")).length === 3, "숨긴 것은 목록에서 빠짐(지난 회기 것도 보임)");
ok((await as(MEM, "select * from mission_officer_minutes")).length === 0, "회원은 회의록이 안 보임");
ok((await as(FIN, "select * from mission_officer_minutes")).length === 0, "재정 담당도 안 보임");
ok(!!(await err(SEC, `insert into mission_officer_minutes (fy_year, seq, meet_date) values (${FY}, 9, '${LAST}-12-01')`)), "표에 직접 넣기는 막힘(함수로만)");
await as(SEC, `update mission_officer_minutes set decisions = '고침' where id = ${r1.id}`);
ok((await db.query(`select decisions from mission_officer_minutes where id = ${r1.id}`)).rows[0].decisions === "고침", "쓴 사람이 고침");
await db.exec(`update mission_officers set fy_year = ${NEXT} where member_key = '서기|1'`);
ok(await one(SEC, `select mission_officer_doc_can(${FY})`) === true, "다음 회기 임원으로 정해진 분은 미리 볼 수 있음");
await db.exec(`update mission_officers set fy_year = ${LAST} where member_key = '서기|1'`);
ok(await one(SEC, `select mission_officer_doc_can(${LAST})`) === false, "지난 회기에만 임원이었던 분은 못 봄");
console.log(`pass ${pass}  fail ${fail}`);
process.exit(fail ? 1 : 0);
