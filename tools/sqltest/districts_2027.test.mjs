// 2027년 구역 편성(20261228_0030) 시험 — 가짜 이름만(PGlite).
//   node tools/sqltest/run-all.mjs districts
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const SQL = fs.readFileSync(path.join(process.argv[2], 'supabase', '20261228_0030_districts_2027.sql'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
ok(!/\b(drop\s+(table|column|function|policy)|delete\s+from|truncate)\b/i.test(SQL.replace(/--.*$/gm, '')), '파괴적 구문 없음');
ok(/되돌리는 방법/.test(SQL), '되돌리기 주석');
const OUT = [27, 33, 34, 41, 44, 50, 66, 82];
const G = { 30: '장년부', 28: '성도', 46: '운평교구', 84: null, 57: '', 29: '청년부', 5: '담임목사', 38: '유초등부', 1: '4구역 운평', 20: '9 구역 시외' };
const make = async (extra = '') => {
  const db = new PGlite();
  await db.exec(`create table public.church_settings(key text primary key, data jsonb, updated_at timestamptz default now());
    create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
    create table public.gyojeok(id bigint primary key, name text, groups text, belong_groups text, address text);`);
  for (let i = 1; i <= 98; i++) {
    const g = i in G ? G[i] : OUT.includes(i) || [61, 19, 35].includes(i) ? '3구역 운평' : i > 86 || [45].includes(i) ? '성도' : '장년부';
    await db.query('insert into public.gyojeok values ($1,$2,$3,$4,$5)', [i, '사람' + i, g, i === 1 ? '여전도회, 성가대' : i === 5 ? '' : null, '집' + i]);
  }
  if (extra) await db.exec(extra);
  return db;
};
const all = async (db) => Object.fromEntries((await db.query('select * from public.gyojeok')).rows.map((r) => [r.id, r]));
const db = await make(), a = await all(db);
await db.exec(SQL);
const b = await all(db);
const doc = (await db.query(`select data from public.church_settings where key='districts'`)).rows[0].data;
const ids = doc.list.flatMap((z) => z.homes.flat());
ok(doc.title === '2027년 구역 편성표' && doc.list.map((z) => z.homes.length).join() === '9,6,6,7,3', '가정 수', doc.list.map((z) => z.homes.length));
ok(doc.list.map((z) => z.homes.flat().length).join() === '16,11,9,18,13', '인원');
ok(doc.list.every((z) => z.homes.flat().includes(z.leader) && z.homes.flat().includes(z.guide)), '구역장 · 인도자가 그 구역 사람');
const has = (r, z) => r.groups === z || String(r.belong_groups || '').split(/\s*,\s*/).includes(z);
ok(doc.list.every((z) => z.homes.flat().every((i) => has(b[i], z.group))), '모두 새 구역에 듦');
ok(b[1].groups === '1구역 운평' && b[1].belong_groups === '여전도회, 성가대', '여러 소속은 구역만', b[1]);
ok(b[30].groups === '1구역 운평' && b[30].belong_groups === '장년부', '장년부는 소속그룹에', b[30]);
ok(b[29].groups === '청년부' && b[29].belong_groups === '1구역 운평' && b[5].groups === '담임목사' && b[5].belong_groups === '5구역 시외' && b[38].groups === '유초등부', '부서 · 직책은 그대로');
ok(b[46].groups === '3구역 평밭' && b[46].belong_groups === null && b[84].groups === '1구역 운평' && b[57].groups === '2구역 운평', '빈 칸 · 교구');
ok(OUT.every((i) => b[i].groups === null && b[i].belong_groups === a[i].belong_groups), '빠진 분은 구역만 비움');
const rest = Object.keys(a).filter((i) => !ids.includes(+i) && !OUT.includes(+i));
ok(rest.length === 23 && rest.every((i) => JSON.stringify(a[i]) === JSON.stringify(b[i])), '나머지는 그대로', rest.length);
ok(Object.keys(a).every((i) => a[i].name === b[i].name && a[i].address === b[i].address), '이름 · 주소는 그대로');
await db.exec(SQL);
ok(JSON.stringify(await all(db)) === JSON.stringify(b), '두 번 실행해도 한 번만');
const undo = SQL.match(/되돌리는 방법\]\n([\s\S]*?)\n--    \(다시/)[1].replace(/^--/gm, '');
await db.exec(undo);
ok(JSON.stringify(await all(db)) === JSON.stringify(a), '되돌리면 처음과 같음');
for (const [n, x, re] of [['새 편성에 없는 구역 사람', `update public.gyojeok set groups='7 구역 조암' where id=90`, /편성표에 없는/], ['빠진 분의 값이 다름', `update public.gyojeok set groups='청년부' where id=27`, /예상과 다릅니다/], ['없는 번호', `update public.gyojeok set id=999 where id=53`, /없는 번호/]]) {
  const d = await make(x), p = await all(d); let e = '';
  try { await d.exec(SQL); } catch (er) { e = er.message; await d.exec('rollback'); }
  ok(re.test(e) && JSON.stringify(await all(d)) === JSON.stringify(p), n + '이면 고치지 않음', e);
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
