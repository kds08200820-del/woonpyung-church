// 2027년 기도 차례 한 자리 뒤로(20261227_2120) 시험 — 가짜 이름만(PGlite).
//   node tools/sqltest/run-all.mjs prayer_rota
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';
const read = (f) => fs.readFileSync(path.join(process.argv[2], 'supabase', f), 'utf8');
const SQL = read('20261227_2120_prayer_rota_2027_shift.sql');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
const cyc = Array.from({ length: 14 }, (_, i) => '가나다라마바사아자차카타파하'[i] + '권사');
const sundays = (ym) => { const d = new Date(ym + '-01T00:00:00Z'); let n = 0; for (let i = 1; i <= new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate(); i++) { d.setUTCDate(i); if (d.getUTCDay() === 0) n++; } return n; };
const build = () => {      // 2026-12 4주 = 순번 0 → 2027년은 순번 1부터
  let pos = 1; const months = [{ month: '2026-12', offering: 'ㄱ', guide: 'ㄴ', parking: 'ㄷ', prayer: ['장로1', cyc[13], '장로2', cyc[0]].map((p, i) => ({ week: i + 1 + '주', person: p })) }];
  for (let m = 1; m <= 12; m++) { const ym = '2027-' + String(m).padStart(2, '0'); months.push({ month: ym, offering: 'ㄱ' + m, guide: 'ㄴ' + m, parking: 'ㄷ' + m, prayer: Array.from({ length: sundays(ym) }, (_, j) => ({ week: j + 1 + '주', person: j === 0 ? '장로1' : j === 2 ? '장로2' : cyc[pos++ % 14] })) }); }
  return { months };
};
const make = async (doc) => {
  const db = new PGlite();
  await db.exec(`create table public.church_settings(key text primary key, data jsonb, updated_at timestamptz default now());
    create table public.schema_log(file text primary key, applied_at timestamptz default now(), note text);
    create table public.worship_prayers(sdate date, service text, person text, body text, source text, variant int, updated_at timestamptz, gen_person text, person_key text, primary key(sdate, service));`);
  await db.query(`insert into public.church_settings(key, data) values ('committees', $1)`, [JSON.stringify(doc)]);
  return db;
};
const slots = (d) => d.months.filter((m) => m.month.startsWith('2027')).flatMap((m) => m.prayer.filter((p) => /[245]주/.test(p.week)).map((p) => p.person));
const get = async (db, k = 'committees') => (await db.query('select data from public.church_settings where key=$1', [k])).rows[0]?.data;
const bare = SQL.replace(/--.*$/gm, '');
ok(!/\b(drop\s+\w+|delete\s+from|truncate)\b/i.test(bare), '파괴적 구문 없음'); ok(/되돌리는 방법/.test(SQL), '되돌리기 주석');

const before = build(), db = await make(before), a = slots(before);
ok(a.length === 28 && a[27] === cyc[0], '가짜 명단이 실제와 같은 모양', a.length);
await db.exec(`insert into public.worship_prayers(sdate,service,person,body,source,person_key) values
  ('2027-01-10','주일 낮 예배','${a[0]}','기도문1','auto','k1'),('2027-01-31','주일 낮 예배','${a[2]}','기도문2','auto',null),('2027-02-14','주일 낮 예배','${a[3]}','','auto',null),
  ('2027-01-17','주일 낮 예배','장로2','','auto',null),('2026-12-27','주일 낮 예배','${cyc[0]}','지난 글','auto',null)`);
await db.exec(SQL);
const after = await get(db), b = slots(after);
ok(b[0] === cyc[0] && b.slice(1).every((x, i) => x === a[i]), '한 자리씩 뒤로', b);
const strip = (d) => JSON.stringify(d.months.map((m) => ({ ...m, prayer: m.prayer.filter((p) => m.month < '2027' || /[13]주/.test(p.week)) })));
ok(JSON.stringify(Object.entries(JSON.parse(strip(after))).map(([, m]) => [m.month, m.offering, m.guide, m.parking, m.prayer.map((p) => p.week + p.person)])) === JSON.stringify(Object.entries(JSON.parse(strip(before))).map(([, m]) => [m.month, m.offering, m.guide, m.parking, m.prayer.map((p) => p.week + p.person)])), '1·3주 · 다른 봉사 · 2026년은 그대로');
ok(JSON.stringify(slots(await get(db, 'committees_before_20261227'))) === JSON.stringify(a), '바꾸기 전 명단을 남김');
const w = Object.fromEntries((await db.query(`select sdate::text d, person p, body, gen_person g, person_key k from public.worship_prayers`)).rows.map((x) => [x.d, x]));
ok(w['2027-01-10'].p === b[0] && w['2027-01-10'].body === '기도문1' && w['2027-01-10'].g === a[0] && w['2027-01-10'].k === null, '기도문은 남고 기도자만', w['2027-01-10']);
ok(w['2027-01-31'].p === b[2] && w['2027-02-14'].p === b[3] && w['2027-02-14'].g === null, '5주 · 빈 기도문');
ok(w['2027-01-17'].p === '장로2' && w['2026-12-27'].p === cyc[0], '3주 · 지난 주일은 그대로');
await db.exec(SQL);
ok(JSON.stringify(slots(await get(db))) === JSON.stringify(b), '두 번 실행해도 한 번만');
const odd = build(); odd.months[3].prayer.pop(); const d2 = await make(odd);
let err = ''; try { await d2.exec(SQL); } catch (e) { err = e.message; await d2.exec('rollback'); }
ok(/예상과 다릅니다/.test(err) && !(await get(d2, 'committees_before_20261227')), '모양이 다르면 고치지 않음', err);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
