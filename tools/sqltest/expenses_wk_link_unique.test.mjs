// 자동 지출 전표 한 번만(20261206_1500) 시험 — PGlite. 가짜 전표만.
//   빈 폴더에서 npm i @electric-sql/pglite@0.2 후  node expenses_wk_link_unique.test.mjs <저장소 경로>
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';

const ROOT = process.argv[2];
const sql = fs.readFileSync(path.join(ROOT, 'supabase/20261206_1500_expenses_wk_link_unique.sql'), 'utf8');
const db = new PGlite();
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } }
async function tryExec(s) { try { await db.exec(s); return null; } catch (e) { return e; } }

await db.exec(`create table public.expenses (id bigint generated always as identity primary key, exp_date date, account text, category text, amount integer);
insert into public.expenses (exp_date, account, category, amount) values
 ('2026-11-29', '도서비', 'wk:2026-11-29|c:d3', 150000), ('2026-12-06', '도서비', null, 150000), ('2026-12-06', '목사사례비', null, 4000000);`);
ok('파괴적 구문 없음', !/\b(drop|delete|truncate)\b/i.test(sql.replace(/--.*$/gm, '')));
for (let run = 1; run <= 2; run++) ok(`run${run} 실행`, (await tryExec(sql)) === null);
ok('같은 자동 표시 두 번 → 막힘', (await tryExec(`insert into public.expenses (exp_date, account, category, amount) values ('2026-12-13', '도서비', 'wk:2026-12-13|c:x', 1), ('2026-12-13', '도서비', 'wk:2026-12-13|c:x', 1);`)) !== null);
ok('다른 자동 표시 → 됨', (await tryExec(`insert into public.expenses (exp_date, account, category, amount) values ('2026-12-13', '도서비', 'wk:2026-12-13|c:a', 1), ('2026-12-13', '은급비', 'wk:2026-12-13|c:b', 1);`)) === null);
ok('손 입력(표시 없음) 같은 내용 여러 번 → 됨', (await tryExec(`insert into public.expenses (exp_date, account, category, amount) values ('2026-12-13', '접대비', null, 1), ('2026-12-13', '접대비', null, 1);`)) === null);
ok('고친 표시(wkx)도 한 번만', (await tryExec(`insert into public.expenses (exp_date, account, category, amount) values ('2026-12-13', '도서비', 'wkx:2026-12-13|c:a', 1), ('2026-12-13', '도서비', 'wkx:2026-12-13|c:a', 1);`)) !== null);
const n = (await db.query(`select count(*)::int n from public.expenses`)).rows[0].n;
ok('막힌 것은 들어가지 않음', n === 3 + 2 + 2, n);
console.log(`pass ${pass} fail ${fail}`);
process.exit(fail ? 1 : 0);
