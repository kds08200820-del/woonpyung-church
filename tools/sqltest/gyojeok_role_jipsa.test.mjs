// 교적 두 분의 직분을 집사로 (supabase/20270102_1430_gyojeok_role_jipsa.sql) — 가짜 자료로만
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
const REPO = process.argv[2] || process.cwd();
const sql = fs.readFileSync(path.join(REPO, "supabase/20270102_1430_gyojeok_role_jipsa.sql"), "utf8");
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const db = new PGlite();
await db.exec(`
create table gyojeok(id bigint primary key, member_key text, role text, updated_at timestamptz);
create table member_links(user_id int, member_key text);
create table profiles(id int primary key, role text);
create table schema_log(file text primary key, applied_at timestamptz default now());
insert into gyojeok values (8,'a','성도'),(20,'b',null),(9,'c','성도');
insert into member_links values (1,'a'),(2,'b'),(3,'c');
insert into profiles values (1,'성도'),(2,'집사'),(3,'성도');`);
const get = async (t) => (await db.query(`select id, role from ${t} order by id`)).rows.map((r) => r.id + r.role).join();
await db.exec(sql);
ok(await get("gyojeok") === "8집사,9성도,20집사", "교적: 두 분만 집사");
ok(await get("profiles") === "1집사,2집사,3성도", "계정: 이어진 두 분만 집사");
let err = ""; try { await db.exec(sql); } catch (e) { err = e.message; } await db.exec("rollback");
ok(/예상과 다릅니다/.test(err), "두 번째 실행은 멈춤");
await db.exec("update gyojeok set role='성도' where id=8; update gyojeok set role='권사' where id=20");
err = ""; try { await db.exec(sql); } catch (e) { err = e.message; } await db.exec("rollback");
ok(/예상과 다릅니다/.test(err) && await get("gyojeok") === "8성도,9성도,20권사", "직분이 다르면 아무것도 안 고침");
process.exit(bad ? 1 : 0);
