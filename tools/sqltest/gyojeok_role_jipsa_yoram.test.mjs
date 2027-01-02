// 요람의 서리집사 명단대로 교적 직분을 집사로 (supabase/20270102_1445_gyojeok_role_jipsa_yoram.sql) — 가짜 자료로만
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
const REPO = process.argv[2] || process.cwd();
const sql = fs.readFileSync(path.join(REPO, "supabase/20270102_1445_gyojeok_role_jipsa_yoram.sql"), "utf8");
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const db = new PGlite();
await db.exec(`
create table gyojeok(id bigint primary key, member_key text, role text, updated_at timestamptz);
create table member_links(user_id int, member_key text);
create table profiles(id int primary key, role text);
create table schema_log(file text primary key, applied_at timestamptz default now());
insert into gyojeok select i, 'k'||i, case when i in (7,78) then '' when i in (35,75) then '구역장' when i in (93,45,46) then '성도' end from generate_series(1,95) i;
insert into member_links values (1,'k93'),(2,'k35'),(3,'k45');
insert into profiles values (1,'성도'),(2,'집사'),(3,'성도');`);
const one = async (q) => (await db.query(q)).rows[0].v;
const run = async () => { try { await db.exec(sql); return ""; } catch (e) { await db.exec("rollback"); return e.message; } };
await db.exec("update gyojeok set role='권사' where id=49");
ok(/예상과 다릅니다/.test(await run()) && await one("select count(*)::int v from gyojeok where role='집사'") === 0, "직분이 하나라도 다르면 아무것도 안 고침");
await db.exec("update gyojeok set role=null where id=49");
ok(await run() === "", "실행");
ok(await one("select count(*)::int v from gyojeok where role='집사'") === 16, "교적 16명만 집사");
ok(await one("select string_agg(role, ',' order by id) v from profiles") === "집사,집사,성도", "계정: 이어진 분만 집사");
ok(/예상과 다릅니다/.test(await run()), "두 번째 실행은 멈춤");
process.exit(bad ? 1 : 0);
