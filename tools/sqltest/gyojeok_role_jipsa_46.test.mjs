// 남은 한 명의 교적 직분을 집사로 (supabase/20270102_1500_gyojeok_role_jipsa_46.sql) — 가짜 자료로만
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
const REPO = process.argv[2] || process.cwd();
const sql = fs.readFileSync(path.join(REPO, "supabase/20270102_1500_gyojeok_role_jipsa_46.sql"), "utf8");
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const db = new PGlite();
await db.exec(`create table gyojeok(id bigint primary key, role text, updated_at timestamptz);
create table schema_log(file text primary key, applied_at timestamptz default now());
insert into gyojeok values (45,null),(46,null);`);
await db.exec(sql);
ok((await db.query("select string_agg(id || coalesce(role,'-'), ',' order by id) v from gyojeok")).rows[0].v === "45-,46집사", "한 명만 집사");
let err = ""; try { await db.exec(sql); } catch (e) { err = e.message; await db.exec("rollback"); }
ok(/예상과 다릅니다/.test(err), "두 번째 실행은 멈춤");
process.exit(bad ? 1 : 0);
